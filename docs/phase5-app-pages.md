# Phase 5: App pages

The signed-in app, built in the landing page's design system (DESIGN.md): Arabic first and right to left, 4px ink panels, Lalezar/Bangers headings, Cairo text, Font Awesome icons. Every string is in Arabic and English (`frontend/src/appStrings.js`), and every API error code has its own message in both languages.

## Routes

| Route | Page |
|---|---|
| `/login`, `/register` | Sign in, sign up. Signed-in users are sent to `/projects`. |
| `/projects` | Project covers with progress bars, an inline "new project" form, and an empty state. |
| `/projects/:id` | Title and actions, credit line, upload zone, page grid, settings and characters, delete. |
| `/projects/:id/read` | Reader. |
| `/account` | Today's credits, profile, interface language, sign out, delete account. |
| anything else | 404 page. |

Pages load lazily. The token is kept in `localStorage`, and a 401 signs the user out.

## Project page

- **Upload:** drag and drop or a file picker. Images, ZIP and CBZ files are sent with upload progress, and skipped files are listed with the reason.
- **Translate:** the button sends every page that is waiting or failed. It shows today's credits and when they refill, and says when pages must wait for tomorrow.
- **Progress:** while pages are queued or in progress, the page polls `/status` every 2.5 s.
  - Each page card shows its stage (reading text, translating, lettering) as a three-step meter.
  - A finished page gets a red «بالعربي» stamp.
  - A failed page shows the reason and a retry button.
- **Page toolbar:** download, retranslate (uses a credit), move earlier or later, and delete with an inline confirm. Clicking the thumbnail opens that page in the reader.
- **Settings:** title, source language, Arabic style, characters (Arabic name, original names, gender, short note) and notes. An "unsaved changes" indicator shows until you save.
- **Downloads:** ZIP or CBZ of the whole chapter, fetched with the sign-in token.

## Reader

The reader is deliberately clean: an ink background and one thin bar.
- **Views:** Arabic, original, or compare. Compare uses the same before/after slider as the landing page, starting at 50%.
- **Modes:** page by page, or continuous scroll for webtoons. The chosen mode is remembered.
- **Zoom:** 50% to 300%.
- **Other controls:** fullscreen, download the current page, and a chapter progress bar.
- **Page turns follow manga order (right to left), whatever the interface language:**
  - The left arrow key, Space or PageDown goes to the next page.
  - A tap on the left half goes to the next page.
  - A swipe to the right goes to the next page.
- **Shortcuts:** `+`, `-`, `0` zoom; `F` fullscreen; `C` compare.
- Signed image links expire after 30 minutes. The reader fetches fresh ones when an image fails to load.

## Loaders

- **Quick loads** (route changes, data fetches) show a spinning shuriken. It appears only if the wait lasts longer than 0.2 s.
- **Long waits** (a translation running on the project page) show the "special moves" panel, with:
  - the count of finished pages, a progress bar, the current page and stage, and the elapsed time;
  - three looping moves, each with an Arabic sound effect and a caption: an energy wave, a spinning sphere in one palm, and a rubber punch.
  - The moves are homages drawn from scratch: no characters, names, costumes or move names from any series.
- **Inline waits** (buttons, page cards) show a strip of three panels inking in turn.
- With `prefers-reduced-motion`, all three hold still.

## Worker fix found while testing

Paddle's native predictor can fail with a bare `RuntimeError: std::exception` and then fail on every later page until the process restarts. `server.py` now catches that, reloads the models (under 1 s warm, about 13 s cold), and retries the page once. It was tested with a forced failure and by retranslating the pages that had failed.
