# Phase 1: Technical Research

Status: recommendations for the Phase 3 proof of concept. Nothing here is final until the proof of concept produces good Arabic pages.
Date: December 2026.

## Summary

| Pipeline step | Recommended for the proof of concept | License (code / model) | Main risk |
|---|---|---|---|
| Text detection | comic-text-detector (via manga-image-translator's weights), compared against PaddleOCR detection | GPL-3.0 / unclear | GPL code, unclear weight license |
| OCR: Japanese | manga-ocr | Apache-2.0 / Apache-2.0 | Trained on Manga109-s (see legal notes) |
| OCR: Korean, Chinese, English | PaddleOCR 3 (PP-OCRv5) | Apache-2.0 / Apache-2.0 | Korean needs the separate multilingual model |
| Text removal and background | LaMa (big-lama) | Apache-2.0 / Apache-2.0 (per mirrors) | Slow on CPU for large pages |
| Translation | Gemini Flash-Lite behind our own provider interface | Paid API | Arabic quality must be tested |
| Arabic rendering | Pillow with Raqm (HarfBuzz + FriBiDi) | MIT-style / LGPL (system libs) | Must confirm Raqm is active in the Docker image |
| Reference only | manga-image-translator | GPL-3.0 | Use to benchmark, not to copy into our code |

Recommended order for Phase 3: get Japanese working end to end first (detection, manga-ocr, LaMa, Gemini, Pillow rendering). Then add Korean and Chinese through PaddleOCR.

## 1. The reference: manga-image-translator

[manga-image-translator](https://github.com/zyddnys/manga-image-translator) already does the whole pipeline: detection, OCR, translation, inpainting and typesetting. It is the closest thing to what Manga3arabi needs.

- **License: GPL-3.0.** Aggregators and the Hugging Face mirror both list GPL-3.0. The LICENSE file on the main branch still needs a direct check.
- **What GPL-3.0 means for us.** GPL obligations apply when software is distributed. Running GPL code on our own server and only returning images to users is usually not distribution. AGPL would be different, but this is GPL-3.0. That makes server-side use plausible. It is still a legal question, not an engineering one, so it goes to the legal review before launch.
- **How to use it.** In Phase 3, run it as a baseline on the same test pages, so our results have something to be compared against. Do not copy its code into Manga3arabi. Build our pipeline from the permissively licensed parts below, so the legal question stays small.
- **Arabic.** Its typesetting was not built with Arabic shaping as a focus. Our rendering step will be our own regardless.

Related desktop tools, [BallonsTranslator](https://sourceforge.net/mirror/ballonstranslator/) (GPL-3.0) and [Koharu](https://opencollective.com/koharu) (license not confirmed), are useful to look at for ideas such as bubble segmentation. They are not candidates to embed.

## 2. Text detection

**[comic-text-detector](https://www.GitHub.com/dmMaze/comic-text-detector)** is a detector trained specifically on manga and comics. It finds text blocks and bubble regions, including vertical Japanese text.

- Code: GPL-3.0 (per aggregator and mirror).
- Weights: not in the repo. They come from a manga-image-translator release, and their license was not verified.
- Maintenance: last push August 2023.

**PaddleOCR detection** (Apache-2.0) is the permissive alternative. It finds text lines well, but it does not know about speech bubbles. We would group nearby lines into blocks ourselves.

**Recommendation:** in Phase 3, test both on the same pages. If PaddleOCR detection plus our own line grouping gets close to comic-text-detector, prefer it for licensing reasons. If comic-text-detector is clearly better, its license and weights go to legal review before production.

## 3. OCR

**Japanese: [manga-ocr](https://huggingface.co/kha-white/manga-ocr-base).** Built for manga: vertical text, furigana and stylized fonts. Model card license: Apache-2.0. Runs on CPU.

**Korean, Chinese, English: [PaddleOCR 3](https://pypi.org/project/paddleocr/) (PP-OCRv5).**
- Apache-2.0 ([technical report](https://arxiv.org/abs/2507.05595), [model card](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec/blob/main/README.md)).
- The default model covers Simplified and Traditional Chinese, English and Japanese.
- Korean needs the separate [multilingual model](https://paddlepaddle.github.io/PaddleOCR/main/en/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.html).
- A newer PP-OCRv6 has been released. It was not evaluated here.

**Fallback:** if OCR quality is poor on stylized lettering, send the cropped text region (not the whole page) to the vision-capable Gemini model. Use this only for low-confidence regions, to keep costs down.

## 4. Text removal and background reconstruction

**[LaMa](https://github.com/advimman/lama) (big-lama).** The standard open model for filling in removed regions. Mirrors list Apache-2.0 with commercial use allowed ([example](https://huggingface.co/smartywu/big-lama)), but the upstream LICENSE needs a direct check.

- Most speech bubbles have a plain white interior. For those, a simple fill (paint the text mask white) is enough, and it costs almost nothing.
- Use LaMa only for text over artwork: narration over backgrounds, and later sound effects. This cuts processing time a lot.
- LaMa on CPU is slow on full-resolution pages. Run it on a crop around each text region, not on the whole page.

## 5. Translation provider

Prices from the [official Gemini API pricing page](https://ai.google.dev/gemini-api/docs/pricing), paid tier, USD per 1M tokens:

| Model | Input | Output |
|---|---|---|
| Gemini 2.5 Flash-Lite | $0.10 | $0.40 |
| Gemini 3.1 Flash-Lite | $0.25 | $1.50 |
| Gemini 3.5 Flash-Lite | $0.30 | $2.50 |

The Batch API halves these prices, but it is not suitable for interactive progress. A free tier exists for testing.

DeepSeek is a possible low-cost alternative. Its prices changed several times in 2026 and now vary between peak and off-peak hours ([official page](https://api-docs.deepseek.com/quick_start/pricing), [InfoWorld report](https://www.infoworld.com/article/4209439/deepseek-raises-some-v4-prices-by-more-than-10x-as-ai-demand-strains-capacity.html)). It belongs in the Phase 3 comparison, not as the default.

**Estimated cost per page.** Assume about 10 text regions, a prompt with glossary and surrounding context of about 1,500 input tokens, and about 600 output tokens. Arabic uses more tokens than English.

| Model | Per page | Per 20-page chapter |
|---|---|---|
| Gemini 2.5 Flash-Lite | about $0.0004 | about $0.008 |
| Gemini 3.1 Flash-Lite | about $0.0013 | about $0.03 |

These are estimates. Phase 3 should log real token counts.

**How to call it:**
- Send all text from a page in one request, in reading order, with speaker and bubble IDs. Never send one fragment at a time.
- Include the previous page's dialogue and the project glossary (character names, terms) for consistency.
- Ask for structured JSON output (bubble ID to Arabic text), so results map back to bubbles reliably.
- Put the Arabic style (Modern Standard, Casual, Egyptian, Gulf) in the instructions.

**Where the provider lives:** in the ASP.NET backend, behind one small interface (`ITranslationProvider` with a Gemini implementation). The backend already holds the project, glossary, previous pages and credits, and it keeps the API key in one place. This is the one abstraction the brief explicitly allows, because providers really do need to be switchable.

## 6. Arabic text rendering

This is the part that makes or breaks the product.

**Use Pillow with the Raqm layout engine.** Raqm uses HarfBuzz for letter shaping (connected letters, ligatures) and FriBiDi for right-to-left ordering.
- Pillow uses Raqm automatically when it is available ([Pillow ImageFont docs](https://pillow.readthedocs.io/en/latest/reference/ImageFont.html)).
- Pillow wheels include libraqm but load FriBiDi from the system at runtime. So the Docker image must install `libfribidi0` (and `libraqm0` to be safe).
- The worker must check `PIL.features.check_feature("raqm")` at startup and refuse to run without it.

**Do not also use `arabic-reshaper`.** Reshaping text that Raqm already shapes corrupts it.

**Fitting text into bubbles** is our own code, kept simple:
1. Take the bubble mask from detection and find its usable inner area. Bubbles are oval, so use a shrunken inner rectangle, or row-by-row widths of the mask.
2. Wrap words for a given font size, measuring each line with `font.getbbox(text, direction="rtl", language="ar")`.
3. Binary-search the largest font size whose wrapped block fits. Stop at a minimum readable size and flag the bubble if it still does not fit.
4. Center each line and draw it right-to-left.

**Fonts:** open-licensed (SIL OFL) Arabic fonts that are clean and bold at small sizes. Candidates for Phase 3: Cairo Bold, Noto Sans Arabic Bold, Tajawal Bold. Lalezar, a display font, is kept for sound effects later.

**Pango** handles the same work. It is a heavier dependency (GTK stack) with no clear benefit over Pillow and Raqm here, so it is not recommended.

## 7. Architecture

The full pipeline is too heavy for the 512 MB web service in `render.yaml`, so the Python part is a separate service.

- **Python worker:** a small FastAPI app on a Render private service, reachable only from our backend over Render's private network. It has two endpoints:
  - `POST /extract`: page image S3 key in, detected regions and OCR text out (JSON).
  - `POST /render`: page key, regions and Arabic text in; it writes the finished image to S3 and returns its key.
- **ASP.NET backend with Hangfire:** one job per page. It calls `/extract`, translates through `ITranslationProvider`, calls `/render`, updates the page status, and charges the credit only on success.
- **Why two calls instead of one:** translation needs project context (glossary, previous pages) that lives in the database, and credits must stay server-side. The worker stays stateless and only does image work.
- **Images never go to the AI provider by default.** Only text does. The vision fallback for low-confidence OCR sends a cropped region, and this must be disclosed in the privacy policy.

**Memory:** PyTorch on CPU plus detection, manga-ocr and LaMa need roughly 2 to 4 GB of RAM. The worker needs a larger Render plan than the web service. Phase 3 should measure actual memory and time per page before a plan is chosen.

**GPU:** not needed to start. Phase 3 measures CPU time per page. Revisit only if a 20-page chapter takes unacceptably long on CPU.

## 8. Legal notes for review before launch

1. **manga-image-translator and comic-text-detector are GPL-3.0.** Server-side use is likely fine, but confirm before relying on them in production.
2. **Training data.** manga-ocr's model card lists training on Manga109-s. The Manga109 dataset has its own terms that restrict commercial use. An Apache license on the weights may not settle whether a commercial service can use a model trained on that data. The same question applies to any detector trained on Manga109. This needs a lawyer's answer, not an assumption.
3. **LaMa:** confirm the upstream LICENSE and that no research-only terms apply to the big-lama weights.
4. **AI provider terms:** confirm that Gemini's paid tier does not use our API data for training, and disclose the provider in the privacy policy.

## 9. What Phase 3 must measure

Use a test set of 15 to 20 pages:
- Japanese: vertical text, small dialogue, narration over art.
- Korean: webtoon strips.
- Chinese.
- English comics.
- Unusual bubble shapes.
- Pages with sound effects.

For each pipeline variant, record:
- Detection: missed or merged text regions.
- OCR: accuracy per language.
- Translation: quality judged by a native Arabic reader (meaning, tone, consistent names).
- Rendering: Arabic is correctly shaped and right-to-left; text fits the bubbles with no overflow and no tiny text.
- Seconds per page on CPU, peak memory, tokens and cost per page.
- Side by side with manga-image-translator's output on the same pages.

The proof of concept passes when a native reader finds the rendered Arabic pages natural to read.
