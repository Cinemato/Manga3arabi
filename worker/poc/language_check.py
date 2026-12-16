"""Checks automatic language detection on the test pages (the filename prefix is the truth):

    python -m poc.language_check /data/test-pages/peppercarrot/*.jpg /data/test-pages/scene/*.png
"""
import glob
import os
import sys

import numpy as np
from PIL import Image

from manga_worker.detect import group_lines
from manga_worker.language import SAMPLE_BLOCKS, _read, guess_language, script_counts
from manga_worker.pipeline import Worker

TRUTH = {"ja": "ja", "kr": "ko", "cn": "zh", "en": "en"}


def main():
    paths = sorted(p for pattern in sys.argv[1:] for p in glob.glob(pattern))
    worker = Worker()
    right = 0
    for path in paths:
        name = os.path.basename(path)
        truth = TRUTH.get(name.split("_")[0])
        if truth is None:
            continue
        image = np.asarray(Image.open(path).convert("RGB"))
        groups = group_lines(worker.detector.lines(np.ascontiguousarray(image[:, :, ::-1])))
        sample = sorted(groups, key=lambda b: (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]), reverse=True)[:SAMPLE_BLOCKS]
        general, general_conf = _read(worker.reader("zh"), image, sample)
        korean, korean_conf = _read(worker.reader("ko"), image, sample)
        guess = guess_language(image, groups, worker.reader)
        right += guess == truth
        print(f"{'OK ' if guess == truth else 'BAD'} {name[:38]:38} truth={truth} guess={guess}")
        print(f"    general {general_conf:.2f} {script_counts(general)} {general[:50]!r}")
        print(f"    korean  {korean_conf:.2f} {script_counts(korean)} {korean[:50]!r}")
    print(f"{right} right")


if __name__ == "__main__":
    main()
