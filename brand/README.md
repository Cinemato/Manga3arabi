# Manga3arabi brand assets

## The logo

Both logos are custom lettering, not a font. MANGA3ARABI is the long logo. Its white hero **3** is the Arabizi stand-in for the Arabic letter **ع** (3 looks like a mirrored ع). The short logo puts that 3 and the ع it stands for back to back, in the same lettering: one script turned into the other, which is exactly what the product does.

All SVGs are stroked paths. They need no installed fonts and render the same everywhere.

## Files

| File | Use |
|---|---|
| `logo-long-light.svg` / `-dark.svg` | **Long logo**: the MANGA3ARABI lettering. Navbar, footer, documents, anywhere with room. Use `-dark` on dark backgrounds (its extruded shadow turns light). |
| `logo-short.svg` / `-dark.svg` | **Short logo**: 3ع in the same lettering, centered on a transparent square. Avatars, social profiles, tight spaces, the navbar on phones. |
| `favicon.svg` | The 3ع zoomed to fill a rounded ink square, without speed cuts, tuned for 16 to 32 px. Browser tabs. |
| `app-icon.svg` | Full-bleed ink square with the 3ع inside the safe zone. Home-screen and app icons; the OS applies the corner mask. |
| `png/` | PNG exports with real transparency: long logos 1600 px wide, short logo at 128 to 1024, favicons at 16/32/48 plus `favicon.ico`, app icons at 180/192/512/1024. |
| `concepts/` | Earlier icon directions explored with font glyphs (A burst bubble, B mirror pair, C panel break). Superseded by the lettered 3ع. |

## The lettering

Each letter is a hand-built centerline (`source/wordmark.py`, `LETTERS`) drawn with a thick round stroke, slanted 10 degrees, with each letter bouncing slightly off the baseline. It is layered back to front: extruded shadow, ink outline, yellow ring, red core. Two white speed cuts run through the letters. In the long logo the hero **3** is white, bigger and drops below the line. In the short logo the ع has a small open head, a flat kick that closes it, and a deep bowl that sweeps below the baseline.

The SVG canvas is computed from each letter's true extent (scale, bounce, stroke layers, rotation and slant), so nothing is clipped at the edges.

## Colors

| Name | Hex |
|---|---|
| Red | `#e62020` |
| Yellow | `#ffd700` |
| Ink | `#111111` |
| Light text on dark | `#f7f7f7` |

## Rules

- Keep the 3 white and every other letter red, with the yellow ring and ink outline.
- Don't recolor the red, don't add gradients, and don't rotate or stretch the lettering.
- Don't place the short logo next to the long logo: the long logo already carries the 3.
- Below 48 px use `favicon.svg`, not `logo-short.svg`.
- Leave clear space around a logo of at least the height of one letter's ring.

## Where the site uses them

`frontend/public/` holds `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest`, and `brand/logo-long-*.svg` plus `brand/logo-short.svg`. When an asset here changes, copy it there too.

## Rebuilding

`python brand/source/build.py` regenerates every SVG, plus capture pages for PNG export. Then run `python brand/source/export_png.py` (see its docstring for the capture step). The concepts still need the fonts in `frontend/node_modules/@fontsource` (run `npm install` in `frontend` first) and `pip install fonttools uharfbuzz`. The PNGs are exported by rendering each SVG on white and on black in a headless browser and computing transparency from the difference.
