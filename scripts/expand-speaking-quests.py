"""Build one fully translated speaking quest per suitable textbook track."""

import json
import re
from pathlib import Path

from transformers import AutoModelForSeq2SeqLM, AutoTokenizer


ROOT = Path(__file__).resolve().parents[1]
TRANSCRIPTS = ROOT / "dist" / "content" / "transcripts"


def clean(text: str) -> str:
    text = re.sub(r"^[●○□■▪]\s*", "", text)
    return re.sub(r"^\d+\s+(?=[A-ZÄÖÜ])", "", text).strip()


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[.,!?;:„“‚‘'\"…–—()\-]", " ", text.lower())).strip()


def suitable(text: str) -> bool:
    words = text.split()
    return (
        3 <= len(words) <= 18
        and re.search(r"[A-Za-zÄÖÜäöüß]", text) is not None
        and re.match(r"^(Dialog|Aufgabe|Übung|Nummer|Satz|Text|Kapitel)\b", text, re.I) is None
        and re.match(r"^([A-ZÄÖÜ]-){2,}[A-ZÄÖÜ]\.?$", text) is None
    )


def translate(texts: list[str], model_name: str, prefix: str = "") -> list[str]:
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
    output: list[str] = []
    for start in range(0, len(texts), 16):
        batch = [prefix + text for text in texts[start : start + 16]]
        encoded = tokenizer(batch, return_tensors="pt", padding=True, truncation=True, max_length=160)
        generated = model.generate(**encoded, max_new_tokens=160, num_beams=4)
        output.extend(tokenizer.batch_decode(generated, skip_special_tokens=True))
        print(f"{model_name}: {min(start + 16, len(texts))}/{len(texts)}", flush=True)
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
    return re.sub(r"\s+([，。！？；：])", r"\1", text).strip()


def main() -> None:
    trusted_path = ROOT / "scripts" / "speaking-quests.json"
    trusted = json.loads(trusted_path.read_text(encoding="utf-8")) if trusted_path.exists() else {}
    overrides_path = ROOT / "scripts" / "speaking-translation-overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8")) if overrides_path.exists() else {}
    packs = []
    missing = []
    for path in sorted(TRANSCRIPTS.glob("*.json")):
        pack = json.loads(path.read_text(encoding="utf-8"))
        reviewed = [dict(trusted[pack["id"]])] if pack["id"] in trusted else []
        by_track = {item["track"]: item for item in reviewed}
        used_text = {normalize(item["text"]) for item in reviewed}
        quests = []
        for track in pack["tracks"]:
            if track["code"] in by_track:
                quests.append(by_track[track["code"]])
                continue
            candidates = [clean(line) for line in track["text"].splitlines()]
            text = next((line for line in candidates if suitable(line) and normalize(line) not in used_text), None)
            if not text:
                continue
            used_text.add(normalize(text))
            item = {"track": track["code"], "text": text}
            quests.append(item)
            missing.append(item)
        packs.append((path, pack, quests))

    source = [item["text"] for item in missing]
    english = translate_items(source, "Helsinki-NLP/opus-mt-de-en")
    chinese = translate_items(source, "Helsinki-NLP/opus-mt-de-zh")
    for item, en, zh in zip(missing, english, chinese, strict=True):
        item["en"] = en.strip()
        item["zh"] = tidy_chinese(zh)

    for _, _, quests in packs:
        for item in quests:
            if item["text"] in overrides:
                item.update(overrides[item["text"]])

    for path, pack, quests in packs:
        pack["speakingQuests"] = quests
        path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated {len(packs)} chapters with {sum(len(q) for _, _, q in packs)} complete speaking quests.")


if __name__ == "__main__":
    main()
