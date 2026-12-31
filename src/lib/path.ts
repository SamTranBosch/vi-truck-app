import type { World } from '../content/types';
import { markComplete, type LearningPath, type Progress } from './progress';

/** An account's own way through the shared lessons: where it starts, what is left out, and a short list for each day. */

const MAX_REVIEWS = 2;
/** as many mistakes since the last review make a lesson worth reviewing (same bar as the parent's list) */
const SHAKY = 3;

/** Ask the parent for a starting truck: nothing chosen and nothing learned yet. */
export function needsStart(p: Progress): boolean {
  return p.path.start === null && Object.keys(p.completed).length === 0;
}

/** A path change also asks for a new list of the day. */
export function setPath(p: Progress, change: Partial<Pick<LearningPath, 'start' | 'hidden'>>, now = Date.now()): Progress {
  return { ...p, path: { ...p.path, ...change, at: Math.max(now, p.path.at + 1) }, today: null };
}

export function visibleIds(world: World, p: Progress): string[] {
  return world.lessons.map((l) => l.id).filter((id) => !p.path.hidden.includes(id));
}

export function worldDone(world: World, p: Progress): boolean {
  return visibleIds(world, p).every((id) => p.completed[id]);
}

/** The first truck from the starting point on that is not finished (the last one when all are). */
export function currentWorld(worlds: World[], p: Progress): number {
  const i = worlds.findIndex((w, k) => k >= (p.path.start ?? 0) && !worldDone(w, p));
  return i < 0 ? worlds.length - 1 : i;
}

export function nextNew(worlds: World[], p: Progress): string | undefined {
  return visibleIds(worlds[currentWorld(worlds, p)], p).find((id) => !p.completed[id]);
}

/** The local calendar day, e.g. "2026-12-23". */
export function dayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function reviewIds(worlds: World[], p: Progress): string[] {
  const need = (id: string) => (p.misses[id] ?? 0) - (p.reviews[id]?.misses ?? 0);
  return worlds
    .flatMap((w) => visibleIds(w, p))
    .filter((id) => p.completed[id] && need(id) >= SHAKY)
    .sort((a, b) => need(b) - need(a)) // equal ones stay in book order
    .slice(0, MAX_REVIEWS);
}

/**
 * Makes the list once a day; returns the same object when today's list is there already. `worlds`: what the account may open.
 * The list is also made anew when it holds lessons that are locked now, or was made in the demo and the account is full now.
 */
export function withToday(p: Progress, worlds: World[], now = Date.now(), demo = false): Progress {
  const day = dayKey(now);
  const old = p.today;
  const open = (id: string) => worlds.some((w) => w.lessons.some((l) => l.id === id));
  if (old?.day === day && old.ids.every(open) && (demo || !old.demo)) return p;
  const next = nextNew(worlds, p);
  return { ...p, today: {
    day,
    // newer than the list it replaces, also when another device's clock is ahead: else a sync brings the old one back
    at: Math.max(now, (old?.at ?? 0) + 1),
    ids: [...reviewIds(worlds, p), ...(next ? [next] : [])], done: [], demo,
  } };
}

/** `missesAtStart`: the mistake count when the lesson was opened, so mistakes made during a review count for the next one. */
export function finishLesson(p: Progress, id: string, missesAtStart: number, now = Date.now()): Progress {
  const q = p.completed[id] ? { ...p, reviews: { ...p.reviews, [id]: { at: now, misses: missesAtStart } } } : markComplete(p, id, now);
  const t = q.today;
  return t && t.ids.includes(id) && !t.done.includes(id) ? { ...q, today: { ...t, done: [...t.done, id] } } : q;
}
