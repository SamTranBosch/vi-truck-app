import type { Progress } from './progress';

/** Combine two copies of one account's progress (this device and the cloud). */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const newest = b.updatedAt > a.updatedAt ? b : a;
  const resetAt = Math.max(a.resetAt, b.resetAt);
  const completed: Record<string, number> = {};
  const misses: Record<string, number> = {};
  const reviews: Progress['reviews'] = {};
  for (const p of [a, b]) {
    for (const [id, t] of Object.entries(p.completed)) {
      if (t >= resetAt) completed[id] = Math.min(t, completed[id] ?? t);
    }
    // mistakes have no time of their own, so a copy from before the reset is left out
    if (p.resetAt === resetAt) {
      for (const [id, n] of Object.entries(p.misses)) misses[id] = Math.max(n, misses[id] ?? 0);
      for (const [id, r] of Object.entries(p.reviews)) if (r.at >= (reviews[id]?.at ?? 0)) reviews[id] = r;
    }
  }
  const resume = newest.resume && !(newest.resume.id in completed) ? newest.resume : null;
  const path = b.path.at > a.path.at ? b.path : a.path;
  return { ...newest, completed, misses, reviews, path, today: mergeToday(a, b, resetAt), resume, resetAt, welcomed: a.welcomed || b.welcomed };
}

/** The list made last wins; what was finished from it on the other device the same day is ticked too. */
function mergeToday(a: Progress, b: Progress, resetAt: number): Progress['today'] {
  const [first, second] = [a.today, b.today].filter((t) => t !== null && t.at >= resetAt).sort((x, y) => y!.at - x!.at);
  if (!first || !second || first.day !== second.day) return first ?? null;
  return { ...first, done: first.ids.filter((id) => first.done.includes(id) || second.done.includes(id)) };
}

/**
 * Move progress made without an account into an account. The lessons count as finished now, so that an earlier
 * "start over" of the account (maybe only known to the cloud yet) does not remove them. Settings and path stay the account's own.
 */
export function claimProgress(account: Progress, device: Progress, now = Date.now()): Progress {
  const completed = Object.fromEntries(Object.keys(device.completed).map((id) => [id, now]));
  return mergeProgress({ ...device, completed, resetAt: account.resetAt, updatedAt: 0, path: account.path, today: null }, { ...account, today: null });
}

/** A restored file replaces everything, so it counts as a reset followed by finishing the lessons in the file. */
export function restoreProgress(file: Progress, now = Date.now()): Progress {
  const completed = Object.fromEntries(Object.keys(file.completed).map((id) => [id, now]));
  return { ...file, completed, today: null, resetAt: now, updatedAt: now };
}

/** Same content, whatever the order of the keys. */
export function sameProgress(a: Progress, b: Progress): boolean {
  const flat = (p: Progress) =>
    JSON.stringify(p, (_k, v: unknown) =>
      v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v,
    );
  return flat(a) === flat(b);
}
