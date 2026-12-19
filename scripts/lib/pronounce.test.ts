import { describe, expect, it } from 'vitest';
import { needsVietnameseContext, spokenText } from './pronounce';

describe('spokenText', () => {
  it('returns the text itself when there is no override', () => {
    expect(spokenText('cá', {})).toBe('cá');
    expect(spokenText('cá', { cà: 'cà cà' })).toBe('cá');
  });

  it('uses the override, whatever the Unicode form of the key or the text', () => {
    const decomposed = 'cá'; // "cá" as c + a + combining acute
    expect(spokenText('cá', { [decomposed]: 'cá cá' })).toBe('cá cá');
    expect(spokenText(decomposed, { cá: 'cá cá' })).toBe('cá cá');
  });

  it('ignores surrounding spaces', () => {
    expect(spokenText(' nè ', { nè: 'nè nè' })).toBe('nè nè');
  });
});

describe('needsVietnameseContext', () => {
  it('is true for a bare vowel letter, which the model would read as an English letter name', () => {
    for (const t of ['a', 'e', 'i', 'o', 'u', 'y']) expect(needsVietnameseContext(t), t).toBe(true);
  });

  it('is true for a vần with no first consonant and for plain English look-alikes', () => {
    for (const t of ['am', 'an', 'in', 'it', 'on', 'up', 'um', 'at', 'ang', 'ong', 'hat', 'pin']) expect(needsVietnameseContext(t), t).toBe(true);
  });

  it('is false when the text already shows it is Vietnamese or is not a short single word', () => {
    for (const t of ['cá', 'ô', 'ơ', 'cờ', 'sáu', 'ca', 'xe', 'Con đọc to nghen!', 'Tìm chữ a, chữ cờ.']) expect(needsVietnameseContext(t), t).toBe(false);
  });
});
