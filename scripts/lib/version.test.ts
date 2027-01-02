import { expect, it } from 'vitest';
import { isHigher } from './version';

it('compares versions by number, not by letter', () => {
  expect(isHigher('0.2.0', '0.1.9')).toBe(true);
  expect(isHigher('0.10.0', '0.9.3')).toBe(true);
  expect(isHigher('1.0.0', '0.9.3')).toBe(true);
  expect(isHigher('0.1.0', '0.1.0')).toBe(false);
  expect(isHigher('0.1.9', '0.2.0')).toBe(false);
  expect(isHigher('v2', '0.2.0')).toBe(false);
});
