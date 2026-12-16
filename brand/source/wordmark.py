"""Custom Manga3arabi lettering: each letter is a hand-built centerline drawn with a thick round stroke.

Layering (back to front): extruded shadow, outer outline, inner ring, letter core.
White "speed cuts" slice through the core like a manga title logo.
The same system draws the wordmark (MANGA3ARABI) and the icon (3 and ع back to back).
"""
import math

STROKE = 24        # core stroke width
RING = 12          # inner ring added around the core
OUTER = 10         # outer outline added around the ring
GAP = 14           # space between letters
SLANT = 10         # degrees of forward slant
SHADOW = (6, 7)    # extruded shadow offset

# Centerline paths on a 0..100 cap grid (y down): (path, width, top, bottom) where top/bottom are the
# centerline's vertical extent (the ع descends below the baseline).
LETTERS = {
    "M": ("M0,100 L0,0 L46,58 L92,0 L92,100", 92, 0, 100),
    "A": ("M0,100 L40,0 L80,100 M18,66 L62,66", 80, 0, 100),
    "N": ("M0,100 L0,0 L76,100 L76,0", 76, 0, 100),
    "G": ("M78,16 C62,-6 14,-6 4,34 C-6,70 16,100 46,100 C68,100 80,86 80,64 L80,58 L48,58", 80, -2, 100),
    "3": ("M4,12 C20,-6 72,-6 72,24 C72,44 54,50 34,50 C58,50 78,58 78,78 C78,106 20,108 0,90", 78, -2, 104),
    "R": ("M0,100 L0,4 L44,4 C80,4 80,54 44,54 L0,54 M40,54 L78,100", 78, 4, 100),
    "B": ("M0,100 L0,4 L40,4 C72,4 72,48 40,48 L0,48 M40,48 C80,48 80,96 40,96 L0,96", 76, 4, 100),
    "I": ("M0,0 L0,100", 0, 0, 100),
    # ع: a small open head, a flat kick to the right that closes it, then a deep bowl below the baseline into the tail.
    "ع": ("M66,8 C52,-6 14,-4 14,22 C14,40 34,44 72,42 C34,44 2,62 2,90 C2,120 42,130 84,112", 84, -2, 124),
}

THEMES = {
    "light": dict(core="#e62020", ring="#ffd700", outer="#111111", shadow="#111111", hero="#ffffff"),
    "dark": dict(core="#e62020", ring="#ffd700", outer="#111111", shadow="#f7f7f7", hero="#ffffff"),
}


def _place(text, bounce, hero_index, hero_scale, hero_drop):
    """Position each letter; returns [(char, path, x, width, dy, rot, scale, top, bottom)] and the advance."""
    placed = []
    x = 0.0
    for i, ch in enumerate(text):
        d, w, top, bottom = LETTERS[ch]
        dy, rot = bounce[i % len(bounce)] if bounce else (0, 0)
        scale = 1.0
        if i == hero_index:
            scale, dy = hero_scale, hero_drop
        # A scaled letter grows upward from the baseline, so shift it up by the extra height.
        lift = 100 - 100 * scale
        placed.append((ch, d, x, w, dy + lift, rot, scale, top, bottom))
        x += w * scale + STROKE + GAP + (8 if i == hero_index else 0) + (6 if i - 1 == hero_index else 0)
    return placed, x - STROKE - GAP


def _layer(placed, extra, color, hero_index=None, hero_color=None, translate=(0, 0), mask=None):
    parts = []
    for i, (ch, d, x, w, dy, rot, scale, top, bottom) in enumerate(placed):
        col = hero_color if (hero_color and i == hero_index) else color
        transform = f"translate({x:.1f} {dy:.1f}) rotate({rot} {w * scale / 2:.1f} {50 * scale:.1f}) scale({scale})"
        parts.append(
            f'<path transform="{transform}" d="{d}" fill="none" stroke="{col}" '
            f'stroke-width="{(STROKE + extra) / scale:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
        )
    tx, ty = translate
    m = f' mask="url(#{mask})"' if mask else ""
    return f'<g transform="translate({tx} {ty})"{m}>{"".join(parts)}</g>'


def lettering(text, theme="light", id_prefix="lt", bounce=None, hero_index=None, hero_scale=1.22,
              hero_drop=6, colors=None, cuts=True):
    """Return (svg inner markup, width, height) with the drawing fully inside its box."""
    t = dict(THEMES[theme])
    if colors:
        t.update(colors)
    placed, advance = _place(text, bounce, hero_index, hero_scale, hero_drop)

    # True vertical extent of every letter, including scale, bounce, stroke layers and rotation slack.
    half = (STROKE + RING + OUTER) / 2
    rotation_slack = 6
    top = min(dy + tp * s for (_, _, _, _, dy, _, s, tp, _) in placed) - half - rotation_slack
    bottom = max(dy + bt * s for (_, _, _, _, dy, _, s, _, bt) in placed) + half + rotation_slack + SHADOW[1]
    left, right = -half - rotation_slack, advance + half + rotation_slack + SHADOW[0]

    # The slant shears x by -tan(angle) * y, so widen the box for the top and bottom corners.
    shear = math.tan(math.radians(SLANT))
    x_min = left - shear * bottom
    x_max = right - shear * top
    width, height = x_max - x_min, bottom - top

    mask_id = f"{id_prefix}-{theme}-cuts"
    defs = ""
    if cuts:
        defs = f'''<mask id="{mask_id}" maskUnits="userSpaceOnUse" x="{left - 200}" y="{top - 50}" width="{right - left + 400}" height="{height + 100}">
<rect x="{left - 200}" y="{top - 50}" width="{right - left + 400}" height="{height + 100}" fill="white"/>
<rect x="{left - 200}" y="30" width="{right - left + 400}" height="5" fill="black"/>
<rect x="{left - 200}" y="41" width="{right - left + 400}" height="2.5" fill="black"/></mask>'''
    body = "".join([
        _layer(placed, RING + OUTER, t["shadow"], translate=SHADOW),
        _layer(placed, RING + OUTER, t["outer"]),
        _layer(placed, RING, t["ring"]),
        _layer(placed, 0, t["core"], hero_index, t["hero"], mask=mask_id if cuts else None),
    ])
    group = f'<g transform="translate({-x_min:.1f} {-top:.1f}) skewX({-SLANT})">{body}</g>'
    return f"<defs>{defs}</defs>{group}", width, height


# Per-letter bounce for MANGA3ARABI: (y offset, rotation degrees).
WORD_BOUNCE = [(-4, -3), (3, 2), (-3, -2), (4, 3), (-2, -2), (0, 0), (-4, 2), (3, -3), (-3, 2), (4, -2), (-2, 3)]


def wordmark(theme="light", id_prefix="wm"):
    return lettering("MANGA3ARABI", theme, id_prefix, bounce=WORD_BOUNCE, hero_index=5)


def icon_lettering(theme="light", id_prefix="ic", colors=None, cuts=True):
    """The 3 and ع back to back: white 3 (the wordmark's hero), red ع."""
    return lettering("3ع", theme, id_prefix, bounce=[(0, -2), (0, 2)], colors=colors,
                     hero_index=0, hero_scale=1.0, hero_drop=0, cuts=cuts)
