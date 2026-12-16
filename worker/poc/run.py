"""Phase 3 proof of concept: run test pages through the whole pipeline and write a report.

    python -m poc.run --pages "/data/test-pages/peppercarrot/ja_*.jpg" --out /data/out
    python -m poc.run --pages ... --translator gemini        (needs GEMINI_API_KEY)

The source language comes from the file name prefix (ja_, kr_/ko_, cn_/zh_, en_) or --lang.
For each page it writes original / cleaned / arabic images and the block data, then
out/report.html (side by side, with the official Arabic edition when one exists) and out/metrics.json.
"""
import argparse
import glob
import html
import json
import os
import re
import resource
import time

import numpy as np
import psutil
from PIL import Image

from manga_worker.pipeline import Worker
from manga_worker.translate import FileTranslator, GeminiTranslator

LANG_PREFIX = {"ja": "ja", "kr": "ko", "ko": "ko", "cn": "zh", "zh": "zh", "en": "en"}
# USD per 1M tokens (input, output incl. thinking), paid tier, from aistudio.google.com/docs/pricing, December 2026.
# The 3.6 and 3.8 Flash prices double on 1 January 2027 (to 1.50 / 7.50).
PRICES = {"gemini-2.5-flash-lite": (0.10, 0.40), "gemini-3.1-flash-lite": (0.25, 1.50), "gemini-3.5-flash-lite": (0.30, 2.50),
          "gemini-3.6-flash": (0.75, 3.75), "gemini-3.8-flash": (0.75, 3.75)}


def peak_mb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pages", nargs="+", required=True)
    parser.add_argument("--out", default="/data/out")
    parser.add_argument("--lang")
    parser.add_argument("--translator", choices=["file", "gemini"], default="file")
    parser.add_argument("--translations", default="/data/translations")
    parser.add_argument("--style", default="msa")
    parser.add_argument("--font", default="cairo")
    parser.add_argument("--glossary", default="/data/test-pages/glossary.json", help="per-series character list; empty to disable")
    args = parser.parse_args()
    glossaries = {}
    if args.glossary and os.path.exists(args.glossary):
        with open(args.glossary, encoding="utf-8") as f:
            glossaries = {k: v for k, v in json.load(f).items() if not k.startswith("_")}

    paths = sorted({p for pattern in args.pages for p in glob.glob(pattern)})
    os.makedirs(args.out, exist_ok=True)
    translator = GeminiTranslator(style=args.style) if args.translator == "gemini" else FileTranslator(args.translations)

    t = time.perf_counter()
    worker = Worker()
    startup = time.perf_counter() - t

    pages = []
    previous, last_chapter = None, None
    for path in paths:
        name = os.path.splitext(os.path.basename(path))[0]
        lang = args.lang or LANG_PREFIX[name.split("_")[0]]
        # "ja_Pepper-and-Carrot_by-David-Revoy_E01P02" -> series "Pepper-and-Carrot", chapter "ja_..._E01"
        series = name.split("_")[1]
        chapter = re.sub(r"P\d+$", "", name)
        if chapter != last_chapter:
            previous, last_chapter = None, chapter
        glossary = glossaries.get(series)
        print(f"[{name}] {lang}" + (f", glossary {series}" if glossary else ""), flush=True)
        image = np.asarray(Image.open(path).convert("RGB"))
        page_dir = os.path.join(args.out, name)
        os.makedirs(page_dir, exist_ok=True)

        start = time.perf_counter()
        blocks, items, extract_info = worker.extract(image, lang)
        tr, tr_info = translator.translate(name, lang, [{"id": i["id"], "text": i["text"]} for i in items],
                                        glossary=glossary, previous=previous)
        previous = [i["text"] for i in items]
        translations = [tr.get(i["id"]) for i in items]
        cleaned, arabic, render_info = worker.render(image, blocks, translations, font=args.font)
        total = time.perf_counter() - start - (tr_info.get("seconds") or 0)

        Image.fromarray(image).save(os.path.join(page_dir, "original.jpg"), quality=90)
        debug_detection(image, blocks, worker.last_lines, os.path.join(page_dir, "detect.jpg"))
        Image.fromarray(cleaned).save(os.path.join(page_dir, "cleaned.jpg"), quality=90)
        Image.fromarray(arabic).save(os.path.join(page_dir, "arabic.jpg"), quality=92)
        debug_areas(arabic, render_info["letter"], os.path.join(page_dir, "areas.jpg"))
        for li in render_info["letter"]:
            if li:
                li.pop("area", None)

        for item, t_, ci, li in zip(items, translations, iter_aligned(translations, render_info["clean"]),
                                    iter_aligned(translations, render_info["letter"])):
            item["translation"] = t_
            item["clean"] = ci
            item["lettering"] = li
        cost = None
        if tr_info.get("input_tokens") is not None:
            pin, pout = PRICES.get(tr_info["model"], (None, None))
            if pin is not None:
                cost = (tr_info["input_tokens"] * pin + tr_info["output_tokens"] * pout) / 1e6
        page = {
            "name": name, "lang": lang, "size": list(image.shape[1::-1]), "blocks": items,
            "detected_lines": extract_info["lines"],
            "seconds": {**{k: round(v, 2) for k, v in extract_info["timings"].items()},
                        **{k: round(v, 2) for k, v in render_info["timings"].items()},
                        "total_without_translation": round(total, 2)},
            "translation": {**tr_info, "cost_usd": cost},
            "rss_mb": round(psutil.Process().memory_info().rss / 1e6),
            "peak_mb": round(peak_mb()),
            "reference": find_reference(path),
        }
        with open(os.path.join(page_dir, "blocks.json"), "w", encoding="utf-8") as f:
            json.dump(page, f, ensure_ascii=False, indent=2)
        pages.append(page)
        print(f"  {len(items)} blocks, {page['seconds']}, peak {page['peak_mb']} MB", flush=True)

    metrics = {"startup_seconds": round(startup, 1), "peak_mb": round(peak_mb()), "pages": pages}
    with open(os.path.join(args.out, "metrics.json"), "w", encoding="utf-8") as f:
        json.dump(metrics, f, ensure_ascii=False, indent=2)
    write_report(args.out, metrics)
    print(f"report: {os.path.join(args.out, 'report.html')}")


def debug_detection(image, blocks, lines, path):
    """Detected lines in blue, kept blocks in red with their ids."""
    import cv2

    out = np.ascontiguousarray(image.copy())
    for line in lines:
        cv2.polylines(out, [line.poly.astype(np.int32)], True, (40, 120, 255), 2)
    for i, block in enumerate(blocks):
        x0, y0, x1, y1 = map(int, block.box)
        cv2.rectangle(out, (x0 - 3, y0 - 3), (x1 + 3, y1 + 3), (230, 32, 32), 2)
        cv2.putText(out, str(i), (x0, max(14, y0 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (230, 32, 32), 2)
    Image.fromarray(out).save(path, quality=85)


def debug_areas(image, letter_info, path):
    """Outline of the area each block's Arabic was fitted into."""
    import cv2

    out = np.ascontiguousarray(image.copy())
    for li in letter_info:
        if li and li.get("area") is not None:
            contours, _ = cv2.findContours(li["area"], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            cv2.drawContours(out, contours, -1, (255, 0, 255) if li["in_bubble"] else (0, 200, 255), 2)
    Image.fromarray(out).save(path, quality=85)


def iter_aligned(translations, infos):
    """render() only processes translated, non-SFX blocks; spread its info back over all blocks."""
    infos = iter(infos)
    for tr in translations:
        yield next(infos) if tr and not tr.get("sfx") and tr.get("ar") else None


def find_reference(path):
    """The official Arabic edition of the same page, when it exists (ar_ prefix)."""
    folder, base = os.path.split(path)
    parts = base.split("_", 1)
    candidate = os.path.join(folder, "ar_" + parts[1]) if len(parts) == 2 else None
    return candidate if candidate and os.path.exists(candidate) else None


def write_report(out, metrics):
    rows = []
    for p in metrics["pages"]:
        ref = ""
        if p["reference"]:
            ref_name = os.path.join(p["name"], "reference.jpg")
            Image.open(p["reference"]).convert("RGB").save(os.path.join(out, ref_name), quality=90)
            ref = f'<figure><img src="{ref_name}"><figcaption>Official Arabic edition</figcaption></figure>'
        table = "".join(
            f"<tr><td>{b['id']}</td><td>{html.escape(b['text'])}</td>"
            f"<td dir=rtl lang=ar>{html.escape((b['translation'] or {}).get('ar', '') or '')}</td>"
            f"<td>{'SFX' if (b['translation'] or {}).get('sfx') else ''}</td>"
            f"<td>{(b['clean'] or {}).get('method', '')}</td>"
            f"<td>{'' if not b['lettering'] else ('bubble' if b['lettering']['in_bubble'] else 'box') + ', ' + str(b['lettering']['size']) + 'px' + ('' if b['lettering']['fits'] else ', OVERFLOW')}</td></tr>"
            for b in p["blocks"]
        )
        rows.append(f"""
<section>
  <h2>{p['name']} <small>{p['lang']} · {p['size'][0]}×{p['size'][1]} · {p['detected_lines']} lines → {len(p['blocks'])} blocks</small></h2>
  <p class=m>Seconds: {p['seconds']} · peak memory {p['peak_mb']} MB · translation: {html.escape(json.dumps(p['translation']))}</p>
  <div class=row>
    <figure><img src="{p['name']}/original.jpg"><figcaption>Original</figcaption></figure>
    <figure><img src="{p['name']}/cleaned.jpg"><figcaption>Text removed</figcaption></figure>
    <figure><img src="{p['name']}/arabic.jpg"><figcaption>Manga3arabi</figcaption></figure>
    {ref}
  </div>
  <table><tr><th>#</th><th>Source (OCR)</th><th>Arabic</th><th></th><th>Removal</th><th>Lettering</th></tr>{table}</table>
</section>""")
    doc = f"""<!doctype html><html><head><meta charset=utf-8><title>Manga3arabi Phase 3 report</title>
<style>
body{{font-family:system-ui,sans-serif;margin:24px;background:#f7f7f7;color:#111}}
section{{background:#fff;border:4px solid #111;padding:16px;margin-bottom:24px}}
.row{{display:flex;gap:12px;overflow-x:auto}} figure{{margin:0;flex:1;min-width:280px}} img{{width:100%;border:2px solid #111}}
figcaption{{font-weight:700;margin-top:4px}} table{{border-collapse:collapse;margin-top:12px;width:100%}}
td,th{{border:1px solid #ccc;padding:4px 8px;text-align:start;vertical-align:top}} td[dir=rtl]{{font-size:1.1em}}
.m{{color:#555;font-size:.9em}} small{{font-weight:400;color:#555}}
</style></head><body><h1>Manga3arabi · Phase 3 proof of concept</h1>
<p class=m>Worker startup (model loading): {metrics['startup_seconds']} s · overall peak memory {metrics['peak_mb']} MB</p>
{''.join(rows)}</body></html>"""
    with open(os.path.join(out, "report.html"), "w", encoding="utf-8") as f:
        f.write(doc)


if __name__ == "__main__":
    main()
