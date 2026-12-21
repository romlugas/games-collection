"""Find rows of parallel case edges in the overview and rectify individual spines."""
from dataclasses import dataclass

import cv2
import numpy as np


@dataclass
class Spine:
    # Corners in the overview, starting at the top left of the horizontal reading.
    corners: np.ndarray
    angle: int

    @property
    def length(self):
        return float(np.linalg.norm(self.corners[0] - self.corners[1]))

    def contains(self, point):
        return cv2.pointPolygonTest(self.corners, tuple(map(float, point)), False) >= 0

    def rectify(self, source, scale, dest):
        """Sample the original pixels directly. Only convert the bounding patch to BGR."""
        native = self.corners * scale
        x, y, w, h = cv2.boundingRect(native)
        patch = source.crop((x, y, x + w, y + h))
        patch = cv2.cvtColor(np.asarray(patch), cv2.COLOR_RGB2BGR)
        height, width = dest.shape[:2]
        rect = np.float32([[0, 0], [width, 0], [width, height], [0, height]])
        transform = cv2.getPerspectiveTransform(native - np.float32([x, y]), rect)
        cv2.warpPerspective(patch, transform, (width, height), dst=dest, flags=cv2.INTER_CUBIC)
        return cv2.getPerspectiveTransform(rect, self.corners)


def _boundaries(lines, start, end):
    """Cluster both sides of each seam. Project short segments onto the same interval."""
    length = end - start
    middle = (start + end) / 2
    offsets = lines[:, 1] + (middle - lines[:, 0]) * lines[:, 4]
    clusters = []
    for i in offsets.argsort():
        if not clusters or offsets[i] - offsets[clusters[-1][0]] > length * 0.032:
            clusters.append([])
        clusters[-1].append(i)
    if len(clusters) < 3:
        return []
    estimates = []
    for ids in clusters:
        weights = lines[ids, 5] ** 2
        y = np.average(offsets[ids], weights=weights)
        tilt = np.average(lines[ids, 4], weights=weights) * length / 2
        estimates.append([y - tilt, y + tilt])
    return np.array(estimates)


def _stack(lines, vertical):
    # Use the longest segments to estimate case length. Partial borders often end at the logo.
    longest = lines[lines[:, 5] >= 0.8 * lines[0, 5]]
    left, right = np.median(longest[:, [0, 2]], axis=0)
    length = right - left
    edges = _boundaries(lines, left, right)
    if len(edges) < 3:
        return
    gaps = np.diff(edges, axis=0).mean(axis=1)
    plausible = gaps[(gaps > 0.055 * length) & (gaps < 0.17 * length)]
    if len(plausible) < 2:
        return
    pitch = np.median(plausible)
    for top, bottom, gap in zip(edges, edges[1:], gaps):
        # A missing separator is common under glare. Only interpolate short, regular gaps.
        count = round(gap / pitch)
        if not 1 <= count <= 3 or abs(gap / count - pitch) > 0.34 * pitch:
            continue
        step = (bottom - top) / count
        if min(step) < pitch * 0.45 or max(step) > pitch * 1.65:
            continue
        for i in range(count):
            a, b = top + i * step, top + (i + 1) * step
            quad = np.float32([[left, a[0]], [right, a[1]], [right, b[1]], [left, b[0]]])
            if vertical:
                # Coordinates were transposed. Read from top to bottom by default.
                quad = quad[[3, 2, 1, 0], ::-1].copy()
            yield Spine(quad, 90 if vertical else 0)


def detect(img):
    """Find both stacked and upright cases, including several stacks in one frame."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    segments = cv2.createLineSegmentDetector(cv2.LSD_REFINE_NONE).detect(gray)[0]
    if segments is None:
        return []
    minimum = max(80, max(gray.shape) * 0.09)
    found = []
    for vertical in [False, True]:
        xy = segments[:, 0, :]
        if vertical:
            xy = xy[:, [1, 0, 3, 2]]
        xy = np.where((xy[:, 0] > xy[:, 2])[:, None], xy[:, [2, 3, 0, 1]], xy)
        dx, dy = xy[:, 2] - xy[:, 0], xy[:, 3] - xy[:, 1]
        keep = (dx >= minimum) & (abs(dy) < 0.45 * dx)
        lines = np.column_stack((xy[keep], dy[keep] / dx[keep], dx[keep]))
        lines = lines[lines[:, 5].argsort()[::-1][:256]]
        while len(lines) >= 3:
            x, _, r, _, slope, length = lines[0]
            overlap = np.minimum(lines[:, 2], r) - np.maximum(lines[:, 0], x)
            aligned = ((overlap >= length * 0.42) & (abs(lines[:, 4] - slope) < 0.10)
                       & (abs(lines[:, 0] + lines[:, 2] - x - r) < 0.68 * length))
            found.extend(_stack(lines[aligned], vertical))
            lines = lines[~aligned]
    # Text and reflections can form smaller parallel patterns inside an actual case.
    cases = []
    for band in sorted(found, key=lambda s: -s.length):
        center = band.corners.mean(axis=0)
        if not any(other.contains(center) for other in cases):
            cases.append(band)
    return cases
