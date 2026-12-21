"""One-class YOLO detector with oriented anchors for game case spines."""
import logging
import math
import os
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from .spines import Spine

MODEL = Path(__file__).resolve().parents[1] / "models" / "spine-yolo.onnx"
log = logging.getLogger("ocr.yolo")
MAX_BOXES = 240


@lru_cache(maxsize=1)
def _session():
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    return ort.InferenceSession(str(MODEL), opts, providers=["CPUExecutionProvider"])


def _decode(output, scale, vertical, shape):
    # A single 120 x 11 anchor per 16 x 4 cell. Centre offsets are trained directly.
    rows, cols = np.where(output[0] >= 0)
    scores = output[0, rows, cols]
    height, width = shape
    for i in np.argsort(-scores)[:MAX_BOXES]:
        row, col = rows[i], cols[i]
        score, dx, dy, dw, dh, tilt = output[:, row, col].tolist()
        if not (-.8 < dw < .65 and -1 < dh < 1 and abs(tilt) < 1.65):
            continue
        x, y = (col + dx) * 16 / scale, (row + dy) * 4 / scale
        w, h = 120 * math.exp(dw) / scale, 11 * math.exp(dh) / scale
        if w < 80 or h < 6 or not 4 <= w / h <= 22:
            continue
        # Order the corners in reading order, independent of global orientation.
        a = math.radians(tilt * 10)
        u = np.float32([math.cos(a), math.sin(a)]) * (w / 2)
        v = np.float32([-math.sin(a), math.cos(a)]) * (h / 2)
        quad = np.float32([x, y]) + np.stack([-u-v, u-v, u+v, -u+v])
        if vertical:
            # The input was rotated counter-clockwise.
            quad = np.column_stack((width - quad[:, 1], quad[:, 0]))
        if (quad[:, 0].min() < -.1*w or quad[:, 0].max() > width + .1*w or
                quad[:, 1].min() < -.1*w or quad[:, 1].max() > height + .1*w):
            continue
        yield score, Spine(quad, 90 if vertical else 0)


def iou(a, b):
    area, _ = cv2.intersectConvexConvex(a, b)
    return area / max(1, cv2.contourArea(a) + cv2.contourArea(b) - area)


def _suppress(proposals, long_side):
    """Suppress competing scales without discarding adjacent tilted cases."""
    accepted = []
    bounds = np.empty((MAX_BOXES, 4), dtype=np.float32)
    for score, box in sorted(proposals, key=lambda p: -p[0]):
        x, y, w, h = cv2.boundingRect(box.corners)
        left, top, right, bottom = bounds[:len(accepted)].T
        nearby, = np.where((left < x+w) & (top < y+h) & (right > x) & (bottom > y))
        if any(iou(box.corners, accepted[j].corners) > .3 for j in nearby):
            continue
        bounds[len(accepted)] = x, y, x+w, y+h
        accepted.append(box)
        if len(accepted) >= MAX_BOXES:
            break
    return _stacks(sorted(accepted, key=lambda box: -box.length), long_side)


def _stacks(boxes, long_side):
    """Require a parallel neighbour at case spacing. Ignore text within longer cases."""
    if not boxes:
        return []
    centers = np.array([b.corners.mean(axis=0) for b in boxes])
    lengths = np.array([b.length for b in boxes])
    axes = np.array([b.corners[1] - b.corners[0] for b in boxes]) / lengths[:, None]
    keep = []
    for box, center, axis, length in zip(boxes, centers, axes, lengths):
        diff = centers - center
        across = np.abs(diff @ [-axis[1], axis[0]]) / length
        # Short parallel lines on a front cover often resemble a pair of cases.
        # Require a run of at least four when the spine spans under 1/5 of the frame.
        distance, required = (.48, 3) if length < .2 * long_side else (.25, 1)
        peers = ((lengths > .7 * length) & (lengths < 1.4 * length)
                 & (axes @ axis > .99) & (np.abs(diff @ axis) < .24 * length)
                 & (across > .045) & (across < distance))
        if peers.sum() >= required and not any(b.contains(center) for b in keep):
            keep.append(box)
    return keep


def merge(geometry, detected):
    """Prefer confirmed seam fits, then independent proposals in uncovered areas."""
    if not detected:
        return []
    confirmed, extra, used = [], [], set()
    for box in detected:
        overlaps = [(iou(box.corners, seam.corners), i) for i, seam in enumerate(geometry)
                    if seam.angle == box.angle]
        overlap, i = max(overlaps, default=(0, None))
        if overlap >= .42:
            if i not in used:
                used.add(i)
                confirmed.append(geometry[i])
        else:
            extra.append(box)
    for box in extra:
        center = box.corners.mean(axis=0)
        if not any(seam.contains(center) for seam in confirmed):
            confirmed.append(box)
    return confirmed


def detect(img):
    if os.getenv("OCR_YOLO", "1") == "0":
        return []
    try:
        session = _session()
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        proposals = []
        for side in (160, 240, 368, 560, 848, 1280):
            scale = side / max(gray.shape)
            if scale > 1.5:
                break
            small = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            for vertical in (False, True):
                plane = cv2.rotate(small, cv2.ROTATE_90_COUNTERCLOCKWISE) if vertical else small
                x = (plane.astype(np.float32) - 128) / 128
                output = session.run(None, {"gray": x[None, None]})[0][0]
                proposals.extend(_decode(output, scale, vertical, gray.shape))
        return _suppress(proposals, max(gray.shape))
    except Exception as exc:
        # Keep geometric segmentation available on a missing or incompatible local model.
        log.warning("YOLO unavailable (%s), using geometric detection", type(exc).__name__)
        return []
