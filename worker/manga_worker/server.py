"""The worker's web service, called only by the backend (Render private network).

    POST /extract  { image_key, source_language }  -> { language, blocks: [ { id, text, box, vertical, polys, confidence } ] }
    POST /render   { image_key, output_key, blocks, translations: [ { id, arabic, keep_original } ] } -> { output_key }
    GET  /health

The worker is stateless: /extract returns each block's line outlines ("polys") and the backend sends
the blocks back to /render unchanged. Images are read and written in the shared storage by key.
Requests run one at a time: the models use every CPU the container has (WORKER_THREADS).

Run: uvicorn manga_worker.server:app --port 8000
"""
import hmac
import io
import logging
import os
import threading
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from PIL import Image
from pydantic import BaseModel

from .detect import Block, Line
from .pipeline import Worker
from .storage import ImageNotFound, storage_from_env

LANGUAGES = {"auto", "ja", "ko", "zh", "en"}
JPEG_QUALITY = 92
# Webtoon strips are tall but narrow; this still refuses decompression bombs.
Image.MAX_IMAGE_PIXELS = 60_000_000

# Own handler: PaddleOCR configures the root logger first, which makes logging.basicConfig a no-op.
log = logging.getLogger("manga_worker")
log.setLevel(logging.INFO)
log.propagate = False
_handler = logging.StreamHandler()
_handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
log.addHandler(_handler)

state = {}
busy = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    t = time.perf_counter()
    state["worker"] = Worker()
    state["storage"] = storage_from_env()
    log.info("worker ready in %.1fs (%d threads)", time.perf_counter() - t, state["worker"].threads)
    yield


app = FastAPI(title="Manga3arabi worker", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def check_key(x_worker_key: str | None = Header(default=None)):
    expected = os.environ.get("WORKER_API_KEY", "")
    if expected and not hmac.compare_digest((x_worker_key or "").encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="bad worker key")


class ExtractRequest(BaseModel):
    image_key: str
    source_language: str = "auto"


class RenderTranslation(BaseModel):
    id: int
    arabic: str = ""
    keep_original: bool = False


class RenderRequest(BaseModel):
    image_key: str
    output_key: str
    blocks: list[dict]
    translations: list[RenderTranslation]


def run_models(job):
    """Run a model call on the worker, one page at a time.

    Paddle's native predictor can fail with a bare "std::exception" and then stay broken for
    every later call. When that happens, load the models again and retry the page once.
    """
    with busy:
        try:
            return job(state["worker"])
        except RuntimeError:
            log.exception("model call failed; reloading the models and retrying once")
            t = time.perf_counter()
            state["worker"] = Worker()
            log.info("models reloaded in %.1fs", time.perf_counter() - t)
            return job(state["worker"])


def load_image(key):
    try:
        data = state["storage"].read(key)
    except ImageNotFound:
        raise HTTPException(status_code=404, detail="image not found") from None
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None
    try:
        with Image.open(io.BytesIO(data)) as image:
            return np.asarray(image.convert("RGB"))
    except (OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=422, detail=f"unreadable image: {error}") from None


@app.get("/health")
def health():
    return {"status": "ok" if "worker" in state else "starting"}


# Plain "def" endpoints run in FastAPI's thread pool; the lock keeps one page at a time.
@app.post("/extract", dependencies=[Depends(check_key)])
def extract(request: ExtractRequest):
    if request.source_language not in LANGUAGES:
        raise HTTPException(status_code=400, detail="unknown source_language")
    image = load_image(request.image_key)
    t = time.perf_counter()
    blocks, items, info = run_models(lambda worker: worker.extract(image, request.source_language))
    out = []
    for item, block in zip(items, blocks):
        out.append({
            "id": item["id"],
            "text": item["text"],
            "confidence": item["confidence"],
            "box": item["box"],
            "vertical": block.vertical,
            "polys": [[[round(float(x), 1), round(float(y), 1)] for x, y in line.poly] for line in block.lines],
        })
    log.info("extract %s: %s, %d blocks, %.1fs", request.image_key, info["language"], len(out), time.perf_counter() - t)
    return {"language": info["language"], "blocks": out, "timings": {k: round(v, 2) for k, v in info["timings"].items()}}


@app.post("/render", dependencies=[Depends(check_key)])
def render(request: RenderRequest):
    image = load_image(request.image_key)
    try:
        blocks = [
            Block(lines=[Line(poly=np.asarray(p, dtype=np.float32), score=1.0) for p in b["polys"]],
                  vertical=bool(b.get("vertical", False)))
            for b in request.blocks
        ]
        ids = [int(b["id"]) for b in request.blocks]
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=400, detail="blocks must be the ones /extract returned") from None
    if any(len(block.lines) == 0 for block in blocks):
        raise HTTPException(status_code=400, detail="a block has no lines")

    by_id = {t.id: t for t in request.translations}
    # pipeline.render expects one entry per block: None leaves the block untouched.
    translations = [
        {"ar": by_id[i].arabic, "sfx": by_id[i].keep_original} if i in by_id else None
        for i in ids
    ]

    t = time.perf_counter()
    _, arabic, info = run_models(lambda worker: worker.render(image, blocks, translations))
    buffer = io.BytesIO()
    Image.fromarray(arabic).save(buffer, format="JPEG", quality=JPEG_QUALITY)
    try:
        state["storage"].write(request.output_key, buffer.getvalue(), "image/jpeg")
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None

    lettered = [{"size": i["size"], "fits": i["fits"], "in_bubble": i["in_bubble"]} if i else None for i in info["letter"]]
    log.info("render %s: %d blocks, %.1fs", request.output_key, len(blocks), time.perf_counter() - t)
    return {"output_key": request.output_key, "blocks": lettered,
            "timings": {k: round(v, 2) for k, v in info["timings"].items()}}
