import { describe, expect, it } from 'vitest';
import { modelText, spokenText } from './pronounce';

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
