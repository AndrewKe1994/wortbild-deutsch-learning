"""Build a bilingual speaking quest for every usable textbook transcript line."""

import json
import re
from pathlib import Path

from transformers import AutoModelForSeq2SeqLM, AutoTokenizer


ROOT = Path(__file__).resolve().parents[1]
TRANSCRIPTS = ROOT / "dist" / "content" / "transcripts"
CACHE_PATH = ROOT / "scripts" / "generated-speaking-translations.json"


def clean(text: str) -> str:
    text = re.sub(r"^[●○□■▪]\s*", "", text)
    return re.sub(r"^\d+\s+(?=[A-ZÄÖÜ])", "", text).strip()


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[.,!?;:„“‚‘'\"…–—()\-]", " ", text.lower())).strip()


def suitable(text: str) -> bool:
    return bool(
        text
        and not re.fullmatch(r"\d+", text)
        and re.search(r"[A-Za-zÄÖÜäöüß0-9]", text)
        and not re.match(r"^(Dialog|Aufgabe|Übung|Nummer|Satz|Text|Kapitel)\b", text, re.I)
    )


def translate(texts: list[str], model_name: str, prefix: str = "") -> list[str]:
    if not texts:
        return []
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
    model.eval()
    output: list[str] = []
    for start in range(0, len(texts), 32):
        batch = [prefix + text for text in texts[start : start + 32]]
        encoded = tokenizer(batch, return_tensors="pt", padding=True, truncation=True, max_length=256)
        generated = model.generate(**encoded, max_new_tokens=256, num_beams=2)
        output.extend(tokenizer.batch_decode(generated, skip_special_tokens=True))
        print(f"{model_name}: {min(start + 32, len(texts))}/{len(texts)}", flush=True)
    return output


def translate_items(texts: list[str], model_name: str) -> list[str]:
    """Translate sentence by sentence so multi-sentence textbook lines are not truncated."""
    segments: list[str] = []
    owners: list[int] = []
    for index, text in enumerate(texts):
        parts = [part for part in re.split(r"(?<=[.!?…])\s+", text) if part]
        for part in parts:
            segments.append(part)
            owners.append(index)
    translated = translate(segments, model_name)
    grouped: list[list[str]] = [[] for _ in texts]
    for owner, text in zip(owners, translated, strict=True):
        grouped[owner].append(text.strip())
    return [" ".join(parts) for parts in grouped]


def tidy_chinese(text: str) -> str:
    previous = None
    while previous != text:
        previous = text
        text = re.sub(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])", "", text)
    text = re.sub(r"\s+([，。！？；：])", r"\1", text).strip()
    return text if re.search(r"[\u3400-\u9fff]", text) else f"读作：{text}"


def tidy_english(text: str) -> str:
    text = text.strip()
    return text if re.search(r"[A-Za-z]", text) else f"Read as: {text}"


def main() -> None:
    trusted_path = ROOT / "scripts" / "speaking-quests.json"
    trusted = json.loads(trusted_path.read_text(encoding="utf-8")) if trusted_path.exists() else {}
    overrides_path = ROOT / "scripts" / "speaking-translation-overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8")) if overrides_path.exists() else {}
    translation_cache: dict[str, dict[str, str]] = {}
    if CACHE_PATH.exists():
        translation_cache.update(json.loads(CACHE_PATH.read_text(encoding="utf-8")))
    paths = sorted(TRANSCRIPTS.glob("*.json"))
    raw_packs = [(path, json.loads(path.read_text(encoding="utf-8"))) for path in paths]
    for _, pack in raw_packs:
        for item in pack.get("speakingQuests", []):
            if item.get("text") and item.get("zh") and item.get("en"):
                translation_cache[item["text"]] = {"zh": item["zh"], "en": item["en"]}
    for item in trusted.values():
        if item.get("text") and item.get("zh") and item.get("en"):
            translation_cache[item["text"]] = {"zh": item["zh"], "en": item["en"]}

    packs = []
    missing_texts: list[str] = []
    missing_seen: set[str] = set()
    for path, pack in raw_packs:
        used_text: set[str] = set()
        quests = []
        for track in pack["tracks"]:
            for line_index, raw_line in enumerate(track["text"].splitlines()):
                text = clean(raw_line)
                key = normalize(text)
                if not suitable(text) or key in used_text:
                    continue
                used_text.add(key)
                item = {"id": f"{track['code']}-{line_index}", "track": track["code"], "line": line_index, "text": text}
                if text in translation_cache:
                    item.update(translation_cache[text])
                elif text not in missing_seen:
                    missing_seen.add(text)
                    missing_texts.append(text)
                quests.append(item)
        packs.append((path, pack, quests))

    print(f"Found {sum(len(q) for _, _, q in packs)} candidate lines; translating {len(missing_texts)} new unique lines.", flush=True)
    english = translate_items(missing_texts, "Helsinki-NLP/opus-mt-de-en")
    for text, en in zip(missing_texts, english, strict=True):
        translation_cache.setdefault(text, {})["en"] = tidy_english(en)
    CACHE_PATH.write_text(json.dumps(translation_cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    chinese = translate_items(missing_texts, "Helsinki-NLP/opus-mt-de-zh")
    for text, zh in zip(missing_texts, chinese, strict=True):
        translation_cache.setdefault(text, {})["zh"] = tidy_chinese(zh)
    CACHE_PATH.write_text(json.dumps(translation_cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    for path, pack, quests in packs:
        for item in quests:
            item.update(translation_cache[item["text"]])
            if item["text"] in overrides:
                item.update(overrides[item["text"]])
            item["en"] = tidy_english(item["en"])
            item["zh"] = tidy_chinese(item["zh"])
        pack["speakingQuests"] = quests
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated {len(packs)} chapters with {sum(len(q) for _, _, q in packs)} complete speaking quests.")


if __name__ == "__main__":
    main()
