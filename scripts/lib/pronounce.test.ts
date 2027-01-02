import { describe, expect, it } from 'vitest';
import { modelText, needsVietnameseContext, spokenText } from './pronounce';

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

describe('modelText', () => {
  it('gives a vần that ends in p, t, c or ch the sắc tone it is read with in class', () => {
    const cases = { ât: 'ất', âc: 'ấc', ap: 'áp', ach: 'ách', iêp: 'iếp', ươt: 'ướt', uôc: 'uốc', yêt: 'yết', vât: 'vất', thươc: 'thước', hop: 'hóp' };
    for (const [from, to] of Object.entries(cases)) expect(modelText(from), from).toBe(to);
  });

  it('does so inside a sentence too and keeps the rest', () => {
    expect(modelText('Tìm chữ âm, chữ âp.')).toBe('Tìm chữ âm, chữ ấp.');
  });

  it('writes the letter o so that the model does not turn it into ô', () => {
    expect(modelText('o')).toBe('oo');
    expect(modelText('Tìm chữ o, chữ ô.')).toBe('Tìm chữ oo, chữ ô.');
  });

  it('leaves real words alone', () => {
    for (const t of ['ca', 'cá', 'mắt', 'sách', 'con', 'Học xong rồi!', 'nhà', 'anh', 'bò']) expect(modelText(t), t).toBe(t);
  });
});
