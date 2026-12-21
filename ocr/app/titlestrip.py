"""Read the title area of uncertain physical cases, after OCR and visual matching."""
import logging
import os
import re
import time

import cv2
import numpy as np
from rapidfuzz import fuzz

from . import catalog, refine, textlogic, yolo

log = logging.getLogger("ocr.titlestrip")
WIDTH, HEIGHT, GAP = 960, 96, 24
MAX_CASES = 36
BATCH = 12
# Codes on the ends of cases, not words occurring in the middle of a title.
SERIAL = re.compile(r"(?:[a-z]{3,5}[- ]?)?\d{5,}|(?:pegi|usk)\s*\d+", re.I)
BANNER = re.compile(r"^(?:(?:play\s*)?station[. -]*[1-5]|x[ -]?box\s*(?:360|one))\b[\s:.-]*", re.I)
AGE = re.compile(r"(.+) (3|7|12|15|16|18)$")
EDITION = re.compile(r"(?:complete|special|gold|limited|deluxe|ultimate|gameoftheyear)edition")


def _remove_labels(candidates, lines, titles):
    """Keep the original lines. Only discard a label with independent evidence."""
    marks, ratings = [], []
    for line in lines:
        if line["angle"] != 0:
            continue
        token = line["text"].strip()
        if token.lower().rstrip(".") == "playstation":
            marks.append(textlogic._bbox(line["box"]))
        elif token.isdigit() and len(token) <= 2:
            ratings.append((token, refine._center(textlogic._bbox(line["box"]))))

    for candidate in candidates:
        x, y = refine._center(candidate["box"])
        text = candidate["text"]
        if candidate.get("visualMatch"):
            # The same art may be printed on a special edition. Keep a complete
            # catalogue title when the only extra information is an edition.
            raw = candidate.get("originalText", "")
            base, full = catalog._key(raw), catalog._key(text)
            if (base and full.startswith(base) and EDITION.fullmatch(full[len(base):])
                    and titles.has_title(candidate["platformHint"], raw)):
                candidate = dict(candidate, text=raw)
                del candidate["visualMatch"], candidate["originalText"]
        elif text.casefold() == "network" and any(
                l <= x <= r and t < y <= b + 1.5 * (b - t) for l, t, r, b in marks):
            continue
        elif candidate["angle"] and marks and (match := AGE.fullmatch(text)):
            # On vertical spines the rating can be merged into the title like
            # a detached episode number. Require a separate horizontal number
            # near the platform mark, and protect real numbered titles.
            name, number = match.groups()
            left, top, right, bottom = candidate["box"]
            badge = any(n == number and left <= u <= right and top <= v <= bottom
                        and any(l <= u <= r and abs(t - v) < 2 * (r - l) for l, t, r, b in marks)
                        for n, (u, v) in ratings)
            platform = candidate["platformHint"]
            if badge and titles.has_title(platform, name) and not titles.has_title(platform, text):
                candidate = dict(candidate, text=name, originalText=candidate.get("originalText", text))
        yield candidate


def _jobs(cases, candidates, titles):
    """Select one reading per physical case. Never reopen a visual or complete title."""
    chosen = []
    for case in sorted(cases, key=lambda b: -b.length):
        inside = [c for c in candidates if case.contains(refine._center(c["box"]))]
        if any(c.get("visualMatch") for c in inside):
            continue
        if inside and bool(inside[0]["angle"]) != bool(case.angle):
            continue
        platform = next((c["platformHint"] for c in inside if c["platformHint"]), None)
        if inside and titles.has_title(platform, inside[0]["text"]):
            continue
        if any(yolo.iou(case.corners, other.corners) > .4 for other, _, _ in chosen):
            continue
        chosen.append((case, inside, platform))
        if len(chosen) == MAX_CASES:
            break
    return chosen


def _barcode(gray):
    """A barcode has many transitions at the same columns across most scan lines."""
    column = gray.mean(axis=0)
    return np.count_nonzero(np.abs(np.diff(column)) > 32) >= 18


def _prepare(strip, transform, metadata):
    # Local illumination correction on the luminance channel. Limit the gain on
    # low-texture areas so white reflections don't amplify JPEG or sensor noise.
    gray = cv2.cvtColor(strip, cv2.COLOR_BGR2GRAY)
    background = cv2.GaussianBlur(gray, (0, 0), 22)
    flat = cv2.addWeighted(gray, 1.25, background, -.55, 38)
    enhanced = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(12, 2)).apply(flat)
    left, right = 32, WIDTH - 32
    # Project platform labels and serials onto this crop before masking. Never
    # cut through the central title or remove words like "Wii" from "Wii Fit".
    inverse = np.linalg.inv(transform)
    for line in metadata:
        pts = cv2.perspectiveTransform(np.float32([line["box"]]), inverse)[0]
        x, y = pts.mean(axis=0)
        if not 0 < y < HEIGHT or not 0 < x < WIDTH:
            continue
        if pts[:, 0].max() < WIDTH * .36:
            left = max(left, int(pts[:, 0].max()) + 4)
        if pts[:, 0].min() > WIDTH * .64:
            right = min(right, int(pts[:, 0].min()) - 4)
    if _barcode(gray[18:-18, :160]):
        left = max(left, 160)
    if _barcode(gray[18:-18, -160:]):
        right = min(right, WIDTH - 160)
    enhanced[:, :left] = enhanced[:, right:] = 128
    enhanced[:4] = enhanced[-4:] = 128
    return enhanced


def _batch(reader, source, scale, jobs, lines):
    stride = HEIGHT + GAP
    sheet = np.full((max(5, len(jobs)) * stride, WIDTH, 3), 128, np.uint8)
    transforms, groups = [], [[] for _ in jobs]
    strip = np.empty((HEIGHT, WIDTH, 3), np.uint8)
    for i, (case, _, _) in enumerate(jobs):
        transform = case.rectify(source, scale, strip)
        transforms.append(transform)
        y = i * stride + GAP // 2
        sheet[y:y+HEIGHT] = _prepare(strip, transform, lines)[:, :, None]

    def accept(box):
        x, y = box.mean(axis=0)
        index = int(y // stride)
        return (0 <= index < len(jobs) and .07 * WIDTH < x < .93 * WIDTH
                and box[:, 1].min() >= index * stride and box[:, 1].max() <= (index + 1) * stride)

    for line in reader.read(sheet, strips=True, both_directions=True, accept_box=accept):
        pts = np.float32(line["box"])
        if not accept(pts) or line["conf"] < .65:
            continue
        index = int(pts[:, 1].mean() // stride)
        pts[:, 1] = (pts[:, 1] - index * stride - GAP // 2).clip(0, HEIGHT)
        groups[index].append(dict(line, box=pts.tolist()))
    return zip(jobs, groups, transforms)


def _phrases(lines):
    """Keep reading directions separate and combine only words from this crop."""
    for angle in (0, 180):
        parts = []
        for line in lines:
            if line["angle"] != angle:
                continue
            text = BANNER.sub("", textlogic.clean(line["text"]))
            if not text or SERIAL.fullmatch(text):
                continue
            if textlogic.usable(dict(line, text=text)) or textlogic.FRAGMENT.fullmatch(text) or text.lower() == "edition":
                parts.append(dict(line, text=text))
        parts.sort(key=lambda l: textlogic._bbox(l["box"])[0], reverse=bool(angle))
        # Try contiguous subsets so publisher marks don't spoil a complete title.
        for start in range(min(6, len(parts))):
            for end in range(start + 1, min(len(parts), start + 4) + 1):
                group = parts[start:end]
                yield (" ".join(p["text"] for p in group),
                       sum(p["conf"] for p in group) / len(group), group)


def _numeric(text):
    """Only convert O inside tokens made of digits and O, with an observed digit."""
    return re.sub(r"\b(?=[O0-9]*\d)[O0-9]{2,5}\b", lambda m: m[0].replace("O", "0"), text)


def _select(titles, platform, inside, lines):
    """Require catalogue support and agreement with existing evidence on the case."""
    old = inside[0] if inside else None
    prior = catalog._key(old["text"]) if old else ""
    variants = list(_phrases(lines))
    if len(inside) > 1:
        # The overview can split a long subtitle, and ranking is not reading order.
        axis = int(bool(old["angle"]))
        ordered = sorted((c for c in inside[:4] if c["angle"] == old["angle"]),
                         key=lambda c: c["box"][axis], reverse=old["angle"] == -90)
        for i, a in enumerate(ordered):
            for b in ordered[i+1:]:
                variants.append((a["text"] + " " + b["text"], min(a["conf"], b["conf"]), []))
    picks = {}
    for raw, conf, evidence in variants:
        cleaned = _numeric(raw)
        key = catalog._key(cleaned)
        if len(key) < 4 or conf < .78:
            continue
        agrees = bool(old and evidence and key == prior and conf >= .88 and old["conf"] >= .88)
        title = titles.strip_title(cleaned, conf, platform, corroborated=agrees)
        if not title:
            continue
        full = catalog._key(title)
        if old:
            if full == prior:
                continue
            if fuzz.partial_ratio(prior, full) < 75:
                continue
            if len(full) < len(prior) and full not in prior and fuzz.ratio(full, prior) < 90:
                continue
            # A final stroke fused to the preceding word can be an episode.
            # Avoid silently selecting the base game when a series is ambiguous.
            if re.search(r"[ivx]$", prior) and not full.endswith(prior[-1]):
                continue
            # A subtitle can be an unrelated game in the global catalogue.
            # Protect both sides of the reading, apart from a known banner.
            printed = BANNER.sub("", old["text"])
            name = catalog._key(printed)
            if full in name and len(name) - len(full) > 2:
                continue
            before, after = catalog._episodes(_numeric(printed)), catalog._episodes(title)
            if any(a and a != b for a, b in zip(before, after)):
                continue
        elif conf < .91 or len(full) < 6 or full != key:
            continue
        elif len(catalog._words(title)) < 2 and (len(full) < 9 or conf < .97):
            continue
        score = conf + .15 * (full == key) + .01 * min(25, len(full))
        if full not in picks or score > picks[full][0]:
            picks[full] = (score, title, raw, conf, evidence)
    best = sorted(picks.values(), key=lambda p: -p[0])
    if not best or (len(best) > 1 and best[0][0] - best[1][0] < .05):
        return None
    return best[0][1:]


def review(reader, source, size, lines, cases, candidates, titles, deadline):
    if not cases or os.getenv("OCR_TITLE_STRIPS", "1") == "0" or time.monotonic() >= deadline:
        return candidates
    result = list(_remove_labels(candidates, lines, titles))
    scale = np.float32(source.size) / np.float32(size)
    jobs = _jobs(cases, result, titles)
    metadata = [l for l in lines if SERIAL.fullmatch(l["text"].strip()) or
                BANNER.fullmatch(l["text"].strip()) or
                (textlogic.platform_of(l["text"]) and not textlogic.usable(l))]
    for start in range(0, len(jobs), BATCH):
        if time.monotonic() >= deadline:
            break
        try:
            batch = _batch(reader, source, scale, jobs[start:start+BATCH], metadata)
            for (case, inside, platform), group, transform in batch:
                if time.monotonic() >= deadline:
                    return result
                if inside and inside[0] not in result:
                    continue
                pick = _select(titles, platform, inside, group)
                if not pick:
                    continue
                title, raw, conf, evidence = pick
                if evidence:
                    points = [p for l in evidence for p in l["box"]]
                    box = list(textlogic._bbox(refine._project(points, transform, size)))
                else:
                    box = inside[0]["box"]
                if min(box[2] - box[0], box[3] - box[1]) < 1:
                    continue
                new = dict(text=title, box=box, conf=conf, platformHint=platform, angle=case.angle)
                if inside:
                    old = inside[0]
                    new["originalText"] = old.get("originalText", old["text"])
                    result[result.index(old)] = new
                elif len(result) < textlogic.MAX_CANDIDATES:
                    if raw != title:
                        new["originalText"] = raw
                    result.append(new)
        except Exception as exc:
            log.warning("Title retry failed (%s), keeping previous readings", type(exc).__name__)
            break
    return result
