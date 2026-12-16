"""Arabic lettering with Pillow + Raqm (HarfBuzz shaping, FriBiDi right-to-left order).

Never run arabic-reshaper on top: Raqm already shapes, and reshaping twice corrupts the text.

Fitting, per block:
1. Find where text may go. In a speech bubble, flood-fill the bubble's interior from the
   block's centre on the cleaned page and shrink it away from the outline. Over artwork,
   use the text's own box.
2. For a font size, lay lines out centred vertically; each line gets the width of the
   area at its own height, so text follows an oval bubble's shape.
3. Binary-search the largest size whose wrapped lines fit. Below a minimum readable
   size, render at the minimum and flag the block.
"""
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, features

FONT_DIR = os.environ.get("FONT_DIR", "/fonts")
FONTS = {
    "cairo": ("Cairo.ttf", 700),
    "tajawal": ("Tajawal-ExtraBold.ttf", None),
}


def require_raqm():
    if not features.check_feature("raqm"):
        raise RuntimeError("Pillow is running without Raqm: Arabic would be unshaped. Install libraqm0 and libfribidi0.")


class Fonts:
    def __init__(self, name="cairo"):
        self.file, self.weight = FONTS[name]
        self.cache = {}

    def get(self, size):
        if size not in self.cache:
            font = ImageFont.truetype(os.path.join(FONT_DIR, self.file), size, layout_engine=ImageFont.Layout.RAQM)
            if self.weight:
                font.set_variation_by_axes([self.weight if a["name"] in (b"Weight", "Weight") else a["default"] for a in font.get_variation_axes()])
            self.cache[size] = font
        return self.cache[size]


def bubble_area(cleaned_rgb, block):
    """Mask of the bubble interior around a block, or None if the block is not inside a closed bubble."""
    h, w = cleaned_rgb.shape[:2]
    x0, y0, x1, y1 = block.box
    bw, bh = x1 - x0, y1 - y0
    # Search window: generous, but a flood that reaches its edge means there is no closed bubble.
    wx0, wy0 = max(0, int(x0 - 1.2 * bw - 40)), max(0, int(y0 - 1.2 * bh - 40))
    wx1, wy1 = min(w, int(x1 + 1.2 * bw + 40)), min(h, int(y1 + 1.2 * bh + 40))
    window = cv2.GaussianBlur(cleaned_rgb[wy0:wy1, wx0:wx1], (5, 5), 0).copy()
    seed = (int((x0 + x1) / 2) - wx0, int((y0 + y1) / 2) - wy0)
    # Two attempts: neighbour-to-neighbour (follows gradients inside inked bubbles), then a fixed range
    # around the seed colour (soft, outline-free bubbles, where the first attempt leaks out).
    mask = None
    for tol, mode in ((10, 0), (26, cv2.FLOODFILL_FIXED_RANGE)):
        m = np.zeros((window.shape[0] + 2, window.shape[1] + 2), np.uint8)
        cv2.floodFill(window, m, seed, (0, 0, 0), (tol,) * 3, (tol,) * 3, cv2.FLOODFILL_MASK_ONLY | mode | 8 | (255 << 8))
        m = m[1:-1, 1:-1]
        ys, xs = np.nonzero(m)
        touches = xs.min() == 0 or ys.min() == 0 or xs.max() == m.shape[1] - 1 or ys.max() == m.shape[0] - 1
        if not touches and len(xs) >= 0.6 * bw * bh:
            mask = m
            break
    if mask is None:
        return None
    # Bubbles are convex: take the hull of the filled region together with where the original text
    # was (always inside the bubble), which also covers specks and soft, uneven bubble interiors.
    tx0, ty0, tx1, ty1 = int(x0) - wx0, int(y0) - wy0, int(x1) - wx0, int(y1) - wy0
    cv2.rectangle(mask, (tx0, ty0), (tx1, ty1), 255, -1)
    points = cv2.findNonZero(mask)
    hull = np.zeros_like(mask)
    cv2.fillConvexPoly(hull, cv2.convexHull(points), 255)
    # Keep text away from the outline, but never shrink below the original text's box.
    ys, xs = np.nonzero(hull)
    margin = int(max(4, 0.08 * min(np.ptp(xs) + 1, np.ptp(ys) + 1)))
    hull = cv2.erode(hull, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (margin * 2 + 1, margin * 2 + 1)))
    cv2.rectangle(hull, (tx0, ty0), (tx1, ty1), 255, -1)
    full = np.zeros((h, w), np.uint8)
    full[wy0:wy1, wx0:wx1] = hull
    return full


def box_area(shape, block):
    """Text area for a block with no closed bubble: its own box, made less narrow for vertical source text."""
    x0, y0, x1, y1 = block.box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bw, bh = x1 - x0, y1 - y0
    if block.vertical:
        bw, bh = max(bw, bh * 0.75), bh * 0.85
    else:
        bw, bh = bw * 1.05, max(bh, block.thickness * 1.6)
    mask = np.zeros(shape[:2], np.uint8)
    cv2.rectangle(mask, (int(cx - bw / 2), int(cy - bh / 2)), (int(cx + bw / 2), int(cy + bh / 2)), 255, -1)
    return mask


def _row_span(mask, y0, y1, cx):
    """Horizontal span available for a line occupying rows y0..y1, around column cx."""
    left, right = 0, mask.shape[1] - 1
    for y in range(max(0, y0), min(mask.shape[0], y1)):
        row = mask[y]
        if row[cx] == 0:
            return None
        l = cx - np.argmin(row[cx::-1] > 0) + 1 if (row[cx::-1] == 0).any() else 0
        r = cx + np.argmin(row[cx:] > 0) - 1 if (row[cx:] == 0).any() else mask.shape[1] - 1
        left, right = max(left, l), min(right, r)
    return left, right


def layout(text, font, mask, cx, cy, line_height):
    """Wrap `text` into lines that fit `mask`, centred at (cx, cy). Returns [(line, x_centre, y_centre)] or None."""
    words = words_of(text)
    for n in range(1, 12):
        top = cy - n * line_height / 2
        spans = []
        for i in range(n):
            span = _row_span(mask, int(top + i * line_height), int(top + (i + 1) * line_height), cx)
            if span is None:
                break
            # Manga lettering shares one centre axis: the width is limited by the nearer side.
            half = min(cx - span[0], span[1] - cx)
            spans.append((cx - half, cx + half))
        if len(spans) < n:
            return None  # ran out of height
        lines, current, i = [], [], 0
        for word in words:
            trial = " ".join(current + [word])
            width = spans[i][1] - spans[i][0]
            if font.getlength(trial, direction="rtl", language="ar") <= width or not current:
                if not current and font.getlength(word, direction="rtl", language="ar") > width:
                    break  # a single word wider than its line
                current.append(word)
                continue
            lines.append(" ".join(current))
            current, i = [word], i + 1
            if i >= n:
                break
        else:
            lines.append(" ".join(current))
            if len(lines) <= n and all(font.getlength(l, direction="rtl", language="ar") <= spans[k][1] - spans[k][0] for k, l in enumerate(lines)):
                # Centre the used lines vertically.
                offset = (n - len(lines)) * line_height / 2
                return [
                    (l, (spans[k][0] + spans[k][1]) / 2, top + offset + (k + 0.5) * line_height)
                    for k, l in enumerate(lines)
                ]
    return None


# Words that must not end a line: the vocative and one-letter prepositions stay with the next word.
NO_BREAK_AFTER = {"يا", "و", "ب", "ل", "ك", "ف"}


def words_of(text):
    """Split into wrapping units, gluing NO_BREAK_AFTER words to the word that follows."""
    units = []
    for word in text.split():
        if units and units[-1].split(" ")[-1] in NO_BREAK_AFTER:
            units[-1] += " " + word
        else:
            units.append(word)
    return units


def fit(text, fonts, mask, min_size, max_size):
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return None, min_size, False
    cx, cy = int((xs.min() + xs.max()) / 2), int((ys.min() + ys.max()) / 2)
    best = None
    lo, hi = min_size, max_size
    while lo <= hi:
        size = (lo + hi) // 2
        placed = layout(text, fonts.get(size), mask, cx, cy, size * 1.3)
        if placed:
            best, lo = (placed, size), size + 1
        else:
            hi = size - 1
    if best:
        return best[0], best[1], True
    # Does not fit: render at the minimum size, centred, one line per original break attempt.
    font = fonts.get(min_size)
    words, lines, current = words_of(text), [], []
    limit = max(np.ptp(xs), min_size * 4)
    for word in words:
        if current and font.getlength(" ".join(current + [word]), direction="rtl", language="ar") > limit:
            lines.append(" ".join(current))
            current = []
        current.append(word)
    lines.append(" ".join(current))
    lh = min_size * 1.3
    top = cy - len(lines) * lh / 2
    return [(l, cx, top + (k + 0.5) * lh) for k, l in enumerate(lines)], min_size, False


def sweep_residue(image_rgb, area):
    """Erase leftover ink inside a bubble (glyphs the detector missed): pixels far from the bubble colour."""
    luminance = image_rgb.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    inside = area > 0
    median = float(np.median(luminance[inside]))
    residue = (np.abs(luminance - median) > 55) & inside
    if residue.sum() < 12:
        return image_rgb, 0
    residue = cv2.dilate(residue.astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    return cv2.inpaint(image_rgb, residue, 5, cv2.INPAINT_TELEA), int((residue > 0).sum())


def letter(cleaned_rgb, blocks, translations, clean_info, font_name="cairo"):
    """Draw each block's Arabic. Returns the (further) cleaned image, the lettered image and per-block info."""
    require_raqm()
    fonts = Fonts(font_name)
    page_w = cleaned_rgb.shape[1]
    min_size = max(12, int(page_w * 0.012))

    # Pass 1: find each block's text area, and sweep leftover ink out of bubbles.
    areas = []
    for block, tr in zip(blocks, translations):
        if tr is None or tr.get("sfx") or not tr.get("ar"):
            areas.append(None)
            continue
        area = bubble_area(cleaned_rgb, block)
        swept = 0
        if area is not None:
            cleaned_rgb, swept = sweep_residue(cleaned_rgb, area)
        areas.append((area, swept))

    # Pass 2: letter.
    image = Image.fromarray(cleaned_rgb)
    draw = ImageDraw.Draw(image)
    info = []
    for block, tr, found in zip(blocks, translations, areas):
        if found is None:
            info.append(None)
            continue
        area, swept = found
        in_bubble = area is not None
        if area is None:
            area = box_area(cleaned_rgb.shape, block)
        max_size = int(page_w * 0.06 if in_bubble else min(page_w * 0.06, block.thickness * 1.6))
        placed, size, fits = fit(tr["ar"], fonts, area, min_size, max(max_size, min_size))
        font = fonts.get(size)
        # Colour and outline from what is actually behind the text on the cleaned page.
        behind = cleaned_rgb[area > 0].astype(np.float32)
        luminance = behind @ np.array([0.299, 0.587, 0.114], np.float32)
        dark_bg = float(np.median(luminance)) < 110
        busy = float(luminance.std()) > 22
        fill = "#ffffff" if dark_bg else "#111111"
        stroke = max(2, size // 8) if busy else 0
        stroke_fill = "#111111" if dark_bg else "#ffffff"
        for line, x, y in placed:
            draw.text((x, y), line, font=font, fill=fill, anchor="mm", direction="rtl", language="ar",
                      stroke_width=stroke, stroke_fill=stroke_fill)
        info.append({"size": size, "fits": fits, "in_bubble": in_bubble, "lines": [p[0] for p in placed], "swept_px": swept, "area": area})
    return cleaned_rgb, np.asarray(image), info
