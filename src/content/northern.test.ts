import { describe, expect, it } from 'vitest';
import { hasSound } from '../lib/vietnamese';
import { isDecodable, learnedAfter } from './decode';
import { NORTHERN, toNorthern } from './northern';
import { ALL_FIXED_PHRASES } from './phrases';
import { PICS } from './pictures';
import { collectSpeech, readWords } from './speech';
import { ALL_LESSONS, NORTHERN_LESSONS } from './worlds';

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('Northern wording', () => {
  it('every entry replaces a text the app really has', () => {
    const used = new Set([...strings(ALL_LESSONS), ...ALL_FIXED_PHRASES]);
    expect(Object.keys(NORTHERN).filter((k) => !used.has(k))).toEqual([]);
  });

  it('translating twice changes nothing more', () => {
    expect(Object.values(NORTHERN).filter((v) => toNorthern(v) !== v)).toEqual([]);
  });

  it('leaves no clearly Southern word in anything the Northern teacher says', () => {
    const southern = /(^|[^\p{L}])(nghen|nè|má|hổng|vô|té|heo|mền|thiệt|tụi|biểu|mắc cỡ|lượm|dữ vậy)(?![\p{L}])/iu;
    expect(collectSpeech(NORTHERN_LESSONS, toNorthern).filter((t) => southern.test(t))).toEqual([]);
  });

  it('keeps lesson ids, steps and the number of right answers', () => {
    expect(NORTHERN_LESSONS.map((l) => l.id)).toEqual(ALL_LESSONS.map((l) => l.id));
    NORTHERN_LESSONS.forEach((l, i) => {
      expect(l.activities.map((a) => a.type)).toEqual(ALL_LESSONS[i].activities.map((a) => a.type));
      l.activities.forEach((a, k) => {
        const base = ALL_LESSONS[i].activities[k];
        if (a.type !== 'hunt' || a.kind !== 'sound' || base.type !== 'hunt') return;
        const right = (words: string[]) => words.map((w) => hasSound(w, a.target));
        expect(right(a.words), l.id).toEqual(right(base.words));
        expect(new Set(a.words).size, l.id).toBe(a.words.length);
      });
    });
  });

  it('reading lines use only what has been taught, and changed picture words have a picture', () => {
    NORTHERN_LESSONS.forEach((l, i) => {
      const { letters, tones } = learnedAfter(NORTHERN_LESSONS, i);
      l.activities.forEach((a, k) => {
        const base = ALL_LESSONS[i].activities[k];
        if (a.type === 'read' && base.type === 'read')
          a.lines.forEach((line, n) => {
            if (line === base.lines[n]) return;
            expect(readWords(line).filter((w) => !isDecodable(w, letters, tones)), `${l.id}: ${line}`).toEqual([]);
          });
        if ((a.type === 'hunt' || a.type === 'pick' || a.type === 'meet') && 'words' in base)
          a.words.forEach((w, n) => w === base.words[n] || expect(PICS[w], w).toBeTruthy());
      });
    });
  });
});
