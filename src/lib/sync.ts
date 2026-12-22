import type { Backend } from './account';
import { mergeProgress, sameProgress } from './merge';
import { parseProgress, type Progress } from './progress';

export type SyncStatus = 'synced' | 'pending';

const DELAY_MS = 1500;

interface Options {
  uid: string;
  backend: Pick<Backend, 'mergeRemote'>;
  /** the newest progress on this device */
  getLocal: () => Progress;
  /** the other device had something new: show and save it */
  apply: (merged: Progress) => void;
  onStatus?: (s: SyncStatus) => void;
}

export interface Sync {
  /** something changed: upload soon */
  schedule: () => void;
  /** sync now; never throws, a failure leaves the status at 'pending' */
  flush: () => Promise<void>;
  stop: () => void;
}

/** Keeps one account's device copy and cloud copy the same. The app always plays from the device copy. */
export function createSync({ uid, backend, getLocal, apply, onStatus }: Options): Sync {
  let timer: number | null = null;
  let running: Promise<void> | null = null;
  let stopped = false;

  const clear = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  };

  const once = async () => {
    try {
      const merged = await backend.mergeRemote(uid, (raw) => {
        if (raw === undefined || raw === null) return getLocal();
        const remote = parseProgress(raw);
        // written by a newer version of the app: leave it alone
        if (!remote) throw new Error('unreadable cloud progress');
        return mergeProgress(getLocal(), remote);
      });
      if (stopped) return;
      // the child may have played on while we waited, so merge with the device copy as it is now
      const local = getLocal();
      const next = mergeProgress(local, merged);
      if (!sameProgress(next, local)) apply(next);
      onStatus?.(sameProgress(next, merged) ? 'synced' : 'pending');
    } catch {
      if (!stopped) onStatus?.('pending');
    }
  };

  const flush = async (): Promise<void> => {
    clear();
    while (running) await running;
    if (stopped) return;
    running = once().finally(() => { running = null; });
    await running;
  };

  const schedule = () => {
    if (stopped) return;
    clear();
    onStatus?.('pending');
    timer = window.setTimeout(() => void flush(), DELAY_MS);
  };

  // back online, back in the app (pick up the other device), or leaving it (upload before the phone sleeps)
  const onEvent = () => void flush();
  window.addEventListener('online', onEvent);
  document.addEventListener('visibilitychange', onEvent);

  return {
    schedule,
    flush,
    stop: () => {
      stopped = true;
      clear();
      window.removeEventListener('online', onEvent);
      document.removeEventListener('visibilitychange', onEvent);
    },
  };
}
