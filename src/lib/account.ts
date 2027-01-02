import type { Access, Person } from './people';
import type { Progress } from './progress';

export interface Account {
  uid: string;
  /** shown in the parent area only; never saved online by the app */
  name: string;
}

/** The online service behind sign-in and sync. The real one is firebase.ts; tests use a fake. */
export interface Backend {
  /** Calls back once the saved sign-in is known, then on every change. Returns a stop function. */
  watch(cb: (account: Account | null) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Reads the account's record, saves what `merge` returns and resolves with it, as one step (no other device in between). */
  mergeRemote(uid: string, merge: (remote: unknown) => Progress): Promise<Progress>;
  /** Adds days on which the app was opened to the account's record. */
  recordDays(uid: string, days: string[]): Promise<void>;
  /** Is this account an admin, or blocked? */
  access(uid: string): Promise<Access>;
  /** For admins; the database refuses it to everybody else. */
  listPeople(): Promise<Person[]>;
  /** Changes only what is given, starting from the newest record (another admin may have changed the rest). */
  setAccess(uid: string, change: Partial<Access>): Promise<Access>;
}

const KEY = 'xe-hoc-chu:account';

/** The account used last on this device, so the app opens straight away, also without a network. */
export function rememberedAccount(): Account | null {
  try {
    const a = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Account> | null;
    return a && typeof a.uid === 'string' && a.uid ? { uid: a.uid, name: typeof a.name === 'string' ? a.name : '' } : null;
  } catch {
    return null;
  }
}

export function rememberAccount(a: Account | null): void {
  try {
    if (a) window.localStorage.setItem(KEY, JSON.stringify(a));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
