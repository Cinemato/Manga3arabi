"""Remove the original lettering.

- Text on a plain background (most speech bubbles): fill the text area with the background colour.
  Nearly free.
- Text over artwork (narration, captions): LaMa (big-lama, Apache-2.0) fills the area from its
  surroundings, run on a crop around the text only, because LaMa is slow on whole pages on CPU.
"""
import os

import cv2
import numpy as np

LAMA_URL = "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt"


def text_mask(shape, block, grow):
    mask = np.zeros(shape[:2], np.uint8)
    for line in block.lines:
        cv2.fillPoly(mask, [line.poly.astype(np.int32)], 255)
    k = max(3, int(grow) | 1)
    return cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))


def background(image_rgb, mask, ring_width):
    """Colour and plainness of the ring just outside the text mask."""
    k = max(3, int(ring_width) * 2 + 1)
    outer = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    ring = (outer > 0) & (mask == 0)
    pixels = image_rgb[ring].astype(np.float32)
    if len(pixels) < 20:
        return None, False
    median = np.median(pixels, axis=0)
    distance = np.abs(pixels - median).max(axis=1)
    plain = float((distance < 28).mean()) > 0.9
    return median.astype(np.uint8), plain


class Lama:
    def __init__(self):
        import torch

        self.torch = torch
        path = os.path.join(os.path.expanduser("~/.cache/manga3arabi"), "big-lama.pt")
        if not os.path.exists(path):
            os.makedirs(os.path.dirname(path), exist_ok=True)
            torch.hub.download_url_to_file(LAMA_URL, path)
        self.model = torch.jit.load(path, map_location="cpu").eval()

    def __call__(self, crop_rgb, crop_mask):
        torch = self.torch
        h, w = crop_rgb.shape[:2]
        ph, pw = (8 - h % 8) % 8, (8 - w % 8) % 8
        image = np.pad(crop_rgb, ((0, ph), (0, pw), (0, 0)), mode="symmetric")
        mask = np.pad(crop_mask, ((0, ph), (0, pw)), mode="symmetric")
        image_t = torch.from_numpy(image).permute(2, 0, 1)[None].float() / 255
        mask_t = (torch.from_numpy(mask)[None, None].float() > 0).float()
        with torch.inference_mode():
            out = self.model(image_t, mask_t)[0].permute(1, 2, 0).numpy()
        return np.clip(out * 255, 0, 255).astype(np.uint8)[:h, :w]


def clean(image_rgb, blocks, lama):
    """Erase every block's text in place. Returns per-block info: background colour and method."""
    out = image_rgb.copy()
    info = []
    for block in blocks:
        t = block.thickness
        mask = text_mask(out.shape, block, grow=t * 0.35)
        color, plain = background(out, mask, ring_width=max(4, t * 0.3))
        if plain:
            out[mask > 0] = color
            info.append({"method": "fill", "background": color.tolist()})
            continue
        x0, y0, x1, y1 = block.box
        pad = int(max(32, t * 2))
        h, w = out.shape[:2]
        cx0, cy0 = max(0, int(x0) - pad), max(0, int(y0) - pad)
        cx1, cy1 = min(w, int(x1) + pad), min(h, int(y1) + pad)
        out[cy0:cy1, cx0:cx1] = lama(out[cy0:cy1, cx0:cx1], mask[cy0:cy1, cx0:cx1])
        info.append({"method": "lama", "background": None if color is None else color.tolist()})
    return out, info
