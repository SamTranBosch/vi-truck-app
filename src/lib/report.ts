/**
 * A report of wrong-sounding clips: a GitHub issue that .github/workflows/sound-fix.yml reads to make them again.
 * It holds the voice and the words, nothing about the child or the account. The app only builds the link; the parent opens it,
 * reads the text and sends it from their own GitHub account.
 */
const NEW_ISSUE = 'https://github.com/SamTranBosch/vi-truck-app/issues/new';
export const REPORT_TITLE = '[Âm thanh]';
/** the clips are made on a shared computer, a few takes for each word */
export const MAX_REPORTED = 40;

export interface SoundReport {
  voice: string;
  words: string[];
}

export function reportUrl({ voice, words }: SoundReport): string {
  const list = words.slice(0, MAX_REPORTED);
  const body = `Các chữ cô đọc sai:\n\nvoice: ${voice}\nwords: ${list.join(', ')}\n`;
  return `${NEW_ISSUE}?${new URLSearchParams({ title: `${REPORT_TITLE} ${list.length} chữ đọc sai`, body })}`;
}

/** Anyone can write an issue, so only voices and words the app really has are kept. */
export function parseReport(body: string, voices: string[], texts: string[]): SoundReport | null {
  const field = (name: string) => body.normalize('NFC').match(new RegExp(`^${name}:(.*)$`, 'm'))?.[1].trim() ?? '';
  const voice = voices.find((v) => v === field('voice'));
  const known = new Set(texts);
  const words = [...new Set(field('words').split(',').map((w) => w.trim()))].filter((w) => known.has(w)).slice(0, MAX_REPORTED);
  return voice && words.length ? { voice, words } : null;
}
