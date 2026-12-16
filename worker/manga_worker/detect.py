"""Text detection: PaddleOCR PP-OCRv5 finds text lines; we group nearby lines into blocks (one per bubble).

PaddleOCR (Apache-2.0) does not know about speech bubbles, so grouping is our own code.
"""
from dataclasses import dataclass, field

import numpy as np


@dataclass
class Line:
    poly: np.ndarray  # 4 x 2 points
    score: float

    @property
    def box(self):
        x0, y0 = self.poly.min(axis=0)
        x1, y1 = self.poly.max(axis=0)
        return float(x0), float(y0), float(x1), float(y1)

    @property
    def w(self):
        b = self.box
        return b[2] - b[0]

    @property
    def h(self):
        b = self.box
        return b[3] - b[1]

    @property
    def orientation(self):
        if self.h > self.w * 1.4:
            return "v"
        if self.w > self.h * 1.4:
            return "h"
        return "?"  # one or two characters: could belong to either

    @property
    def thickness(self):
        return min(self.w, self.h)


@dataclass
class Block:
    lines: list = field(default_factory=list)
    vertical: bool = False

    @property
    def box(self):
        boxes = np.array([l.box for l in self.lines])
        return float(boxes[:, 0].min()), float(boxes[:, 1].min()), float(boxes[:, 2].max()), float(boxes[:, 3].max())

    @property
    def thickness(self):
        return float(np.median([l.thickness for l in self.lines]))


def _gap(a0, a1, b0, b1):
    """Distance between two 1-D ranges (negative when they overlap)."""
    return max(a0, b0) - min(a1, b1)


def _should_merge(a: Line, b: Line) -> bool:
    oa, ob = a.orientation, b.orientation
    if "?" not in (oa, ob) and oa != ob:
        return False
    ta, tb = a.thickness, b.thickness
    if max(ta, tb) > 1.8 * min(ta, tb):  # very different text sizes are different blocks
        return False
    t = (ta + tb) / 2
    ax0, ay0, ax1, ay1 = a.box
    bx0, by0, bx1, by1 = b.box
    vertical = "v" in (oa, ob)
    if vertical:
        # Columns side by side: small horizontal gap, overlapping vertically.
        return _gap(ax0, ax1, bx0, bx1) < 0.9 * t and _gap(ay0, ay1, by0, by1) < -0.2 * t
    # Rows stacked: small vertical gap, overlapping horizontally.
    return _gap(ay0, ay1, by0, by1) < 0.9 * t and _gap(ax0, ax1, bx0, bx1) < -0.1 * t


def group_lines(lines):
    parent = list(range(len(lines)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i in range(len(lines)):
        for j in range(i + 1, len(lines)):
            if _should_merge(lines[i], lines[j]):
                parent[find(i)] = find(j)

    groups = {}
    for i, line in enumerate(lines):
        groups.setdefault(find(i), []).append(line)

    blocks = []
    for members in groups.values():
        votes = [l.orientation for l in members]
        vertical = votes.count("v") > votes.count("h")
        if vertical:
            members.sort(key=lambda l: -l.box[0])  # columns read right to left
        else:
            members.sort(key=lambda l: l.box[1])  # rows read top to bottom
        blocks.append(Block(lines=members, vertical=vertical))
    return blocks


def reading_order(blocks, right_to_left):
    """Approximate page reading order: bands top to bottom, then across each band."""
    blocks = sorted(blocks, key=lambda b: b.box[1])
    bands, current = [], []
    for b in blocks:
        if current and b.box[1] > max(c.box[3] for c in current) - 0.3 * b.thickness:
            bands.append(current)
            current = []
        current.append(b)
    if current:
        bands.append(current)
    ordered = []
    for band in bands:
        ordered += sorted(band, key=lambda b: -b.box[2] if right_to_left else b.box[0])
    return ordered


class Detector:
    def __init__(self, model_name="PP-OCRv5_server_det", threads=None):
        from paddleocr import TextDetection

        self.model = TextDetection(model_name=model_name, device="cpu", cpu_threads=threads or 8)

    def lines(self, image_bgr, min_score=0.5):
        result = next(iter(self.model.predict(image_bgr, batch_size=1)))
        lines = []
        for poly, score in zip(result["dt_polys"], result["dt_scores"]):
            poly = np.asarray(poly, dtype=np.float32)
            if score >= min_score and poly.shape[0] >= 4:
                lines.append(Line(poly=poly, score=float(score)))
        return lines

    def blocks(self, image_bgr, right_to_left):
        lines = self.lines(image_bgr)
        self.last_lines = lines
        return reading_order(group_lines(lines), right_to_left), len(lines)
