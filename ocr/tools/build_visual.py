"""Build the offline visual index from independent scans. Run from ocr with PYTHONPATH=."""
import argparse
import csv
import zlib
from pathlib import Path

import cv2
import numpy as np

from app.visual import MAX_POINTS, WIDTH, layout, rootsift


def signature(gray, sift):
    h, w = gray.shape
    if h > w:
        gray = cv2.rotate(gray, cv2.ROTATE_90_COUNTERCLOCKWISE)
        h, w = w, h
    # Cardboard N64 / SNES boxes and European DS cases are much thicker than
    # DVD cases. Slim jewel cases can exceed 20:1.
    if not 3.5 <= w / h <= 25 or h < 20:
        return None
    height = round(h * WIDTH / w)
    strip = cv2.resize(gray, (WIDTH, height), interpolation=cv2.INTER_AREA)
    keys, descriptors = sift.detectAndCompute(strip, None)
    # Keep one orientation per location. A publisher mark alone must never validate a title.
    selected = {}
    for i in sorted(range(len(keys)), key=lambda i: -keys[i].response):
        x, y = keys[i].pt
        if 0.16 * WIDTH < x < 0.87 * WIDTH and 0.08 * height < y < 0.92 * height:
            selected.setdefault((round(x), round(y)), i)
        if len(selected) == MAX_POINTS:
            break
    if len(selected) < 6:
        return None
    ids = list(selected.values())
    return height, layout(strip), np.float32([keys[i].pt for i in ids]), rootsift(descriptors[ids])


def build(rows, folder, output):
    cv2.setNumThreads(1)
    sift = cv2.SIFT_create(contrastThreshold=0.03)
    names, regions, heights, edges, points, features = [], [], [], [], [], []
    seen = set()
    for row in rows:
        platform, title, filename, checksum = row[:4]
        region = row[4] if len(row) == 5 else ""
        if len(row) not in (4, 5) or not title.strip() or not platform.strip():
            raise ValueError(f"Bad reference row for {filename}")
        path = (folder / filename).resolve()
        if not path.is_relative_to(folder.resolve()):
            raise ValueError("Reference must be under the scan directory")
        data = path.read_bytes()
        crc = str(zlib.crc32(data))
        if checksum and crc != checksum:
            raise ValueError(f"Checksum mismatch for {filename}")
        identity = (platform, title, crc)
        if identity in seen:
            continue
        seen.add(identity)
        gray = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_GRAYSCALE)
        if gray is None:
            raise ValueError(f"Unreadable image {filename}")
        item = signature(gray, sift)
        if item is None:
            continue
        height, edge, xy, desc = item
        names.append((platform, title, filename, crc))
        regions.append(region)
        heights.append(height)
        edges.append(edge)
        points.append(xy)
        features.append(desc)
    if not names:
        raise ValueError("No usable scans")
    np.savez_compressed(output, names=np.array(names), regions=np.array(regions),
                        heights=np.uint8(heights), edges=np.stack(edges),
                        offsets=np.cumsum([0] + list(map(len, points))), xy=np.concatenate(points),
                        descriptors=np.concatenate(features))
    print(f"{len(names)} scans, {sum(map(len, points))} features")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="TSV: platform, title, relative path, CRC32 (or blank), optional region")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=Path("catalog/spines.npz"))
    args = parser.parse_args()
    with args.manifest.open(encoding="utf-8-sig", newline="") as src:
        build(csv.reader(src, delimiter="\t"), args.folder, args.output)
