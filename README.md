# Xe Học Chữ — Vietnamese letters game for a 5-year-old

A phone-first PWA (iPhone primary, iPad supported). A fire truck is hidden under 16 mud tiles;
each finished lesson wipes one tile. World 1 = "Mở đầu" + lessons 1–15 of Cánh Diều *Tiếng Việt 1, Tập 1*
(letters a c o ô ơ d đ e ê l b g h i ia, tones huyền/sắc/hỏi/nặng/ngã, 3 own-written stories, 2 reviews).
Texts, stories and pictures are original (emoji/SVG), not copied from the textbook.

## Run
```bash
npm install
npm run dev        # http://localhost:5173 (use --host to open from a phone on the same Wi-Fi)
npm test           # unit + component tests
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ on :4173 (service worker only works on the built version)
```

## Put it on the iPhone / iPad
1. Host `dist/` over HTTPS (Cloudflare Pages, Netlify, GitHub Pages — all free; the build uses relative paths).
2. Open the URL in **Safari**, tap Share → **Add to Home Screen**. Always play from the home-screen icon:
   Safari tabs and the installed app have separate storage, and installed apps are not wiped after 7 days of non-use.
3. Open it once online; after that it works offline (all assets and audio are precached).

Progress is stored on the device and, with Google accounts turned on, synced per account (see below). Parent area: **hold the ⚙️ button 2 seconds, or tap it 3 times quickly** (Chrome on iPhone can break off a long press) → sound on/off, save/restore progress
as a file (move a child to a new device), reset.

## Google accounts (optional)
Sign-in is required when `.env.production` has the four Firebase values (public identifiers, not secrets); setup steps: `docs/GOOGLE_LOGIN_SETUP.md`.
Every account has the same lessons and its own progress. The app plays from the copy on the device (`xe-hoc-chu:progress:<uid>`),
so it works offline, and merges it with the Firestore document `progress/<uid>` (`src/lib/sync.ts`, `src/lib/merge.ts`): finished
lessons from all devices are kept, the newest settings win, and a "start over" applies everywhere. Progress and the days the app was opened are stored there, no
name or email. Lessons finished on the device before anybody signed in belong to no account; a parent can move them into one in the parent
area. Sign-out is there too. `npm run dev` has no accounts unless `VITE_FIREBASE_*` is in `.env.local`.

**Learning path.** The 96 lessons are shared, but every account has its own way through them (`src/lib/path.ts`): a starting truck picked
at the first sign-in, lessons the parent took out, and "Bài hôm nay", a daily list of up to two finished lessons with 3+ mistakes since
their last review plus the next new lesson. Parents change it in the parent area under "Lộ trình học".

## Voice sets (switchable in the app)
Clips live in one folder per voice set, `public/audio/<set-id>/`, listed in `public/audio/voices.json`. The sets are defined in
`scripts/voice-sets.json`: plain Thục Đoan (first version), Thục Đoan with padding (`dem`) or a carrier phrase (`cau`), Mỹ Duyên
(Southern) and Mai Anh (standard Northern). Single letters are the weak spot of open-source TTS (very short audio gets clipped or
rushed), so the `dem` and `cau` sets add silence/context around short words and trim afterwards (`scripts/vieneu_synth.py`).
In the app: hold the gear 1.5 s -> "Giọng cô giáo" -> "Nghe thử" -> pick. The choice is saved with the progress.
Generate sets: Actions -> Teacher voice -> provider `vieneu`, mode `sets`, voice `all` (or ids, comma separated; `force` redoes them).
Only the chosen set is downloaded and cached for offline use, so after a deploy reload twice.
The default set is `nam-thuc-doan-dem` (Thục Đoan with padding). Kim Thanh and Thùy Dung are extra Southern women to compare;
a set only shows up in the app once its clips exist.

**Sound check.** Parent area -> "Kiểm tra phát âm": play a word, record it, and see what a speech recogniser
([tinyasr](https://github.com/dkaraush/tinyasr)) hears in the clip or the recording. It runs on the phone; no sound is saved or sent. Its
files (40 MB) come from our own site: `npm run asr:fetch` puts them in `public/asr/` (not in git), and the Pages and Docker builds do so too.
On a computer: `npm run audio:check -- --set nam-thuc-doan-dem --only "ca,cà"` or `--set all --lesson bai-1`. It is often wrong about
single letters and vần, so use it to decide what to listen to.

**Northern wording.** With the Northern voice, lessons and phrases use Northern words ("mẹ", "bố", "nhé") on screen and aloud
(`src/content/northern.ts`). This switches on by itself once that set has a clip for every Northern text.

**Automatic run and reports.** In the same place, "Tự phát và kiểm tra" plays every word of a lesson (or of all later lessons) and lists
those the recogniser did not hear; "Chạy lại … chữ chưa đạt" repeats only these, also after closing the app. The parent ticks the words
that really sound wrong (or all) and presses "Báo lỗi": GitHub opens with a ready-made issue (voice and words, nothing about the child).
When there are too many words for a link, the issue says `words: all`: the whole voice is checked and every misheard clip made again.
`.github/workflows/sound-fix.yml` then makes the clips again and opens a pull request. It starts by itself for people with write
access; for others, add the label `sound-fix`. For the pull request, turn on **Settings → Actions → General → Allow GitHub Actions to
create and approve pull requests**; otherwise the workflow leaves a link in the issue.

**Speaking practice.** Parent area -> "Luyện nói". Adds a microphone button to "làm quen" and "tập đọc". A word that was heard is
praised; otherwise the teacher says it again. It is never counted as a mistake. The recording is heard on the phone and dropped.

**Night mode.** Parent area -> "Chế độ ban đêm". The choice is saved with the progress.

**Wording.** The teacher talks like a Southern woman: "con", "cô", "nghen", "nè" (`src/content/phrases.ts`). A clip is keyed by its
text, so after changing a line the new line is read by the phone's voice until you run Actions -> Teacher voice -> mode `sets`, voice
`all` (it makes only the missing clips). The model's text converter does not know bare vần and letters ("ôp" became "ô pê", "â" "a circumflex", "o" "ô"): `modelText` in
`scripts/lib/pronounce.ts` and the exact sounds in `scripts/phonemes.json` correct that. To fix another word the model says badly, add it to `scripts/pronunciation.json`
(`"text in the app": "text for the model"`), then regenerate it with `npm run audio:gen -- --provider vieneu --sets all --only "text" --force`.
Southern speakers say hỏi and ngã with the same tone, so for the tone lessons the Northern set (`bac-mai-anh-dem`) is the one that
keeps the two apart.

## Teacher voice (Southern female)
Until clips exist the app uses the phone's built-in Vietnamese voice (northern, robotic). The real teacher voice is
**baked in**: mp3 files in `public/audio/` that the service worker caches for offline use.

**Current voice: VieNeu-TTS** (open source, Apache-2.0, github.com/pnnbao97/VieNeu-TTS), voice `Thục Đoan` (Southern female, story style),
made by the workflow on the GitHub runner: no key, no quota, about 4 minutes for all clips. Other Southern women: `Mỹ Duyên`, `Kim Thanh`,
`Thùy Dung`. To change: Actions -> Teacher voice -> provider `vieneu`, voice `south-female`, mode `samples` -> listen; then mode `all`,
the chosen voice, and tick **force** (it replaces the existing clips). Speed is a tempo factor (`--speed 0.9`, lower = slower).

Web-API providers with Southern female voices (free tiers; Zalo's quota was used up in testing, see BACKLOG):
| Provider | Voice ids | Key variable |
|---|---|---|
| FPT.AI (docs.fpt.ai, v5) | `lannhi`, `linhsan` | `FPT_API_KEY` (console.fpt.ai -> create project -> enable Text to Speech) |
| Zalo AI | `1` (South female; ids as in the ZaloTTS wrapper: 1/2 women South/North, 3/4 men South/North) | `ZALO_API_KEY` (key page linked from zalo.ai/docs/api/getting-started) |

**Easiest: GitHub Actions (key stays a secret, never in chat or code)**
1. Repo Settings -> Secrets and variables -> Actions -> New repository secret: `FPT_API_KEY` (and/or `ZALO_API_KEY`).
2. Actions tab -> **Teacher voice** -> Run workflow -> mode `samples`, voice `lannhi,linhsan` -> download the
   `voice-samples` artifact and **listen on the phone speaker**. Repeat with provider `zalo`, voice `1` to compare.
3. Run again with mode `all` and the chosen voice. It commits `public/audio/*.mp3` + `manifest.json` and starts the Pages and
   Docker workflows. Reload the app twice on the phone (the first reload installs the new service worker).

**Or locally:**
```bash
FPT_API_KEY=... npm run audio:gen -- --samples --provider fpt --voices lannhi,linhsan   # -> voice-samples/
FPT_API_KEY=... npm run audio:gen -- --provider fpt --voice lannhi                        # all clips -> public/audio
npm run audio:gen -- --dry                                                                # list only
```
The request code (`scripts/lib/tts.ts`) follows the providers' docs and is covered by mocked tests; it has **not** been run
against the live APIs yet. Single letter sounds and tones ("cờ", "a", "huyền") are where TTS is weakest: have a native speaker
listen to those first. A real recording by a teacher can replace any clip: drop `<key>.mp3` (key from `npm run audio:list`)
into `public/audio/` and add it to `manifest.json`.

## Architecture
```
 content (TS data) ─┐                              ┌─ public/audio/*.mp3 + manifest.json  (optional teacher clips)
 vietnamese.ts ─────┼─> React + Vite SPA ──build──> dist/  (index.html, assets/, sw.js, manifest, icons)
 progress (IndexedDB/localStorage on the device) ─┘        │
                                                           ├─ GitHub Pages  (HTTPS, free)      <- recommended for iPhone
                                                           └─ Docker image (nginx, :8080)       <- ghcr.io/<owner>/<repo>
```
- Static site, no server of our own. Accounts are optional: with the Firebase settings in the build, people sign in with Google
  and each account's progress is synced; without them there are no accounts and progress lives only on the device.
- A service worker precaches everything (including audio), so after the first visit it works offline.
- iPhone needs **HTTPS** for the service worker and Add-to-Home-Screen, so "localhost over Wi-Fi" is only good for quick looks.

## Security checks
`.github/workflows/security.yml` runs on every pull request, on `main` and every Monday (new holes in old packages):
| Check | Finds | When it fails |
|---|---|---|
| Leaked secrets | keys and passwords, in the whole git history (gitleaks) | replace the key at its provider first; removing the line is not enough |
| Packages | known holes, high or critical (`npm audit`) | `npm audit fix`, then run the tests |
| Project rules | outside hosts, trackers, open database rules, e-mails and phone numbers, unsafe workflows (`npm run security`) | the message on the line says what to do |
| Code (CodeQL) | unsafe code patterns | details are under the Security tab |

It cannot see everything: `firestore.rules` in the repository may differ from what is published in the Firebase console, and no scanner
understands intent. For that, ask Claude Code for the `security-reviewer` agent.

## GitHub: CI, Pages, Docker (step by step)
Workflows in `.github/workflows/`:
| File | Runs on | Does |
|---|---|---|
| `ci.yml` | every push / PR | `npm ci`, typecheck, 153 tests, production build |
| `security.yml` | every PR, push to `main`, Mondays | security checks, see above |
| `pages.yml` | push to `main` | test + build + publish `dist/` to GitHub Pages |
| `docker.yml` | push to `main`, tags `v*` | builds the Docker image and pushes `ghcr.io/<owner>/<repo>:latest` / `:<sha>` / `:<version>` |

One-time setup after the first push:
1. Create the repo (e.g. `SamTranBosch/vi-truck-app`), push this folder to `main`.
2. **Settings → Pages → Build and deployment → Source = GitHub Actions.** The first `pages.yml` run then prints the URL
   (`https://<owner>.github.io/<repo>/`). Pages on a *private* repo needs a paid GitHub plan; public repos are free.
3. **Settings → Actions → General → Workflow permissions**: leave default; the workflows ask for the permissions they need.
4. Open the Pages URL in iPhone Safari → Share → Add to Home Screen.
5. Docker image: after `docker.yml` succeeds, find it under the repo's **Packages**. It is private by default; set package
   visibility to public if you want `docker pull` without login.

Run the image anywhere (home server, NAS, VPS behind a TLS proxy such as Caddy/Traefik):
```bash
docker build -t xe-hoc-chu .
docker run --rm -p 8080:8080 xe-hoc-chu          # http://localhost:8080   (healthcheck: /healthz)
# or from the registry
docker run -d --name xe -p 8080:8080 --restart unless-stopped ghcr.io/<owner>/vi-truck-app:latest
```
Image = multi-stage (`node:22-alpine` builds, `nginx-unprivileged` serves, runs as non-root on 8080).
`nginx.conf` sets no-cache on `index.html`, `sw.js`, `registerSW.js`, the manifest (so updates reach the phone) and
long immutable caching on hashed `assets/`.

Releasing a new version: commit to `main` (Pages + `:latest` update automatically) or tag `git tag v0.1.0 && git push --tags`
for a versioned image. Phones pick up the update the next time the app is opened online (service worker `autoUpdate`).

Adding the teacher voice to a deployed build: see "Teacher voice" above (workflow `audio.yml`, key kept as a repository secret).

## Code map
- `src/lib/vietnamese.ts` — syllable parser; answers for "which word has sound X / tone Y" are computed, not typed.
- `src/content/world1.ts` — the 16 lessons as data; `world1.test.ts` checks decodability (only taught letters used), hunt answers, tone order.
- `src/components/activities/*` — meet, spell, hunt, findLetter, trace, pick, story, combine.
- `src/lib/mud.ts`, `TruckScene.tsx`, `TruckArt.tsx` — tiles over the truck picture; `UNLOCK_CELLS` sets the scattered reveal order.
- `src/lib/audio.ts` — clip player + speechSynthesis fallback + sound effects; `progress.ts` — storage.

See `BACKLOG.md` for later ideas and `docs/WORLD1_CONTENT.md` / `docs/LESSON_MAP.md` for the textbook mapping.

## Pictures
Word pictures are Noto emoji SVGs bundled in `src/assets/noto/` (Apache-2.0, see `NOTICE`). `Pic` finds a picture by its emoji, so `src/content/pictures.ts` still maps words to emoji. To add a new emoji: add it to the list, then run `node scripts/extract-pics.mjs <sprites/all.svg from @svgmoji/noto> <list>` (see the script header). A custom hero picture for the map can be dropped in `src/assets/hero/` (see the README there).
