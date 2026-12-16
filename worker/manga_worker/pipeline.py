"""The two worker calls, mirroring the planned FastAPI endpoints:

- extract(page) -> blocks with their source text       (POST /extract)
- render(page, blocks, translations) -> Arabic page     (POST /render)

Translation happens between them (in production: in the backend).
"""
import os
import time

import numpy as np

from .clean import Lama, clean
from .detect import Detector, group_lines, reading_order
from .language import guess_language
from .ocr import Reader
from .render import letter, require_raqm

RIGHT_TO_LEFT_SOURCES = {"ja"}


class Worker:
    def __init__(self):
        require_raqm()
        # Thread pools default to the host's core count, which oversubscribes a CPU-limited container.
        self.threads = int(os.environ.get("WORKER_THREADS", os.cpu_count() or 1))
        import torch

        torch.set_num_threads(self.threads)
        self.detector = Detector(threads=self.threads)
        self.readers = {}
        self.lama = None

    def reader(self, lang):
        if lang not in self.readers:
            self.readers[lang] = Reader(lang, threads=self.threads)
        return self.readers[lang]

    def extract(self, image_rgb, lang):
        """lang: "ja", "ko", "zh", "en" or "auto". info["language"] is the language used."""
        timings = {}
        t = time.perf_counter()
        lines = self.detector.lines(np.ascontiguousarray(image_rgb[:, :, ::-1]))
        self.last_lines = lines
        groups = group_lines(lines)
        timings["detect"] = time.perf_counter() - t

        if lang == "auto":
            t = time.perf_counter()
            lang = guess_language(image_rgb, groups, self.reader)
            timings["language"] = time.perf_counter() - t
        blocks = reading_order(groups, lang in RIGHT_TO_LEFT_SOURCES)

        t = time.perf_counter()
        reader = self.reader(lang)
        kept, items = [], []
        for block in blocks:
            text, confidence = reader.read(image_rgb, block)
            letters = sum(c.isalpha() for c in text)
            if letters < 2 or (confidence is not None and confidence < 0.5):
                continue  # screentone specks, stray single characters, page numbers and dates
            items.append({"id": len(kept), "text": text, "confidence": confidence, "box": [round(v) for v in block.box],
                          "vertical": block.vertical, "lines": len(block.lines)})
            kept.append(block)
        timings["ocr"] = time.perf_counter() - t
        return kept, items, {"lines": len(lines), "timings": timings, "language": lang}

    def render(self, image_rgb, blocks, translations, font="cairo"):
        timings = {}
        # Sound effects and untranslated blocks keep their original lettering.
        to_clean = [b for b, tr in zip(blocks, translations) if tr and not tr.get("sfx") and tr.get("ar")]
        t = time.perf_counter()
        if self.lama is None and to_clean:
            self.lama = Lama()
        cleaned, clean_info = clean(image_rgb, to_clean, self.lama)
        timings["clean"] = time.perf_counter() - t

        t = time.perf_counter()
        drawn = [tr for tr in translations if tr and not tr.get("sfx") and tr.get("ar")]
        cleaned, arabic, letter_info = letter(cleaned, to_clean, drawn, clean_info, font)
        timings["letter"] = time.perf_counter() - t
        return cleaned, arabic, {"timings": timings, "clean": clean_info, "letter": letter_info}
