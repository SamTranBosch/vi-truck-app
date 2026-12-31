import { useEffect, useRef, useState } from 'react';
import { isFull, rememberAccess, rememberedAccess, type Access } from './access';
import type { Backend } from './account';

/** how long a device without a remembered answer waits for the first one before it shows the demo */
const FIRST_ANSWER_WAIT_MS = 5000;

export interface AccessState {
  full: boolean;
  admin: boolean;
  blocked: boolean;
  /** false = nobody could tell (no network for a long time): the demo is shown for want of an answer */
  known: boolean;
  /** the first answer is in, or was waited for long enough */
  settled: boolean;
  /** an answer that changes something waits until the child is back on the map */
  waiting: boolean;
}

/** What this account may open. Without an account (`uid`) everything is open. */
export function useAccess(uid: string | undefined, backend: Backend | null, busy: boolean): AccessState {
  const [latest, setLatest] = useState<Access | null>(() => (uid ? rememberedAccess(uid) : null));
  const [shown, setShown] = useState(latest);
  const [settled, setSettled] = useState(latest !== null);
  const lastAsked = useRef(0);

  useEffect(() => {
    if (!uid) return;
    const t = window.setTimeout(() => setSettled(true), FIRST_ANSWER_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [uid]);

  useEffect(() => {
    if (!uid || !backend) return;
    let alive = true;
    const ask = async () => {
      const mine = ++lastAsked.current;
      let answer: Access | null;
      try {
        answer = await backend.readAccess(uid);
        if (alive && mine === lastAsked.current) rememberAccess(uid, answer);
      } catch {
        answer = rememberedAccess(uid); // the last answer stays, until it is too old
      }
      if (!alive || mine !== lastAsked.current) return;
      setLatest(answer);
      setSettled(true);
    };
    const onEvent = () => void ask();
    void ask();
    window.addEventListener('online', onEvent);
    document.addEventListener('visibilitychange', onEvent);
    return () => {
      alive = false;
      window.removeEventListener('online', onEvent);
      document.removeEventListener('visibilitychange', onEvent);
    };
  }, [uid, backend]);

  // taken over while rendering, so that the map is never drawn once with the old answer
  if (!busy && shown !== latest) setShown(latest);

  if (!uid) return { full: true, admin: false, blocked: false, known: true, settled: true, waiting: false };
  const full = shown !== null && isFull(shown);
  return {
    full,
    admin: shown?.admin === true && !shown.blocked,
    blocked: shown?.blocked === true,
    known: shown !== null,
    settled,
    waiting: full !== (latest !== null && isFull(latest)),
  };
}
