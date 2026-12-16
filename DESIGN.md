---
name: Manga3arabi
description: Manga translation from any language into Arabic, lettered right-to-left inside the speech bubbles. Arabic-first, private, panel-native.
world: "8df86d2f1fe8ef1a"
colors:
  red: "#e62020"
  yellow: "#ffd700"
  ink: "#111111"
  panel: "#f7f7f7"
  white: "#ffffff"
  slate-body: "#374151"
  slate-label: "#4b5563"
  slate-caption: "#6b7280"
typography:
  display:
    fontFamily: "Lalezar, Cairo, sans-serif"
    fontSize: "clamp(3rem, 7vw, 6.5rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0"
  headline:
    fontFamily: "Lalezar, Cairo, sans-serif"
    fontSize: "clamp(2.5rem, 5vw, 4.25rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0"
  title:
    fontFamily: "Lalezar, Cairo, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "0"
  body:
    fontFamily: "Cairo, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0"
  label:
    fontFamily: "Cairo, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0"
rounded:
  none: "0px"
spacing:
  panel-border: "4px"
  chip-border: "3px"
  gutter-width: "56px"
  navbar-height: "64px"
  container-x: "24px"
  container-max: "1280px"
  section-y: "80px"
  heading-gap: "56px"
components:
  button-primary:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    padding: "12px 32px"
    rounded: "{rounded.none}"
  button-ghost:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    padding: "12px 32px"
    rounded: "{rounded.none}"
  button-nav:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    padding: "6px 16px"
    rounded: "{rounded.none}"
  source-chip:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
  source-chip-hover:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
  source-chip-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
  compare-knob:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    width: "48px"
    height: "48px"
    rounded: "{rounded.none}"
  compare-label-original:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
  compare-label-translated:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
  ticker-pair:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    padding: "6px 16px"
    rounded: "{rounded.none}"
  ticker-fact-icon:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    size: "36px"
    rounded: "{rounded.none}"
  step-icon-tile:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    size: "56px"
    rounded: "{rounded.none}"
  step-connector:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    size: "40px"
    rounded: "{rounded.none}"
  feature-icon-tile:
    backgroundColor: "{colors.white}"
    textColor: "{colors.red}"
    size: "48px"
    rounded: "{rounded.none}"
  feature-lead-card:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    padding: "40px"
    rounded: "{rounded.none}"
  panel-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    padding: "32px"
    rounded: "{rounded.none}"
  joke-tag:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    padding: "4px 12px"
    rounded: "{rounded.none}"
---

# Design System: Manga3arabi

## Overview

**Creative North Star: "The Chapter Opening"**

The page is an Arabic manga chapter opening, not a product brochure about one. The document is Arabic and right-to-left from the root; the reader starts at the right edge, exactly as they would in a translated tankobon. Every structural device is borrowed from print manga: 4px ink panel borders, hard offset shadows that press like a stamp, a halftone gutter between the two hero panels, a speech-bubble call to action, and an original drawn manga page as the product demo. The demo is the proof: one page of art, two lettering layers, and a before/after slider that sits at the halfway mark so both languages are visible on arrival.

Type carries the bilingual stance. One display class switches face with the document language: Lalezar (a heavy Arabic poster face) in Arabic, Bangers (comic impact lettering) in English. Cairo carries all reading text in both languages. The CJK Noto faces exist only inside the demo art, loaded on demand. The logo is the single Latin-first element on an Arabic page, and it says so: custom MANGA3ARABI lettering whose white hero "3" is the Arabizi stand-in for "ع".

Colour is a print palette: white page stock, ink for every line and shadow, red as the voice of Arabic and action, yellow as the burst accent that marks joy and direction. No gradients, no blur, no rounded corners. Iconography is Font Awesome solid throughout; no emoji, no Unicode glyph symbols.

**Key Characteristics:**
- Arabic default, RTL at the document level; English is a toggle and every layout mirrors through logical properties
- Display face switches with language: Lalezar (Arabic) / Bangers (English); Cairo for all body text
- 4px ink panel borders on every structural container, zero radius everywhere
- Hard offset shadows (no blur); interactive ones collapse on hover to simulate a press
- Font Awesome solid icons only; forward arrows flip with language
- A drawn manga page with a 50% before/after compare slider is the product demo
- Full, icon-rich ticker that travels the way its arrows point and never pauses

## Colors

A five-ink print palette: white stock, black ink, one loud red, one burst yellow, one pale panel grey, plus a slate grey scale for reading text.

### Primary
- **Manga Red** (#e62020): The colour of Arabic and of action. Fills every primary CTA, the second hero line ("بالعربي!" / "In Arabic!"), the "translated" corner label and drag knob of the compare slider, the step icon tiles, the lead feature icon tile, the CTA band's Arabic punch line, the ticker's target-language name and arrow, and the 3px offset shadow under ticker language chips. Also the icon colour of small feature tiles and hero reassurance checks, all link hover text, text selection, caret, focus ring and scrollbar-thumb hover. In the logo it is the core of every letter except the white "3". It is never a section background.

### Secondary
- **Burst Yellow** (#ffd700): The punctuation colour. Fills the starburst behind each primary CTA, the ticker's fact icon tiles, the arrow connectors between How It Works steps, the tilted "rate our art" joke tag, the hover state of unselected source-language chips, the check icon in the CTA band, and the inner ring of the logo lettering. Always paired with ink text or ink outline; never used for running text on white.

### Neutral
- **Ink** (#111111): Every border, panel line and offset shadow; the ticker band and CTA band grounds; the lead feature card; the selected source chip; the "original" compare label; headings and primary text; scrollbar thumb. Not pure black.
- **Page White** (#ffffff): Page ground, navbar, footer, hero copy panel, all cards, ticker language chips, the CTA speech bubble.
- **Panel Grey** (#f7f7f7): Ground of the hero demo panel and the Features section; scrollbar track; extruded shadow of the dark-ground long logo.
- **Slate Body** (#374151): Paragraph text on white and panel grounds (hero subhead, step and feature bodies).
- **Slate Label** (#4b5563): Small bold labels: hero reassurance list, "translate from" label, footer links.
- **Slate Caption** (#6b7280): Demo caption, footer disclaimer, ticker sub-labels. Lighter steps of the same scale (300/400) serve as body and note text on ink grounds.

### Named Rules
**The Arabic Is Red Rule.** Red marks the Arabic outcome and the action that gets it: the translated label, the Arabic headline line, the Arabic punch line, the CTA. If a red element is not about Arabic or about acting, question it.

**The Burst Rule.** Yellow is never a surface or a text colour. It appears only as small filled shapes (starbursts, icon tiles, connector tiles, a tag) always set against ink: ink outline, ink icon or ink lettering.

**The Full-Value Rule.** No colour gradient, no translucent overlay, no tinted glass. The only translucent value in the system is the 10% white watermark "ع" on the ink lead card. Texture comes from halftone dots, not colour modulation.

## Typography

**Display Font:** Lalezar 400 (Arabic mode) / Bangers 400 (English mode), fallback Cairo, sans-serif, via the single `.font-display` class keyed on `html[lang]`
**Body Font:** Cairo 400 / 700 / 900, sans-serif fallback
**Demo-only Fonts:** Noto Sans JP / KR / SC 700, lazy-loaded per language inside the manga art; Bangers also letters the English demo page

**Character:** Lalezar is a fat, rounded Arabic poster face that lands with the same impact Bangers has in Latin, so the page reads loud in either language without a second display class. Cairo is the quiet bilingual workhorse underneath. All faces are self-hosted through @fontsource.

### Hierarchy
- **Display** (400, clamp(3rem, 7vw, 6.5rem), line-height 1.15): The two-line hero h1. Line one ink, line two red.
- **Headline** (400, clamp(2.5rem, 5vw, 4.25rem), line-height 1.15): Section h2s, 56px above their content. The CTA band lines use a smaller display step (clamp(2rem, 3.5vw, 3rem), line-height 1.2).
- **Title** (400, 1.875rem, line-height 1.2): Step titles. Lead feature title steps up to 2.25rem; small feature titles step down to 1.5rem. Step numerals ("01") use the display face at 2.25rem.
- **Buttons and nav links** use the display face: 1.5rem hero buttons, 1.875rem CTA band button, 1.25rem nav links and nav button.
- **Body** (Cairo 400, 1rem, line-height 1.625): All paragraph copy; hero subhead steps to 1.125rem / 1.25rem at md, capped at ~36rem.
- **Label** (Cairo 700, 0.875rem): Reassurance lines, chip text, compare labels, footer links, language toggle. Ticker sub-labels drop to 11px; the demo caption is Cairo 400 at 0.75rem.

### Named Rules
**The No Tracking on Arabic Rule.** Arabic is never letter-spaced; letter-spacing breaks the joins. `.font-display` is set to 0 tracking and only gains 0.04em under `html[lang='en']`. Cairo is never tracked.

**The One Display Class Rule.** Headings, buttons and nav links use `.font-display`, never a hard-coded family, so they switch face with the document language. Lalezar has one weight; do not fake bold.

**The Demo Fonts Stay in the Demo Rule.** CJK faces load only when a manga page in that language is shown (Japanese always, because the sound effects are Japanese). They never style interface text.

## Layout

Arabic-first RTL is set once on the document (`<html lang="ar" dir="rtl">`, kept in sync by the language provider, persisted to localStorage, overridable with `?lang=en`). Everything mirrors through logical utilities: `ms/me`, `ps/pe`, `start/end`, `border-e`. The only physical-direction island is the compare slider, which is forced `dir="ltr"` so original is always left and Arabic always right.

The page is a vertical stack of full-bleed bands divided by 4px ink rules. Content sits in a centered 1280px container with 24px side padding and 80px vertical section padding.

**Hero:** at md and up, a two-panel spread at `100vh - 64px`: copy panel (reading start, so right in Arabic), a 56px halftone gutter bounded by ink rules, and the demo panel on panel grey. The demo frame keeps a 600:840 page ratio, height `min(100vh - 260px, 660px)`. Below md the panels stack, copy first, separated by a 4px rule; the gutter disappears and the demo frame caps at 460px wide.

**Ticker:** a full-bleed ink band directly under the hero, 4px ink rules top and bottom, 16px vertical padding, items 40px apart.

**How It Works:** three equal panels in a row with 64px yellow arrow connectors between them at md; stacked with 24px gaps below. The heading row ends with the Suad mascot standing on the cards' top edge, with a small speech bubble.

**Features:** a three-column grid. The ink lead card spans three rows on the reading-start side; five white cards fill the rest, the last spanning two columns. Adjacent cards pull back 4px (top and inline-start) so shared borders read as one 4px line.

**CTA band:** ink ground; the Majdy mascot standing on the band's bottom edge at reading start, then his white speech-bubble box (max ~36rem), then the CTA, at md. Below md: bubble, Majdy under it, then the CTA.

**Navbar:** fixed, 64px, white, 4px ink bottom rule. Nav links hide below md; sign-in and the toggle's text label hide below sm, leaving logo, globe icon and the red button.

**Breakpoints:** Tailwind defaults. `md` (768px) is the structural break; `sm` (640px) trims navbar content; `lg` widens hero copy padding.

## Elevation & Depth

Depth is mechanical, not atmospheric. All shadows are hard offsets with zero blur and zero spread, in ink or red, reading as a print misregistration or a stamped block. Interactive offsets collapse on hover; static ones simply lift a framed object off the page.

### Shadow Vocabulary
- **Press Shadow, Ink** (`box-shadow: 4px 4px 0 #111111`): Primary and ghost buttons and the nav button. Hover: halves to 2px and the element translates 2px, 2px over 0.1s.
- **Press Shadow, Red** (`box-shadow: 4px 4px 0 #e62020`): The CTA-band button only, where an ink shadow would vanish on the ink ground. Same press.
- **Page Lift** (`box-shadow: 6px 6px 0 #111111`): The compare-slider frame; the demo page is the heaviest object on the page.
- **Chip Lift, Ink** (`box-shadow: 3px 3px 0 #111111`): Compare knob and the joke tag.
- **Chip Lift, Red** (`box-shadow: 3px 3px 0 #e62020`): Ticker language chips on the ink band.

### Named Rules
**The Hard Shadow Rule.** Zero blur, zero spread, offset down and to the right in both languages. A blurred shadow breaks the print material.

**The Press Rule.** Only real controls carry the collapsing press shadow. Static objects use a fixed offset that does not react to hover.

## Shapes

Right angles everywhere: buttons, cards, chips, tiles, labels, the compare knob, the scrollbar thumb. The radius scale has one step, 0px. Curves live only inside the drawn manga art (balloon ellipses, faces, hair) and the mascots' speech balloons.

**Borders:** 4px ink on structural containers, buttons and large tiles; 3px on chips, the joke tag and ticker chips; 2px on the translated label and the ticker fact tiles (white on ink). Lead feature icon tile uses a 4px white border on ink.

**Speech-bubble tails:** built from CSS border triangles, pointing with logical properties: the CTA bubble's white tail points at Majdy (down at him on phones); Suad's small bubble uses an ink-outlined tail pointing at her; the joke tag's ink tail points back at the demo caption.

**Starburst:** an 18-point yellow polygon (56–64px) tucked behind the top inline corner of a primary CTA. Static.

**Tilt:** the joke tag is rotated -3deg, the one deliberately off-axis object.

**Watermarks:** oversized display-face glyphs bled off a card's bottom inline-end corner: step numerals in near-white grey on white, and a 13rem "ع" at 10% white on the ink lead card.

**Logo:** two forms, both drawn in the same custom lettering. The **long logo** is MANGA3ARABI alone. The lettering is not a font: each letter is a hand-built centerline drawn with a thick round stroke, slanted 10 degrees, on a bouncing baseline. It has a red core, yellow inner ring, ink outer outline, a hard extruded shadow (ink on light grounds, #f7f7f7 on dark) and two white speed cuts through the letters. The hero "3" is white, larger and drops below the baseline. The **short logo** is the white "3" and a red "ع" back to back in that same lettering, with no panel: the Arabizi digit and the letter it stands for. The favicon and app icon set it on an ink square. Sources, exports and rebuild scripts live in `brand/`.

## Components

### Buttons
Stamped blocks that press when touched.
- **Shape:** square corners (0px), 4px ink border, ink press shadow.
- **Primary:** red fill, white display-face label, trailing forward arrow (left-pointing in Arabic, right-pointing in English). Hero 12px × 32px at 1.5rem; CTA band 16px × 40px at 1.875rem with the red press shadow; navbar 6px × 16px at 1.25rem, no icon. Primary CTAs in hero and CTA band sit on a yellow starburst.
- **Ghost:** white fill, ink label, trailing down arrow; same size as the hero primary.
- **Hover / Focus:** shadow collapses with a 2px press (0.1s). Focus everywhere is a 3px red outline at 3px offset.
- **Disabled:** not present in the shipped build.

### Chips
- **Source-language chips** (radiogroup): 3px ink border, bold Cairo 0.875rem. Unselected white, hover yellow; selected ink fill, white text. Colour transition 150ms.
- **Compare labels:** "original" in ink with white text at the top-left corner; "translated" in red with a 2px ink border at the top-right.

### Cards / Containers
- **Corner Style:** 0px.
- **Background:** white panels (How It Works, small features); ink for the lead feature card.
- **Shadow Strategy:** none on cards; depth comes from the border.
- **Border:** 4px ink.
- **Internal Padding:** 32px step panels, 40px lead card, 24px small feature cards.
- **Icon tiles:** square Font Awesome tiles lead each card: 56px red/white in steps (paired with a display-face numeral), 64px red with white border in the lead card, 48px white with red icon in small features.

### Navigation
White fixed bar. Short logo (3ع lettering, 64px wide) below sm; long logo (44px tall) from sm, at reading start. Nav links in the display face at 1.25rem, ink, red on hover. Language toggle: globe icon plus the other language's name in bold Cairo. Sign-in in bold Cairo. Red nav button at reading end.

### Compare Slider (signature)
The product demo. An original three-panel manga page (shocked boy on focus lines, rainy city with a narration box, calm girl in profile) drawn in SVG with halftone screentone patterns. Art is identical for every language; only the lettering layer changes. The original layer sits on top, clipped to the left of the handle; the Arabic layer shows on the right. Starts at 50%. Divider: 4px white line with a 2px ink ring. Knob: 48px red square, 4px ink border, 3px ink lift, a left-right arrows icon, scaling to 1.1 while active or focused. Keyboard: arrow keys step 5%, Home/End jump to the ends. Above it, source chips swap the original language (Japanese and Chinese lettered vertically, Korean and English horizontally). Sound effects stay Japanese in every version. Below it, an info-icon caption marks the scene as drawn for the demo, and the yellow joke tag answers it.

### Language Ticker (signature)
A full-bleed ink band of alternating items: white language chips (native script in its own face over a small localized name, a red forward arrow, then the target language in the display face in red) and fact items (36px yellow icon tile with lock / zip / layers / download, then a bold white line). Two copies loop seamlessly over 45s, linear, travelling left in Arabic and right in English, matching the arrows. It never pauses on hover. Reduced motion stops it.

### CTA Speech Bubble
A white manga balloon (`SpeechBubble.jsx`: oval, 4px ink outline, curved tail whose white base covers the outline so the line runs into the tail) on the ink band, spoken by the Majdy mascot; the tail points at him, and down at him on phones. Suad's How It Works line uses the same balloon. Three short display-face lines in ink, then the Arabic punch line "خلّي المانجا بالعربي!" in red, shown in Arabic in both language modes.

### Mascots
Majdy (مجدي) and Suad (سعاد) are the boy and girl of the demo page. Their figures are drawn once in `characters.jsx` and shared by the demo page and `Mascot.jsx`, so the mascots are the exact same art: Majdy front on, wide-eyed and innocent, in his black gakuran; Suad in profile, calm and smug with half-lidded eyes and a blush, in her sailor uniform. Each mascot speaks a speech bubble; Suad (a profile) is mirrored so she always faces hers. The bust is cut flat at the bottom and always stands on an edge (a card top, a section floor), never floats on desktop. On ink grounds the figure gets a white halo outline. Static: no motion.

### Motion
Transform-only. The demo frame rises 28px into place on load (0.6s, `cubic-bezier(0.16, 1, 0.3, 1)`). The ticker loops. Buttons press. Links and chips change colour over 150ms. Under `prefers-reduced-motion`, the rise and the ticker are disabled.

## Do's and Don'ts

### Do:
- **Do** build every new screen Arabic-first and RTL at the document level, and lay it out with logical utilities (`ms/me`, `ps/pe`, `start/end`, `border-e`) so English mirrors without new code.
- **Do** set headings, buttons and nav links with `.font-display` so they become Lalezar in Arabic and Bangers in English; set all reading text in Cairo.
- **Do** use Font Awesome solid icons (`@fortawesome/react-fontawesome`) for every icon, and flip forward arrows by language: `faArrowLeft` in Arabic, `faArrowRight` in English.
- **Do** frame structural containers with 4px ink borders and 0px corners; collapse shared borders with a 4px negative logical margin.
- **Do** give real controls the press shadow (4px offset, collapsing to 2px with a 2px translate on hover) and a 3px red focus outline at 3px offset.
- **Do** show translation with a real-looking manga page and a before/after slider that starts at 50%.
- **Do** make tickers full and rich (icon chips and facts), travelling in the direction their arrows point, with no hover pause, and stopped under reduced motion.
- **Do** keep yellow to small ink-outlined shapes: starbursts, icon and connector tiles, tags, hover fills.

### Don't:
- **Don't** letter-space Arabic text, ever; tracking belongs only to Bangers in English mode.
- **Don't** use emoji or Unicode glyph symbols (arrows, check marks, middle dots) as icons or separators.
- **Don't** set `dir` per element to fake RTL; direction comes from the document. The forced-LTR compare slider and literal Arabic strings shown in English mode are the only exceptions.
- **Don't** set Latin before Arabic anywhere except the logo, which is the one Latin-first element.
- **Don't** round corners or blur shadows.
- **Don't** use red or yellow as a section background; bands are white, panel grey or ink.
- **Don't** load CJK fonts outside the demo art, or style interface text with them.
- **Don't** put a pausing, half-empty or wrong-direction ticker on any page.
