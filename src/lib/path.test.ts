import { describe, expect, it } from 'vitest';
import { WORLDS, worldOpen } from '../content/worlds';
import { mergeProgress, restoreProgress } from './merge';
import { currentWorld, dayKey, finishLesson, needsStart, nextNew, setPath, withToday } from './path';
import { emptyProgress, parseProgress, tileState, type Progress } from './progress';

const NOW = new Date(2026, 11, 23, 9).getTime();
const TOMORROW = NOW + 24 * 3600 * 1000;
const p = (o: Partial<Progress>): Progress => ({ ...emptyProgress(), ...o });
const ids = (w: number) => WORLDS[w].lessons.map((l) => l.id);
const done = (...x: string[]) => Object.fromEntries(x.map((id) => [id, 5]));
const [A, B, C, D] = ids(0);

describe('starting truck', () => {
  it('is asked for only when the account has no lessons and no choice yet', () => {
    expect(needsStart(p({}))).toBe(true);
    expect(needsStart(p({ completed: done(A) }))).toBe(false);
    expect(needsStart(setPath(p({}), { start: 0 }, NOW))).toBe(false);
  });
  it('serves lessons from that truck, with earlier trucks open and later ones locked', () => {
    const q = setPath(p({}), { start: 2 }, NOW);
    expect(currentWorld(WORLDS, q)).toBe(2);
    expect(nextNew(WORLDS, q)).toBe(ids(2)[0]);
    expect(WORLDS.map((_, i) => worldOpen(WORLDS, i, q.completed, false, q.path))).toEqual([true, true, true, false, false, false]);
    expect(q.completed).toEqual({});
  });
});

describe('hidden lessons', () => {
  it('are skipped and never served', () => {
    const q = setPath(p({ completed: done(A) }), { hidden: [B] }, NOW);
    expect(tileState(ids(0), q, 1)).toBe('hidden');
    expect(tileState(ids(0), q, 2)).toBe('current');
    expect(nextNew(WORLDS, q)).toBe(C);
  });
  it('a truck with every lesson hidden counts as finished', () => {
    const q = setPath(p({}), { hidden: ids(0) }, NOW);
    expect(currentWorld(WORLDS, q)).toBe(1);
    expect(worldOpen(WORLDS, 1, {}, false, q.path)).toBe(true);
  });
});

describe('the list of the day', () => {
  it('has the two hardest finished lessons and the next new one, so two children differ', () => {
    const completed = done(A, B, C);
    const an = withToday(p({ completed, misses: { [A]: 3, [B]: 9, [C]: 5, [D]: 20 } }), WORLDS, NOW);
    const bi = withToday(p({ completed, misses: { [A]: 4, [B]: 1 } }), WORLDS, NOW);
    expect(an.today!.ids).toEqual([B, C, D]);
    expect(bi.today!.ids).toEqual([A, D]);
  });
  it('stays the same during the day, is ticked off, and is made anew the next day', () => {
    let q = withToday(p({ completed: done(A), misses: { [A]: 4 } }), WORLDS, NOW);
    q = finishLesson(q, A, 4, NOW + 1);
    expect(withToday(q, WORLDS, NOW + 2)).toBe(q);
    expect(q.today).toMatchObject({ ids: [A, B], done: [A] });
    q = finishLesson(q, B, 0, NOW + 3);
    expect(withToday(q, WORLDS, TOMORROW).today).toMatchObject({ day: dayKey(TOMORROW), ids: [C], done: [] });
  });
  it('a review with 3 new mistakes comes back, a better one does not', () => {
    const base = p({ completed: done(A), misses: { [A]: 7 } });
    expect(withToday(finishLesson(base, A, 4, NOW), WORLDS, TOMORROW).today!.ids).toContain(A);
    expect(withToday(finishLesson(base, A, 5, NOW), WORLDS, TOMORROW).today!.ids).not.toContain(A);
  });
  it('leaves out hidden lessons and is made again when the path changes', () => {
    const q = withToday(p({ completed: done(A), misses: { [A]: 4 } }), WORLDS, NOW);
    const r = withToday(setPath(q, { hidden: [A, B] }, NOW + 1), WORLDS, NOW + 2);
    expect(r.today!.ids).toEqual([C]);
  });
  it('is empty when there is nothing left', () => {
    const all = done(...WORLDS.flatMap((w) => w.lessons.map((l) => l.id)));
    expect(withToday(p({ completed: all }), WORLDS, NOW).today!.ids).toEqual([]);
  });
});

describe('path between devices and in storage', () => {
  it('the latest path change wins, even if other settings changed later', () => {
    const chosen = { ...setPath(p({}), { start: 3, hidden: [A] }, 100), updatedAt: 100 };
    const other = p({ updatedAt: 200 });
    for (const m of [mergeProgress(chosen, other), mergeProgress(other, chosen)]) expect(m.path).toEqual({ start: 3, hidden: [A], at: 100 });
  });
  it('combines ticks of the same day and keeps the latest review', () => {
    const base = withToday(p({ completed: done(A), misses: { [A]: 4 } }), WORLDS, NOW);
    const m = mergeProgress(finishLesson(base, A, 4, NOW + 1), finishLesson(base, B, 0, NOW + 2));
    expect([...m.today!.done].sort()).toEqual([A, B].sort());
    expect(m.reviews[A].misses).toBe(4);
  });
  it('a reset drops the old list and reviews', () => {
    const old = finishLesson(withToday(p({ completed: done(A), misses: { [A]: 4 } }), WORLDS, NOW), A, 4, NOW);
    const m = mergeProgress(old, p({ resetAt: NOW + 5, updatedAt: NOW + 5 }));
    expect(m.today).toBeNull();
    expect(m.reviews).toEqual({});
  });
  it('restoring a file from before paths existed keeps the current path', () => {
    const cloud = setPath(p({}), { start: 2 }, 100);
    expect(mergeProgress(restoreProgress(p({ completed: done(A) }), 900), cloud).path.start).toBe(2);
  });
  it('survives saving, and old or broken data gets defaults', () => {
    const q = withToday(setPath(finishLesson(p({ completed: done(A), misses: { [A]: 4 } }), A, 4, NOW), { start: 1, hidden: [B] }, NOW), WORLDS, NOW);
    expect(parseProgress(JSON.stringify(q))).toEqual({ ...q, welcomed: true });
    const old = parseProgress({ version: 1, completed: {} })!;
    expect(old).toMatchObject({ path: { start: null, hidden: [], at: 0 }, reviews: {}, today: null });
    const bad = parseProgress({ version: 1, completed: {}, path: { start: 'x', hidden: [1, 'a'] }, reviews: { a: 1 }, today: { ids: 3 } })!;
    expect(bad).toMatchObject({ path: { start: null, hidden: ['a'], at: 0 }, reviews: {}, today: null });
  });
});
