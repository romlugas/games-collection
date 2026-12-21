"""Benchmark oriented physical spine boxes independently from OCR and title matching."""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

from app import engine, spines, yolo


def evaluate(boxes, photo):
    """Match boxes one to one by decreasing polygon IoU, ignoring unlabelled shelves."""
    refs = [np.float32(g["quad"]).reshape(4, 2) for g in photo["games"]]
    kept = []
    for box in boxes:
        x, y = box.corners.mean(axis=0)
        if any(l <= x < r and t <= y < b for l, t, r, b in photo["scope"]):
            kept.append(box.corners)
    pairs = [(yolo.iou(box, ref), i, j) for i, box in enumerate(kept) for j, ref in enumerate(refs)]
    used, found = set(), set()
    for overlap, i, j in sorted(pairs, reverse=True):
        if overlap >= .5 and i not in used and j not in found:
            used.add(i)
            found.add(j)
    return dict(tp=len(found), fp=len(kept)-len(found), fn=len(refs)-len(found),
                indices=sorted(found))


def compare(photo, img):
    geometry = spines.detect(img)
    detected = yolo.detect(img)
    aligned = yolo.merge(geometry, detected)
    # Both proposal streams feed the reader. A seam reused by YOLO is the same
    # physical proposal. Keep distinct overlapping predictions as potential FPs.
    seen = {id(s) for s in geometry}
    union = geometry + [s for s in aligned if id(s) not in seen]
    return dict(p5=evaluate(geometry, photo), yolo=evaluate(detected, photo),
                aligned=evaluate(aligned, photo), p6=evaluate(union, photo))


def main(folder, manifests):
    cv2.setNumThreads(1)
    yolo._session()
    photos = [p for m in manifests for p in json.loads(m.read_text(encoding="utf-8"))["photos"]]
    for photo in photos:
        data = (folder / photo["file"]).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if photo["sha256"] != digest:
            raise ValueError(f"Different photo bytes for {photo['id']}")
        img = engine.decode(data)[0]
        print(json.dumps(dict(photo=photo["id"], sha256=digest, labels=len(photo["games"]),
                              **compare(photo, img))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--manifest", type=Path, nargs="+", default=[
        Path(__file__).with_name("manifest-sparse.json"), Path(__file__).with_name("manifest-yolo.json")])
    args = parser.parse_args()
    main(args.folder, args.manifest)
