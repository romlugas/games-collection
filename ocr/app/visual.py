"""Local spine recognition from logo and artwork features. All geometry is in overview pixels."""
import logging
import os
import re
import time
import zipfile
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from rapidfuzz import fuzz

from . import catalog, textlogic

log = logging.getLogger("ocr.visual")
SNAPSHOT = Path(__file__).resolve().parents[1] / "catalog" / "spines.npz"
WIDTH = 528
MAX_POINTS = 56


def rootsift(descriptors):
    # Square-rooted L1 histograms, quantised for storage.
    return np.rint(255 * np.sqrt(descriptors / np.maximum(1, descriptors.sum(axis=1, keepdims=True)))).astype(np.uint8)


def layout(gray):
    """Signed edges over the central artwork. Ignore platform bars, serials and plastic borders."""
    thumb = cv2.resize(gray, (132, 12), interpolation=cv2.INTER_AREA)
    dx, dy = cv2.spatialGradient(thumb)
    edges = np.stack((dx, dy), axis=-1)[1:-1, 21:115].astype(np.float32)
    edges /= np.maximum(100, np.linalg.norm(edges, axis=2, keepdims=True))
    return np.rint(100 * edges).astype(np.int8).ravel()


@lru_cache(maxsize=8)
def local(path=SNAPSHOT):
    with np.load(path, allow_pickle=False) as data:
        # Source filenames, checksums and region tags are only needed for rebuilding.
        return dict(names=data["names"][:, :2].copy(),
                    **{k: data[k] for k in ("heights", "edges", "offsets", "xy", "descriptors")})


def _shortlist(index, db, begin, end):
    """Screen a batch with points from across the contrast range before verification."""
    starts = db["offsets"][begin:end]
    sizes = db["offsets"][begin + 1:end + 1] - starts
    # The strongest points can all come from the console banner or a border.
    # Spread the sample across the ordered features, retaining short rows in full.
    columns = np.arange(16)
    take = np.minimum(sizes, len(columns))
    positions = columns * (sizes[:, None] - 1) // (take[:, None] - 1)
    sample = (starts[:, None] + positions)[columns < take[:, None]]
    _, dist = index.knnSearch(db["descriptors"][sample].astype(np.float32), 1, params=dict(checks=12))
    # Strict absolute distance here. A ratio with an approximate second
    # neighbour alone admits most of the catalogue on densely printed shelves.
    plausible = dist[:, 0] < (0.25 * 255)**2
    counts = np.add.reduceat(plausible, np.searchsorted(sample, starts))
    return begin + np.flatnonzero(counts >= 2)


@dataclass
class Hit:
    title: str
    platform: str
    transform: np.ndarray
    height: int
    count: int
    span: float
    similarity: float
    detail: float
    support: float

    @property
    def score(self):
        agreement = 0.45 * self.similarity + 0.55 * self.detail
        return agreement * min(1, self.count / 14, self.span / 105, self.support / 0.6) ** 0.5

    def project(self, x, y):
        return self.transform @ [x * WIDTH, y * self.height, 1]

    def contains(self, point):
        x, y = cv2.invertAffineTransform(self.transform) @ [*point, 1]
        return 0.09 * WIDTH < x < 0.91 * WIDTH and -0.05 * self.height < y < 1.05 * self.height


def _cosine(a, b):
    return float(a @ b / max(1, np.linalg.norm(a) * np.linalg.norm(b)))


def _verify(gray, db, idx, src, dst):
    matrix, mask = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=4, maxIters=100)
    if matrix is None:
        return None
    good = mask.ravel().astype(bool)
    count = len(np.unique(dst[good].round(), axis=0))
    span = float(np.ptp(src[good, 0]))
    scale = np.linalg.norm(matrix[0, :2])
    if count < 5 or span < 40 or not 0.32 <= scale <= 5:
        return None
    height = int(db["heights"][idx])
    aligned = cv2.warpAffine(gray, matrix, (WIDTH, height), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR)
    a = layout(aligned).astype(np.float32)
    b = db["edges"][idx].astype(np.float32)
    # Compare both the broad layout and the actual region supported by the keypoints.
    # This leaves room for glare elsewhere, without trusting a small shared series logo.
    x0, x1 = src[good, 0].min(), src[good, 0].max()
    region = slice(max(0, int(x0 / 4) - 24), min(94, int(x1 / 4) - 16))
    detail = _cosine(*(m.reshape(10, 94, 2)[:, region].ravel() for m in (a, b)))
    platform, title = db["names"][idx, :2]
    return Hit(str(title), str(platform), matrix, height, count, span, _cosine(a, b), detail, count / len(src))


def _matches(gray, photo, index, db, deadline, *, screen):
    offsets = db["offsets"]
    for start in range(0, len(offsets) - 1, 256):
        if time.monotonic() >= deadline:
            raise TimeoutError
        end = min(start + 256, len(offsets) - 1)
        refs = _shortlist(index, db, start, end) if screen else np.arange(start, end)
        if not len(refs):
            continue
        rows = np.concatenate([np.arange(offsets[i], offsets[i + 1]) for i in refs])
        indices, distances = index.knnSearch(db["descriptors"][rows].astype(np.float32), 2, params=dict(checks=32))
        # FLANN returns squared Euclidean distances.
        ok = (distances[:, 0] < 0.86**2 * distances[:, 1]) & (distances[:, 0] < (0.54 * 255)**2)
        selected = rows[ok]
        targets = indices[ok, 0]
        positions = np.searchsorted(selected, offsets[np.append(refs, end)])
        for number in np.flatnonzero(np.diff(positions) >= 5):
            sl = slice(positions[number], positions[number + 1])
            hit = _verify(gray, db, refs[number], db["xy"][selected[sl]], photo[targets[sl]])
            if hit is not None:
                yield hit


def find(img, db, deadline, additional=()):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    cv2.setRNGSeed(42)
    keys, descriptors = cv2.SIFT_create(24000, contrastThreshold=0.018).detectAndCompute(gray, None)
    if len(keys) < 6:
        return []
    photo = np.float32([key.pt for key in keys])
    # Index the photo so several editions of the same game don't defeat the ratio test.
    index = cv2.flann_Index(rootsift(descriptors).astype(np.float32), dict(algorithm=1, trees=4))
    # Keep the original catalogue's search exhaustive. Compare all extensions
    # against the same photo index and resolve competing releases together.
    hits = list(_matches(gray, photo, index, db, deadline, screen=False))
    for extra in additional:
        hits.extend(_matches(gray, photo, index, extra, deadline, screen=True))
    return hits


def _inside(hit, candidates):
    return [i for i, c in enumerate(candidates)
            if hit.contains(np.reshape(c["box"], (2, 2)).mean(axis=0))]


def _winners(hits, candidates):
    """Compete only within one physical case, including alternate scans and console releases."""
    remaining = sorted(hits, key=lambda h: -h.score)
    while remaining:
        best = remaining.pop(0)
        if best.score < 0.4:
            break
        rivals, outside = [], []
        for h in remaining:
            (rivals if best.contains(h.project(0.5, 0.5)) else outside).append(h)
        remaining = outside
        # Multiple scans of one release count as a single competing title.
        close = []
        seen = {catalog._key(best.title)}
        for h in rivals:
            key = catalog._key(h.title)
            if h.score > best.score - 0.08 and key not in seen:
                close.append(h)
                seen.add(key)
        if close:
            # A large text margin can resolve a full title versus an acronym
            # on another edition. Equal spellings of two episodes stay ambiguous.
            inside = _inside(best, candidates)
            if inside:
                key = catalog._key(candidates[inside[0]]["text"])
                ranking = sorted([best, *close], key=lambda h: -fuzz.ratio(key, catalog._key(h.title)))
                first = fuzz.ratio(key, catalog._key(ranking[0].title))
                second = fuzz.ratio(key, catalog._key(ranking[1].title))
                if first >= 90 and first - second >= 12:
                    yield ranking[0]
                    continue
            # When both the base game and its special edition match, claim only
            # the common title. Never pick an episode from two similar logos.
            base = min([best, *close], key=lambda h: len(h.title))
            if not all(re.fullmatch(re.escape(base.title) + r"(?:[: -]+(?:complete|game of the year|special) edition)?",
                                    h.title, re.I) for h in [best, *close]):
                continue
            best = base
        yield best


def _compatible(c, hit, titles, fragments):
    short, full = catalog._key(c["text"]), catalog._key(hit.title)
    if len(short) < 4 or short == full:
        return False
    platform = c["platformHint"]
    if platform and titles.has_title(platform, c["text"]):
        # A shared logo must not change a complete, known game into its sequel.
        return False
    ratio = fuzz.ratio(short, full)
    partial = fuzz.partial_ratio(short, full)
    logo_word = (len(full) >= 6 and full in catalog._words(c["text"])
                 and c["conf"] < 0.9 and hit.score >= 0.75)
    if len(short) > len(full) and not logo_word:
        # Allow one or two spurious glyphs instead of the printed digit.
        # Never shorten a complete title or remove a readable subtitle.
        if (len(short) - len(full) > 2 or not full[-1:].isdigit() or short.startswith(full)
                or hit.score < 0.8 or ratio < 80 or titles.has_title(c["platformHint"], c["text"])):
            return False
    # Protect explicit episode numbers and dates, including those from the catalogue.
    numbers = catalog._episodes(hit.title)
    for text in (c["text"], c.get("originalText", "")):
        for observed, proposed in zip(catalog._episodes(text), numbers):
            if observed and observed != proposed:
                return False
    # Two distinct lines on a single case can supply the title and subtitle.
    supported = (hit.score >= 0.5 and hit.count >= 12 and hit.span >= WIDTH * 0.35
                 and any(fuzz.ratio(short + catalog._key(other["text"]), full) >= 90
                         for other in fragments))
    if not supported and (hit.score < 0.60 or (partial < 70 and not (hit.score >= 0.8 and ratio >= 70))):
        return False
    if platform and platform != hit.platform:
        # Some ports have identical artwork. Require independent confirmation
        # of this title on the observed console and keep the original platform.
        minimum = 0.65 if full.startswith(short) and ratio >= 90 else 0.70
        if hit.score < minimum or partial < 80 or not titles.has_title(platform, hit.title):
            return False
    return True


def merge(candidates, hits, size, titles):
    result = list(candidates)
    platforms = {c["platformHint"] for c in candidates if c["platformHint"]}
    for hit in _winners(hits, candidates):
        inside = _inside(hit, result)
        if inside:
            i = inside[0]
            c = result[i]
            if c.get("visualMatch") or not _compatible(c, hit, titles, [result[j] for j in inside[1:]]):
                continue
            result[i] = dict(c, text=hit.title, originalText=c.get("originalText", c["text"]), visualMatch=True)
        elif len(result) < textlogic.MAX_CANDIDATES:
            # An unreadable case needs independent visual support across the logo.
            strong = hit.score >= 0.60 and hit.count >= 10 and hit.support >= 0.55
            compact = (hit.count >= 16 and hit.span >= 80 and hit.support >= 0.8
                       and hit.detail >= 0.60 and hit.similarity >= 0.30)
            if not (strong or compact):
                continue
            corners = np.array([hit.project(x, y) for x in (0.16, 0.87) for y in (0, 1)])
            if np.any(corners < 0) or np.any(corners > size):
                continue
            # Ports often reuse artwork. Do not infer the console from artwork alone.
            result.append(dict(text=hit.title, platformHint=hit.platform if hit.platform in platforms else None, conf=hit.score,
                               box=list(textlogic._bbox(corners)), visualMatch=True))
    return result


def complement(img, candidates, titles, deadline):
    if os.getenv("OCR_VISUAL", "1") == "0" or min(img.shape[:2]) < 96 or time.monotonic() >= deadline:
        return candidates
    try:
        extensions = (local(path) for path in sorted(SNAPSHOT.parent.glob("spines-*.npz")))
        hits = find(img, local(), deadline, extensions)
        return merge(candidates, hits, img.shape[1::-1], titles)
    except (OSError, KeyError, ValueError, zipfile.BadZipFile, cv2.error) as exc:
        log.warning("Visual matching unavailable (%s), keeping OCR", type(exc).__name__)
        return candidates
