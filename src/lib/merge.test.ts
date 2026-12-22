import { beforeEach, describe, expect, it } from 'vitest';
import { claimProgress, mergeProgress, restoreProgress, sameProgress } from './merge';
import { clearDeviceProgress, emptyProgress, loadProgress, saveProgress, type Progress } from './progress';

const p = (o: Partial<Progress>): Progress => ({ ...emptyProgress(), ...o });

describe('mergeProgress', () => {
  it('keeps the lessons finished on either device', () => {
    const m = mergeProgress(p({ completed: { a: 10 } }), p({ completed: { b: 20 } }));
    expect(m.completed).toEqual({ a: 10, b: 20 });
  });
  it('takes settings and resume point from the copy changed last', () => {
    const old = p({ updatedAt: 1, soundOn: true, voice: 'x', resume: { id: 'a', step: 1 } });
    const recent = p({ updatedAt: 2, soundOn: false, voice: 'y', resume: { id: 'b', step: 3 } });
    for (const m of [mergeProgress(old, recent), mergeProgress(recent, old)]) {
      expect(m).toMatchObject({ soundOn: false, voice: 'y', resume: { id: 'b', step: 3 }, updatedAt: 2 });
    }
  });
  it('drops a resume point in a lesson the other device finished', () => {
    const m = mergeProgress(p({ updatedAt: 9, resume: { id: 'a', step: 2 } }), p({ completed: { a: 5 } }));
    expect(m.resume).toBeNull();
  });
  it('does not bring lessons or mistakes back after a reset elsewhere', () => {
    const stale = p({ completed: { a: 10, b: 200 }, misses: { a: 4 } });
    const reset = p({ resetAt: 100, updatedAt: 100, misses: { c: 1 } });
    for (const m of [mergeProgress(stale, reset), mergeProgress(reset, stale)]) {
      expect(m.completed).toEqual({ b: 200 });
      expect(m.misses).toEqual({ c: 1 });
      expect(m.resetAt).toBe(100);
    }
  });
  it('is stable: merging again changes nothing', () => {
    const a = p({ completed: { a: 1 }, misses: { a: 2 } });
    const b = p({ completed: { b: 1 }, misses: { a: 5 }, updatedAt: 3 });
    const m = mergeProgress(a, b);
    expect(sameProgress(mergeProgress(m, b), m)).toBe(true);
    expect(sameProgress(mergeProgress(a, m), m)).toBe(true);
  });
});

describe('restore and claim', () => {
  it('a restored file replaces what the cloud has and survives the next merge', () => {
    const cloud = p({ completed: { x: 50 }, resetAt: 40, updatedAt: 50 });
    const m = mergeProgress(restoreProgress(p({ completed: { a: 10 } }), 1000), cloud);
    expect(Object.keys(m.completed)).toEqual(['a']);
  });
  it('claimed device progress is added to the account, even after an account reset', () => {
    const m = claimProgress(p({ completed: { x: 500 }, resetAt: 400, updatedAt: 500 }), p({ completed: { a: 10 } }));
    expect(Object.keys(m.completed).sort()).toEqual(['a', 'x']);
  });
});

describe('storage per account', () => {
  beforeEach(() => localStorage.clear());
  it('keeps accounts and the device copy apart', async () => {
    await saveProgress(p({ completed: { a: 1 } }), 'u1');
    await saveProgress(p({ completed: { d: 1 } }));
    expect((await loadProgress('u1')).completed).toEqual({ a: 1 });
    expect((await loadProgress('u2')).completed).toEqual({});
    await clearDeviceProgress();
    expect((await loadProgress()).completed).toEqual({});
    expect((await loadProgress('u1')).completed).toEqual({ a: 1 });
  });
});
