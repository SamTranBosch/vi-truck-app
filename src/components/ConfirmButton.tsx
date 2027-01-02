import { useEffect, useState } from 'react';

const WAIT_MS = 1000;

/** For what cannot be undone: the second tap counts only after a second, so a child tapping fast in one place does not confirm. */
export function ConfirmButton({ label, confirm, className, onConfirm }: { label: string; confirm: string; className: string; onConfirm: () => void }) {
  const [asked, setAsked] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const t = window.setTimeout(() => setReady(true), WAIT_MS);
    return () => window.clearTimeout(t);
  }, [asked]);
  if (!asked) return <button type="button" className="btn btn-light" onClick={() => setAsked(true)}>{label}</button>;
  return (
    <button type="button" className={`btn ${className}`} disabled={!ready} onClick={() => { setAsked(false); setReady(false); onConfirm(); }}>
      {confirm}
    </button>
  );
}
