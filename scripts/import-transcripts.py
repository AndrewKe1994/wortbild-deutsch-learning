"""Import the supplied Die neue Linie transcript PDFs into scalable course packs.

The PDFs use a two-column layout.  Reading each page column-by-column keeps the
published track order intact and avoids the interleaving produced by naïve PDF
text extraction.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

import pdfplumber


ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "dist" / "content"
TRANSCRIPTS = CONTENT / "transcripts"
QUESTS_FILE = ROOT / "scripts" / "speaking-quests.json"
QUESTS = json.loads(QUESTS_FILE.read_text(encoding="utf-8")) if QUESTS_FILE.exists() else {}


@dataclass(frozen=True)
class Source:
    key: str
    path: Path
    title: str
    section_title: str
    cefr: str
    chapter_start: int
    chapter_end: int


SOURCES = (
    Source("a1-1", Path(r"E:\德语\607239_Die_neue_Linie_1_Transkript_A1_1.pdf"), "Die neue Linie 1 A1.1", "A1.1", "A1", 1, 8),
    Source("a1-2", Path(r"E:\德语\1.2\Die_neue_Linie1_A1_2_TRANSKRIPT.pdf"), "Die neue Linie 1 A1.2", "A1.2", "A1", 9, 16),
    Source("a2-1", Path(r"E:\德语\A2.1\Die_neue_Linie1_A2_1_TRANSKRIPT.pdf"), "Die neue Linie 1 A2.1", "A2.1", "A2", 1, 8),
    Source("a2-2", Path(r"E:\德语\A2.2\Die_neue_Linie1_A2_2_TRANSKRIPT.pdf"), "Die neue Linie 1 A2.2", "A2.2", "A2", 9, 16),
)


TRACK_RE = re.compile(r"(?m)^\s*([1-4]\.\d{2})\s+([^\n]+?)\s*$")
CHAPTER_RE = re.compile(r"^Kapitel\s+(\d+)\s*:?\s*(.*?)\s*$", re.I)


def extract_columns(path: Path) -> str:
    pages: list[str] = []
    with pdfplumber.open(path) as pdf:
        # Page 1 is the cover. Content pages share a stable two-column grid.
        for page in pdf.pages[1:]:
            width, height = float(page.width), float(page.height)
            boxes = (
                (35, 45, width / 2, height - 55),
                (width / 2, 45, width - 28, height - 55),
            )
            for box in boxes:
                text = page.crop(box).extract_text(x_tolerance=2, y_tolerance=3) or ""
                if text.strip():
                    pages.append(text)
    return "\n".join(pages).replace("\r", "")


def clean_label(value: str) -> str:
    value = re.sub(r"\s+", " ", value.replace("\t", " ")).strip()
    return re.sub(r"^((?:\d+\s+)?[●○□■▪]\s+[A-ZÄÖÜ])\s+([a-zäöüß])", r"\1\2", value)


def clean_body(value: str) -> str:
    lines = [re.sub(r"\s+", " ", line).strip() for line in value.splitlines()]
    lines = [line for line in lines if line and line != "Transkript"]
    # Some A2 bullet glyphs are positioned far enough from the first letter
    # that PDF extraction inserts a false space ("● M orgen").
    lines = [re.sub(r"^((?:\d+\s+)?[●○□■▪]\s+[A-ZÄÖÜ])\s+([a-zäöüß])", r"\1\2", line) for line in lines]
    merged: list[str] = []
    starter = re.compile(r"^(?:[●○□■▪]|\d+\b|Dialog\b|Aufgabe\b|Übung\b|Nummer\b|Satz\b|Text\b)", re.I)
    for line in lines:
        if not merged or starter.match(line):
            merged.append(line)
        else:
            merged[-1] += " " + line
    return "\n".join(merged)


def parse_tracks(text: str) -> list[dict]:
    matches = list(TRACK_RE.finditer(text))
    tracks: list[dict] = []
    context = ""
    for index, match in enumerate(matches):
        code = match.group(1)
        # One A1.2 track number is extracted as 4.95 although the printed
        # sequence and page image show 4.59.
        if code == "4.95" and index + 1 < len(matches) and matches[index + 1].group(1) == "4.60":
            code = "4.59"
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        label = clean_label(match.group(2))
        body = clean_body(text[match.end():end])
        if re.match(r"^(?:Aufgabe|Übung)\b", label, re.I):
            context = label
        if not body:
            part = re.match(r"^(\d+)\s+", label)
            body = label
            label = f"{context} · Teil {part.group(1)}" if context and part else "Audioabschnitt"
        tracks.append({"code": code, "label": label, "text": body})
    return tracks


def chapters_for(source: Source) -> list[dict]:
    tracks = parse_tracks(extract_columns(source.path))
    chapters: dict[int, dict] = {}
    current: int | None = None
    for track in tracks:
        heading = CHAPTER_RE.match(track["label"])
        if heading:
            current = int(heading.group(1))
            title = clean_label(heading.group(2))
            chapter = chapters.setdefault(current, {"number": current, "title": "", "tracks": []})
            if title.lower() != "übungen" and not chapter["title"]:
                chapter["title"] = title
        if current is not None and source.chapter_start <= current <= source.chapter_end:
            chapters[current]["tracks"].append(track)

    result = []
    for number in range(source.chapter_start, source.chapter_end + 1):
        chapter = chapters.get(number)
        if not chapter or not chapter["title"] or not chapter["tracks"]:
            raise RuntimeError(f"Missing Kapitel {number} in {source.path.name}")
        unit_id = f"{source.key}-k{number:02d}"
        payload = {
            "schemaVersion": 1,
            "id": unit_id,
            "course": source.key,
            "section": source.section_title,
            "chapter": number,
            "title": chapter["title"],
            "source": {
                "book": source.title,
                "file": source.path.name,
                "kind": "publisher-transcript",
                "language": "de-DE",
            },
            "tracks": chapter["tracks"],
        }
        if unit_id in QUESTS:
            payload["speakingQuests"] = [QUESTS[unit_id]]
        target = TRANSCRIPTS / f"{unit_id}.json"
        target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        result.append({
            "id": unit_id,
            "order": number,
            "title": f"Kapitel {number} · {chapter['title']}",
            "subtitle": f"{len(chapter['tracks'])} 条音轨转录 · 教材原文",
            "status": "ready",
            "content": f"content/transcripts/{unit_id}.json",
            **({"bonusActivity": "journey:0"} if source.key == "a1-1" and number == 4 else {}),
        })
    return result


def main() -> None:
    TRANSCRIPTS.mkdir(parents=True, exist_ok=True)
    sections = {source.key: chapters_for(source) for source in SOURCES}
    catalog = {
        "schemaVersion": 2,
        "updatedAt": "2026-10-21",
        "products": [
            {
                "id": "a1-1", "title": "A1.1", "subtitle": "Die neue Linie 1 · 第一阶段",
                "cefr": "A1", "color": "sage", "sourceStatus": "imported",
                "sections": [{"id": "a1-1-main", "title": "A1.1", "units": sections["a1-1"]}],
            },
            {
                "id": "a1-2", "title": "A1.2", "subtitle": "Die neue Linie 1 · 第二阶段",
                "cefr": "A1", "color": "ochre", "sourceStatus": "imported",
                "sections": [{"id": "a1-2-main", "title": "A1.2", "units": sections["a1-2"]}],
            },
            {
                "id": "a2", "title": "A2", "subtitle": "Die neue Linie 1 · 完整阶段",
                "cefr": "A2", "color": "blue", "sourceStatus": "imported",
                "sections": [
                    {"id": "a2-1", "title": "A2.1", "units": sections["a2-1"]},
                    {"id": "a2-2", "title": "A2.2", "units": sections["a2-2"]},
                ],
            },
        ],
    }
    (CONTENT / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    total_tracks = sum(len(json.loads(path.read_text(encoding="utf-8"))["tracks"]) for path in TRANSCRIPTS.glob("*.json"))
    print(f"Imported 32 chapters and {total_tracks} transcript tracks.")


if __name__ == "__main__":
    main()
