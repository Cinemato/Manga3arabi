import math
import os
from glyphs import text_path, BANGERS, LALEZAR_AR, LALEZAR_LATIN

INK, RED, YELLOW, WHITE = "#111111", "#e62020", "#ffd700", "#ffffff"


def centered(font, text, size, cx, cy, direction="ltr", **attrs):
    d, w, (x0, y0, x1, y1) = text_path(font, text, size, 0, 0, direction=direction)
    dx = cx - (x0 + x1) / 2
    dy = cy - (y0 + y1) / 2
    attr = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items())
    return f'<path transform="translate({dx:.1f} {dy:.1f})" d="{d}" {attr}/>', (x1 - x0, y1 - y0)


def burst(cx, cy, spikes, outer, inner, tail=None):
    pts = []
    for i in range(spikes * 2):
        a = i / (spikes * 2) * 2 * math.pi - math.pi / 2
        r = outer if i % 2 == 0 else inner
        r += (i * 7 % 3) * 2.5 if i % 2 == 0 else 0
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    if tail:
        # replace the spike nearest the tail direction with a long one
        idx = min(range(0, len(pts), 2), key=lambda k: (pts[k][0] - tail[0]) ** 2 + (pts[k][1] - tail[1]) ** 2)
        pts[idx] = tail
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def ink(width):
    return dict(stroke=INK, stroke_width=width, stroke_linejoin="round", paint_order="stroke")


# ── Concept A: the 3 shouting from a burst bubble ─────────────────────
def mark_a():
    poly = burst(100, 96, 14, 90, 70, tail=(28, 186))
    three, _ = centered(BANGERS, "3", 132, 102, 98, fill=WHITE, **ink(12))
    return f'''<polygon points="{poly}" transform="translate(7 7)" fill="{INK}"/>
<polygon points="{poly}" fill="{RED}" stroke="{INK}" stroke-width="7" stroke-linejoin="miter"/>
{three}'''


# ── Concept B: 3 and ع back to back, a mirror pair ────────────────────
def mark_b():
    three, _ = centered(LALEZAR_LATIN, "3", 150, 66, 92, fill=WHITE, **ink(10))
    ain, _ = centered(LALEZAR_AR, "ع", 150, 136, 110, direction="rtl", fill=YELLOW, **ink(10))
    return f'''<rect x="14" y="14" width="180" height="180" fill="{INK}"/>
<rect x="6" y="6" width="180" height="180" fill="{RED}" stroke="{INK}" stroke-width="7"/>
<line x1="100" y1="22" x2="100" y2="172" stroke="{INK}" stroke-width="3" stroke-dasharray="8 7"/>
{three}{ain}'''


# ── Concept C: the 3 breaks out of a manga panel ──────────────────────
def mark_c():
    lines = []
    for i in range(36):
        a = i / 36 * 2 * math.pi
        lines.append(f'<line x1="{96 + math.cos(a) * 46:.1f}" y1="{104 + math.sin(a) * 46:.1f}" x2="{96 + math.cos(a) * 130:.1f}" y2="{104 + math.sin(a) * 130:.1f}" stroke="{INK}" stroke-width="2.2"/>')
    three, _ = centered(BANGERS, "3", 190, 112, 92, fill=RED, **ink(12))
    return f'''<defs><clipPath id="panelC"><rect x="16" y="40" width="150" height="146"/></clipPath>
<pattern id="dotsC" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="{INK}"/></pattern></defs>
<rect x="22" y="46" width="150" height="146" fill="{INK}"/>
<rect x="16" y="40" width="150" height="146" fill="{WHITE}"/>
<g clip-path="url(#panelC)"><rect x="16" y="40" width="150" height="146" fill="url(#dotsC)" opacity="0.35"/>{"".join(lines)}</g>
<rect x="16" y="40" width="150" height="146" fill="none" stroke="{INK}" stroke-width="7"/>
{three}'''


def lockup_a():
    m, w1, _ = text_path(BANGERS, "MANGA", 96, 0, 110)
    a, w2, _ = text_path(BANGERS, "ARABI", 96, w1 + 118, 110)
    return f'''<path d="{m}" fill="{INK}"/>
<g transform="translate({w1 - 2:.0f} 8) scale(0.62)">{mark_a()}</g>
<path d="{a}" fill="{INK}"/>''', w1 + 118 + w2


def lockup_b():
    word, w, _ = text_path(BANGERS, "MANGA", 96, 0, 100)
    three, w3, _ = text_path(BANGERS, "3", 96, w, 100)
    rest, w4, _ = text_path(BANGERS, "ARABI", 96, w + w3, 100)
    ar, wa, (ax0, ay0, ax1, ay1) = text_path(LALEZAR_AR, "مانجا عربي", 62, 0, 0, direction="rtl")
    total = w + w3 + w4
    return f'''<path d="{word}" fill="{INK}"/><path d="{three}" fill="{RED}"/><path d="{rest}" fill="{INK}"/>
<path transform="translate({total - ax1:.1f} {170 - ay1 + 10:.1f})" d="{ar}" fill="{RED}"/>''', total


def lockup_c():
    three, (tw, th) = centered(BANGERS, "3", 230, 70, 105, fill=RED, **ink(10))
    top, w1, _ = text_path(BANGERS, "MANGA", 92, 150, 92)
    bottom, w2, _ = text_path(BANGERS, "ARABI", 92, 158, 186)
    return f'''{three}<path d="{top}" fill="{INK}"/><path d="{bottom}" fill="{INK}"/>''', 160 + max(w1, w2)


def svg(inner, w, h, size=None, bg=None):
    style = f' style="background:{bg}"' if bg else ""
    dims = f' width="{size[0]}" height="{size[1]}"' if size else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"{dims}{style}>{inner}</svg>'


if __name__ == "__main__":
    rows = []
    for name, mark, lockup in [("A: Burst bubble", mark_a, lockup_a), ("B: Mirror pair 3|ع", mark_b, lockup_b), ("C: Panel break", mark_c, lockup_c)]:
        inner, lw = lockup()
        rows.append(f'''<div class="row"><h2>{name}</h2>
{svg(mark(), 200, 200, (200, 200))}
<div class="small">{svg(mark(), 200, 200, (32, 32))}{svg(mark(), 200, 200, (16, 16))}</div>
<div class="lock">{svg(inner, lw + 10, 220, (int((lw + 10) * 0.55), 121))}</div>
<div class="lock dark">{svg(inner.replace(INK, "#f2f2f2") if False else inner, lw + 10, 220, (int((lw + 10) * 0.55), 121))}</div></div>''')
    html = f'''<html><body style="margin:0;font-family:sans-serif;background:#fff">
<style>.row{{display:flex;align-items:center;gap:28px;padding:18px 24px;border-bottom:3px solid #111}}
h2{{width:150px;font-size:16px}} .small{{display:flex;gap:14px;align-items:center}}
.lock{{padding:10px;background:#fff}} .dark{{background:#111}}</style>{"".join(rows)}</body></html>'''
    open(os.path.join(os.path.dirname(__file__), "board.html"), "w", encoding="utf-8").write(html)
