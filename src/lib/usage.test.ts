import { expect, it } from 'vitest';
import type { Person } from './people';
import { usage as count, vietnamDay } from './usage';

const usage = (people: Person[], today: string) => count(people, today, '2026-01-01');
const person = (...days: string[]): Person => ({ uid: days.join(), code: 'AAA-AAA', days, admin: false, blocked: false });

it('counts accounts, not visits; the week starts on Monday', () => {
  // Saturday 2 January 2027; its Monday is 28 December 2026
  const u = usage([person('2026-12-28', '2027-01-02'), person('2026-12-27'), person('2026-12-31'), person('2027-01-01', '2027-01-02')], '2027-01-02');
  expect(u).toMatchObject({ total: 4, today: 2, week: 3, month: 2, year: 2 });
});

it('a Monday is the first day of its own week, a Sunday the last', () => {
  expect(usage([person('2027-01-03')], '2027-01-04').week).toBe(0);
  expect(usage([person('2026-12-28')], '2027-01-03').week).toBe(1);
});

it('coming back: only accounts old enough are counted', () => {
  const u = usage([person('2026-12-01', '2026-12-02'), person('2026-12-01', '2026-12-31'), person('2026-12-20'), person('2027-01-02')], '2027-01-02');
  expect(u.back).toEqual([{ after: 1, of: 3, came: 2 }, { after: 7, of: 3, came: 1 }, { after: 30, of: 2, came: 1 }]);
});

it('ignores days to come, days that do not exist and accounts that never opened the app', () => {
  expect(usage([person('2027-02-01'), person('2026-99-99'), person()], '2027-01-02')).toMatchObject({ total: 0, today: 0, year: 0 });
  expect(usage([], '2027-01-02').back[0]).toEqual({ after: 1, came: 0, of: 0 });
});

it('a wrong clock does not count as coming back', () => {
  const u = count([person('1970-01-01', '2027-01-02')], '2027-01-20');
  expect(u).toMatchObject({ total: 1, back: [{ after: 1, of: 1, came: 0 }, { after: 7, of: 1, came: 0 }, { after: 30, of: 0, came: 0 }] });
});

it('the day changes at midnight in Vietnam', () => {
  expect(vietnamDay(Date.parse('2027-01-02T16:59:00Z'))).toBe('2027-01-02');
  expect(vietnamDay(Date.parse('2027-01-02T17:00:00Z'))).toBe('2027-01-03');
});
