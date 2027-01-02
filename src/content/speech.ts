import { ONSET_SAY, TONE_NAME, spellTokens, targetLabel, type SoundTarget, type Tone } from '../lib/vietnamese';
import { ALL_FIXED_PHRASES, PHRASES } from './phrases';
import type { Activity, Lesson } from './types';

export const NUMBER_SAY: Record<string, string> = {
  '0': 'không', '1': 'một', '2': 'hai', '3': 'ba', '4': 'bốn', '5': 'năm',
  '6': 'sáu', '7': 'bảy', '8': 'tám', '9': 'chín',
};

/** What the voice says when a single letter (or number) is tapped. */
export function letterSay(letter: string): string {
  // a capital letter is read like its small letter
  const small = letter.toLowerCase();
  return NUMBER_SAY[letter] ?? ONSET_SAY[small] ?? small;
}

/** What the voice says for an item in a tracing exercise: letters by name, words as words. */
export function traceSay(item: string): string {
  return letterSay(item);
}

export function soundPrompt(target: SoundTarget): string {
  const label = targetLabel(target);
  if ('rhyme' in target) return PHRASES.whichRhyme(label);
  return PHRASES.whichSound('onset' in target ? (ONSET_SAY[label] ?? label) : label);
}

export function tonePrompt(tone: Tone): string {
  return PHRASES.whichTone(TONE_NAME[tone]);
}

/** The spoken syllable for a cell of the combine grid ("l" + "a" -> "la"). */
export function combineSay(onset: string, vowel: string): string {
  return onset + vowel;
}

/** The words of a reading line, without punctuation: "Bé Hà ở bờ hồ." -> ["Bé", "Hà", "ở", "bờ", "hồ"]. */
export function readWords(line: string): string[] {
  return line.replace(/[.,!?;:]/g, ' ').split(/\s+/).filter(Boolean);
}

/** What the voice says for a whole reading line (no punctuation, so it matches the audio clip). */
export function readSay(line: string): string {
  return readWords(line).join(' ');
}

export function activitySpeech(a: Activity): string[] {
  switch (a.type) {
    case 'meet':
      return a.words;
    case 'spell':
      return a.words.flatMap((w) => spellTokens(w).map((t) => t.say));
    case 'hunt':
      return [a.kind === 'sound' ? soundPrompt(a.target) : tonePrompt(a.tone), ...a.words];
    case 'findLetter':
      return [PHRASES.findLetter(a.targets.map(letterSay)), ...[...a.targets, ...a.others].map(letterSay)];
    case 'trace':
      return a.items.map(traceSay);
    case 'pick':
      return a.words;
    case 'story':
      return a.story.scenes.map((s) => s.text);
    case 'read':
      return [PHRASES.readAloud, ...a.lines.flatMap((l) => [readSay(l), ...readWords(l)])];
    case 'capital':
      return [...a.letters.map((l) => PHRASES.findCapital(letterSay(l))), ...a.letters.map(letterSay), ...a.letters.map((l) => letterSay(l.toUpperCase()))];
    case 'combine': {
      const out: string[] = [...a.onsets.map(letterSay), ...a.vowels.map(letterSay)];
      for (const o of a.onsets)
        for (const v of a.vowels) if (!a.blocked.includes(o + v)) out.push(combineSay(o, v));
      return out;
    }
  }
}

/**
 * Every distinct text the app may speak for these lessons, in first-use order.
 * Northern wording: collectSpeech(NORTHERN_LESSONS, toNorthern).
 */
export function collectSpeech(lessons: Lesson[], wording: (text: string) => string = (t) => t): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (t: string) => {
    const k = wording(t.normalize('NFC').trim());
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  };
  lessons.forEach((l) => l.activities.forEach((a) => activitySpeech(a).forEach(add)));
  (Object.values(TONE_NAME) as string[]).forEach(add);
  ALL_FIXED_PHRASES.forEach(add);
  return out;
}
