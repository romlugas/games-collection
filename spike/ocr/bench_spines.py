"""Offline spine benchmark for the production OCR pipeline on independent public photos."""
import argparse
import hashlib
import json
import re
import time
from pathlib import Path

import cv2
import numpy as np
from rapidfuzz import fuzz

from app import engine, pipeline


# Centres of the annotated cases in manifest order, after the production resize.
# Restrict matches to their own case: e.g. one NHL box cannot validate four editions.
PS3_ROWS = [
    (0, 620, [58, 106, 153, 202, 250, 298, 347, 397, 448, 496, 547, 598, 648, 697,
              746, 798, 849, 899, 948, 998, 1048, 1093, 1138, 1185, 1232, 1280, 1328, 1381]),
    (620, 1212, [55, 100, 152, 299, 446, 598, 649, 701, 750, 803, 853, 957, 1058, 1108, 1159, 1209, 1259, 1362]),
    (1212, 1805, [58, 114, 169, 245, 303, 346, 393, 444, 493, 545, 596, 646, 750,
                  803, 855, 905, 957, 1006, 1055, 1106, 1159, 1212, 1264, 1312, 1360, 1407]),
]
REGIONS = {
    "ps3-shelf": [(left, y - 24, right, y + 24) for left, right, rows in PS3_ROWS for y in rows],
    "x360-spines": [(0, y - 60, 2048, y + 60) for y in (298, 429, 557, 687, 810, 933, 1050, 1180)],
    "nhl-mixed": [(x - 44, 650, x + 44, 890) for x in (791, 1045, 965, 882)],
}


def compact(s):
    return re.sub("[^a-z0-9]", "", s.lower().replace("&", "and"))


def scores(photo, candidates, *, first_only=False):
    cases = [g for g in photo["games"] if g["kind"] == "spine"]
    games = [g["title"] for g in cases]
    # The other three photos each have one labelled title with repeated copies.
    regions = REGIONS.get(photo["id"], [(0, 0, 2048, 2048)])
    if any("quad" in g for g in cases):
        regions = [np.float32(g["quad"]).reshape(4, 2) for g in cases]
    elif any("region" in g for g in cases):
        regions = [g["region"] for g in cases]
    result = []
    for title, region in zip(games, regions, strict=True):
        target = compact(title)
        best = 0
        for c in candidates:
            x0, y0, x1, y1 = c["box"]
            x, y = (x0 + x1) / 2, (y0 + y1) / 2
            if isinstance(region, np.ndarray):
                inside = cv2.pointPolygonTest(region, (x, y), False) >= 0
            else:
                left, top, right, bottom = region
                inside = left <= x < right and top <= y <= bottom
            if not inside:
                continue
            if re.findall(r"\d+", title) == re.findall(r"\d+", c["text"]):
                best = max(best, fuzz.ratio(target, compact(c["text"])))
            if first_only:
                break
        result.append(best)
    return result


def main(folder, details=False, baseline=None, manifest_path=Path(__file__).with_name("manifest.json"),
         controls=False):
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    reference = {}
    if baseline:
        for line in baseline.read_text(encoding="utf-8-sig").splitlines():
            record = json.loads(line)
            if "photo" in record:
                reference[record["photo"]] = record
    cv2.setNumThreads(1)
    reader = engine.Reader(1)
    for photo in manifest["photos"]:
        if not any(g["kind"] == "spine" for g in photo["games"]) and not (controls and not photo["games"]):
            continue
        data = (folder / photo["file"]).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if photo.get("sha256", digest) != digest:
            raise ValueError(f"Different photo bytes for {photo['id']}")
        start = time.monotonic()
        result = pipeline.analyze(reader, data)
        seconds = time.monotonic() - start
        candidates = result["candidates"]
        if not photo["games"]:
            print(json.dumps(dict(control=photo["id"], sha256=digest, candidates=len(candidates),
                                  seconds=round(seconds, 3))))
            continue
        values = scores(photo, candidates)
        visual = [c for c in candidates if c.get("visualMatch")]
        originals = [dict(c, text=c.get("originalText", c["text"])) for c in candidates
                     if not c.get("visualMatch") or "originalText" in c]
        before = scores(photo, originals)
        first60 = scores(photo, candidates[:60])
        row = dict(photo=photo["id"], labels=len(values), candidates=len(candidates),
                   visualSuggestions=len(visual), visualOnly=len(candidates) - len(originals),
                   matches=sum(v >= 80 for v in values), exact=values.count(100),
                   matchesBeforeCatalog=sum(v >= 80 for v in before), exactBeforeCatalog=before.count(100),
                   matchesAt60=sum(v >= 80 for v in first60), exactAt60=first60.count(100),
                   seconds=round(seconds, 3))
        if details or baseline:
            labels = [g["title"] for g in photo["games"] if g["kind"] == "spine"]
            row.update(sha256=digest, caseScores=values)
            first = scores(photo, candidates, first_only=True)
            row.update(firstMatches=sum(v >= 80 for v in first), firstExact=first.count(100))
            row["matchedTitles"] = [t for t, v in zip(labels, values, strict=True) if v >= 80]
            row["exactTitles"] = [t for t, v in zip(labels, values, strict=True) if v == 100]
            row["gainsOverRaw"] = [t for t, a, b in zip(labels, before, values, strict=True) if a < 80 <= b]
            row["lossesFromRaw"] = [t for t, a, b in zip(labels, before, values, strict=True) if b < 80 <= a]
            row["visualTitles"] = [c["text"] for c in visual]
        if baseline:
            previous = reference[photo["id"]]
            if previous["labels"] != len(values) or "matchedTitles" not in previous:
                raise ValueError("Use a --details baseline from the same manifest")
            if previous.get("sha256", digest) != digest:
                raise ValueError(f"Baseline photo differs for {photo['id']}")
            for key, prefix in [("matchedTitles", "match"), ("exactTitles", "exact")]:
                if "caseScores" in previous:
                    # Preserve each physical copy, including repeated titles on different rows.
                    threshold = 80 if prefix == "match" else 100
                    pairs = list(zip(labels, previous["caseScores"], values, strict=True))
                    row[prefix + "Gains"] = [t for t, a, b in pairs if a < threshold <= b]
                    row[prefix + "Losses"] = [t for t, a, b in pairs if b < threshold <= a]
                else:
                    row[prefix + "Gains"] = [t for t in row[key] if t not in previous[key]]
                    row[prefix + "Losses"] = [t for t in previous[key] if t not in row[key]]
        print(json.dumps(row))
    peak = Path("/sys/fs/cgroup/memory.peak")
    if peak.exists():
        print(json.dumps(dict(peakMiB=round(int(peak.read_text()) / 2**20))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--details", action="store_true", help="Include matched labels from the manifest")
    parser.add_argument("--controls", action="store_true", help="Also run empty control photos without scoring titles")
    parser.add_argument("--baseline", type=Path, help="Compare against a previous --details JSONL run")
    parser.add_argument("--manifest", type=Path, default=Path(__file__).with_name("manifest.json"))
    args = parser.parse_args()
    main(args.folder, args.details, args.baseline, args.manifest, args.controls)
