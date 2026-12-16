# Manga3arabi image worker

The Python side of the translation pipeline: find the text on a page, read it, remove it, and letter
the Arabic back in. In production it runs on Google Cloud Run (scales to zero when idle) and only the backend calls it
(`manga_worker/server.py`); translation lives in the backend. `poc/` keeps the Phase 3 test harness,
which still runs the whole pipeline, translation included. Phase 3 results:
[docs/phase3-proof-of-concept.md](../docs/phase3-proof-of-concept.md).

```
extract  (POST /extract)               translate (backend)        render  (POST /render)
page --> detect lines --> group into --> OCR --> Gemini, one -->   erase text --> find bubble --> letter Arabic
         (PP-OCRv5)       blocks            request per page       (fill / LaMa)   interior       (Pillow + Raqm)
```

| File | What it does |
|---|---|
| `manga_worker/detect.py` | PaddleOCR PP-OCRv5 line detection; our own grouping of lines into blocks and reading order |
| `manga_worker/ocr.py` | manga-ocr for Japanese; PaddleOCR recognition for Chinese, Korean, English |
| `manga_worker/clean.py` | Text removal: colour fill on plain backgrounds, LaMa (big-lama) on a crop elsewhere |
| `manga_worker/translate.py` | Gemini provider (structured JSON, one request per page) and a file-based stand-in |
| `manga_worker/render.py` | Bubble interior detection, leftover-ink sweep, Arabic wrapping and fitting, drawing |
| `manga_worker/pipeline.py` | `Worker.extract()` and `Worker.render()`, behind the two endpoints |
| `manga_worker/language.py` | Guesses the source language for projects set to "auto" |
| `manga_worker/storage.py` | Reads originals and writes results by key: local folder or S3 |
| `manga_worker/server.py` | The web service: `/extract`, `/render`, `/health` |
| `warmup.py` | Downloads every model into the image at build time |
| `poc/run.py` | Runs test pages, writes images, `blocks.json`, `metrics.json` and `report.html` |
| `poc/bidi_check.py` | Checks right-to-left word order mechanically |

## The service

```
POST /extract  { image_key, source_language: ja|ko|zh|en|auto }
            -> { language, blocks: [ { id, text, confidence, box, vertical, polys } ] }
POST /render   { image_key, output_key, blocks (as /extract returned them), translations: [ { id, arabic, keep_original } ] }
            -> { output_key, blocks: [ { size, fits, in_bubble } ], timings }
GET  /health
```

- **Stateless.** `/extract` returns each block's line outlines (`polys`), and `/render` rebuilds the blocks from them. Nothing is kept between calls.
- **Storage.** Images go through the storage both services share, with the backend's setting names: `FileStorage__Provider` (`Local` or `S3`), `FileStorage__LocalPath` (default `/storage`), `FileStorage__S3Bucket`, `FileStorage__S3Region`, `FileStorage__S3AccessKey`, `FileStorage__S3SecretKey`.
- **Auth.** When `WORKER_API_KEY` is set, every call must send it as `X-Worker-Key`. `deploy-cloudrun.ps1` generates it and prints it for the backend's `Worker__ApiKey`.
- **Deploy.** `.\worker\deploy-cloudrun.ps1 -Project <gcp-project>`; full steps in `docs/deployment.md`.
- **One page at a time.** The models already use every CPU (`WORKER_THREADS`).
- **Output.** Translated pages are saved as JPEG at quality 92.

Locally, next to the backend (`dotnet run` in `backend/`), sharing its storage folder:

```powershell
docker run --rm -p 8000:8000 -e WORKER_THREADS=4 -e OMP_NUM_THREADS=4 `
  -v "${PWD}\backend\src\Manga3arabi.Api\storage:/storage" manga3arabi-worker
node backend/scripts/e2e.mjs http://localhost:5080 worker/test-pages/scene/ja_scene_P01.png
```

## Running the Phase 3 harness

Everything runs in Docker (Linux), because Arabic shaping needs Pillow's Raqm with FriBiDi, which the
Windows Pillow build lacks. The image is CPU only, like the production service.

```powershell
docker build -t manga3arabi-worker worker            # once; about 4.3 GB
.\worker\poc.ps1                                      # all test pages, translations from worker/translations
.\worker\poc.ps1 -Cpus 2 -Memory 4g -Out out-2cpu     # as on a 2 CPU / 4 GB server
.\worker\poc.ps1 -Translator gemini                   # real translation (see below)
```

Results land in `worker/out/report.html` (original, text removed, Arabic, and the official Arabic
edition when one exists), plus `detect.jpg` and `areas.jpg` debug images per page.
Models download on first run into the `manga3arabi-model-cache` Docker volume.

### Real translation

Create `worker/.env` (git-ignored):

```
GEMINI_API_KEY=...
# Optional, these are the defaults:
GEMINI_MODEL=gemini-3.6-flash               # best Arabic in Phase 3 testing
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite # used when the main model is overloaded; empty to disable
GEMINI_THINKING=low                         # Flash models think heavily by default; not sent to Flash-Lite
```

Each page tries the main model twice (overload errors and timeouts), then switches to the fallback.
The model actually used is recorded per page in `metrics.json` (`model`, `fallback_used`).

Or per run: `.\worker\poc.ps1 -Translator gemini -Model gemini-3.5-flash-lite -Out out-lite`.

The character list for the test pages is `test-pages/glossary.json` (Arabic name, gender, description
per character). It is sent with every page; without it, the model gets genders and names wrong.

Without a key, `FileTranslator` reads `worker/translations/<page>.json`. Pages without a file get a
template holding the OCR text. The translations there now are hand-written stand-ins for testing the
image side, not model output.

### Thread pinning

PyTorch and Paddle size their thread pools from the host's core count, not the container's CPU quota.
On a CPU-limited server that oversubscribes badly. `WORKER_THREADS` (set by `poc.ps1 -Cpus`) pins them;
production must set it to the plan's CPU count.
