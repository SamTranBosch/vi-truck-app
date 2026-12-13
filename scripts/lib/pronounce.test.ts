import { describe, expect, it } from 'vitest';
import { spokenText } from './pronounce';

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
