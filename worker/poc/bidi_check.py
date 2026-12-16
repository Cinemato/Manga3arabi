"""Check right-to-left ordering with Pillow + Raqm mechanically.

Each sentence is drawn in black, right-aligned; its first word is drawn again in red at the same
right edge. With correct right-to-left order the red word sits exactly on the black one.
Also compares rtl vs ltr direction renders: they must differ.
"""
import numpy as np
from PIL import Image, ImageDraw

from manga_worker.render import Fonts

CASES = [("…وبهذا تكتمل!", "…وبهذا"), ("لا! لا تفكر في ذلك حتى!", "لا!"), ("أهذه أنتِ يا سعاد؟!", "أهذه")]
font = Fonts("cairo").get(40)
image = Image.new("RGB", (700, 80 * len(CASES)), "white")
draw = ImageDraw.Draw(image)
for i, (text, first) in enumerate(CASES):
    y = 40 + i * 80
    draw.text((680, y), text, font=font, fill="black", anchor="rm", direction="rtl", language="ar")
    draw.text((680, y), first, font=font, fill=(230, 32, 32), anchor="rm", direction="rtl", language="ar")
    a = np.asarray(font.getmask(text, direction="rtl", language="ar"))
    b = np.asarray(font.getmask(text, direction="ltr", language="ar"))
    print(text, "| rtl differs from ltr:", a.shape != b.shape or bool((a != b).any()))
image.save("/data/out/bidi_check.png")
