"""Second pass over uncertain spines. Keep all geometry in the overview's coordinate system."""
import logging
import re
import time

import cv2
import numpy as np
from rapidfuzz import fuzz

from . import spines, textlogic, yolo

log = logging.getLogger("ocr.refine")
# Batch strips so RapidOCR's page detector never upscales an individual skinny crop to page size.
WIDTH, HEIGHT, GAP = 1056, 128, 20
BATCH_SIZE = 12
MAX_RETRIES = 60
# Leave room for the last batch and the response inside the app's 60 s OCR timeout.
RETRY_UNTIL = 42


def _center(box):
    return (box[0] + box[2]) / 2, (box[1] + box[3]) / 2


def _key(text):
    return textlogic._norm(text).replace(" ", "")


def _targets(bands, candidates, *, individual=False, limit=MAX_RETRIES):
    """Prefer missing titles, short fragments and uncertain episode numbers."""
    jobs = []
    keys = {_key(c["text"]) for c in candidates}
    repeated = len(candidates) >= 4 and len(keys) <= len(candidates) / 3
    seen = set()
    for band in bands:
        if not individual and band.length < 0.5 * bands[0].length:
            continue
        inside = [c for c in candidates if band.contains(_center(c["box"]))]
        old = inside[0] if inside else None
        if old and bool(old["angle"]) != bool(band.angle):
            continue
        # Skip empty gaps in stacks of identical copies. On mixed shelves two cases
        # with identical first readings can still have different episode numbers.
        if repeated and (not old or old["conf"] >= 0.95):
            continue
        priority = 0
        if old:
            key = _key(old["text"])
            if repeated and key in seen:
                continue
            seen.add(key)
            if old["conf"] >= 0.95 and re.search(r"\d$", key) and len(key) >= 8:
                continue
            if band.angle and old["angle"] == -90:
                band = spines.Spine(np.roll(band.corners, 2, axis=0), -90)
            if old["conf"] >= 0.9 or not re.search(r"\d", key):
                priority = old["conf"] * min(len(key), 18)
        jobs.append((priority, band, inside))
    # Keep neighbouring strips together after selecting the most useful ones.
    jobs = sorted(jobs, key=lambda job: job[0])[:limit]
    return sorted(jobs, key=lambda job: (-job[1].length, job[1].corners[0, 1]))


def _strip_index(points, count):
    """Reject publisher margins, blank padding and gutter crossings before recognition."""
    stride = HEIGHT + GAP
    cx, cy = points.mean(axis=0)
    index = int(cy // stride)
    if not 0 <= index < count or not 0.09 * WIDTH < cx < 0.91 * WIDTH:
        return None
    y = points[:, 1] - index * stride
    if y.min() < 0 or y.max() > stride:
        return None
    return index


def _batch(reader, source, scale, jobs):
    """One detection pass. Never group words across two different crops."""
    stride = HEIGHT + GAP
    sheet = np.full((max(6, len(jobs)) * stride, WIDTH, 3), 128, np.uint8)
    inverse = []
    for i, (_, band, _) in enumerate(jobs):
        y = i * stride + GAP // 2
        strip = sheet[y:y + HEIGHT]
        inverse.append(band.rectify(source, scale, strip))
        strip[:, :15] = strip[:, -15:] = 128
    groups = [[] for _ in jobs]
    for line in reader.read(sheet, strips=True, accept_box=lambda box: _strip_index(box, len(jobs)) is not None):
        points = np.float32(line["box"])
        index = _strip_index(points, len(jobs))
        if index is None or line["angle"] != 0:
            continue
        points[:, 1] -= index * stride + GAP // 2
        points[:, 1] = points[:, 1].clip(0, HEIGHT)
        groups[index].append(dict(line, box=points.tolist()))
    for (_, band, inside), lines, transform in zip(jobs, groups, inverse):
        guesses = textlogic.candidates(lines, isolated=True)
        if guesses:
            yield band, inside, guesses[0], lines, transform


def _better(new, old):
    """Accept new evidence without dropping a known episode or replacing a good title with a logo."""
    if new["conf"] < 0.80:
        return False
    a = _key(new["text"])
    if old is None:
        return new["conf"] >= 0.88 and new["box"][2] - new["box"][0] >= 0.16 * WIDTH
    b = _key(old["text"])
    if a == b:
        return new["text"].count(" ") > old["text"].count(" ") and new["conf"] >= old["conf"] - 0.04
    if len(a) < len(b) or fuzz.partial_ratio(a, b) < 75:
        return False
    roman_episode = re.search(r"\b([ivx]{1,5})$", old["text"], re.I)
    if roman_episode and not re.search(r"\b" + roman_episode[1] + r"\b", new["text"], re.I):
        return False
    if len(a) > 2 * len(b) and len(b) >= 8 and new["conf"] < old["conf"] - 0.05:
        return False
    numbers = re.findall(r"\d+", b)
    if numbers and re.findall(r"\d+", a) != numbers:
        # A cropped season can end one digit early (FIFA1 -> FIFA11).
        season = a.startswith(b) and len(a) == len(b) + 1 and textlogic.NUMBERED_TITLE.fullmatch(new["text"])
        # A pair of narrow Roman I strokes can be misread as one Arabic 1.
        roman = any(re.sub(r"([xv]i+)1", r"\1" + replacement, b) == a for replacement in ("i", "ii"))
        if not season and not roman:
            return False
    if len(a) > len(b) and new["conf"] >= old["conf"] - 0.12:
        return True
    return new["conf"] > old["conf"] + 0.03


def _project(box, transform, size):
    points = cv2.perspectiveTransform(np.float32([box]), transform)[0]
    return np.clip(points, 0, size).tolist()


def refine(reader, source, img, lines, candidates, deadline, *, cases=None):
    """Retry a bounded number of cases. The overview remains usable on timeout or weak geometry."""
    if time.monotonic() >= deadline or min(img.shape[:2]) < 96:
        return candidates
    try:
        bands = spines.detect(img)
    except cv2.error:
        log.warning("Seam detection failed")
        bands = []
    jobs = _targets(bands, candidates) if len(bands) >= 2 else []
    size = img.shape[1], img.shape[0]
    scale = np.float32(source.size) / np.float32(size)
    result = list(candidates)
    boxes = []
    _retry(reader, source, scale, size, lines, result, jobs, deadline)
    if time.monotonic() < deadline:
        detected = yolo.detect(img)
        if detected:
            # A row of smaller cases may be much shorter than the longest shelf edge.
            # The network independently establishes scale for each stack.
            boxes = yolo.merge(bands, detected)
            extra = [b for b in boxes if not any(yolo.iou(b.corners, old.corners) > .85
                                                 for _, old, _ in jobs)]
            _retry(reader, source, scale, size, lines, result,
                   _targets(extra, result, individual=True, limit=2*MAX_RETRIES - len(jobs)), deadline)
    if cases is not None:
        # Reuse the detected geometry without repeating either detector.
        cases.extend(boxes)
        used = {id(b) for b in boxes}
        cases.extend(b for _, b, _ in jobs if id(b) not in used)
    return result


def _retry(reader, source, scale, size, lines, result, jobs, deadline):
    for start in range(0, len(jobs), BATCH_SIZE):
        if time.monotonic() >= deadline:
            break
        batch = jobs[start:start + BATCH_SIZE]
        try:
            readings = list(_batch(reader, source, scale, batch))
        except Exception as exc:
            # ONNX Runtime has several exception classes. Never log text from a crop.
            log.warning("Spine batch failed (%s), keeping previous readings", type(exc).__name__)
            break
        for band, inside, new, raw, transform in readings:
            old = inside[0] if inside else None
            if old and new["conf"] >= 0.85 and _key(old["text"]) == _key(new["text"]):
                old["corroborated"] = new["corroborated"] = True
            if not _better(new, old):
                continue
            x, y, r, b = new["box"]
            quad = _project([[x, y], [r, y], [r, b], [x, b]], transform, size)
            new["box"] = list(textlogic._bbox(quad))
            if any(round(start_px) >= round(end_px) for start_px, end_px in zip(new["box"][:2], new["box"][2:])):
                continue
            new["angle"] = band.angle
            span = float(np.linalg.norm(np.subtract(quad[0], quad[3])))
            new["h"] = span * new["h"] / max(1, b - y)
            if old:
                new["platformHint"] = old["platformHint"] or new["platformHint"]
                new["h"] = max(old["h"], new["h"])
                for c in inside:
                    if c in result and (c is old or _key(c["text"]) in _key(new["text"])):
                        result.remove(c)
            result.append(new)
            lines.extend(dict(l, box=_project(l["box"], transform, size), angle=band.angle) for l in raw)
