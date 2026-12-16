"""OCR: manga-ocr for Japanese (reads a whole block, vertical or horizontal, in one pass);
PaddleOCR PP-OCRv5 recognition for Chinese, Korean and English (line by line)."""
import numpy as np
from PIL import Image

PADDLE_REC_MODELS = {
    "zh": "PP-OCRv5_server_rec",
    "en": "PP-OCRv5_server_rec",
    "ko": "korean_PP-OCRv5_mobile_rec",
}
JOINER = {"zh": "", "ja": "", "ko": " ", "en": " "}


def _crop(image_rgb, box, pad):
    h, w = image_rgb.shape[:2]
    x0, y0, x1, y1 = box
    x0, y0 = max(0, int(x0 - pad)), max(0, int(y0 - pad))
    x1, y1 = min(w, int(x1 + pad)), min(h, int(y1 + pad))
    return image_rgb[y0:y1, x0:x1]


class Reader:
    def __init__(self, lang, threads=None):
        self.lang = lang
        if lang == "ja":
            from manga_ocr import MangaOcr

            self.manga_ocr = MangaOcr()
        else:
            from paddleocr import TextRecognition

            self.rec = TextRecognition(model_name=PADDLE_REC_MODELS[lang], device="cpu", cpu_threads=threads or 8)

    def read(self, image_rgb, block):
        """Return (text, confidence or None)."""
        if self.lang == "ja":
            # manga-ocr reads a vertical block (several columns) well in one pass, but drops lines
            # from multi-line horizontal blocks, so those are read line by line.
            if block.vertical or len(block.lines) == 1:
                crop = _crop(image_rgb, block.box, pad=block.thickness * 0.25)
                return self.manga_ocr(Image.fromarray(crop)).strip(), None
            parts = [self.manga_ocr(Image.fromarray(_crop(image_rgb, l.box, pad=l.thickness * 0.2))).strip() for l in block.lines]
            return "".join(parts), None

        crops = []
        for line in block.lines:
            crop = _crop(image_rgb, line.box, pad=line.thickness * 0.15)
            if block.vertical:
                crop = np.ascontiguousarray(np.rot90(crop, k=1))  # top-to-bottom column becomes a left-to-right row
            crops.append(crop[:, :, ::-1])  # PaddleOCR expects BGR
        texts, scores = [], []
        for result in self.rec.predict(crops, batch_size=len(crops)):
            texts.append(result["rec_text"].strip())
            scores.append(float(result["rec_score"]))
        text = JOINER[self.lang].join(t for t in texts if t)
        return text, (float(np.mean(scores)) if scores else None)
