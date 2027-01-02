/**
 * A report of wrong-sounding clips: a GitHub issue that .github/workflows/sound-fix.yml reads to make them again.
 * It holds the voice and the words, nothing about the child or the account. The app only builds the link; the parent opens it,
 * reads the text and sends it from their own GitHub account.
 */
const NEW_ISSUE = 'https://github.com/SamTranBosch/vi-truck-app/issues/new';
export const REPORT_TITLE = '[Âm thanh]';
/** GitHub refuses a link of more than about 8,000 characters. */
const MAX_LINK = 6000;
/** in place of the words: check the whole voice and make everything again that is not heard correctly */
const ALL = 'all';

export interface SoundReport {
  voice: string;
  words: string[] | 'all';
}

const link = (voice: string, count: number, words: string) =>
  `${NEW_ISSUE}?${new URLSearchParams({ title: `${REPORT_TITLE} ${count} chữ đọc sai`, body: `Các chữ cô đọc sai:\n\nvoice: ${voice}\nwords: ${words}\n` })}`;

/** Too many words for a link: the report asks for the whole voice instead (`whole`). */
export function reportLink(voice: string, words: string[]): { url: string; whole: boolean } {
  const url = link(voice, words.length, words.join(', '));
  return url.length <= MAX_LINK ? { url, whole: false } : { url: link(voice, words.length, ALL), whole: true };
}

/** Anyone can write an issue, so only voices and words the app really has are kept. */
export function parseReport(body: string, voices: string[], texts: string[]): SoundReport | null {
  const field = (name: string) => body.normalize('NFC').match(new RegExp(`^${name}:(.*)$`, 'm'))?.[1].trim() ?? '';
  const voice = voices.find((v) => v === field('voice'));
  if (!voice) return null;
  if (field('words') === ALL) return { voice, words: ALL };
  const known = new Set(texts);
  const words = [...new Set(field('words').split(',').map((w) => w.trim()))].filter((w) => known.has(w));
  return words.length ? { voice, words } : null;
}
