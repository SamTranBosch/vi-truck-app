import { useEffect, useMemo, useRef, useState } from 'react';
import { activitySpeech } from '../content/speech';
import type { Lesson } from '../content/types';
import { createListener, startRecording, type Recording, type SpeechListener } from '../lib/asr/listen';
import { sameRhyme, soundsLike } from '../lib/asr/same';
import { activeVoice, clipUrl, DEVICE_VOICE, getAudioBackend, inWording, isNorthernWording } from '../lib/audio';
import { duckMusic } from '../lib/music';
import { reportLink } from '../lib/report';

/** The letters and words of a lesson, without its sentences. */
function wordsOf(lesson: Lesson | undefined): string[] {
  const all = (lesson?.activities ?? []).flatMap(activitySpeech).map((t) => inWording(t.normalize('NFC').trim()));
  return [...new Set(all)].filter((t) => t && t.split(' ').length <= 2 && !/[.!?,]/.test(t));
}

type Busy = null | 'load' | 'listen' | 'record' | 'run';

/** quiet between two words of a run, so they can be told apart */
const PAUSE_MS = 500;

const sameSound = (heard: string, text: string) => soundsLike(heard, text, isNorthernWording()) || sameRhyme(heard, text, isNorthernWording());

/** The words not heard correctly in the last run, for each account and voice. Only on this device. */
const failedKey = (account?: string) => `xe-hoc-chu:sound-check:${account ?? ''}:${activeVoice()}`;
function loadFailed(account?: string): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(failedKey(account)) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function saveFailed(list: string[], account?: string): void {
  try {
    window.localStorage.setItem(failedKey(account), JSON.stringify(list));
  } catch {
    /* only a convenience */
  }
}

async function readClip(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error('clip');
  return r.arrayBuffer();
}

/** Parent area: hear a word, record it, and see what a speech recogniser makes of either. Everything stays on the phone. */
export function SpeechCheck({ lessons, startLesson, accountId }: { lessons: Lesson[]; startLesson?: string; accountId?: string }) {
  const usable = useMemo(() => lessons.filter((l) => wordsOf(l).length > 0), [lessons]);
  const [lessonId, setLessonId] = useState(startLesson ?? usable[0]?.id);
  const lesson = usable.find((l) => l.id === lessonId) ?? usable[0];
  const words = wordsOf(lesson);
  const [picked, setPicked] = useState('');
  const word = words.includes(picked) ? picked : words[0];
  const [busy, setBusy] = useState<Busy>(null);
  const [share, setShare] = useState(0);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [mine, setMine] = useState<string | null>(null);
  const [further, setFurther] = useState(false);
  const [now, setNow] = useState<{ word: string; at: number; of: number } | null>(null);
  /** not heard correctly: word -> what the machine heard ('' = nothing) */
  const [failed, setFailed] = useState<Map<string, string>>(() => new Map(loadFailed(accountId).map((w) => [w, ''])));
  /** wrong to the parent's ear: these are reported */
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const running = useRef(false);
  const listener = useRef<SpeechListener | null>(null);
  const recording = useRef<Recording | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const mineUrl = useRef<string | null>(null);
  const gone = useRef(false);

  const keep = (url: string | null) => {
    if (mineUrl.current) URL.revokeObjectURL(mineUrl.current);
    mineUrl.current = url;
    setMine(url);
  };

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (running.current) getAudioBackend().stop();
      running.current = false;
      recording.current?.stop();
      player.current?.pause();
      listener.current?.close();
      listener.current = null;
      if (mineUrl.current) URL.revokeObjectURL(mineUrl.current);
      mineUrl.current = null;
      duckMusic(false);
    };
  }, []);

  const clear = () => {
    setResult('');
    setError('');
  };

  const ready = async (): Promise<boolean> => {
    setBusy('load');
    try {
      listener.current ??= createListener();
      await listener.current.load(setShare);
      return !gone.current;
    } catch {
      listener.current?.close();
      listener.current = null;
      setError('Chưa tải được bộ nghe. Hãy kiểm tra mạng rồi thử lại.');
      setBusy(null);
      return false;
    }
  };

  /** Plays the words one after another and listens to each clip; keeps going until the end or until it is stopped. */
  const run = async (list: string[]) => {
    clear();
    if (activeVoice() === DEVICE_VOICE) return setError('Giọng của thiết bị không kiểm tra tự động được. Hãy chọn một giọng cô giáo.');
    if (!(await ready())) return;
    setBusy('run');
    running.current = true;
    duckMusic(true);
    const bad = new Map(failed);
    let done = 0;
    for (const [i, w] of list.entries()) {
      if (!running.current) break;
      setNow({ word: w, at: i + 1, of: list.length });
      const url = clipUrl(w);
      const [heard] = await Promise.all([
        url ? readClip(url).then((b) => listener.current!.listen(b)).catch(() => null) : null,
        getAudioBackend().play(w),
      ]);
      if (!running.current) break; // stopped in the middle of a word: it does not count
      if (heard !== null && sameSound(heard, w)) bad.delete(w);
      else bad.set(w, heard ?? '');
      setFailed(new Map(bad));
      saveFailed([...bad.keys()], accountId);
      done++;
      await new Promise((r) => window.setTimeout(r, PAUSE_MS));
    }
    running.current = false;
    duckMusic(false);
    if (gone.current) return;
    setNow(null);
    setBusy(null);
    setResult(`Đã kiểm tra ${done} chữ, máy chưa nghe đúng ${list.slice(0, done).filter((w) => bad.has(w)).length} chữ.`);
  };
  const stopRun = () => {
    running.current = false;
    getAudioBackend().stop();
  };
  const runLessons = () => {
    const from = usable.indexOf(lesson);
    void run([...new Set((further ? usable.slice(from) : [lesson]).flatMap(wordsOf))]);
  };
  const mark = (w: string, on: boolean) => setWrong((s) => {
    const next = new Set(s);
    if (on) next.add(w);
    else next.delete(w);
    return next;
  });

  const understand = async (who: string, sound: () => Promise<ArrayBuffer>) => {
    const expected = word;
    if (!(await ready())) return;
    setBusy('listen');
    try {
      const heard = await listener.current!.listen(await sound());
      setResult(heard ? `${who}: máy nghe được “${heard}”${sameSound(heard, expected) ? ' ✓' : ''}` : `${who}: máy chưa nghe ra chữ nào.`);
    } catch {
      setError('Máy chưa nghe được đoạn này. Hãy thử lại.');
    }
    setBusy(null);
  };

  const checkTeacher = () => {
    clear();
    const url = clipUrl(word);
    if (!url) return setError('Chữ này đang do giọng của thiết bị đọc nên máy không nghe thử được.');
    void understand('Giọng cô', () => readClip(url));
  };

  const record = async () => {
    clear();
    keep(null);
    setBusy('record');
    getAudioBackend().stop();
    duckMusic(true);
    let blob: Blob;
    try {
      const r = await startRecording();
      recording.current = r;
      if (gone.current) return r.stop(); // closed while the phone was asking for the microphone
      blob = await r.done;
    } catch (e) {
      const refused = (e as Error).name === 'NotAllowedError';
      setError(refused ? 'Chưa được phép dùng micro. Hãy cho phép micro cho trang này trong cài đặt của trình duyệt.' : 'Thiết bị hoặc trình duyệt này chưa ghi âm được.');
      setBusy(null);
      return;
    } finally {
      recording.current = null;
      duckMusic(false);
    }
    if (gone.current) return;
    keep(URL.createObjectURL(blob));
    await understand('Ghi âm', () => blob.arrayBuffer());
  };

  const replay = () => {
    if (!mine) return;
    player.current?.pause();
    player.current = new Audio(mine);
    player.current.play().catch(() => setError('Chưa phát lại được đoạn ghi âm.'));
  };

  if (!lesson) return null;
  const listed = [...new Set([...wrong, ...failed.keys()])];
  const report = wrong.size > 0 && busy !== 'run' && activeVoice() !== DEVICE_VOICE ? reportLink(activeVoice(), [...wrong]) : null;
  return (
    <div className="speech-check">
      <p className="small">
        Nghe cô đọc, ghi âm, rồi xem máy nghe ra chữ gì. Lần đầu cần tải khoảng 40 MB. Âm thanh được xử lý ngay trên máy, không lưu và không gửi đi đâu.
      </p>
      <label className="speech-pick">
        Bài
        <select value={lesson.id} disabled={busy !== null} onChange={(e) => { setLessonId(e.target.value); clear(); keep(null); }}>
          {usable.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
        </select>
      </label>
      <label className="row-check">
        <input type="checkbox" checked={further} disabled={busy !== null} onChange={(e) => setFurther(e.target.checked)} />
        Chạy tiếp các bài sau
      </label>
      <div className="modal-actions">
        {busy === 'run' ? (
          <>
            <button type="button" className="btn btn-danger" onClick={stopRun}>Dừng lại</button>
            {now && <button type="button" className="btn btn-light" disabled={wrong.has(now.word)} onClick={() => mark(now.word, true)}>{wrong.has(now.word) ? 'Đã đánh dấu' : 'Chữ này sai'}</button>}
          </>
        ) : (
          <>
            <button type="button" className="btn btn-go" disabled={busy !== null} onClick={runLessons}>Tự phát và kiểm tra</button>
            {failed.size > 0 && <button type="button" className="btn btn-sky" disabled={busy !== null} onClick={() => void run([...failed.keys()])}>Chạy lại {failed.size} chữ chưa đạt</button>}
          </>
        )}
      </div>
      {now && <p className="speech-now" lang="vi">{now.word} <small>{now.at}/{now.of}</small></p>}
      {listed.length > 0 && (
        <section aria-label="Chữ cần nghe lại">
          <p className="small">Máy chưa nghe đúng các chữ dưới đây. Hãy bấm 🔊 nghe lại và đánh dấu chữ cô đọc sai thật:</p>
          <label className="row-check">
            <input type="checkbox" checked={listed.every((w) => wrong.has(w))} onChange={(e) => setWrong(new Set(e.target.checked ? listed : []))} />
            Đánh dấu tất cả ({wrong.size}/{listed.length})
          </label>
          <ul className="speech-list">
            {listed.map((w) => (
              <li key={w}>
                <label className="row-check">
                  <input type="checkbox" checked={wrong.has(w)} onChange={(e) => mark(w, e.target.checked)} />
                  <span><strong lang="vi">{w}</strong>{failed.get(w) ? <small className="voice-note"> máy nghe “{failed.get(w)}”</small> : null}</span>
                </label>
                <button type="button" className="btn btn-sky" aria-label={`Nghe ${w}`} disabled={busy !== null} onClick={() => void getAudioBackend().play(w)}>🔊</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {report && (
        <div>
          <a className="btn btn-go" href={report.url} target="_blank" rel="noopener noreferrer">Báo lỗi {wrong.size} chữ</a>
          {report.whole && <p className="small">Nhiều chữ quá nên báo lỗi sẽ yêu cầu kiểm tra và đọc lại cả giọng này, không cần gửi nhiều lần.</p>}
          <p className="small">Mở GitHub với nội dung viết sẵn: tên giọng và các chữ sai, không có thông tin của bé. Đăng nhập GitHub rồi bấm gửi (Create). Báo lỗi này ai cũng xem được. Sau đó các chữ này được tự động đọc lại.</p>
        </div>
      )}
      <h4>Kiểm tra từng chữ</h4>
      <label className="speech-pick">
        Chữ
        <select aria-label="Chữ cần kiểm tra" value={word} disabled={busy !== null} onChange={(e) => { setPicked(e.target.value); clear(); keep(null); }}>
          {words.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </label>
      <div className="modal-actions">
        <button type="button" className="btn btn-sky" disabled={busy !== null} onClick={() => void getAudioBackend().play(word)}>🔊 Nghe cô đọc</button>
        <button type="button" className="btn btn-light" disabled={wrong.has(word)} onClick={() => mark(word, true)}>{wrong.has(word) ? 'Đã đánh dấu sai' : 'Cô đọc sai'}</button>
        <button type="button" className="btn btn-sky" disabled={busy !== null} onClick={checkTeacher}>Máy nghe thử giọng cô</button>
        {busy === 'record' ? (
          <button type="button" className="btn btn-danger" onClick={() => recording.current?.stop()}>⏹ Dừng</button>
        ) : (
          <button type="button" className="btn btn-go" disabled={busy !== null} onClick={() => void record()}>🎙️ Ghi âm</button>
        )}
        {mine && <button type="button" className="btn btn-light" disabled={busy === 'record'} onClick={replay}>Nghe lại</button>}
      </div>
      <p className="speech-result" role="status" aria-live="polite">
        {busy === 'load' && `Đang tải bộ nghe… ${Math.round(share * 100)}%`}
        {busy === 'listen' && 'Máy đang nghe…'}
        {busy === 'record' && 'Đang ghi âm, hãy đọc to (tối đa 5 giây)…'}
        {busy === null && result}
      </p>
      {error && <p className="small" role="alert">{error}</p>}
      <p className="small">Máy dễ nghe nhầm chữ và vần đứng một mình, nên hãy tin tai mình hơn nếu hai bên khác nhau.</p>
    </div>
  );
}
