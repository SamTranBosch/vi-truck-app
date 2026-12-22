import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Backend } from './account';
import { emptyProgress, type Progress } from './progress';
import { createSync, type SyncStatus } from './sync';

const p = (o: Partial<Progress>): Progress => ({ ...emptyProgress(), ...o });

function setup(local: Progress, remote?: unknown) {
  const s = { local, remote, fail: false, status: [] as SyncStatus[], duringMerge: () => {}, calls: 0 };
  const backend = {
    mergeRemote: async (_uid: string, merge: (r: unknown) => Progress) => {
      s.calls++;
      if (s.fail) throw new Error('offline');
      const merged = merge(s.remote);
      s.duringMerge();
      await Promise.resolve();
      s.remote = merged;
      return merged;
    },
  } as unknown as Backend;
  const sync = createSync({
    uid: 'u1',
    backend,
    getLocal: () => s.local,
    apply: (m) => { s.local = m; },
    onStatus: (x) => { s.status.push(x); },
  });
  return { s, sync };
}

describe('createSync', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('brings both sides to the same progress', async () => {
    const { s, sync } = setup(p({ completed: { a: 1 } }), p({ completed: { b: 2 } }));
    await sync.flush();
    expect(s.local.completed).toEqual({ a: 1, b: 2 });
    expect((s.remote as Progress).completed).toEqual({ a: 1, b: 2 });
    expect(s.status.at(-1)).toBe('synced');
  });

  it('never overwrites cloud data it cannot read', async () => {
    const { s, sync } = setup(p({ completed: { a: 1 } }), { version: 2, stuff: 1 });
    await sync.flush();
    expect(s.remote).toEqual({ version: 2, stuff: 1 });
    expect(s.status.at(-1)).toBe('pending');
  });

  it('keeps a lesson finished while a sync is running, and uploads it', async () => {
    const { s, sync } = setup(p({ completed: { a: 1 } }));
    s.duringMerge = () => {
      s.duringMerge = () => {};
      s.local = p({ completed: { a: 1, c: 3 } });
      sync.schedule();
    };
    await sync.flush();
    expect(s.local.completed).toEqual({ a: 1, c: 3 });
    await vi.advanceTimersByTimeAsync(5000);
    expect((s.remote as Progress).completed).toEqual({ a: 1, c: 3 });
  });

  it('stays pending offline and uploads when the network is back', async () => {
    const { s, sync } = setup(p({ completed: { a: 1 } }));
    s.fail = true;
    await sync.flush();
    expect(s.status.at(-1)).toBe('pending');
    s.fail = false;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect((s.remote as Progress).completed).toEqual({ a: 1 });
    sync.stop();
  });

  it('groups quick changes into one upload and does nothing after stop', async () => {
    const { s, sync } = setup(p({}));
    sync.schedule(); sync.schedule(); sync.schedule();
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.calls).toBe(1);
    sync.schedule();
    sync.stop();
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.calls).toBe(1);
  });
});
