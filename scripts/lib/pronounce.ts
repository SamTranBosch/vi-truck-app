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

const SAC: Record<string, string> = { a: 'á', ă: 'ắ', â: 'ấ', e: 'é', ê: 'ế', i: 'í', o: 'ó', ô: 'ố', ơ: 'ớ', u: 'ú', ư: 'ứ', y: 'ý' };
/** A syllable with no tone mark that ends in p, t, c or ch. No Vietnamese word looks like this; a vần in a lesson does. */
const TONELESS_STOP = /(?<![\p{L}])([bcdđghklmnpqrstvx]*[aăâeêioôơuưy]*)([aăâeêioôơuưy])(ch|[ptc])(?![\p{L}])/giu;

/**
 * The text as the model should get it. Its text converter spells out what is not a Vietnamese word ("ôp" -> "ô pê",
 * "ât" -> "a circumflex t") and turns the letter "o" into "ô".
 *  - vần ending in p, t, c, ch get the sắc tone, which is how they are read in class ("ât" -> "ất");
 *  - "o" is written "oo", which scripts/phonemes.json gives the right sound. Other exact sounds are in that file too.
 */
export function modelText(text: string): string {
  return text
    .normalize('NFC')
    .replace(TONELESS_STOP, (_m, start: string, vowel: string, end: string) => start + SAC[vowel.toLowerCase()] + end)
    .replace(/(?<![\p{L}])o(?![\p{L}])/giu, 'oo');
}
