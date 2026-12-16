"""Build the Manga3arabi brand SVGs and the HTML pages used to export PNGs.

Run: python brand/source/build.py   (needs fonttools + uharfbuzz, and npm install in frontend/)
"""
import os
from concepts import svg, mark_a, mark_b, mark_c, lockup_a, lockup_b, lockup_c, INK
from wordmark import wordmark, icon_lettering

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..")
CAPTURE = os.path.join(HERE, "capture")


def fit(inner, w, h, pad, theme_bg=None):
    """Center lettering in a 200 x 200 square, `pad` = margin as a fraction of the side."""
    s = 200 * (1 - 2 * pad) / max(w, h)
    tx, ty = (200 - w * s) / 2, (200 - h * s) / 2
    return f'{theme_bg or ""}<g transform="translate({tx:.1f} {ty:.1f}) scale({s:.4f})">{inner}</g>'


def short_logo(theme):
    """Short logo: the 3 and ع in the wordmark's lettering, on a transparent square."""
    inner, w, h = icon_lettering(theme, id_prefix=f"short-{theme}")
    return fit(inner, w, h, 0.02)


def favicon():
    """Lettering zoomed to fill an ink square, no speed cuts, tuned for 16 to 32 px."""
    inner, w, h = icon_lettering("light", id_prefix="fav", cuts=False)
    return fit(inner, w, h, 0.03, f'<rect width="200" height="200" rx="28" fill="{INK}"/>')


def app_icon():
    """Full bleed ink; the platform applies its own corner mask, so keep the safe zone."""
    inner, w, h = icon_lettering("light", id_prefix="app")
    return fit(inner, w, h, 0.14, f'<rect width="200" height="200" fill="{INK}"/>')


def build():
    os.makedirs(os.path.join(OUT, "concepts"), exist_ok=True)
    assets = {
        "logo-short": (short_logo("light"), 200, 200),
        "logo-short-dark": (short_logo("dark"), 200, 200),
        "favicon": (favicon(), 200, 200),
        "app-icon": (app_icon(), 200, 200),
    }
    for theme in ("light", "dark"):
        # The long logo is the lettering alone: its white hero 3 already carries the symbol.
        assets[f"logo-long-{theme}"] = wordmark(theme, id_prefix=f"long-{theme}")

    svgs = {}
    for name, (inner, w, h) in assets.items():
        svgs[name] = svg(inner, round(w, 1), round(h, 1))
        with open(os.path.join(OUT, f"{name}.svg"), "w", encoding="utf-8") as f:
            f.write(svgs[name])

    concepts = {"a-burst-bubble": (mark_a, lockup_a), "b-mirror-pair": (mark_b, lockup_b), "c-panel-break": (mark_c, lockup_c)}
    for key, (m, lk) in concepts.items():
        with open(os.path.join(OUT, "concepts", f"{key}-mark.svg"), "w", encoding="utf-8") as f:
            f.write(svg(m(), 200, 200))
        inner, lw = lk()
        with open(os.path.join(OUT, "concepts", f"{key}-lockup.svg"), "w", encoding="utf-8") as f:
            f.write(svg(inner, lw + 10, 220))

    # PNG capture pages: each asset large, on white and on black, for transparency extraction.
    os.makedirs(CAPTURE, exist_ok=True)
    with open(os.path.join(CAPTURE, "jobs.txt"), "w") as jobs:
        for name, (_, w, h) in assets.items():
            k = 1024 / max(w, h) if w == h else 1600 / w
            pw, ph = round(w * k), round(h * k)
            sized = svgs[name].replace("<svg ", f'<svg width="{pw}" height="{ph}" ', 1)
            for bg in ("white", "black"):
                with open(os.path.join(CAPTURE, f"{name}-{bg}.html"), "w", encoding="utf-8") as f:
                    f.write(f'<html><body style="margin:0;background:{bg};overflow:hidden">{sized}</body></html>')
            jobs.write(f"{name} {pw} {ph}\n")
    print(f"{len(assets)} assets written")


if __name__ == "__main__":
    build()
