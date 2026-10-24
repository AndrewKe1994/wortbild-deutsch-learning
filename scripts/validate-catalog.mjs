import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = new URL('../dist/content/catalog.json', import.meta.url);
const catalog = JSON.parse(await readFile(url, 'utf8'));
const distRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const audioManifest = JSON.parse(await readFile(resolve(distRoot, 'audio/manifest.json'), 'utf8'));
const seen = new Set();
let chapterCount = 0, trackCount = 0, questCount = 0;
const fail = message => { throw new Error(`Invalid course catalog: ${message}`); };
const cleanPracticeText = line => line.replace(/^[●○□■▪]\s*/, '').replace(/^(?:Dialog|Aufgabe|Übung|Nummer)\s+\d+[a-z]?\s+(?=\S)/i, '').replace(/^\d+\s+(?!(?:Euro|Uhr|Grad|Meter|Kilometer)\b)(?=[A-ZÄÖÜ])/, '').trim();
const normalize = text => text.toLowerCase().replace(/[.,!?;:„“‚‘'"…–—()\-]/g, ' ').replace(/\s+/g, ' ').trim();
const suitable = text => text && !/^\d+[.)]?$/.test(text) && !/^[a-z]\.?$/.test(text) && /[A-Za-zÄÖÜäöüß0-9]/.test(text) && !/^(Dialog|Aufgabe|Übung|Nummer|Satz|Text|Kapitel)\b/i.test(text);
const splitSentences = text => {
  const abbreviations = ['z. B.','z.B.','d. h.','d.h.','u. a.','u.a.','u. Ä.','u.Ä.','usw.','bzw.','ca.','circa.','Dr.','Prof.','Nr.','Tel.','Str.','O.k.','o.k.'];
  let protectedText = text;
  for (const abbreviation of abbreviations) protectedText = protectedText.replaceAll(abbreviation, abbreviation.replaceAll('.', '∯'));
  protectedText = protectedText.replace(/\b(\d{1,2})\.(\d{1,2})\./g, '$1∯$2∯');
  protectedText = protectedText.replace(/\b(\d{1,3})\.(?=\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Geburtstag|Weltkrieg|Etage|Stock|Klasse|Jahr)\b)/g, '$1∯');
  return protectedText.replace(/([.!?…][”"»]?)\s+/g, '$1<SPLIT>').split('<SPLIT>').map(part => part.replaceAll('∯', '.').trim().replace(/^[a-z]\s+(?=[A-ZÄÖÜ])/, '')).filter(Boolean);
};
if (catalog.schemaVersion !== 2) fail('schemaVersion must be 2');
if (!Array.isArray(catalog.products) || !catalog.products.length) fail('products must be a non-empty array');
for (const product of catalog.products) {
  for (const key of ['id', 'title', 'cefr']) if (!product[key]) fail(`${product.id || 'product'} is missing ${key}`);
  if (seen.has(product.id)) fail(`duplicate id ${product.id}`);
  seen.add(product.id);
  if (!Array.isArray(product.sections) || !product.sections.length) fail(`${product.id} has no sections`);
  for (const section of product.sections) {
    if (!section.id || !Array.isArray(section.units)) fail(`${product.id} has an invalid section`);
    if (seen.has(section.id)) fail(`duplicate id ${section.id}`);
    seen.add(section.id);
    for (const unit of section.units) {
      if (!unit.id || !unit.title || !Number.isInteger(unit.order)) fail(`${section.id} has an invalid unit`);
      if (unit.status === 'ready' && !unit.content) fail(`${unit.id} is ready but has no content pack`);
      if (seen.has(unit.id)) fail(`duplicate id ${unit.id}`);
      seen.add(unit.id);
      if (unit.content) {
        const pack = JSON.parse(await readFile(resolve(distRoot, unit.content), 'utf8'));
        if (pack.schemaVersion !== 1 || pack.id !== unit.id) fail(`${unit.id} has an invalid content pack`);
        if (!pack.source?.book || pack.source?.language !== 'de-DE') fail(`${unit.id} has incomplete source metadata`);
        if (!Array.isArray(pack.tracks) || !pack.tracks.length) fail(`${unit.id} has no transcript tracks`);
        const codes = new Set();
        for (const track of pack.tracks) {
          if (!/^\d\.\d{2}$/.test(track.code) || !track.label || !track.text) fail(`${unit.id} has an invalid track`);
          if (codes.has(track.code)) fail(`${unit.id} has duplicate track ${track.code}`);
          codes.add(track.code);
        }
        if (!Array.isArray(pack.speakingQuests) || !pack.speakingQuests.length) fail(`${unit.id} has no speaking quest`);
        const questIds = new Set(), expected = [], usedText = new Set();
        for (const track of pack.tracks) {
          track.text.split('\n').forEach((line, lineIndex) => {
            splitSentences(cleanPracticeText(line)).forEach((text, sentence) => {
              const key = normalize(text);
              if (!suitable(text) || usedText.has(key)) return;
              usedText.add(key);
              expected.push({ id: `${track.code}-${lineIndex}-${sentence}`, track: track.code, line: lineIndex, sentence, text });
            });
          });
        }
        if (pack.speakingQuests.length !== expected.length) fail(`${unit.id} covers ${pack.speakingQuests.length}/${expected.length} usable transcript lines`);
        for (const quest of pack.speakingQuests) {
          if (!quest.id || !quest.track || !Number.isInteger(quest.line) || !Number.isInteger(quest.sentence) || !quest.text || !quest.zh || !quest.en || !quest.audio) fail(`${unit.id} has an incomplete speaking quest`);
          if (!/[\u3400-\u9fff]/.test(quest.zh) || !/[A-Za-z]/.test(quest.en)) fail(`${unit.id} ${quest.track} has an invalid bilingual translation`);
          if (!codes.has(quest.track)) fail(`${unit.id} speaking quest references missing track ${quest.track}`);
          if (questIds.has(quest.id)) fail(`${unit.id} has duplicate speaking quest id ${quest.id}`);
          questIds.add(quest.id);
          const source = expected.find(item => item.id === quest.id);
          if (!source || source.track !== quest.track || source.line !== quest.line || source.sentence !== quest.sentence || source.text !== quest.text) fail(`${unit.id} ${quest.id} does not match its transcript source sentence`);
          if (!audioManifest[quest.text]) fail(`${unit.id} speaking quest has no bundled reference audio`);
          if (quest.audio !== audioManifest[quest.text]) fail(`${unit.id} ${quest.track} has a mismatched reference audio path`);
          const audio = await stat(resolve(distRoot, audioManifest[quest.text]));
          if (audio.size < 1000) fail(`${unit.id} ${quest.track} has an empty reference audio file`);
          questCount++;
        }
        chapterCount++;
        trackCount += pack.tracks.length;
      }
    }
  }
}
console.log(`PASS: ${catalog.products.length} products, ${chapterCount} chapters, ${trackCount} transcript tracks, ${questCount} complete speaking quests, ${[...seen].length} stable catalog ids`);
