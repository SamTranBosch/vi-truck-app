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
