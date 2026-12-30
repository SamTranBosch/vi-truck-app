import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyProgress, parseProgress } from './progress';
import { applyTheme } from './theme';

const css = readFileSync('src/styles.css', 'utf8');
const tokens = (selector: string): Record<string, string> => {
  const block = css.slice(css.indexOf(selector) + selector.length).split('}')[0];
  return Object.fromEntries([...block.matchAll(/(--[a-z0-9-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
};
const day = tokens(':root {');
const night = tokens(":root[data-theme='night'] {");

function luminance(hex: string): number {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme', () => {
  it('sets the theme on the page', () => {
    applyTheme('night');
    expect(document.documentElement.dataset.theme).toBe('night');
    applyTheme('day');
    expect(document.documentElement.dataset.theme).toBe('day');
  });

  it('is saved; old saves and unknown values give the day theme', () => {
    expect(parseProgress(JSON.stringify({ ...emptyProgress(), theme: 'night' }))!.theme).toBe('night');
    expect(parseProgress({ version: 1, completed: {} })!.theme).toBe('day');
    expect(parseProgress({ version: 1, completed: {}, theme: 'x' })!.theme).toBe('day');
  });

  it('night only overrides tokens that exist', () => {
    expect(Object.keys(night).filter((k) => !(k in day))).toEqual([]);
  });

  it.each([['day', day], ['night', { ...day, ...night }]] as const)('%s: text is readable (4.5:1) on every background it is used on', (_name, t) => {
    const pairs = [
      ['--ink', '--sky'], ['--ink', '--paper'], ['--ink', '--surface'], ['--ink', '--done'], ['--ink', '--highlight'],
      ['--red', '--surface'], ['--on-bright', '--sun'], ['--on-bright', '--sky-btn-end'], ['--on-bright', '--sky-btn-top'],
    ];
    pairs.forEach(([fg, bg]) => expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5));
  });
});
