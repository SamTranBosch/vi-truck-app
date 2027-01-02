import { useEffect, useMemo, useRef, useState } from 'react';
import { activitySpeech } from '../content/speech';
import type { Lesson } from '../content/types';
import { sameWords } from '../lib/asr/core';
import { createListener, startRecording, type Recording, type SpeechListener } from '../lib/asr/listen';
import { clipUrl, getAudioBackend, inWording } from '../lib/audio';
import { duckMusic } from '../lib/music';

/** The letters and words of a lesson, without its sentences. */
function wordsOf(lesson: Lesson | undefined): string[] {
  const all = (lesson?.activities ?? []).flatMap(activitySpeech).map((t) => inWording(t.normalize('NFC').trim()));
  return [...new Set(all)].filter((t) => t && t.split(' ').length <= 2 && !/[.!?,]/.test(t));
}

type Busy = null | 'load' | 'listen' | 'record';

/** Parent area: hear a word, record it, and see what a speech recogniser makes of either. Everything stays on the phone. */
export function SpeechCheck({ lessons, startLesson }: { lessons: Lesson[]; startLesson?: string }) {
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

  const understand = async (who: string, sound: () => Promise<ArrayBuffer>) => {
    const expected = word;
    setBusy('load');
    try {
      listener.current ??= createListener();
      await listener.current.load(setShare);
    } catch {
      listener.current?.close();
      listener.current = null;
      setError('Chưa tải được bộ nghe. Hãy kiểm tra mạng rồi thử lại.');
      setBusy(null);
      return;
    }
    setBusy('listen');
    try {
      const heard = await listener.current!.listen(await sound());
      setResult(heard ? `${who}: máy nghe được “${heard}”${sameWords(heard, expected) ? ' ✓' : ''}` : `${who}: máy chưa nghe ra chữ nào.`);
    } catch {
      setError('Máy chưa nghe được đoạn này. Hãy thử lại.');
    }
    setBusy(null);
  };

  const checkTeacher = () => {
    clear();
    const url = clipUrl(word);
    if (!url) return setError('Chữ này đang do giọng của thiết bị đọc nên máy không nghe thử được.');
    void understand('Giọng cô', async () => {
      const r = await fetch(url);
      if (!r.ok) throw new Error('clip');
      return r.arrayBuffer();
    });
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
      <label className="speech-pick">
        Chữ
        <select aria-label="Chữ cần kiểm tra" value={word} disabled={busy !== null} onChange={(e) => { setPicked(e.target.value); clear(); keep(null); }}>
          {words.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </label>
      <div className="modal-actions">
        <button type="button" className="btn btn-sky" disabled={busy !== null} onClick={() => void getAudioBackend().play(word)}>🔊 Nghe cô đọc</button>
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
