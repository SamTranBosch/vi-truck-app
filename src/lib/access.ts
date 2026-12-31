/** Demo or full version. The database decides who has what (firestore.rules); this is how the app reads and remembers it. */
export type Grant = 'none' | 'free' | 'paid';
export type Action = 'free' | 'paid' | 'remove' | 'block' | 'unblock';

export interface Access {
  grant: Grant;
  /** overrides everything else; the grant is kept for when the block is lifted */
  blocked: boolean;
  admin: boolean;
}

export const NO_ACCESS: Access = { grant: 'none', blocked: false, admin: false };

const DAY_MS = 86_400_000;
const OFFLINE_DAYS = 30;
const keyFor = (uid: string) => `xe-hoc-chu:access:${uid}`;

export function isFull(a: Access): boolean {
  return !a.blocked && (a.admin || a.grant !== 'none');
}

export function applyAction(a: Pick<Access, 'grant' | 'blocked'>, action: Action): Pick<Access, 'grant' | 'blocked'> {
  const { grant, blocked } = a;
  switch (action) {
    case 'free': return { grant: 'free', blocked };
    case 'paid': return { grant: 'paid', blocked };
    case 'remove': return { grant: 'none', blocked };
    case 'block': return { grant, blocked: true };
    case 'unblock': return { grant, blocked: false };
  }
}

/** Accepts anything; what is missing or damaged gives no access. */
export function parseAccess(raw: unknown, admin: boolean): Access {
  const d = (raw ?? {}) as Partial<Access>;
  return { grant: d.grant === 'free' || d.grant === 'paid' ? d.grant : 'none', blocked: d.blocked === true, admin };
}

export function rememberAccess(uid: string, a: Access, now = Date.now()): void {
  try {
    window.localStorage.setItem(keyFor(uid), JSON.stringify({ ...a, at: now }));
  } catch {
    /* ignore: asked again next time */
  }
}

/** The last answer for this account, for playing without a network; null when there is none or it is too old. */
export function rememberedAccess(uid: string, now = Date.now()): Access | null {
  try {
    const d = JSON.parse(window.localStorage.getItem(keyFor(uid)) ?? 'null') as { at?: unknown; admin?: unknown } | null;
    if (!d || typeof d.at !== 'number') return null;
    const age = now - d.at;
    // an answer "from the future" means the clock was set back
    return age >= -DAY_MS && age <= OFFLINE_DAYS * DAY_MS ? parseAccess(d, d.admin === true) : null;
  } catch {
    return null;
  }
}

/** Short code for a bank transfer note. It names nobody, and firestore.rules can check it against the account. */
export async function accountCode(uid: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
  return [...new Uint8Array(hash).slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Goes in front of the code in the transfer note. */
export const CODE_PREFIX = 'XHC';

export function normalizeCode(typed: string): string | null {
  const t = typed.toUpperCase().replace(/[\s-]/g, '').replace(/^XHC/, '');
  return /^[0-9A-F]{8}$/.test(t) ? t : null;
}
