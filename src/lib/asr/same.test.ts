import { describe, expect, it } from 'vitest';
import { shareHeard, soundsLike } from './same';

describe('soundsLike', () => {
  it('ignores spelling that does not change the sound', () => {
    for (const [a, b] of [['dờ', 'giờ'], ['xờ', 'sờ'], ['ngờ', 'nghờ'], ['ca', 'ka'], ['Cá.', 'cá'], ['chờ', 'trờ'], ['ất', 'ât'], ['lí', 'lý']]) expect(soundsLike(a, b), `${a} ${b}`).toBe(true);
  });
  it('keeps other sounds and tones apart', () => {
    for (const [a, b] of [['dê', 'dề'], ['vờ', 'giờ'], ['ca', 'cà'], ['ca', 'cà phê'], ['tay', 'tai'], ['khờ', 'cờ'], ['dê', '']]) expect(soundsLike(a, b), `${a} ${b}`).toBe(false);
  });
  it('hỏi and ngã are one tone in the South only', () => {
    expect(soundsLike('vẽ', 'vẻ')).toBe(true);
    expect(soundsLike('vẽ', 'vẻ', true)).toBe(false);
  });
});

describe('shareHeard', () => {
  it('counts the words that were heard', () => {
    expect(shareHeard('bé Hà ở bờ hồ', 'bé hà bờ hồ')).toBeCloseTo(0.8);
    expect(shareHeard('cá cá', 'cá')).toBe(0.5);
    expect(shareHeard('cá', '')).toBe(0);
  });
});
