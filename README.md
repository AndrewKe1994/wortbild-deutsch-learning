# Wortbild — German life practice MVP

Buildless, mobile-first web app. Open `dist/` through an HTTP server; production is deployed with Sites. No API key or installation is needed by learners.

## Included

- Three self-selected Berlin locations, each with three conversation turns and intent choices.
- A passport stamp for completing each location, resumable conversation drafts, optional portrait collection.
- Eight learning cards and simplified SM-2 review scheduling; daily goals and existing v1 browser data are retained.
- 457 bundled German MP3 examples with normal, 0.8×, and 1.15× pitch-preserving playback. All 416 textbook speaking quests have a fixed `de-DE-KatjaNeural` reference file plus Chinese and English assistance. The audio is synthetic, not publisher or human recording.
- Responsive bottom navigation, mobile bottom-sheet dialogs, touch targets, web app manifest. The HTTPS production URL must be used on a phone; desktop loopback URLs will not work there.
- A data-driven textbook center. `dist/content/catalog.json` defines products, sections and units with stable IDs. A2 is one product with A2.1 and A2.2 sections. Add future B1/B2 content by extending the catalog rather than editing navigation or page templates. Run `node scripts/validate-catalog.mjs` after each content change.

## Limits

Local storage is per browser and origin; no account sync or offline service worker. Sites publication is owner-private. Mobile recording depends on browser speech recognition support and microphone consent. The recognition provider may process audio remotely. Typed input remains available.

Conversation feedback matches key expressions and selected intent; it cannot reliably understand arbitrary German, grade full grammar, or score pronunciation. Learning-card completion is self-reported. Reviews adapt to user recall ratings, not a measured personal forgetting curve.

The textbook slots do not contain copied Allango book text or audio. A1.1 includes one original Wortbild café example; the remaining units stay visibly marked as awaiting source material until the exact book titles/ISBNs and authorized files or tables of contents are supplied.

## Validation

`node --check dist/app.js` and `node --check dist/journey.js`.
Audio manifest entries must exist as non-empty MP3s, and every textbook speaking quest must have Chinese, English, and a bundled reference file. Browser QA covers mobile layout, alternative ordering, a three-turn café conversation, rejected negation, persisted progress, and stamp collection. No physical iPhone/Android microphone certification is claimed.

To regenerate audio, install gTTS into a project-specific Python virtual environment and run `scripts/generate-audio.py`. Generation transmits only the fixed, non-personal text in `scripts/audio-texts.json` to the TTS service; the deployed app plays the resulting bundled files.
