import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { PHRASES } from '../content/phrases';
import { shareHeard } from '../lib/asr/same';
import { hearChild, startRecording, type Recording } from '../lib/asr/listen';
import { isNorthernWording, sfx, speakSeq, stopSpeaking } from '../lib/audio';
import { duckMusic } from '../lib/music';
import { cheer } from './shared';

/** The parent turned speaking practice on. */
export const PracticeContext = createContext(false);

/** a line counts as read when most of its words were heard: the recogniser misses some, and so does a child */
const ENOUGH = 0.6;

type State = 'idle' | 'start' | 'record' | 'listen' | 'good' | 'again' | 'off';

/**
 * The child says the word or line into the microphone. Heard well: praise. Not heard: the teacher says it again and the child
 * may try again. It is never counted as a mistake and never holds the lesson up, because the recogniser is often wrong too.
 * The recording stays in memory and is dropped at once.
 */
export function SayIt({ text }: { text: string }) {
  const on = useContext(PracticeContext);
  const [state, setState] = useState<State>('idle');
  const [share, setShare] = useState(0);
  const recording = useRef<Recording | null>(null);
  const turn = useRef(0);

  useEffect(() => {
    setState('idle');
    return () => {
      turn.current++; // whatever is still running belongs to another word now
      if (recording.current) duckMusic(false);
      recording.current?.stop();
      recording.current = null;
    };
  }, [text]);

  if (!on) return null;

  const go = async () => {
    if (state === 'record') return recording.current?.stop();
    const mine = ++turn.current;
    const gone = () => mine !== turn.current;
    stopSpeaking();
    setShare(0);
    setState('start');
    try {
      const r = await startRecording();
      if (gone()) return r.stop();
      recording.current = r;
      duckMusic(true);
      setState('record');
      const sound = await r.done;
      if (gone()) return;
      recording.current = null;
      duckMusic(false);
      setState('listen');
      const heard = await hearChild(sound, (s) => !gone() && setShare(s));
      if (gone()) return;
      if (shareHeard(text, heard, isNorthernWording()) >= ENOUGH) {
        setState('good');
        cheer();
      } else {
        setState('again');
        sfx('tap');
        void speakSeq([PHRASES.tryAgain[0], text]);
      }
    } catch {
      if (gone()) return;
      if (recording.current) duckMusic(false);
      recording.current = null;
      setState('off');
    }
  };

  const waiting = state === 'start' || state === 'listen';
  return (
    <>
      <button type="button" className={`btn btn-round btn-mic ${state}`} aria-label={state === 'record' ? 'Dừng ghi âm' : 'Con đọc vào micro'} disabled={waiting} onClick={() => void go()}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {state === 'good' ? <path d="M5 12.5l4.5 4.5L19 7.5" className="line" /> : (
            <>
              <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" />
              <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8.5 21.5h7" className="line" />
            </>
          )}
        </svg>
      </button>
      <span className="say-note" role="status">
        {state === 'listen' && (share > 0 && share < 1 ? `Đang tải bộ nghe… ${Math.round(share * 100)}%` : 'Đang nghe…')}
        {state === 'off' && 'Chưa dùng được micro hoặc bộ nghe. Hãy kiểm tra mạng và quyền dùng micro.'}
      </span>
    </>
  );
}
