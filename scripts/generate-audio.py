"""Generate bundled German learning audio. Requires gTTS from PyPI."""
import asyncio, hashlib, json
from pathlib import Path
from gtts import gTTS

ROOT = Path(__file__).resolve().parents[1]
async def main():
    texts = json.loads((ROOT / 'scripts/audio-texts.json').read_text(encoding='utf-8'))
    dest = ROOT / 'dist/audio'
    dest.mkdir(exist_ok=True)
    limit = asyncio.Semaphore(3)
    async def generate(text):
        name = hashlib.sha256(text.encode()).hexdigest()[:16] + '.mp3'
        target = dest / name
        async with limit:
            if not target.exists() or target.stat().st_size < 1000:
                for attempt in range(3):
                    try:
                        await asyncio.to_thread(gTTS(text, lang='de', tld='de', timeout=20).save, str(target))
                        break
                    except Exception:
                        if attempt == 2: raise
                        await asyncio.sleep(1)
        return text, 'audio/' + name
    pairs = await asyncio.gather(*(generate(t) for t in dict.fromkeys(texts)))
    (dest / 'manifest.json').write_text(json.dumps(dict(pairs), ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Generated and indexed {len(pairs)} German audio files.')
asyncio.run(main())
