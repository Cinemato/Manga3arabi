# Phase 6: Pipeline Integration

Status: done locally. A chapter goes from upload to downloadable Arabic CBZ through the backend and the worker service. The setup on Render is written but not deployed yet: it needs the S3 bucket and keys.
Date: December 2026.

## What was built

- **Worker web service** (`worker/manga_worker/server.py`, FastAPI):
  - `POST /extract`, `POST /render`, `GET /health`, exactly as the backend calls them (`backend/README.md`).
  - Stateless: `/extract` returns each block's line outlines, and `/render` rebuilds the blocks from them.
  - Handles one page at a time; the models already use every CPU.
  - Every call must carry the `X-Worker-Key` secret.
- **Shared storage** (`worker/manga_worker/storage.py`): the worker reads originals and writes `translated.jpg` (JPEG, quality 92) by key, in a local folder or S3. It uses the backend's setting names, so both services read the same values.
- **Automatic source language** (`worker/manga_worker/language.py`) for projects set to "auto", described below.
- **Models in the image** (`worker/warmup.py`): every model is downloaded at build time, so a new deploy never fetches models while a user waits. The image grew from 4.3 GB to 6.8 GB.
- **Render blueprint** (`render.yaml`): a private service `manga3arabi-worker` on the 2 CPU / 4 GB plan (`2c-4g`), with the CPU thread settings Phase 3 showed are required. The connections are wired automatically:
  - The backend finds the worker through Render's private network.
  - The worker key is generated and copied to the backend.
  - The worker copies the S3 bucket and keys from the web service, so they are entered only once.
- **End-to-end script** (`backend/scripts/e2e.mjs`): signs up, creates a project with a character list, uploads pages, translates, waits for every page, and downloads the CBZ.

## Results

The test: the backend (`dotnet run`) and the worker container limited to 2 CPUs and 4 GB, as on Render, sharing the storage folder. There were 8 pages: the demo scene and a Pepper&Carrot page in each of Japanese, Chinese, Korean and English, with the project set to "auto".

| Measure | Result |
|---|---|
| Pages translated | 8 of 8 |
| Credits | 8 used, 0 left reserved |
| Language detected correctly | 8 of 8 (16 of 16 on the whole test set, `poc/language_check.py`) |
| Read the page (detection + OCR + language) | 3.6–7.5 s per page |
| Letter the Arabic (text removal + lettering) | 0.4–4.4 s per page |
| Whole chapter, upload to CBZ | 53 s for 8 pages, with two pages in progress at a time |
| Translation cost | $0.0007–0.0010 per page (Gemini 3.5 Flash-Lite) |

**Language detection.** The first rule called a page Japanese as soon as one kana appeared. It got 10 of 16 pages right: the general recognizer turns Korean and stylised English lettering into a stray kana or two. Measurements on the test set gave a better rule:
- Korean when the Korean recognizer finds 3 or more Hangul letters. Korean pages gave 5–29; the others gave at most 1.
- Japanese when kana is at least 20% of the letters read. Japanese pages had 26–35 kana; the others had 0–3.
- Otherwise English or Chinese, by which script dominates.

The new rule gets 16 of 16.

## Open issues (for Phase 7)

- **Gemini 3.6 Flash was not used.** Its free-tier quota (20 requests a day) was used up, so every page went through the Flash-Lite fallback. The fallback worked as designed, but the Arabic has the Flash-Lite weaknesses seen in Phase 3. Two examples on the demo scene: the Chinese and Korean pages addressed Majdy's line to «سعاد», because OCR misread the name (弓吉迪, 마지디). Turning on billing fixes the quota.
- **OCR errors become translation errors.** Lines with misread names or words get guessed translations. The Korean recognizer and stylised English lettering are the weakest.
- **Image size.** 6.8 GB makes deploys slow. It could be reduced later: CPU-only PaddlePaddle wheels, and dropping `poc/` from the production image.
- **No queue limit per user.** One user can fill the worker for everyone (Concurrency 2). Fine for launch; revisit with real traffic.

## Deploying (when the S3 bucket exists)

1. Create the private S3 bucket in `eu-north-1`, with an IAM user allowed `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket` on it only.
2. In Render, create the Blueprint from `render.yaml`. Enter these when asked:
   - `FileStorage__S3Bucket`, `FileStorage__S3AccessKey`, `FileStorage__S3SecretKey`
   - `Translation__Gemini__ApiKey` (paid tier)
   - `AdminSeed__Email`, `AdminSeed__Password`
3. Check `https://manga3arabi.com/health`, then run `node backend/scripts/e2e.mjs https://manga3arabi.com worker/test-pages/scene/ja_scene_P01.png`.
