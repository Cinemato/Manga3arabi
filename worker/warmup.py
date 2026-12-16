"""Downloads every model into the image at build time, so a fresh deploy serves its first page
without fetching anything. Standalone on purpose (library calls only): code changes in
manga_worker/ then do not invalidate this slow Docker layer.

Keep in step with manga_worker/detect.py, ocr.py (PADDLE_REC_MODELS) and clean.py (LAMA_URL).
"""
import os

from paddleocr import TextDetection, TextRecognition

TextDetection(model_name="PP-OCRv5_server_det", device="cpu")
for name in ("PP-OCRv5_server_rec", "korean_PP-OCRv5_mobile_rec"):
    TextRecognition(model_name=name, device="cpu")

from manga_ocr import MangaOcr  # noqa: E402

MangaOcr()

import torch  # noqa: E402

LAMA_URL = "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt"
path = os.path.join(os.path.expanduser("~/.cache/manga3arabi"), "big-lama.pt")
if not os.path.exists(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    torch.hub.download_url_to_file(LAMA_URL, path)
print("models ready")
