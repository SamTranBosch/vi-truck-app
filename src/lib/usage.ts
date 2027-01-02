import type { Person } from './people';

export interface Usage {
  total: number;
  /** accounts that opened the app; the week starts on Monday */
  today: number;
  week: number;
  month: number;
  year: number;
  /** of the accounts that started at least `after` days ago (`of`), how many opened the app that long after their first day */
  back: { after: number; came: number; of: number }[];
}

const DAY_MS = 86_400_000;
const number = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

/** No day before this was ever recorded: an earlier one comes from a phone with a wrong clock. */
const FIRST_DAY = '2027-01-01';

/** The day in Vietnam, where the children are, also for an admin who is travelling. */
export const vietnamDay = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

/** The numbers of the admin page. */
export function usage(people: Person[], today = vietnamDay(), first = FIRST_DAY): Usage {
  const now = number(today);
  // a phone with a wrong clock may send days that are still to come, or that do not exist
  const used = people
    .map((p) => p.days.map((d) => ({ d, n: number(d) })).filter(({ n }) => n >= number(first) && n <= now))
    .filter((days) => days.length > 0);
  const active = (ok: (x: { d: string; n: number }) => boolean) => used.filter((days) => days.some(ok)).length;
  const monday = now - ((now + 3) % 7); // day 0, 1 January 1970, was a Thursday
  return {
    total: used.length,
    today: active((x) => x.n === now),
    week: active((x) => x.n >= monday),
    month: active((x) => x.d.slice(0, 7) === today.slice(0, 7)),
    year: active((x) => x.d.slice(0, 4) === today.slice(0, 4)),
    back: [1, 7, 30].map((after) => {
      const old = used.filter((days) => now - days[0].n >= after);
      return { after, of: old.length, came: old.filter((days) => days.some((x) => x.n - days[0].n >= after)).length };
    }),
  };
}
