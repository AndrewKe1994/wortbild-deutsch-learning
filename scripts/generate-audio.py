"""Generate bundled Standard German reference audio with a neural de-DE voice."""
import asyncio, hashlib, json
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parents[1]
VOICE = "de-DE-KatjaNeural"
async def main():
    texts = json.loads((ROOT / 'scripts/audio-texts.json').read_text(encoding='utf-8'))
    transcripts = ROOT / 'dist/content/transcripts'
    for pack_path in transcripts.glob('*.json'):
        pack = json.loads(pack_path.read_text(encoding='utf-8'))
        texts.extend(item['text'] for item in pack.get('speakingQuests', []))
    dest = ROOT / 'dist/audio'
    dest.mkdir(exist_ok=True)
    limit = asyncio.Semaphore(3)
    async def generate(text):
        name = hashlib.sha256((VOICE + text).encode()).hexdigest()[:16] + '.mp3'
        target = dest / name
        async with limit:
            if not target.exists() or target.stat().st_size < 1000:
                for attempt in range(3):
                    try:
                        await edge_tts.Communicate(text, VOICE, rate="-3%").save(str(target))
                        break
                    except Exception:
                        if attempt == 2: raise
                        await asyncio.sleep(1)
        return text, 'audio/' + name
    pairs = await asyncio.gather(*(generate(t) for t in dict.fromkeys(texts)))
    (dest / 'manifest.json').write_text(json.dumps(dict(pairs), ensure_ascii=False, indent=2), encoding='utf-8')
    (dest / 'meta.json').write_text(json.dumps({"language":"de-DE","voice":VOICE,"kind":"neural-reference","rate":"-3%"}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Generated and indexed {len(pairs)} German audio files with {VOICE}.')
asyncio.run(main())
