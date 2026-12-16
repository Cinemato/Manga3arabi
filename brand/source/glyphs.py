"""Shape text with HarfBuzz and turn it into SVG path data (outlines, no font dependency)."""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import uharfbuzz as hb

import os
FONTS = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "node_modules", "@fontsource")
BANGERS = f"{FONTS}/bangers/files/bangers-latin-400-normal.woff"
LALEZAR_AR = f"{FONTS}/lalezar/files/lalezar-arabic-400-normal.woff"
LALEZAR_LATIN = f"{FONTS}/lalezar/files/lalezar-latin-400-normal.woff"

_cache = {}


def _load(path):
    if path not in _cache:
        tt = TTFont(path)
        tt.flavor = None
        import io
        buf = io.BytesIO()
        tt.save(buf)
        face = hb.Face(buf.getvalue())
        font = hb.Font(face)
        _cache[path] = (tt, font)
    return _cache[path]


def text_path(path, text, size, x=0.0, y=0.0, direction="ltr", script=None, language=None, tracking=0.0):
    """Return (svg_d, advance_width, bounds) with the baseline at y and the start at x."""
    tt, font = _load(path)
    upem = tt["head"].unitsPerEm
    scale = size / upem
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    buf.direction = direction
    if script:
        buf.script = script
    if language:
        buf.language = language
    hb.shape(font, buf, {"kern": True, "liga": True})
    glyph_order = tt.getGlyphOrder()
    glyph_set = tt.getGlyphSet()
    pen = SVGPathPen(glyph_set)
    bpen = BoundsPen(glyph_set)
    cursor = 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = glyph_order[info.codepoint]
        gx = x + (cursor + pos.x_offset) * scale
        gy = y - pos.y_offset * scale
        t = (scale, 0, 0, -scale, gx, gy)
        glyph_set[name].draw(TransformPen(pen, t))
        glyph_set[name].draw(TransformPen(bpen, t))
        cursor += pos.x_advance + tracking * upem
    return pen.getCommands(), cursor * scale, bpen.bounds
