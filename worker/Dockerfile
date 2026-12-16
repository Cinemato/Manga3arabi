# Manga3arabi image worker: text detection, OCR, text removal and Arabic rendering.
# CPU only. Serves /extract and /render to the backend (Render private service); models are
# downloaded into the image at build time (warmup.py).
FROM python:3.11-slim

# libfribidi0 + libraqm0: Pillow's Raqm layout engine (Arabic shaping and right-to-left order).
# libgl1, libglib2.0-0, libgomp1: OpenCV and PaddlePaddle runtime libraries.
RUN apt-get update && apt-get install -y --no-install-recommends \
        libfribidi0 libraqm0 libgl1 libglib2.0-0 libgomp1 curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Open-licensed (SIL OFL) Arabic fonts to compare for lettering.
RUN mkdir -p /fonts \
    && curl -fsSL -o /fonts/Cairo.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf" \
    && curl -fsSL -o /fonts/Tajawal-Bold.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-Bold.ttf" \
    && curl -fsSL -o /fonts/Tajawal-ExtraBold.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-ExtraBold.ttf"

WORKDIR /app
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY warmup.py .
RUN python warmup.py

COPY manga_worker ./manga_worker
COPY poc ./poc

# Render sets PORT. WORKER_THREADS should match the plan's CPUs (thread pools otherwise size
# themselves from the host and oversubscribe the container; see docs/phase3-proof-of-concept.md).
ENV PYTHONUNBUFFERED=1 FONT_DIR=/fonts FileStorage__LocalPath=/storage
EXPOSE 8000
CMD ["/bin/sh", "-c", "exec uvicorn manga_worker.server:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
