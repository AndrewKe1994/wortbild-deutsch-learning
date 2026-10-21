"""Build one reviewed speaking quest per chapter with bilingual support text.

Translations are cached in scripts/speaking-quests.json. Existing translations
are never fetched again, so manual corrections remain stable.
"""

from __future__ import annotations

import json
import time
from pathlib import Path

from deep_translator import MyMemoryTranslator


ROOT = Path(__file__).resolve().parents[1]
PACKS = ROOT / "dist" / "content" / "transcripts"
TARGET = ROOT / "scripts" / "speaking-quests.json"

SELECTIONS = {
    "a1-1-k01": "Guten Tag, ich heiße Rafael Díaz. Ich bin in Quito, Ecuador.",
    "a1-1-k02": "Wie ist deine E-Mail-Adresse?",
    "a1-1-k03": "Oh, der Tisch ist schön. Und der Stuhl ist auch super.",
    "a1-1-k04": "Entschuldigung, ist hier noch frei?",
    "a1-1-k05": "Was machen wir denn heute?",
    "a1-1-k06": "Tim, bist du noch auf dem Markt?",
    "a1-1-k07": "Ja, ich habe ein superschönes Foto von meinen Geschwistern.",
    "a1-1-k08": "Kommt rein. Das ist meine Mama. Und das ist mein Papa.",
    "a1-2-k09": "Hallo Kai, was machst du hier?",
    "a1-2-k10": "Möchtest du auch ein Bonbon?",
    "a1-2-k11": "Herzlichen Glückwunsch, liebe Frau Bitok!",
    "a1-2-k12": "Kommst du mit dem Zug oder mit dem Bus?",
    "a1-2-k13": "Chef, Raluka ist krank.",
    "a1-2-k14": "Wir haben eine Reservierung für die Firma Digipak.",
    "a1-2-k15": "Hast du die selbst gemacht?",
    "a1-2-k16": "Oh, der Markt ist so schön dieses Jahr.",
    "a2-1-k01": "Unter Kollegen sagen wir hier „du“.",
    "a2-1-k02": "Alles gut. Machen wir doch gerne.",
    "a2-1-k03": "Frau Bitok, wie gefällt Ihnen die neue Stelle?",
    "a2-1-k04": "Opa Carl feiert bald Geburtstag. Da brauche ich was zum Anziehen!",
    "a2-1-k05": "Dann ist Taxifahrer auch kein Traumberuf mehr, oder?",
    "a2-1-k06": "Schau mal, Schatz, mein Bruder hat ein neues Foto gepostet.",
    "a2-1-k07": "Wir machen im September einen Schulausflug.",
    "a2-1-k08": "Hi, wie geht es dir, mein lieber Cousin?",
    "a2-2-k09": "Am Donnerstag ist der Elternsprechtag von Jonas.",
    "a2-2-k10": "Nächste Woche ist die Prüfung und ich muss noch so viel lernen!",
    "a2-2-k11": "Welche zwei Geräte benutzen Sie denn am meisten?",
    "a2-2-k12": "Artem, warst du schon mal auf einem Flohmarkt?",
    "a2-2-k13": "Hi Celia, wie war die Arbeit heute?",
    "a2-2-k14": "Der Zug ist ganz schön voll heute.",
    "a2-2-k15": "Dann brauche ich hier nur noch Ihre Unterschrift.",
    "a2-2-k16": "Hallo Anna, schön, dass du da bist!",
}


def locate(unit_id: str, phrase: str) -> tuple[str, str]:
    pack = json.loads((PACKS / f"{unit_id}.json").read_text(encoding="utf-8"))
    for track in pack["tracks"]:
        for raw in track["text"].splitlines():
            line = raw.lstrip("●○□■▪ ")
            if phrase.casefold() in line.casefold():
                return track["code"], line
    raise RuntimeError(f"Could not locate quest phrase in {unit_id}: {phrase}")


def main() -> None:
    cached = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
    zh = MyMemoryTranslator(source="de-DE", target="zh-CN")
    en = MyMemoryTranslator(source="de-DE", target="en-GB")
    result = {}
    for unit_id, phrase in SELECTIONS.items():
        track, text = locate(unit_id, phrase)
        old = cached.get(unit_id, {})
        if old.get("text") != text:
            old = {}
        item = {"track": track, "text": text, "zh": old.get("zh", ""), "en": old.get("en", "")}
        if not item["zh"]:
            item["zh"] = zh.translate(text)
            time.sleep(0.15)
        if not item["en"]:
            item["en"] = en.translate(text).strip()
            time.sleep(0.15)
        result[unit_id] = item
        TARGET.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        print(unit_id, item["zh"], "|", item["en"])
    TARGET.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(result)} bilingual speaking quests.")


if __name__ == "__main__":
    main()
