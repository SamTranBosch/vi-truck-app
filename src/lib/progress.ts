import { del, get, set } from 'idb-keyval';
import type { Theme } from './theme';

export interface LearningPath {
  /** index of the truck this account starts from; null = not chosen */
  start: number | null;
  /** lessons the parent took out */
  hidden: string[];
  /** when the parent last changed it */
  at: number;
}

export interface TodayPlan {
  day: string;
  /** when the list was made */
  at: number;
  ids: string[];
  done: string[];
}

export interface Progress {
  version: 1;
  /** lesson id -> time it was finished (ms since epoch) */
  completed: Record<string, number>;
  soundOn: boolean;
  /** background music; default on */
  musicOn: boolean;
  /** the first-open welcome screen has been shown */
  welcomed: boolean;
  /** lesson id -> number of wrong taps so far (the parent view lists the shaky ones) */
  misses: Record<string, number>;
  /** where the child left a lesson without finishing it */
  resume: { id: string; step: number } | null;
  /** teacher voice: a voice set id, 'device' (the phone's own voice) or null = the default set */
  voice: string | null;
  /** colours of the app; default day */
  theme: Theme;
  /** last "start over" or "restore": lessons finished before it do not come back from another device */
  resetAt: number;
  /** last change on any device; the newest copy decides the settings when two devices differ */
  updatedAt: number;
  path: LearningPath;
  /** lesson id -> last review: when, and how many mistakes there were before it */
  reviews: Record<string, { at: number; misses: number }>;
  /** the short list of the day */
  today: TodayPlan | null;
}

export const STORAGE_KEY = 'xe-hoc-chu:progress';

export function emptyProgress(): Progress {
  return { version: 1, completed: {}, soundOn: true, musicOn: true, welcomed: false, misses: {}, resume: null, voice: null, theme: 'day', resetAt: 0, updatedAt: 0, path: { start: null, hidden: [], at: 0 }, reviews: {}, today: null };
}

/** Accepts anything and returns a valid Progress, or null when the shape is wrong. */
export function parseProgress(raw: unknown): Progress | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const d = data as Partial<Progress>;
  if (d.version !== 1 || !d.completed || typeof d.completed !== 'object') return null;
  const completed: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.completed)) {
    if (typeof v === 'number' && Number.isFinite(v)) completed[k] = v;
  }
  const misses: Record<string, number> = {};
  if (d.misses && typeof d.misses === 'object') {
    for (const [k, v] of Object.entries(d.misses)) if (typeof v === 'number' && Number.isFinite(v) && v > 0) misses[k] = Math.floor(v);
  }
  const r = d.resume as Partial<{ id: string; step: number }> | null | undefined;
  const resume = r && typeof r.id === 'string' && Number.isInteger(r.step) && (r.step as number) > 0 ? { id: r.id, step: r.step as number } : null;
  // anyone who already finished a lesson has seen the welcome screen
  const welcomed = d.welcomed === true || Object.keys(completed).length > 0;
  const voice = typeof d.voice === 'string' && /^[a-z0-9-]{1,60}$/.test(d.voice) ? d.voice : null;
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const dp = (d.path ?? {}) as Partial<LearningPath>;
  const start = Number.isInteger(dp.start) && (dp.start as number) >= 0 ? (dp.start as number) : null;
  const reviews: Progress['reviews'] = {};
  for (const [k, v] of Object.entries(d.reviews ?? {})) if (v && time(v.at)) reviews[k] = { at: v.at, misses: time(v.misses) };
  const t = d.today;
  const today = t && typeof t.day === 'string' && Array.isArray(t.ids) ? { day: t.day, at: time(t.at), ids: strings(t.ids), done: strings(t.done) } : null;
  return {
    path: { start, hidden: strings(dp.hidden), at: time(dp.at) }, reviews, today,
    version: 1, completed, soundOn: d.soundOn !== false, musicOn: d.musicOn !== false, welcomed, misses, resume, voice, theme: d.theme === 'night' ? 'night' : 'day',
    resetAt: time(d.resetAt), updatedAt: time(d.updatedAt),
  };
}

export function exportProgress(p: Progress): string {
  return JSON.stringify(p, null, 2);
}

// IndexedDB first (survives better on iOS), localStorage next, memory last.
const memory = new Map<string, unknown>();

/** Each account has its own copy on the device; without an account the original key is used. */
const keyFor = (uid?: string) => (uid ? `${STORAGE_KEY}:${uid}` : STORAGE_KEY);

async function read(key: string): Promise<unknown> {
  try {
    const v = await get(key);
    if (v !== undefined) return v;
  } catch {
    /* IndexedDB unavailable */
  }
  try {
    const s = window.localStorage.getItem(key);
    if (s) return s;
  } catch {
    /* localStorage unavailable */
  }
  return memory.get(key);
}

export async function loadProgress(uid?: string): Promise<Progress> {
  return parseProgress(await read(keyFor(uid))) ?? emptyProgress();
}

/** Resolves to true when it was really stored, not only kept in memory. */
export async function saveProgress(p: Progress, uid?: string): Promise<boolean> {
  const key = keyFor(uid);
  let stored = false;
  memory.set(key, p);
  try {
    window.localStorage.setItem(key, JSON.stringify(p));
    stored = true;
  } catch {
    /* ignore */
  }
  try {
    await set(key, p);
    stored = true;
  } catch {
    /* ignore */
  }
  return stored;
}

/** Forget the progress saved without an account (after it was moved into one). */
export async function clearDeviceProgress(): Promise<void> {
  memory.delete(STORAGE_KEY);
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  try {
    await del(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Asks the browser not to evict our data. Best effort; iOS may ignore it. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export function markComplete(p: Progress, lessonId: string, now = Date.now()): Progress {
  if (p.completed[lessonId]) return p;
  return { ...p, welcomed: true, completed: { ...p.completed, [lessonId]: now } };
}

export type TileState = 'done' | 'current' | 'locked' | 'hidden';

/** Lessons unlock in book order: a tile is playable only when everything before it is done. */
export function tileState(lessonIds: string[], p: Progress, index: number, openAll = false): TileState {
  const hidden = p.path.hidden;
  if (hidden.includes(lessonIds[index])) return 'hidden';
  if (p.completed[lessonIds[index]]) return 'done';
  if (openAll) return 'current';
  const firstOpen = lessonIds.findIndex((id) => !p.completed[id] && !hidden.includes(id));
  return firstOpen === index ? 'current' : 'locked';
}

export function doneCount(lessonIds: string[], p: Progress): number {
  return lessonIds.filter((id) => p.completed[id]).length;
}

export function recordMiss(p: Progress, lessonId: string): Progress {
  return { ...p, misses: { ...p.misses, [lessonId]: (p.misses[lessonId] ?? 0) + 1 } };
}

/** Lessons the child often got wrong, worst first. Needs at least `min` wrong taps to count. */
export function shakyLessons(p: Progress, min = 3, limit = 5): { id: string; misses: number }[] {
  return Object.entries(p.misses)
    .filter(([, n]) => n >= min)
    .map(([id, misses]) => ({ id, misses }))
    .sort((a, b) => b.misses - a.misses || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export function setResume(p: Progress, lessonId: string, step: number): Progress {
  const cur = p.resume;
  if (step <= 0) return cur?.id === lessonId ? { ...p, resume: null } : p;
  if (cur && cur.id === lessonId && cur.step === step) return p;
  return { ...p, resume: { id: lessonId, step } };
}

export function resumeStep(p: Progress, lessonId: string): number {
  return p.resume?.id === lessonId ? p.resume.step : 0;
}
