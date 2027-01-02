#!/usr/bin/env python3
"""Reads a job list and writes mp3 files with VieNeu-TTS (open source, runs on the CPU, no API key).

  python3 scripts/vieneu_synth.py --jobs jobs.json --voice "Thục Đoan" --method pad --tempo 0.9 --short-tempo 0.8

jobs.json: [{"out": "public/audio/<set>/<key>.mp3", "text": "cá", "say": "cá"}, ...]   ("say" is optional: what to speak)
Needs: pip install vieneu soundfile numpy, and ffmpeg. Exit code 2 when some clips failed (the others are kept).
The model (a few hundred MB) is downloaded from Hugging Face on the first run.

Methods (single sounds and words are where small TTS models are weakest: they rush, clip or add noise):
  plain    the text as it is.
  pad      short texts get a full stop and a little silence before and after, and are spoken more slowly.
  carrier  short texts are spoken after a short sentence ("Con đọc nè. Cờ.") so the voice keeps a stable rhythm and tone; the
           word is then cut out at the long pause between the two. Without a clear pause the clip falls back to the pad method.

Every short text is given to the model as Vietnamese sounds, so a bare "i" or "in" is not read in English.

Words the model's text converter reads wrongly get their exact sounds from scripts/phonemes.json. The model also now and
then adds a sound after a short word ("ca" came out as "ca-phê"), so a short clip with more sounds than words, or one that is too
long for its words (something is stuck to the word without a pause), is made again.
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
from vieneu_utils.phonemize_text import phonemize_with_dict  # noqa: E402
import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

tts = Vieneu()
names = [v for _, v in tts.list_preset_voices()]
print(f"{len(names)} preset voices: {', '.join(names)}", flush=True)
if args.voice not in names:
    print(f"Voice '{args.voice}' not found.", file=sys.stderr)
    sys.exit(1)

CARRIER = "Con đọc nè. {}."
# a full stop gives a pause of about 0.3 s; a shorter one may be inside the carrier itself, and its last word would be kept
CARRIER_PAUSE = 0.2
TRIM = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05"


# how often a short clip with an extra sound is made again
MAX_TAKES = 6
# seconds of sound in one syllable at tempo 1; a clip with "là" in front of the word is longer
MAX_SYLLABLE = 0.42


def say(text):
    return tts.infer(text, voice=args.voice, phoneme_dict=PHONEMES)


def say_word(text):
    """A short text alone. Its sounds are looked up inside a Vietnamese sentence: alone, "in" or "i" is taken for English."""
    words = re.sub(r"[.!?,]", "", text).split()
    sounds = phonemize_with_dict(CARRIER.format(" ".join(words)), phoneme_dict=PHONEMES).rstrip(" .").split()[-len(words):]
    known = {w: s for w, s in zip(words, sounds) if w.lower() not in PHONEMES}
    return tts.infer(" ".join(words) + ".", voice=args.voice, phoneme_dict={**PHONEMES, **known})


def measure(path):
    """(number of sounds, seconds from the first to the last). A sound lasts 0.12 s or more, with 0.2 s of quiet before the next one."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "s16le", "-ar", "8000", "-ac", "1", "-"], capture_output=True).stdout
    x = np.abs(np.frombuffer(raw, dtype=np.int16).astype(np.int32))
    step = 160  # 20 ms
    loud = [x[i:i + step].max() for i in range(0, len(x) - step, step)]
    if not loud:
        return 0, 0.0
    on = [v > max(loud) * 0.06 for v in loud]
    count, start, last = 0, None, 0
    for i, o in enumerate(on + [False] * 10):
        if o:
            start = i if start is None else start
            last = i
        elif start is not None and i - last >= 10:
            count += last + 1 - start >= 6
            start = None
    at = [i for i, o in enumerate(on) if o]
    return count, (at[-1] + 1 - at[0]) * 0.02


def clean(path, text):
    """False when something else than the words of a short text is in the clip."""
    words = len(text.split())
    count, length = measure(path)
    return 1 <= count <= words and length * clamp(short_tempo) <= MAX_SYLLABLE * words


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


def last_word(wav):
    """(start, end) of what follows the last long pause, or None."""
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", wav, "-af", f"silencedetect=noise=-38dB:d={CARRIER_PAUSE}", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    total = ffprobe_duration(wav)
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", r.stderr)]
    # a silence that runs to the end of the file is not the pause before the word
    pauses = [(a, b) for a, b in zip(starts, ends) if a > 0.3 and total - b > 0.1]
    if not pauses:
        return None
    start = pauses[-1][1]
    after = [a for a in starts if a > start]
    return start, after[0] if after else total


def make(text, out, context):
    """Makes one clip; returns how it was made. context = cut it out of a sentence, whatever the method is."""
    if not is_short(text):
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, "clip.wav")
            sf.write(wav, say(text), tts.sample_rate)
            encode(wav, out, args.tempo)
        return args.method
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "clip.wav")
        carrier = args.method == "carrier" or context
        if carrier:
            sf.write(wav, say(CARRIER.format(text)), tts.sample_rate)
            cut = last_word(wav)
            if cut:
                encode(wav, out, short_tempo, pad=True, start=max(0.0, cut[0] - 0.04), end=cut[1] + 0.10)
                if clean(out, text):
                    return "carrier"
        sf.write(wav, say_word(text), tts.sample_rate)
        encode(wav, out, short_tempo, pad=args.method != "plain")
        return "carrier->pad" if carrier else args.method


failed = 0
fallbacks = 0
extra = []  # short clips that still have something extra after MAX_TAKES
short_tempo = args.short_tempo if args.short_tempo is not None else args.tempo
for i, job in enumerate(jobs, 1):
    # "say" (optional) is the text corrected for the model (scripts/lib/pronounce.ts); the clip file name comes from "out"
    text, out = job.get("say") or job["text"], job["out"]
    try:
        started = time.time()
        os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
        for take in range(1, MAX_TAKES + 1):
            how = make(text, out, bool(job.get("context")))
            if not is_short(text) or clean(out, text):
                break
        else:
            extra.append(text)
        if how == "carrier->pad":
            fallbacks += 1
        if os.path.getsize(out) < 800:
            raise RuntimeError("clip is empty")
        print(f"[{i}/{len(jobs)}] {args.voice} ({how}, take {take}): {text} -> {ffprobe_duration(out):.2f}s, took {time.time() - started:.1f}s", flush=True)
    except Exception as e:  # keep going: one bad clip must not lose the rest
        failed += 1
        print(f"[{i}/{len(jobs)}] FAILED \"{text}\": {e}", file=sys.stderr, flush=True)

print(f"done, {failed} failed, {fallbacks} carrier clips fell back to pad", flush=True)
if extra:
    print(f"LISTEN to these {len(extra)} clips: they still have an extra sound: {extra}", flush=True)
sys.exit(2 if failed else 0)
