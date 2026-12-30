---
name: ui-ux-themes
description: Use when changing how the app looks or feels - colours, themes, dark or night mode, layout, buttons, fonts, animation, pictures, truck art, the parent area - or when something is cut off, too small, hard to tap or unreadable on iPhone or iPad.
---

# UI, UX and themes

The player is 5 and cannot read yet, on an iPhone, with one thumb. A screen works when the child knows what to tap from pictures,
sound and movement alone. The parent area (`Settings.tsx`) is the only place for adult text.

## The look
Sticker style: thick `--ink` outline, solid drop shadow (`--shadow`), round corners, bright flat colours. All CSS is in `src/styles.css`.
**Later rules override earlier ones** (`.act`, `.map`, `.card-xl`, `.btn-go` are each defined more than once): search for every rule
of a class and change the last one that applies.

| Use | Token or class |
|---|---|
| Text, outlines | `--ink` |
| Right, go on | `--leaf`, `.btn-go`, `.found` |
| Look here, current | `--sun`, `.glow`, `.hint` |
| Letter being learned | `--red`, `.mark` |
| Neutral action | `--sky-deep`, `.btn-sky` |
| Headings, buttons | `--font-display` (Baloo 2) |
| Anything the child reads | `--font-text` (Andika, made for beginning readers) |

Fonts are bundled for offline use. A new font must have every Vietnamese mark: check "ẵ ễ ộ ữ ỵ đ".

## Three kinds of theme exist
1. **Lesson colour:** `--lesson-hue`, set in `LessonPlayer.tsx` from the lesson's position.
2. **Truck (world):** `truck` and `icon` in `worlds.ts`, art in `TruckArt.tsx` / `TruckArts.tsx`, optional photo in `src/assets/hero/`.
3. **App colours:** the tokens in `:root`. There is one palette and no theme switch yet.

### Adding a theme the parent can choose
1. Replace fixed colours with tokens first, with no visible change: `#fff`, `#d8f5df`, `#fffaf0`, the button, `.lesson`, `.celebrate`
   and `.welcome` gradients, and `rgba(31, 43, 71, ...)` shadows. Skip this and a dark theme leaves white cards.
2. Put each theme in `:root[data-theme="<id>"] { ... }`, overriding tokens only. The current look stays the default.
3. Save the choice as a new `Progress` field: type, `emptyProgress`, validation in `parseProgress` (unknown value -> default). Keep it
   in `onReset` in `App.tsx`, as `voice` is. Add tests.
4. Set `document.documentElement.dataset.theme` in `App.tsx`; update `<meta name="theme-color">` too.
5. Add the choice to `Settings.tsx` next to the voices: Vietnamese label and a colour sample.
6. Green stays "right" and yellow stays "look here" in every theme. Truck art and Noto pictures keep their colours, so they need a
   light enough background.

## Limits for every screen
- Tap targets: at least 64 px for the child's main buttons, 48 px for smaller controls, with a gap of 8 px or more.
- Contrast: 4.5:1 for text, 3:1 for large text and icons. White on the top of `.btn-go` is already only 1.9:1; do not add
  text there without fixing it.
- Colour is never the only sign: pair it with a tick, movement or sound.
- A wrong tap gets a gentle shake and "thử lại nghen", never a red cross, lost points or a timer.
- Every spoken instruction can be heard again (`SpeakButton`). New spoken text: use skill `lesson-voice` too.
- Buttons with only a picture have a Vietnamese `aria-label`.
- New endless animations must stop under `prefers-reduced-motion` (a global rule does this; do not override it).
- Respect `env(safe-area-inset-*)`, and use `dvh`, not `vh`.
- Pictures go through `Pic` with bundled Noto SVGs, never raw emoji. No copyrighted characters or textbook pictures. Record new art
  in `NOTICE`.

## Check it
```bash
npm run dev      # in the background
node .claude/skills/ui-ux-themes/scripts/shots.cjs http://localhost:5173 <output folder> [lesson step, default 1]
```
It saves welcome, map, lesson and parent area at small phone, iPhone and iPad size, and reports sideways overflow and buttons under
44 px. Read the pictures: the script cannot tell whether a screen looks right. Step N opens the N-th activity of lesson 1. For any
other activity or world, drive the browser yourself (parent area -> "Chọn xe nhanh" opens every lesson).

Then run `npm run typecheck && npm test`. Tests find elements by Vietnamese labels, so a changed `aria-label` breaks them.
Desktop Chromium is not Safari: tell the user what still needs a look on a real iPhone.
