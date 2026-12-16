"""Translation for the proof of concept.

In production this lives in the ASP.NET backend behind ITranslationProvider (it needs the project's
glossary, previous pages and credits). Here it is in Python only so the whole pipeline can be tested.

- GeminiTranslator: one request per page, all text in reading order, structured JSON back.
- FileTranslator: reads translations from JSON files, for testing without an API key. When a page
  has no file yet, it writes a template holding the source text to fill in.
"""
import json
import os
import re
import time
import unicodedata

import requests

STYLES = {
    "msa": "Modern Standard Arabic (فصحى), simple and natural, as in a well-translated manga.",
    "casual": "Light, casual Arabic close to everyday speech, readable across the Arab world.",
    "egyptian": "Egyptian Arabic dialect (العامية المصرية).",
    "gulf": "Gulf Arabic dialect (اللهجة الخليجية).",
}

SYSTEM = """You translate manga and comic lettering into Arabic for Arabic readers.

You receive one page's text blocks, in reading order, as JSON. For each block return:
- "id": the same id.
- "speaker": who says this line, with gender, e.g. "Pepper (female)". "narration" for captions, "unknown" if it cannot be told.
- "addressee": who the line is said to, with gender, e.g. "Carrot (male)". "none" if the line addresses nobody (narration, talking about a thing, thinking aloud).
- "arabic": the Arabic translation. Its gender endings follow the speaker for "I" and the addressee for "you", never the other way round. A thing being talked about (a potion, a plan) takes its own grammatical gender, not a character's.
- "keep_original": true if the block must stay as drawn: sound effects and onomatopoeia (e.g. ドクン, ぱらぱら, BOOM), credits, signatures, URLs and dates. Otherwise false.

Rules:
- Style: {style}
- Translate meaning and tone, not word for word. Keep it short: it must fit the same speech bubble.
- Character names: when a glossary is given, write each character's name exactly as its "arabic" field, whatever spelling the source uses.
- Gender: Arabic marks the gender of the speaker and of the person spoken to (أنتَ/أنتِ, verb and adjective endings); the source usually does not. Use the glossary genders: work out who is speaking and who is being addressed (a name in the line, the notes, the previous page) and make every pronoun, verb and adjective agree. Never guess against the glossary.
- Previous page: "previous_page" holds the source text of the page before, for context only. Do not translate it.
- Use Arabic punctuation (، ؟ !) and the ellipsis character (…). Do not add tashkeel except where a word would be ambiguous.
- The OCR text may contain small recognition errors: translate what was most likely written.
- Never add notes, romanization or explanations. Output Arabic only in "arabic".
"""

SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "items": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "id": {"type": "INTEGER"},
                    "speaker": {"type": "STRING"},
                    "addressee": {"type": "STRING"},
                    "arabic": {"type": "STRING"},
                    "keep_original": {"type": "BOOLEAN"},
                },
                "required": ["id", "speaker", "addressee", "arabic", "keep_original"],
                # decide who is talking to whom before writing the Arabic, so gender agrees
                "propertyOrdering": ["id", "speaker", "addressee", "arabic", "keep_original"],
            },
        }
    },
    "required": ["items"],
}


RETRY_STATUS = {429, 500, 502, 503, 504}

def clean_arabic(text):
    """Drop stray letters from other scripts that the model sometimes adds (e.g. a Georgian ფ).
    Tashkeel is kept: it can be the only mark of gender (أنتِ / أنتَ)."""
    kept = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat[0] in "LM" and not ("ARABIC" in unicodedata.name(ch, "") or ch.isascii()):
            continue
        kept.append(ch)
    text = "".join(kept).strip()
    # a stray alef or tatweel after the closing punctuation, e.g. «يرضيكَ؟!ا»
    return re.sub(r"([؟!?.…])[اـ]+$", r"\1", text)


class GeminiTranslator:
    name = "gemini"

    def __init__(self, model=None, fallback=None, api_key=None, style="msa"):
        # Phase 3 result: 3.6 Flash gives clearly better Arabic; Flash-Lite is the cheap fallback
        # for when Flash is overloaded (both returned 503s and timeouts during testing).
        self.model = model or os.environ.get("GEMINI_MODEL", "gemini-3.6-flash")
        self.fallback = fallback if fallback is not None else os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite")
        self.api_key = api_key or os.environ["GEMINI_API_KEY"]
        self.style = style
        # Flash models think by default (about 1,000 tokens a sentence, billed as output); "low"
        # brought that to zero with good quality. Flash-Lite does not think and gets no setting.
        self.thinking = os.environ.get("GEMINI_THINKING", "low")

    def _post(self, model, body, attempts):
        """Call one model, retrying overload errors and timeouts. Returns (response, retries);
        response is None if the model was still unavailable after all attempts."""
        if self.thinking and "lite" not in model:
            body = {**body, "generationConfig": {**body["generationConfig"], "thinkingConfig": {"thinkingLevel": self.thinking}}}
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for attempt in range(attempts):
            try:
                response = requests.post(url, json=body, headers={"x-goog-api-key": self.api_key}, timeout=60)
                if response.status_code not in RETRY_STATUS:
                    return response, attempt
                if response.status_code == 429 and "PerDay" in response.text:
                    # a daily quota (the free tier allows 20 Flash requests a day): waiting won't help
                    print(f"  {model}: daily quota used up", flush=True)
                    return None, attempt
                reason = response.status_code
            except requests.Timeout:
                reason = "timeout"
            if attempt < attempts - 1:
                delay = min(2 ** attempt * 2, 30)
                print(f"  {model}: {reason}, retrying in {delay}s", flush=True)
                time.sleep(delay)
            else:
                print(f"  {model}: {reason}, giving up", flush=True)
        return None, attempts

    def translate(self, page_id, source_lang, items, glossary=None, previous=None):
        payload = {"source_language": source_lang, "blocks": items}
        if glossary:
            payload["glossary"] = glossary
        if previous:
            payload["previous_page"] = previous
        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM.format(style=STYLES[self.style])}]},
            "contents": [{"role": "user", "parts": [{"text": json.dumps(payload, ensure_ascii=False)}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseSchema": SCHEMA, "temperature": 0.3},
        }
        start = time.perf_counter()
        # The main model gets two tries: past that, a reader is better served by the fallback
        # now than by the better model minutes later.
        model = self.model
        response, retries = self._post(model, body, attempts=2 if self.fallback else 6)
        if response is None and self.fallback:
            model = self.fallback
            print(f"  falling back to {model}", flush=True)
            response, more = self._post(model, body, attempts=5)
            retries += more
        if response is None:
            raise RuntimeError(f"Gemini unavailable for {page_id}: {self.model}" + (f" and {self.fallback}" if self.fallback else ""))
        response.raise_for_status()
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        result = {
            item["id"]: {
                "ar": item["arabic"].strip() if item["keep_original"] else clean_arabic(item["arabic"]),
                "sfx": item["keep_original"],
                "speaker": item.get("speaker"),
                "addressee": item.get("addressee"),
            }
            for item in json.loads(text)["items"]
        }
        usage = data.get("usageMetadata", {})
        return result, {
            "model": model,
            "fallback_used": model != self.model,
            "seconds": round(time.perf_counter() - start, 2),
            "input_tokens": usage.get("promptTokenCount"),
            # thinking tokens are billed as output
            "output_tokens": (usage.get("candidatesTokenCount") or 0) + (usage.get("thoughtsTokenCount") or 0),
            "thinking_tokens": usage.get("thoughtsTokenCount") or 0,
            "retries": retries,
        }


class FileTranslator:
    name = "file"

    def __init__(self, folder):
        self.folder = folder

    def translate(self, page_id, source_lang, items, glossary=None, previous=None):
        path = os.path.join(self.folder, f"{page_id}.json")
        if not os.path.exists(path):
            os.makedirs(self.folder, exist_ok=True)
            template = {str(i["id"]): {"source": i["text"], "ar": "", "sfx": False} for i in items}
            with open(path, "w", encoding="utf-8") as f:
                json.dump(template, f, ensure_ascii=False, indent=2)
            return {}, {"model": "file", "note": f"template written to {path}"}
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return {int(k): {"ar": v.get("ar", ""), "sfx": v.get("sfx", False)} for k, v in data.items()}, {"model": "file"}
