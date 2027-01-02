/** What admins see of accounts: a code, the days the app was opened, and whether the account is an admin or blocked. */

export interface Access {
  admin: boolean;
  blocked: boolean;
}
export interface Person extends Access {
  uid: string;
  code: string;
  /** '2027-01-02', oldest first, each day once */
  days: string[];
}

export const NO_ACCESS: Access = { admin: false, blocked: false };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// without letters and digits that look alike (0 O, 1 I L, 5 S, 8 B)
const LETTERS = 'ACDEFGHJKMNPQRTUVWXYZ234679';

/** A short name for an account, the same on every device: "K7F-2QX". Computed, so nobody can take another one's. */
export function userCode(uid: string): string {
  let h = 0xcbf29ce484222325n; // FNV-1a, 64 bits
  for (let i = 0; i < uid.length; i++) h = BigInt.asUintN(64, (h ^ BigInt(uid.charCodeAt(i))) * 0x100000001b3n);
  h ^= h >> 32n;
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += LETTERS[Number(h % BigInt(LETTERS.length))];
    h /= BigInt(LETTERS.length);
  }
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

export function parseAccess(raw: unknown): Access {
  const a = (raw ?? {}) as Partial<Access>;
  return { admin: a.admin === true, blocked: a.blocked === true };
}

/** Records are written by phones, so nothing in them is trusted. Newest visitors first. */
export function parsePeople(users: Map<string, unknown>, access: Map<string, unknown>): Person[] {
  return [...new Set([...users.keys(), ...access.keys()])]
    .map((uid) => {
      const days = (users.get(uid) as { days?: unknown } | undefined)?.days;
      const good = Array.isArray(days) ? days.filter((d): d is string => typeof d === 'string' && DAY.test(d)) : [];
      return { uid, code: userCode(uid), days: [...new Set(good)].sort(), ...parseAccess(access.get(uid)) };
    })
    .sort((a, b) => (b.days.at(-1) ?? '').localeCompare(a.days.at(-1) ?? '') || a.code.localeCompare(b.code));
}

/** Days not sent yet, for example because the phone was offline. Kept per account. */
const KEY = (uid: string) => `xe-hoc-chu:days:${uid}`;
const KEEP = 60;

export function waitingDays(uid: string): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(KEY(uid)) ?? '[]');
    return Array.isArray(list) ? list.filter((d): d is string => typeof d === 'string' && DAY.test(d)).slice(-KEEP) : [];
  } catch {
    return [];
  }
}

/** Notes the day and sends everything that waits. A failure is fine: the days are sent next time. */
export async function sendDay(uid: string, day: string, send: (uid: string, days: string[]) => Promise<void>): Promise<void> {
  const days = [...new Set([...waitingDays(uid), day])].slice(-KEEP);
  const save = (list: string[]) => {
    try {
      window.localStorage.setItem(KEY(uid), JSON.stringify(list));
    } catch {
      /* only a count */
    }
  };
  save(days);
  try {
    await send(uid, days);
    save(waitingDays(uid).filter((d) => !days.includes(d)));
  } catch {
    /* next time */
  }
}
