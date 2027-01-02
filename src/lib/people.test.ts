import { beforeEach, describe, expect, it } from 'vitest';
import { parsePeople, sendDay, userCode, waitingDays } from './people';

beforeEach(() => localStorage.clear());

describe('people', () => {
  it('a code is stable, easy to read and different for each account', () => {
    expect(userCode('abc')).toBe(userCode('abc'));
    const codes = new Set(Array.from({ length: 5000 }, (_, i) => userCode(`account-${i}`)));
    expect(codes.size).toBeGreaterThan(4990);
    for (const c of codes) expect(c).toMatch(/^[ACDEFGHJKMNPQRTUVWXYZ234679]{3}-[ACDEFGHJKMNPQRTUVWXYZ234679]{3}$/);
  });
  it('reads records without trusting them, newest visitors first', () => {
    const list = parsePeople(
      new Map<string, unknown>([['a', { days: ['2027-01-02', '2027-01-01', '2027-01-02', 5, '<b>'] }], ['b', { days: 'x' }], ['c', { days: ['2027-01-05'] }]]),
      new Map<string, unknown>([['a', { admin: 'yes', blocked: true }], ['d', { admin: true }]]),
    );
    expect(list.slice(0, 2).map((p) => p.uid)).toEqual(['c', 'a']);
    expect(list).toHaveLength(4);
    expect(list[1]).toMatchObject({ days: ['2027-01-01', '2027-01-02'], admin: false, blocked: true });
    expect(list.find((p) => p.uid === 'd')).toMatchObject({ days: [], admin: true, blocked: false });
  });
  it('days used offline are sent later, for that account only', async () => {
    await sendDay('an', '2027-01-01', async () => { throw new Error('offline'); });
    expect(waitingDays('an')).toEqual(['2027-01-01']);
    const sent: unknown[] = [];
    await sendDay('bi', '2027-01-02', async (...a) => { sent.push(a); });
    await sendDay('an', '2027-01-02', async (...a) => { sent.push(a); });
    expect(sent).toEqual([['bi', ['2027-01-02']], ['an', ['2027-01-01', '2027-01-02']]]);
    expect(waitingDays('an')).toEqual([]);
  });
});
