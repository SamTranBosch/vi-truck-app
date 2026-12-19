/**
 * Pronunciation overrides for the voice model.
 *
 * The app shows (and keys the clip by) one text, but the model sometimes says it badly: a single letter read as a
 * word, a particle swallowed, a tone that comes out flat. scripts/pronunciation.json maps such a text to the text the
 * model should be given instead. Only the synthesis input changes: the clip keeps the key of the original text, so
 * nothing in the app has to change.
 *
 *   { "overrides": { "nè": "nè nè", "ă": "ắ" } }      <- shape of the file
 *
 * Keys are matched after NFC normalisation and trimming. After changing an entry, regenerate that clip:
 *   npm run audio:gen -- --provider vieneu --sets all --only "nè" --force
 */
import { readFileSync } from 'node:fs';

export type Overrides = Record<string, string>;

const norm = (s: string) => s.normalize('NFC').trim();

/** The text to give the model for `text`: the override if there is one, else the text itself. */
export function spokenText(text: string, overrides: Overrides): string {
  const key = norm(text);
  for (const [from, to] of Object.entries(overrides)) if (norm(from) === key) return norm(to);
  return text;
}

export function loadOverrides(file: string): Overrides {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as { overrides?: unknown };
    const out: Overrides = {};
    if (data.overrides && typeof data.overrides === 'object') {
      for (const [k, v] of Object.entries(data.overrides as Record<string, unknown>)) if (typeof v === 'string' && v.trim()) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Short plain-ASCII Vietnamese syllables that are also English words: the model may read them with an English voice. */
const ENGLISH_LOOKALIKES = new Set(['hat', 'pin', 'sum', 'ben', 'but', 'hot', 'hop', 'tin', 'ban', 'cam', 'con', 'kip', 'dep', 'mit', 'sen', 'men']);

/**
 * True when the model, given this text bare, may guess the language wrong and say it in English.
 * That happens with a lone vowel letter ("i" -> "ai"), a vần with no first consonant ("an", "in", "on", "up") and a few
 * syllables that are English words ("hat", "pin"). A word with a tone mark or a letter like ơ, ô, ê is unmistakably
 * Vietnamese, so it is false. These texts are spoken inside a Vietnamese carrier phrase and cut out (see vieneu_synth.py).
 */
export function needsVietnameseContext(text: string): boolean {
  const t = norm(text).toLowerCase();
  if (!/^[a-z]+$/.test(t)) return false;
  return /^[aeiouy]/.test(t) || ENGLISH_LOOKALIKES.has(t);
}
