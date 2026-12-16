# Phase 3: Translation Proof of Concept

Status: the pipeline runs end to end on all test pages, with real Gemini translation (section 3, "Translation with Gemini").
Date: December 2026.

## Summary

| Question | Answer so far |
|---|---|
| Can we turn a Japanese, Chinese, Korean or English page into a readable Arabic page? | Yes, with stand-in translations. Text is removed cleanly, the Arabic is correctly shaped and right to left, and it sits inside the bubbles. |
| Is OCR good enough? | Japanese, Chinese and English: yes. Korean: not yet; the mobile model misreads words. |
| How fast is it on a small server? | 3–9 s per page on 1–2 CPUs once models are loaded, plus about 19 s at startup. |
| How much memory? | About 2.3 GB with one language loaded, about 3.3 GB with all four. |
| What does translation cost? | About $0.0012 per page with Gemini 3.6 Flash (recommended), $0.0006 with 3.5 Flash-Lite. 3.6 Flash doubles on 1 January 2027. |
| Is the Arabic good? | With a character list and a speaker/addressee step: yes on 3.6 Flash (natural, names and genders right). Flash-Lite is usable but makes spelling mistakes. |
| Biggest open risks | Translation gender and consistency, Korean OCR, lettering in large soft bubbles, and the absence of real manga and webtoon test pages. |

## 1. What was built

The worker lives in `worker/` and runs in Docker (`python:3.11-slim`, CPU only, image about 4.3 GB). Each page goes through two stages, so translation can sit in between as a separate, replaceable call.

**Extract** (`pipeline.Worker.extract`)

1. **Detection.** PaddleOCR 3.2 `PP-OCRv5_server_det` finds text lines. Lines are grouped into blocks (one block per bubble or caption) and put in reading order.
2. **OCR.**
   - Japanese: manga-ocr. Vertical blocks are read in one pass; horizontal blocks with several lines are read line by line, because manga-ocr dropped lines otherwise.
   - Chinese and English: `PP-OCRv5_server_rec`.
   - Korean: `korean_PP-OCRv5_mobile_rec`.
   - Blocks with fewer than 2 letters or confidence below 0.5 are dropped as noise.

**Translate** (`translate.py`)

- `GeminiTranslator` sends all blocks of a page in one request with a structured JSON schema. Each block returns its Arabic text and a `keep_original` flag for sound effects and names that should stay.
- Four styles: formal Arabic (`msa`), casual, Egyptian, Gulf.
- Default model `gemini-3.6-flash` with thinking set to low, falling back to `gemini-3.5-flash-lite` when Flash is overloaded (see section 3). Tokens, cost and the model used are logged per page.
- `FileTranslator` reads hand-written translations from JSON files. All results in this document use it.

**Render** (`pipeline.Worker.render`)

1. **Text removal.** Plain backgrounds are filled with their colour. Anything else goes to big-lama on a crop around the block.
2. **Bubble area.** A flood fill from the block finds the bubble; the convex hull of the fill and the text box, shrunk by 8%, is the area the Arabic may use.
3. **Residue sweep.** Pixels left inside the area that are far from the bubble colour are inpainted, to catch glyph edges the detector missed.
4. **Lettering.** Pillow with Raqm (HarfBuzz and FriBiDi, verified active in the image). Lines share one centre axis, the font size is found by binary search, and short words such as يا and و are kept with the word after them. An outline is added only on busy backgrounds.
5. Sound effects and `keep_original` blocks are left untouched.

## 2. Test set

| Set | Pages | Source |
|---|---|---|
| Pepper&Carrot episode 1, pages 1–3 | Japanese, Korean, Chinese, English, and the official Arabic as a reference | David Revoy, CC-BY 4.0 |
| Landing page demo scene | Japanese, Chinese, Korean, English, and the hand-lettered Arabic | Our own art, exported from `MangaScene` |

16 source pages in all. Details and attribution are in `worker/test-pages/README.md`.

Pepper&Carrot is a Western webcomic with soft, painted bubbles, so it is a harder case for bubble detection than typical black-and-white manga. It is not a substitute for real manga and webtoon pages (see section 5).

## 3. Results

Run `worker/poc.ps1` and open `worker/out/report.html` to compare every page side by side: original, cleaned, Arabic, detection boxes and bubble areas.

### OCR by language

| Language | Result |
|---|---|
| Japanese | Dialogue read correctly. ザアアア (white on dark) was not detected and ドクン was read as カン; both are sound effects and kept anyway. |
| Chinese | Good, with minor punctuation slips. |
| English | Good, including the Bangers comic lettering. |
| Korean | Weak: 완벽해 read as 완혁해, 아무래도 as 아무래로, and 꿈도 was not detected. |

### Rendering

- **Demo scene:** from all four source languages, the result is close to the hand-lettered Arabic reference.
- **Pepper&Carrot:** text is removed cleanly and the Arabic is shaped and ordered correctly. A mechanical check (`poc/bidi_check.py`) confirmed the first word lands at the right edge.
- **Problems seen:**
  - In large soft bubbles, short lines come out small and low, because the flood fill only finds part of the bubble.
  - On the Chinese page 1, «هممم» is printed over leftover original text that the sweep missed.
  - The missed Korean 꿈도 stays on the page untranslated.

### Translation with Gemini

Run on 16 December 2026 with `gemini-3.5-flash-lite`, formal Arabic style, no glossary. Output is in `worker/out-gemini/report.html`.

**Model availability:** `gemini-2.5-flash-lite` returns 404 for new projects ("no longer available to new users"). The default is now `gemini-3.5-flash-lite`; `gemini-3.1-flash-lite` also works.

**Cost and speed**

| Measure | Result |
|---|---|
| Tokens per page | 280–380 in, 48–202 out, no thinking tokens |
| Cost per page | $0.0002–0.0006, average about $0.0004 |
| All 16 pages | about $0.006 |
| Per 1,000 pages | about $0.40 (more for dense pages, and once a glossary and the previous page are sent) |
| Time per request | 1.6–5.4 s |
| Errors | Temporary 503s from Google; one in the final run, fixed by an automatic retry |

**Quality**

Good:
- Short dialogue in Pepper&Carrot is fluent and natural in all four source languages.
- It corrects OCR mistakes from context. The Korean misread 완혁해 still became «مثالي» (perfect), and 꾸지 마 with the missed 꿈도 still became «لا تحلم بذلك» (don't even dream of it).
- It marks the Chinese credit line and the URL as text to keep, so they are not rewritten.

Problems, mostly on the demo scene:
- **Gender of the person spoken to.** Arabic marks it, and the source languages usually don't. Suad was addressed as male («أأنتَ هو؟», «ألستَ… أنتَ يا سعاد؟»). Majdy was addressed as female («أُنتظركِ… يا مجدي»).
- **Names.** 马吉迪 became «ماجد» instead of «مجدي».
- **Mistranslations.** 嘘だろ (no way!) became «أمزح!» (I'm joking!). The English "NO WAY… IT'S YOU" became «لا يقصد…» (meaningless), partly because OCR read it as "IT'S OU".
- **Typos.** «أردك» in place of «أنتظرك», and «ظليتُ» is colloquial inside formal text.

### Second round: character list, speaker and addressee, and a stronger model

Changes to the translation request:
- **Character list** (`worker/test-pages/glossary.json`): each character's Arabic name, gender and a one-line description, sent with every page. In production this is the project glossary.
- **Speaker and addressee first.** The response schema now asks, for each block, who is speaking and who is being addressed (with gender) before the Arabic. With the list alone, Flash-Lite gave Pepper's cat Pepper's gender («إياكِ!», «لا تحلمي»). With this step, every speaker and addressee came out right.
- **Previous page** only from the same chapter in the same language.
- **Cleanup:** stray letters from other scripts (a Georgian ფ) and a stray alef after the final punctuation are removed. Tashkeel is kept, because it can be the only mark of gender (أنتِ).
- **Retries** on 429, 5xx and timeouts.

| | Flash-Lite 3.5 | Flash 3.6, thinking "low" |
|---|---|---|
| Names and genders on the demo scene | All correct | All correct |
| Natural Arabic | Mostly; some stiff lines («أمستحيل هذا!») | Natural throughout («أمعقول... أهذه أنتِ يا سعاد؟», «أتمزحين معي؟!») |
| Spelling mistakes in 37 lines | About 4 («أمنتظرك», «أُنتظرك») | 1 («لا تعقلي») |
| Mistakes left | A word dropped by OCR leads to guesses («لا تنم!») | One gender slip on the cat («سعيدة؟!»), the same OCR guesses («لا تعطس!») |
| Tokens per page | 701 in, 170 out | 701 in, 175 out (thinking 0) |
| Cost per page | about $0.0006 | about $0.0012, about $0.0024 from 1 January 2027 |
| Per 1,000 pages | about $0.65 | about $1.20, about $2.40 from 2027 |
| Time per page | 2–6 s | 2–8 s normally, up to 206 s when Google was overloaded |

Notes:
- `gemini-3.5-flash` timed out and is no longer on the pricing page. `gemini-3.8-flash` (same price as 3.6) returned "overloaded" on every try and could not be tested.
- Flash models think by default, about 1,000 thinking tokens for one sentence, all billed as output. `GEMINI_THINKING=low` brought it to zero on 3.6 Flash, with good quality.
- Words the OCR misses cannot be translated: the model guesses around them. Better OCR (Korean especially) matters as much as the model.

**Decision (16 December 2026):** 3.6 Flash with low thinking is the default model, and Flash-Lite is the fallback. Each page tries Flash twice, then switches to Flash-Lite. Gemini is good enough to build on. The backend must send the character list with every page, and the production worker needs a fallback model, because both models returned "overloaded" errors several times during testing. A native reader should still review both outputs (`worker/out-gemini-flash/report.html` and `worker/out-gemini-glossary/report.html`).

## 4. Speed and memory

Times exclude translation. "First page" includes loading the OCR model for that language.

| Setup | Startup | Peak memory | Pages (Japanese) |
|---|---|---|---|
| 24 CPUs, all languages | 19.7 s | 3345 MB | 2–5 s; first page per language 12–17 s |
| 2 CPUs, 4 GB | 19.2 s | 2365 MB | 9.6 (first) / 4.7 / 3.2 / 6.1 s |
| 1 CPU, 2 GB | 18.8 s | 2318 MB | 11.5 (first) / 6.4 / 3.7 / 8.9 s |

Detection takes about 2.7–3 s per page on 1–2 CPUs and is the steadiest cost. LaMa adds 1–3.5 s on pages with text over artwork.

**Important for deployment:** before thread pinning, the same limited containers took 18–153 s per page (2 CPUs) and 73–343 s (1 CPU). The libraries start one thread per host CPU, not per container CPU, and fight each other. Production must set `WORKER_THREADS` (and `OMP_NUM_THREADS`) to the container's CPU count. `poc.ps1 -Cpus` does this.

**Memory:** 2 GB is too tight. One language already peaks at 2.3 GB. The 2 GB run did finish, but with no room left for a second language or a larger page. Plan for 4 GB per worker, or load only the languages a job needs.

## 5. Open issues

| Issue | Proposed next step |
|---|---|
| Translation quality and cost unknown | Add `GEMINI_API_KEY` to `worker/.env` and run `poc.ps1 -Translator gemini`. Record tokens per page and have a native reader compare against the official Arabic. |
| Korean OCR weak | Try the Korean server model if one is published, or a dedicated Korean OCR model. |
| Soft bubbles: Arabic small and low | Better bubble segmentation (a bubble segmentation model, or flood fill on a smoothed image). |
| Residue missed in some bubbles | Widen the sweep, or inpaint the whole detected line box instead of the glyph mask. |
| No real manga or webtoon pages | Collect a few licensed or public-domain pages: black-and-white manga, a long-strip webtoon, and pages with dense sound effects. |
| No baseline | Run manga-image-translator on the same pages for comparison, and try comic-text-detector against PaddleOCR detection. |
| Font choice | Compare Tajawal and Cairo with a native reader (`run.py --font`). |

## 6. How to run

```powershell
# Stand-in translations (no key needed)
./worker/poc.ps1

# Real translation: put GEMINI_API_KEY=... in worker/.env first (it is git-ignored)
./worker/poc.ps1 -Translator gemini

# Simulate a small server
./worker/poc.ps1 -Cpus 2 -Memory 4g
```

Output goes to `worker/out/`: per-page images, `blocks.json`, `metrics.json` and `report.html`. More detail is in `worker/README.md`.
