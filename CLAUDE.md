# Xe Học Chữ (vi-truck-app)

A phone-first PWA that teaches a 5-year-old to read Vietnamese. 96 lessons (6 trucks x 16 mud tiles) follow Cánh Diều
*Tiếng Việt 1, Tập 1*. React 19 + TypeScript + Vite, no server of our own; optional Google sign-in syncs progress via Firestore.
Main device: iPhone in portrait, installed from Safari. All UI text is Vietnamese; code, comments and docs are English.

## Commands
```bash
npm ci
npm run dev          # http://localhost:5173, no sign-in unless VITE_FIREBASE_* is in .env.local
npm run typecheck
npm test             # everything; one file: npx vitest run src/lib/audio.test.ts
npm run build        # typecheck + dist/; the service worker only works on the built version
npm run version:check  # a pull request must raise the version: npm version patch|minor --no-git-tag-version
npm run security     # project security rules: outside hosts, trackers, database access, personal data, workflows
npm run audio:list   # every text the app can say, with its clip file name
npm run asr:fetch    # speech model for "Kiểm tra phát âm" into public/asr/ (40 MB, not in git)
npm run audio:check -- --set nam-thuc-doan-dem --only "ca,cà"   # what a speech recogniser hears in the clips
npm run audio:retake -- --set nam-thuc-doan-dem --only "dê,vờ"  # make them again until the recogniser hears the right word
npx tsx .claude/skills/lesson-voice/scripts/check-coverage.ts   # which voice clips are missing, per voice set
```
CI runs typecheck, tests, build and `audio:list`; `security.yml` checks every pull request (see README, "Security checks"). A push to `main` deploys to GitHub Pages, so `main` is live.

## Where things are
| Path | What |
|---|---|
| `src/content/world1..6.ts`, `worlds.ts` | lessons as data |
| `src/content/phrases.ts` | every fixed sentence the teacher says |
| `src/content/northern.ts` | Northern version of the Southern texts |
| `src/content/speech.ts` | `collectSpeech`: the list of texts that get a voice clip |
| `src/content/pictures.ts` | word -> emoji -> bundled Noto SVG (`src/assets/noto/`) |
| `src/lib/vietnamese.ts` | syllable parser; quiz answers are computed from it |
| `src/lib/audio.ts` | clip player, fallback to the phone's voice, sound effects |
| `src/lib/asr/`, `SpeechCheck.tsx` | speech recognition on the phone, for the parent area |
| `SayIt.tsx` | speaking practice for the child (off until a parent turns it on) |
| `src/lib/report.ts`, `sound-fix.yml` | a parent reports wrong sounds -> GitHub issue -> clips made again -> pull request |
| `src/lib/progress.ts`, `merge.ts`, `sync.ts`, `path.ts` | progress, merging devices, cloud sync, learning path |
| `src/lib/people.ts`, `usage.ts`, `Admin.tsx`, `firestore.rules` | admin page: accounts, roles, blocking, numbers (`docs/ADMIN_SETUP.md`) |
| `src/components/activities/` | one component per activity type |
| `src/styles.css`, `src/lib/theme.ts` | all styling; day and night colours are tokens |
| `scripts/` | voice generation; `public/audio/<set-id>/` holds the clips |
| `docs/WORLD*_CONTENT.md` | what follows the book and what is ours |

## Rules that are easy to break
- **A changed text loses its voice.** A clip's file name is made from the exact text, so editing any spoken line (even punctuation)
  means new clips in every voice set. Until then the phone's own voice reads it, or nothing does.
- **A clip that is made again** (same text, new sound) needs a higher `CLIP_VERSION` in `src/lib/clip-version.ts`, or phones keep playing the old one.
- **Words must be decodable.** `read` lines use only letters, vần and tones taught up to that lesson. The tests check it; when one
  fails, change the word, not the test.
- **Do not type quiz answers.** They are computed from the words by `vietnamese.ts`.
- **Do not copy the textbook's sentences, poems or pictures.** Vần, words and order follow the book; sentences are our own.
- **The teacher speaks Southern** ("con", "cô", "nghen", "nè", "má", "ba", "heo"), except where a lesson needs the original word.
  Northern voices use `northern.ts`: change a line and its key there must change too.
- **New activity type:** `types.ts`, a component, `LessonPlayer.tsx`, `activitySpeech` in `speech.ts`, and the `ActivityView`
  switch in `speech.coverage.test.tsx`.
- **New field in `Progress`:** add it to `emptyProgress` and validate it in `parseProgress` (old saves lack it). `mergeProgress` keeps
  the newest device's value; add a rule there if that is wrong for the field.
- **An account sees only its own data.** Never show, count or offer what another account, or the device without an account, has:
  not as a hint or a question either. The one exception is the admin page (`Admin.tsx`): account codes and days, never progress. Anything kept on the device for an account has its uid in the key.
- **Every pull request raises the version** in `package.json` (patch for a fix, minor for a feature). CI checks it; the parent area shows it.
- **Lesson ids are stored in children's progress.** Never rename or reuse one.
- **Each world has exactly 16 lessons** (the 4 x 4 mud grid).

## Privacy and secrets
- This is an app for a child: no analytics services, ads or third-party calls at runtime. Firestore holds progress, the days the app was opened
  (`users`) and who is an admin or blocked (`access`), never name or email. `PRIVACY_NOTE` in `src/lib/privacy.ts` tells parents; keep it true.
- `.env.production` holds public Firebase identifiers and is committed on purpose. API keys (`FPT_API_KEY`, `ZALO_API_KEY`) belong in
  GitHub Actions secrets, never in code, chat or commits.
- The repository is public: no names, e-mail addresses or phone numbers in files or commit messages. Do not describe an unfixed
  security hole in a public issue or pull request; tell the owner.

## Skills and agents
- Skill `lesson-voice`: anything about spoken text, clips, Southern or Northern voices.
- Skill `ui-ux-themes`: anything about colours, themes, layout, animation, pictures.
- Agent `voice-auditor`: read-only report on clip coverage, wording and pronunciation risks.
- Agent `ui-reviewer`: read-only review of the app in real screenshots.
- Agent `security-reviewer`: read-only security and privacy review of a change. Use it before opening a pull request.

## What cannot be checked here
Whether a clip *sounds* right and how the app behaves on a real iPhone (audio unlock, silent switch, Add to Home Screen). Say so and
ask a person to listen or try it; do not report these as verified.

`README.md` has setup, deployment and voice details; `BACKLOG.md` has ideas and history. Where they disagree with the code, the code wins.
