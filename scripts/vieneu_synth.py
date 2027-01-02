#!/usr/bin/env python3
"""Reads a job list and writes mp3 files with VieNeu-TTS (open source, runs on the CPU, no API key).

  python3 scripts/vieneu_synth.py --jobs jobs.json --voice "Thục Đoan" --method pad --tempo 0.9 --short-tempo 0.8

jobs.json: [{"out": "public/audio/<set>/<key>.mp3", "text": "cá", "say": "cá"}, ...]   ("say" is optional: what to speak)
Needs: pip install vieneu soundfile numpy, and ffmpeg. Exit code 2 when some clips failed (the others are kept).
The model (a few hundred MB) is downloaded from Hugging Face on the first run.

Methods (single sounds and words are where small TTS models are weakest: they rush, clip or add noise):
  plain    the text as it is.
  pad      short texts get a full stop and a little silence before and after, and are spoken more slowly.
  context  (any method) a job flagged "context" in jobs.json (a bare letter such as "i", or an English look-alike such as "in")
           is always cut out of a carrier phrase: alone, the model reads it as English ("i" -> "ai").
  carrier  short texts are spoken inside a carrier phrase ("Đọc là: cờ.") so the voice keeps a stable rhythm and
           tone; the target word is then cut out by finding the pause before it. When no clean cut is found the
           clip falls back to the pad method (the log says so).

Words the model's text converter reads wrongly get their exact sounds from scripts/phonemes.json. The model also now and
then adds a sound after a short word ("ca" came out as "ca-phê"), so a short clip with more sounds than words is made again.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time

ap = argparse.ArgumentParser()
ap.add_argument("--jobs", required=True)
ap.add_argument("--voice", default="Thục Đoan")
ap.add_argument("--method", choices=["plain", "pad", "carrier"], default="plain")
ap.add_argument("--tempo", type=float, default=0.9, help="1.0 = as generated; below 1 = slower, same pitch (good for a 5-year-old)")
ap.add_argument("--short-tempo", type=float, default=None, help="tempo for single sounds and words (default: same as --tempo)")
args = ap.parse_args()

jobs = json.load(open(args.jobs, encoding="utf8"))

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "phonemes.json"), encoding="utf8") as f:
    PHONEMES = json.load(f)["phonemes"]

from vieneu import Vieneu  # noqa: E402  (slow import, after argument parsing)
import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

tts = Vieneu()
names = [v for _, v in tts.list_preset_voices()]
print(f"{len(names)} preset voices: {', '.join(names)}", flush=True)
if args.voice not in names:
    print(f"Voice '{args.voice}' not found.", file=sys.stderr)
    sys.exit(1)

CARRIER = "Đọc là: {}."
# tried in turn for a clip flagged "context" when the first carrier gives no clean cut
CARRIERS = [CARRIER, "Con đọc là: {}.", "Chữ này đọc là: {}."]
TRIM = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05"


# how often a short clip with an extra sound is made again
MAX_TAKES = 6


def say(text):
    return tts.infer(text, voice=args.voice, phoneme_dict=PHONEMES)


def count_sounds(path):
    """Stretches of sound (0.12 s or more) with at least 0.2 s of quiet between them. One syllable is one sound."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "s16le", "-ar", "8000", "-ac", "1", "-"], capture_output=True).stdout
    x = np.abs(np.frombuffer(raw, dtype=np.int16).astype(np.int32))
    step = 160  # 20 ms
    loud = [x[i:i + step].max() for i in range(0, len(x) - step, step)]
    if not loud:
        return 0
    on = [v > max(loud) * 0.06 for v in loud]
    count, start, last = 0, None, 0
    for i, o in enumerate(on + [False] * 10):
        if o:
            start = i if start is None else start
            last = i
        elif start is not None and i - last >= 10:
            count += last + 1 - start >= 6
            start = None
    return count


def clamp(t):
    return max(0.5, min(t, 1.5))


def is_short(text):
    """A single sound or word or two: no sentence punctuation, at most 2 words."""
    return len(text.split()) <= 2 and not re.search(r"[.!?,]", text)


def ffprobe_duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True)
    return float(r.stdout or 0)


def encode(src, out, tempo, pad=False, start=None, end=None):
    """wav -> trimmed, slowed, small mp3. pad adds a short silence before and after."""
    cut = []
    if start is not None:
        cut = ["-ss", f"{start:.3f}", "-to", f"{end:.3f}"]
    chain = f"{TRIM},areverse,{TRIM},areverse,atempo={clamp(tempo)}"
    if pad:
        chain += ",adelay=120|120,apad=pad_dur=0.25"
    chain += ",afade=t=in:d=0.01"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *cut, "-i", src, "-af", chain, "-ar", "44100", "-ac", "1", "-b:a", "64k", out],
        check=True,
    )


def voiced_segments(wav):
    """[(start, end)] of the stretches that are not silence, from ffmpeg silencedetect."""
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", wav, "-af", "silencedetect=noise=-38dB:d=0.10", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    total = ffprobe_duration(wav)
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", r.stderr)]
    segs, cursor = [], 0.0
    for s in starts:
        if s - cursor > 0.05:
            segs.append((cursor, s))
        ends_after = [e for e in ends if e > s]
        cursor = ends_after[0] if ends_after else total
    if total - cursor > 0.05:
        segs.append((cursor, total))
    return segs


def make(text, out, context):
    """Makes one clip; returns (how it was made, True when a context clip had to be spoken bare)."""
    short = is_short(text)
    tempo = short_tempo if short else args.tempo
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "clip.wav")
        if (args.method == "carrier" or context) and short:
            for carrier in CARRIERS if context else CARRIERS[:1]:
                sf.write(wav, say(carrier.format(text)), tts.sample_rate)
                segs = voiced_segments(wav)
                last = segs[-1] if segs else None
                if last and len(segs) >= 2 and 0.12 <= last[1] - last[0] <= 1.6:
                    encode(wav, out, tempo, pad=True, start=max(0.0, last[0] - 0.04), end=last[1] + 0.10)
                    return args.method if args.method == "carrier" else "context", False
            sf.write(wav, say(text if re.search(r"[.!?]$", text) else text + "."), tts.sample_rate)
            encode(wav, out, tempo, pad=True)
            return "carrier->pad", context
        spoken = text
        if args.method in ("pad", "carrier") and short and not re.search(r"[.!?]$", text):
            spoken = text + "."
        sf.write(wav, say(spoken), tts.sample_rate)
        encode(wav, out, tempo, pad=(args.method in ("pad", "carrier") and short))
        return args.method, False


failed = 0
fallbacks = 0
unsafe = []  # context clips that fell back to the bare text: the model may have read them in English
extra = []  # short clips that still have more sounds than words after MAX_TAKES
short_tempo = args.short_tempo if args.short_tempo is not None else args.tempo
for i, job in enumerate(jobs, 1):
    # "say" (optional) is the text corrected for the model (scripts/lib/pronounce.ts); the clip file name comes from "out"
    text, out = job.get("say") or job["text"], job["out"]
    try:
        started = time.time()
        os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
        for take in range(1, MAX_TAKES + 1):
            how, bare = make(text, out, bool(job.get("context")))
            if not is_short(text) or 1 <= count_sounds(out) <= len(text.split()):
                break
        else:
            extra.append(text)
        if how == "carrier->pad":
            fallbacks += 1
        if bare:
            unsafe.append(text)
        if os.path.getsize(out) < 800:
            raise RuntimeError("clip is empty")
        print(f"[{i}/{len(jobs)}] {args.voice} ({how}, take {take}): {text} -> {ffprobe_duration(out):.2f}s, took {time.time() - started:.1f}s", flush=True)
    except Exception as e:  # keep going: one bad clip must not lose the rest
        failed += 1
        print(f"[{i}/{len(jobs)}] FAILED \"{text}\": {e}", file=sys.stderr, flush=True)

print(f"done, {failed} failed, {fallbacks} carrier clips fell back to pad", flush=True)
if unsafe:
    print(f"LISTEN to these {len(unsafe)} clips: no clean cut, so they were spoken bare and may sound English: {unsafe}", flush=True)
if extra:
    print(f"LISTEN to these {len(extra)} clips: they still have an extra sound: {extra}", flush=True)
sys.exit(2 if failed else 0)
