"""Turn the white/black captures of each brand asset into transparent PNGs, favicons and app icons.

Steps:
1. python brand/source/build.py   (writes brand/source/capture/<name>-white.html and -black.html)
2. Screenshot each page at the size in capture/jobs.txt into capture/out-<name>-<bg>/ (any headless browser;
   this repo used the Impeccable `shot` command).
3. python brand/source/export_png.py
"""
import glob
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CAPTURE = os.path.join(HERE, "capture")
OUT = os.path.join(HERE, "..", "png")


def matte(name):
    """Recover true transparency from the same image rendered on white and on black."""
    white = np.asarray(Image.open(glob.glob(f"{CAPTURE}/out-{name}-white/*.png")[0]).convert("RGB")).astype(float)
    black = np.asarray(Image.open(glob.glob(f"{CAPTURE}/out-{name}-black/*.png")[0]).convert("RGB")).astype(float)
    alpha = np.clip(255 - (white - black).mean(axis=2), 0, 255)
    safe = np.where(alpha > 0, alpha / 255, 1)[..., None]
    rgb = np.clip(black / safe, 0, 255)
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA")


def save(image, name, size=None):
    if size:
        image = image.resize(size, Image.LANCZOS)
    image.save(os.path.join(OUT, f"{name}.png"), optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)

    for name in ("logo-short", "logo-short-dark"):
        image = matte(name)
        for size in (1024, 512, 256, 128):
            save(image, f"{name}-{size}", (size, size))

    favicon = matte("favicon")
    small = [favicon.resize((s, s), Image.LANCZOS) for s in (16, 32, 48)]
    for size, image in zip((16, 32, 48), small):
        image.save(os.path.join(OUT, f"favicon-{size}.png"), optimize=True)
    small[2].save(os.path.join(OUT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)], append_images=small[:2])

    app = matte("app-icon").convert("RGB")
    for size, name in ((1024, "app-icon-1024"), (512, "icon-512"), (192, "icon-192"), (180, "apple-touch-icon")):
        save(app, name, (size, size))

    for name in ("logo-long-light", "logo-long-dark"):
        save(matte(name), name)

    print("\n".join(sorted(os.listdir(OUT))))


if __name__ == "__main__":
    main()
