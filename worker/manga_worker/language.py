"""Source language for projects set to "auto".

Read the largest blocks twice: with the general PP-OCRv5 recognizer (Chinese, English, Japanese with
kana, no Hangul) and with the Korean one. Measured on the test pages (poc/language_check.py):
- The Korean recognizer finds 5-29 Hangul letters on Korean pages, at most 1 on the others.
- The general recognizer turns Hangul and stylised Latin lettering into a stray kana or two, while
  real Japanese pages give 26-35 kana. So kana must be a real share of the text, not just present.
- Vertical text is no sign of Japanese: Chinese pages have vertical bubbles too.
"""
import re

KANA = re.compile(r"[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9f]")
HAN = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]")
HANGUL = re.compile(r"[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]")
LATIN = re.compile(r"[A-Za-z]")

SAMPLE_BLOCKS = 6


def script_counts(text):
    return {
        "kana": len(KANA.findall(text)),
        "han": len(HAN.findall(text)),
        "hangul": len(HANGUL.findall(text)),
        "latin": len(LATIN.findall(text)),
    }


def _read(reader, image_rgb, blocks):
    texts, scores = [], []
    for block in blocks:
        text, score = reader.read(image_rgb, block)
        texts.append(text)
        if score is not None:
            scores.append(score)
    return "".join(texts), (sum(scores) / len(scores) if scores else 0.0)


def decide(general, korean):
    """general, korean: script counts of the same blocks read by each recognizer."""
    if korean["hangul"] >= 3:
        return "ko"
    letters = general["kana"] + general["han"] + general["latin"]
    if letters == 0:
        return "en"
    if general["kana"] / letters >= 0.2:
        return "ja"
    if general["latin"] > general["han"]:
        return "en"
    return "zh"


def guess_language(image_rgb, blocks, reader_for):
    """blocks: grouped text blocks (any order). reader_for(lang) returns an ocr.Reader."""
    if not blocks:
        return "en"
    sample = sorted(blocks, key=lambda b: (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]), reverse=True)[:SAMPLE_BLOCKS]
    general, _ = _read(reader_for("zh"), image_rgb, sample)
    korean, _ = _read(reader_for("ko"), image_rgb, sample)
    return decide(script_counts(general), script_counts(korean))
