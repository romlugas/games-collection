"""Train the one-class YOLO spine detector on generated shelf geometry only."""
import argparse
import math
import random as rng
import time
from pathlib import Path

import cv2
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

# One 120 x 11 anchor per 16 x 4 cell. The sixth output is the rise along the long axis.
W, H = 192, 160
rand = rng.randint


def strip(width, height, paper, banner):
    img = np.full((24, 240), paper, np.uint8)
    for _ in range(rand(0, 6)):
        x = rand(12, 214)
        cv2.rectangle(img, (x, rand(0, 12)), (x + rand(4, 56), rand(14, 24)), rand(0, 255), -1)
    img[:, :rand(18, 38)] = banner
    img[3:20, 6:17] = 255 - banner
    img[5:19, 215:232] = rand(0, 255)
    ink = rand(0, 80) if paper > 127 else rand(175, 255)
    text = ''.join(rng.choices('ACDEFGHIKLMNOPQRSTUVWXY 1234', k=rand(4, 19)))
    cv2.putText(img, text, (rand(28, 72), rand(16, 21)), rand(0, 1),
                rng.uniform(.38, .77), ink, rand(1, 3), cv2.LINE_AA)
    for rows in (slice(0, rand(1, 3)), slice(-rand(1, 3), None)):
        img[rows, :] = rand(0, 190)
    img[0] = rand(0, 55)
    if rng.random() < .5:
        img[-2] = rand(150, 255)
    return cv2.resize(img, (width, height), interpolation=cv2.INTER_AREA)


def scene():
    # Long-axis input. At inference we also run the same network on a quarter turn.
    im = cv2.resize(np.random.randint(0, 180, (rand(2, 14), rand(2, 15)), np.uint8), (W, H))
    for _ in range(rand(0, 9)):
        x, y = rand(0, W), rand(0, H)
        cv2.rectangle(im, (x, y), (x + rand(3, W), y + rand(4, H)), rand(0, 255), -1)
    labels = []
    width = rand(78, 171)
    pitch = max(6, round(width * rng.uniform(.063, .154)))
    left = rand(0, W - width)
    y = rand(-pitch, 50)
    paper, banner = rand(0, 255), rand(0, 255)
    count = rand(2, 26)
    for _ in range(count):
        h = max(5, pitch + rand(-1, 1))
        if y + h > H:
            break
        if y >= 0:
            x = max(0, left + rand(-4, 4))
            w = min(W - x, width + rand(-4, 4))
            im[y:y+h, x:x+w] = strip(w, h, rng.choice([paper, rand(0, 255)]), banner)
            labels.append((x + w/2, y + h/2, w, h))
        y += h + rng.choice([0, 0, 0, 1, 2])
    if rng.random() < .55:
        x = rand(0, W - 2)
        im[:, x:x+rand(2, 17)] = cv2.add(im[:, x:x+1], rand(12, 144))
    angle = rng.uniform(-12, 12) if rng.random() < .4 else rng.uniform(-3, 3)
    transform = cv2.getRotationMatrix2D((W/2, H/2), -angle, 1)
    im = cv2.warpAffine(im, transform, (W, H), borderValue=rand(0, 255))
    if rng.random() < .65:
        im = cv2.GaussianBlur(im, (5, 5), rng.uniform(.3, 1.15))
    im = (im.astype(np.float32) - 128) * rng.uniform(.004, .011) + rng.uniform(-.32, .32)
    im += np.random.normal(0, rng.uniform(.005, .08), im.shape)
    targets = np.zeros((H//4, W//16, 6), np.float32)
    if rng.random() < .08:
        # Cases running in the perpendicular direction are hard negatives.
        im = cv2.resize(im.T, (W, H))
    else:
        for x, y, w, h in labels:
            cx, cy = transform @ [x, y, 1]
            if not (0 <= cx < W and 0 <= cy < H):
                continue
            u, v = cx/16, cy/4
            targets[int(v), int(u)] = [1, u % 1, v % 1, math.log(w/120), math.log(h/11), angle/10]
    return np.clip(im, -1, 1), targets


def network():
    # Keep the short-axis resolution high while seeing the whole length of a case.
    layers = []
    channels = 1
    for out, stride, kernel in [(8, 2, 5), (16, 2, 3), (24, (1, 2), 3), (32, (1, 2), 3),
                                (48, 1, 3), (48, 1, 3), (48, 1, 3), (48, 1, 3)]:
        layers.extend([nn.Conv2d(channels, out, kernel, stride, kernel//2, bias=False),
                       nn.BatchNorm2d(out), nn.LeakyReLU(.1)])
        channels = out
    layers.append(nn.Conv2d(channels, 6, 1))
    nn.init.constant_(layers[-1].bias[0], -4)
    return nn.Sequential(*layers)


def train(path, steps):
    torch.set_num_threads(1)
    cv2.setNumThreads(1)
    torch.manual_seed(601)
    rng.seed(601)
    np.random.seed(601)
    model = network().to(memory_format=torch.channels_last)
    opt = torch.optim.AdamW(model.parameters(), lr=.002)
    schedule = torch.optim.lr_scheduler.OneCycleLR(opt, .003, total_steps=steps, pct_start=.1)
    start = time.monotonic()
    for i in range(1, steps + 1):
        inputs, truth = zip(*(scene() for _ in range(8)))
        x = torch.from_numpy(np.stack(inputs))[:, None]
        t = torch.from_numpy(np.stack(truth))
        p = model(x).permute(0, 2, 3, 1)
        obj = t[..., 0]
        mask = obj.bool()
        # Focal objectness and anchor-relative box regression on occupied cells.
        score = p[..., 0]
        error = (score.sigmoid() - obj).square()
        cls = (F.binary_cross_entropy_with_logits(score, obj, reduction="none") * error).sum()
        delta = (p[mask][:, 1:] - t[mask][:, 1:]) * torch.tensor([1., 1., 2., 1., 1.5])
        loc = F.smooth_l1_loss(delta, torch.zeros_like(delta), beta=.15, reduction="sum")
        loss = (cls + loc) / obj.sum().clamp(min=1)
        opt.zero_grad()
        loss.backward()
        opt.step()
        schedule.step()
        if i % 200 == 0 or i == 1 or i == steps:
            print(i, round(time.monotonic() - start, 1), round(loss.item(), 3), flush=True)
        if i % 1000 == 0 or i == steps:
            model.eval()
            torch.onnx.export(model, x[:1], str(path), opset_version=17,
                              input_names=["gray"], output_names=["anchors"],
                              dynamic_axes={"gray": {2: "height", 3: "width"},
                                            "anchors": {2: "rows", 3: "columns"}})
            model.train()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--steps", type=int, default=6000)
    args = parser.parse_args()
    train(args.output, args.steps)
