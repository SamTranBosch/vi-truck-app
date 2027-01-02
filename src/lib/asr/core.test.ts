import { describe, expect, it } from 'vitest';
import { hear, mostHeard, sameWords, SAMPLE_RATE, trimQuiet } from './core';

const sound = (seconds: number) => new Float32Array(Math.round(seconds * SAMPLE_RATE)).fill(0.5);

describe('hearing a word', () => {
  it('takes the version heard most often', () => {
    expect(mostHeard('Ca ca ca')).toBe('ca');
    expect(mostHeard('Ca, cá, ca.')).toBe('ca');
    expect(mostHeard('Cô giáo cô giáo cô giáo.')).toBe('cô giáo');
    expect(mostHeard('Mà mờ mè')).toBeNull();
    expect(mostHeard('Cà phê')).toBeNull();
    expect(mostHeard('')).toBeNull();
  });

  it('plays a short word three times and a sentence once', () => {
    const lengths: number[] = [];
    const r = { transcribe: (x: Float32Array) => { lengths.push(x.length / SAMPLE_RATE); return 'Ca ca ca'; } };
    expect(hear(r, sound(0.4))).toBe('ca');
    expect(lengths[0]).toBeGreaterThan(1.2);
    lengths.length = 0;
    hear(r, sound(3));
    expect(lengths).toEqual([3]);
  });

  it('listens once more to the word alone when the three do not agree, and hears nothing in silence', () => {
    const answers = ['Mà mờ', 'Bò.'];
    expect(hear({ transcribe: () => answers.shift()! }, sound(0.4))).toBe('bò');
    expect(hear({ transcribe: () => 'x' }, new Float32Array(SAMPLE_RATE))).toBe('');
  });

  it('cuts the quiet around a word', () => {
    const x = new Float32Array(SAMPLE_RATE * 2);
    x.set(sound(0.3), SAMPLE_RATE);
    expect(trimQuiet(x).length / SAMPLE_RATE).toBeCloseTo(0.4, 1);
  });

  it('compares words without capitals and punctuation, but with tones', () => {
    expect(sameWords('Ca.', 'ca')).toBe(true);
    expect(sameWords('cà', 'ca')).toBe(false);
  });
});
