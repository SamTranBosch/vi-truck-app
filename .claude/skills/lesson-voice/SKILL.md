---
name: lesson-voice
description: Use when working on text-to-speech, teacher voice, audio clips, or anything the app says aloud - adding or editing lesson words, stories or phrases, missing or wrong-sounding clips, a new Southern (Nam Bộ) or Northern (giọng Bắc) voice, regional wording, pronunciation.json, voice-sets.json, or the "Teacher voice" workflow.
---

# Lesson voice

Voices are pre-made mp3 files, not live text-to-speech. A clip is found by its **exact text** (`audioKey` in `src/lib/audio.ts`), once
per voice set: `public/audio/<set-id>/<key>.mp3`. Every spoken text must come out of `collectSpeech` (`src/content/speech.ts`).

## Which job is it?
| Request | Do |
|---|---|
| Changed or added a spoken text | Edit the content, run the tests, then "Make clips" |
| A clip sounds wrong | "Fix one clip" |
| Another voice | "Add a voice set" |
| "Are all lessons voiced?" | `npx tsx .claude/skills/lesson-voice/scripts/check-coverage.ts [set-id ...]` |
| Northern or Southern *wording* | "Southern and Northern" |

## Southern and Northern
| | Southern (Nam Bộ) | Northern (Bắc) |
|---|---|---|
| Voice sets | `nam-*`: Thục Đoan (default `nam-thuc-doan-dem`), Mỹ Duyên, Kim Thanh, Thùy Dung | `bac-mai-anh-dem`: Mai Anh |
| Tones | hỏi and ngã sound the same | hỏi and ngã differ: suggest this set for tone lessons |
| Particles | nghen, nè, ta, dữ vậy | nhé, này, nhỉ, thế |
| Family | ba, má | bố, mẹ |
| Everyday | heo, mền, chén, vô, tới, kế tiếp, với | lợn, chăn, bát, vào, đến, tiếp theo, và |

**Lessons are written in Southern.** `src/content/northern.ts` maps exact Southern texts to Northern ones. A set with
`"wording": "north"` in `voice-sets.json` uses the Northern text on screen and aloud, so the child reads what the teacher says.
- After changing a line in `world*.ts` or `phrases.ts`, update its key in `northern.ts`, or add one if the line has Southern words.
  `northern.test.ts` catches old keys and the most common Southern words, not every one.
- The generator writes `wording` into `voices.json` only when the set has every Northern clip. Until then the set keeps the Southern texts.
- Show a fixed phrase on screen with `inWording(PHRASES.x)`; `speak` does it by itself.

When rewording a lesson line into Southern, keep the original word if the lesson practises its sound (mẹ for m, bát for at) or if
the Southern word is not decodable yet ("chén" needs "en"). The world tests catch the second case, not the first.

## Make clips
1. `npx vitest run src/content scripts` must pass. `speech.coverage.test.tsx` fails when a component says a text `collectSpeech` lacks.
2. Run the coverage script to see what is missing.
3. Generate. Only missing clips are made, unless `--force` is given:
   - **GitHub Actions (normal way):** Actions -> *Teacher voice* -> provider `vieneu`, mode `sets`, voice `all` or set ids. The run
     commits the clips to its branch and redeploys the live site, so start it only when the user asked for that.
   - **Locally:** Python 3.12, ffmpeg, the pinned `pip install` line from `.github/workflows/audio.yml`, then
     `npm run audio:gen -- --provider vieneu --sets all`. The model comes from Hugging Face.
     In a cloud session, allow `huggingface.co` and `us.aws.cdn.hf.co`, and set `HF_HUB_DISABLE_XET=1` and `PYTHON=<venv>/bin/python`.
   - `--dry` counts what would be made, per set, without making it.
4. Run the coverage script again. Exit code 0 means every set is complete and its manifest matches.
5. List the new or changed texts for a person to listen to. Put single letters, vần and tone names first: they go wrong most.

Keep all sets complete. A set with gaps switches to the phone's voice in the middle of a lesson.

## Fix one clip
1. Find what is wrong: the word is read as English, cut off, rushed, or has the wrong tone.
2. Read as English ("in", "hat"): add it to `ENGLISH_LOOKALIKES` in `scripts/lib/pronounce.ts` (with a test); it is then spoken inside
   a Vietnamese sentence and cut out.
   Spelled out or given other sounds ("ôp" as "ô pê", "on" as "ơn"): add the exact sounds to `scripts/phonemes.json`. Bare vần
   ending in p, t, c, ch are handled by `modelText`.
   Anything else: add `"text in the app": "text for the model"` to `overrides` in `scripts/pronunciation.json`. The app text stays the same.
3. Remake it: `npm run audio:gen -- --provider vieneu --sets all --only "cờ" --force` (or the workflow's `only` + `force`).
   `--only` needs the exact full text ("0 clips" means no match) and splits on commas. For a text that
   contains a comma, delete its `<key>.mp3` in each set and generate without `--only` and `--force`.
   When the text is right but one take came out badly, `npm run audio:retake -- --set <id> --only "dê,vờ"` makes takes until the
   recogniser hears the word (reports from the app do the same through `sound-fix.yml`).
4. Raise `CLIP_VERSION` in `src/lib/clip-version.ts`, or phones keep the old clip. `npm run audio:check -- --set all --only "cờ"` shows what
   a speech recogniser hears (run `npm run asr:fetch` once before); it helps with words, less with single letters.
5. A real recording also works: save it as `<key>.mp3` (key from `npm run audio:list`) in the set's folder. `--force` would overwrite it.

## Add a voice set
Add one entry to `scripts/voice-sets.json`; the settings screen picks it up once clips exist.
```json
{ "id": "bac-ten-giong-dem", "label": "Giọng Bắc · Tên Giọng · có đệm", "note": "giọng đọc truyện", "voice": "Tên Giọng", "method": "pad", "tempo": 0.9, "shortTempo": 0.8, "wording": "north" }
```
- `id`: `nam-` or `bac-`, voice, method; lowercase letters, digits and hyphens (`parseProgress` drops anything else). It is saved in
  users' settings, so do not rename it later.
- `voice`: the exact VieNeu name. `vieneu_synth.py` prints all preset names when it starts; do not guess one.
- `method`: `pad` (silence around short words; the usual choice), `carrier` (cut out of a sentence), `plain`.
- `tempo` below 1 is slower. Keep about 0.9 for sentences and 0.8 for single sounds.
- `wording`: `"north"` for a Northern voice; leave it out for a Southern one.
- **Listen before making everything:** workflow mode `samples` with the voice name makes 7 clips and commits nothing.
- A set is about 1,600 files and 16-25 MB in git for good. Tell the user before adding one.
- Never write `public/audio/voices.json` or a `manifest.json` by hand when the generator can; it rewrites both.

## Providers
VieNeu-TTS is free, needs no key and makes the current sets. FPT.AI and Zalo code exists (`scripts/lib/tts.ts`) but has only been tested
with mocks. They receive the texts over the internet and need a repository secret; never ask for the key in chat. Check a provider's or
model's terms before publishing its audio.
