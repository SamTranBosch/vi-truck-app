import { beforeEach, describe, expect, it } from 'vitest';
import { accountCode, applyAction, isFull, normalizeCode, parseAccess, rememberAccess, rememberedAccess, type Access } from './access';

const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 1);
const a = (o: Partial<Access> = {}): Access => ({ grant: 'none', blocked: false, admin: false, ...o });

describe('who has the full version', () => {
  it('free, paid and admin accounts do; others do not', () => {
    expect(isFull(a())).toBe(false);
    expect(isFull(a({ grant: 'free' }))).toBe(true);
    expect(isFull(a({ grant: 'paid' }))).toBe(true);
    expect(isFull(a({ admin: true }))).toBe(true);
  });

  it('a block overrides all of them', () => {
    expect(isFull(a({ grant: 'free', blocked: true }))).toBe(false);
    expect(isFull(a({ grant: 'paid', blocked: true }))).toBe(false);
    expect(isFull(a({ admin: true, blocked: true }))).toBe(false);
  });

  it('unblocking gives back what there was; removing does not unblock', () => {
    const blocked = applyAction({ grant: 'paid', blocked: false }, 'block');
    expect(blocked).toEqual({ grant: 'paid', blocked: true });
    expect(applyAction(blocked, 'unblock')).toEqual({ grant: 'paid', blocked: false });
    expect(applyAction(blocked, 'remove')).toEqual({ grant: 'none', blocked: true });
    expect(applyAction({ grant: 'none', blocked: false }, 'free')).toEqual({ grant: 'free', blocked: false });
    expect(applyAction({ grant: 'none', blocked: false }, 'paid')).toEqual({ grant: 'paid', blocked: false });
  });

  it('a missing or damaged record gives nothing', () => {
    expect(parseAccess(undefined, false)).toEqual(a());
    expect(parseAccess({ grant: 'gold', blocked: 'yes' }, false)).toEqual(a());
    expect(parseAccess({ grant: 'paid', blocked: true, last: 'x' }, true)).toEqual(a({ grant: 'paid', blocked: true, admin: true }));
  });
});

describe('access remembered on the device', () => {
  beforeEach(() => localStorage.clear());

  it('lasts 30 days, for that account only', () => {
    rememberAccess('an', a({ grant: 'paid' }), NOW);
    expect(rememberedAccess('an', NOW)).toEqual(a({ grant: 'paid' }));
    expect(rememberedAccess('an', NOW + 30 * DAY)).toEqual(a({ grant: 'paid' }));
    expect(rememberedAccess('an', NOW + 30 * DAY + 1)).toBeNull();
    expect(rememberedAccess('bi', NOW)).toBeNull();
  });

  it('is not made longer by setting the clock back', () => {
    rememberAccess('an', a({ grant: 'paid' }), NOW);
    expect(rememberedAccess('an', NOW - DAY)).not.toBeNull(); // time zones and small corrections
    expect(rememberedAccess('an', NOW - DAY - 1)).toBeNull();
  });

  it('ignores a damaged copy', () => {
    for (const v of ['{', 'null', '{"grant":"paid"}']) {
      localStorage.setItem('xe-hoc-chu:access:an', v);
      expect(rememberedAccess('an', NOW)).toBeNull();
    }
  });
});

describe('account code', () => {
  it('is the start of the SHA-256 of the account id', async () => {
    expect(await accountCode('abc')).toBe('BA7816BF');
  });

  it('is read as people type it', () => {
    for (const t of ['BA7816BF', ' ba78 16bf ', 'XHCBA7816BF', 'xhc-ba78-16bf']) expect(normalizeCode(t)).toBe('BA7816BF');
    for (const t of ['', 'xyz', 'BA7816B', 'BA7816BF0']) expect(normalizeCode(t)).toBeNull();
  });
});
