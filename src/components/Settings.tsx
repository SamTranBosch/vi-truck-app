import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { userCode } from '../lib/people';
import { PRIVACY_NOTE } from '../lib/privacy';
import { DEVICE_VOICE, activeVoice, audioClipCount, onWordingChange, previewVoice, voiceSets, type VoiceSet } from '../lib/audio';
import type { Lesson, World } from '../content/types';
import type { Account } from '../lib/account';
import { restoreProgress } from '../lib/merge';
import { setPath } from '../lib/path';
import { exportProgress, parseProgress, shakyLessons, type Progress } from '../lib/progress';
import { ConfirmButton } from './ConfirmButton';

/** Loaded when a parent opens it: the child never needs it. */
const SpeechCheck = lazy(() => import('./SpeechCheck').then((m) => ({ default: m.SpeechCheck })));

interface Props {
  progress: Progress;
  onChange: (p: Progress) => void;
  onReset: () => void;
  onClose: () => void;
  /** every lesson of every world, to name the ones the child finds hard */
  lessons?: Lesson[];
  /** show the iPhone "Add to Home Screen" tip */
  installHint?: boolean;
  /** parent mode: jump to any truck, open every lesson */
  worlds?: World[];
  openAll?: boolean;
  onOpenAll?: (on: boolean) => void;
  onJump?: (worldIndex: number) => void;
  /** signed-in Google account, if the app uses accounts */
  account?: Account;
  synced?: boolean;
  /** an admin blocked this account: nothing is saved online */
  blocked?: boolean;
  /** opens the admin page; only given to admins */
  onAdmin?: () => void;
  onSignOut?: () => Promise<void>;
}

/** Parent area: sound on/off, back up / restore progress, start over. */
export function Settings({ progress, onChange, onReset, onClose, lessons = [], installHint = false, worlds = [], openAll = false, onOpenAll, onJump, account, synced = false, blocked = false, onAdmin, onSignOut }: Props) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [checking, setChecking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [sets, setSets] = useState<VoiceSet[]>(() => voiceSets());
  useEffect(() => {
    // the list may still be loading when the parent opens this screen
    const t = window.setTimeout(() => setSets(voiceSets()), 400);
    // while another voice loads, none is in use: draw again when it is ready
    const stop = onWordingChange(() => setSets([...voiceSets()]));
    return () => {
      window.clearTimeout(t);
      stop();
    };
  }, []);
  const inUse = activeVoice();

  const doExport = () => {
    const json = exportProgress(progress);
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'xe-hoc-chu-tien-do.json';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMsg('Đã tải tệp tiến độ.');
    } catch {
      setText(json);
      setMsg('Hãy sao chép đoạn văn bản bên dưới và cất đi.');
    }
  };

  const doImport = (raw: string) => {
    const p = parseProgress(raw);
    if (!p) {
      setMsg('Tệp không đúng định dạng.');
      return;
    }
    onChange(restoreProgress(p));
    setMsg(`Đã khôi phục ${Object.keys(p.completed).length} bài.`);
  };

  const onFile = async (f: File | undefined) => {
    if (f) doImport(await f.text());
  };

  const clips = audioClipCount();
  const shaky = shakyLessons(progress).map((s) => ({ ...s, lesson: lessons.find((l) => l.id === s.id) }));

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Dành cho phụ huynh">
      <div className="modal-card">
        <h2>Dành cho phụ huynh</h2>
        {account && (
          <section className="account" aria-label="Tài khoản">
            <h3>Tài khoản</h3>
            <p><strong>{account.name}</strong></p>
            <p className="small">Mã tài khoản: <strong>{userCode(account.uid)}</strong></p>
            <p className="small">{PRIVACY_NOTE}</p>
            <p className="small">{blocked ? 'Tài khoản này đã bị khoá nên tiến độ không được lưu trực tuyến. Bé vẫn học được trên máy này.' : synced ? 'Tiến độ đã được đồng bộ.' : 'Tiến độ đang ở trên thiết bị, sẽ tự đồng bộ khi có mạng.'}</p>
            {onAdmin && <p><button type="button" className="btn btn-sky" onClick={onAdmin}>Quản trị</button></p>}
            <button
              type="button"
              className="btn btn-light"
              disabled={leaving}
              onClick={() => {
                setLeaving(true);
                setLeaveFailed(false);
                onSignOut?.().catch(() => setLeaveFailed(true)).finally(() => setLeaving(false));
              }}
            >
              {leaving ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </button>
            {leaveFailed && <p className="small" role="alert">Chưa đăng xuất được. Hãy kiểm tra mạng, mở lại ứng dụng rồi thử lại.</p>}
          </section>
        )}
        {account && (
          <section className="path" aria-label="Lộ trình học">
            <h3>Lộ trình học của {account.name}</h3>
            <label className="path-start">
              Bắt đầu từ
              <select value={progress.path.start ?? 0} onChange={(e) => onChange(setPath(progress, { start: Number(e.target.value) }))}>
                {worlds.map((w, i) => <option key={w.id} value={i}>{i + 1}. {w.name}</option>)}
              </select>
            </label>
            <p className="small">Các xe trước vẫn mở để ôn. Bỏ dấu ở bài bé không cần học:</p>
            {worlds.map((w, i) => (
              <details key={w.id}>
                <summary>{i + 1}. {w.name} ({w.lessons.filter((l) => !progress.path.hidden.includes(l.id)).length}/{w.lessons.length} bài)</summary>
                {w.lessons.map((l) => (
                  <label key={l.id} className="row-check">
                    <input
                      type="checkbox"
                      checked={!progress.path.hidden.includes(l.id)}
                      onChange={(e) => onChange(setPath(progress, {
                        hidden: e.target.checked ? progress.path.hidden.filter((x) => x !== l.id) : [...progress.path.hidden, l.id],
                      }))}
                    />
                    {l.title}
                  </label>
                ))}
              </details>
            ))}
          </section>
        )}
        <label className="row-check">
          <input
            type="checkbox"
            checked={progress.soundOn}
            onChange={(e) => onChange({ ...progress, soundOn: e.target.checked })}
          />
          Bật âm thanh
        </label>
        <label className="row-check">
          <input
            type="checkbox"
            checked={progress.musicOn}
            disabled={!progress.soundOn}
            onChange={(e) => onChange({ ...progress, musicOn: e.target.checked })}
          />
          Nhạc nền (nhỏ, tự giảm khi cô nói)
        </label>
        <label className="row-check">
          <input
            type="checkbox"
            checked={progress.theme === 'night'}
            onChange={(e) => onChange({ ...progress, theme: e.target.checked ? 'night' : 'day' })}
          />
          Chế độ ban đêm (màu tối, dịu mắt)
        </label>
        <label className="row-check">
          <input type="checkbox" checked={progress.practice} onChange={(e) => onChange({ ...progress, practice: e.target.checked })} />
          <span>
            Luyện nói: bé đọc vào micro
            <small className="voice-note"> Thêm nút micro ở bài làm quen và tập đọc. Lần đầu tải khoảng 40 MB. Giọng bé được nghe ngay trên máy, không lưu và không gửi đi đâu.</small>
          </span>
        </label>
        <section className="voices" aria-label="Giọng cô giáo">
          <h3>Giọng cô giáo</h3>
          <p className="small">
            {clips > 0 ? `Đang dùng ${clips} đoạn âm thanh có sẵn.` : 'Đang dùng giọng đọc của thiết bị (chưa có âm thanh cô giáo).'} Bấm “Nghe thử” để so sánh các giọng, rồi chọn giọng bé nghe rõ nhất.
          </p>
          {[...sets, { id: DEVICE_VOICE, label: 'Giọng đọc của thiết bị', note: 'Dự phòng, không cần tải' }].map((v) => {
            const chosen = (progress.voice ?? '') === v.id || (progress.voice === null && v.id === inUse && v.id !== DEVICE_VOICE);
            return (
              <div key={v.id} className={`voice-row${chosen ? ' chosen' : ''}`}>
                <label className="row-check">
                  <input type="radio" name="teacher-voice" checked={chosen} onChange={() => onChange({ ...progress, voice: v.id })} />
                  <span>
                    {v.label}
                    {v.note ? <small className="voice-note"> {v.note}</small> : null}
                  </span>
                </label>
                <button type="button" className="btn btn-sky voice-test" onClick={() => void previewVoice(v.id)}>
                  Nghe thử
                </button>
              </div>
            );
          })}
        </section>
        {lessons.length > 0 && (
          <details className="speech" onToggle={(e) => setChecking(e.currentTarget.open)}>
            <summary>Kiểm tra phát âm (nghe và ghi âm)</summary>
            {checking && (
              <Suspense fallback={<p className="small">Đang tải…</p>}>
                {/* marked words belong to one voice */}
                <SpeechCheck key={activeVoice()} lessons={lessons} startLesson="bai-1" accountId={account?.uid} />
              </Suspense>
            )}
          </details>
        )}
        <p className="small">Đã xong {Object.keys(progress.completed).length} bài.</p>
        {worlds.length > 1 && (
          <section className="jump" aria-label="Chế độ phụ huynh: chọn xe">
            <h3>Chọn xe nhanh</h3>
            <p className="small">Bé vẫn thấy các xe sau bị khóa. Chọn xe ở đây sẽ mở khóa tất cả xe và bài cho đến khi đóng ứng dụng.</p>
            <div className="jump-list">
              {worlds.map((w, i) => (
                <button key={w.id} type="button" className="btn btn-sky jump-btn" onClick={() => onJump?.(i)}>
                  {i + 1}. {w.name}
                </button>
              ))}
            </div>
            <label className="row-check">
              <input type="checkbox" checked={openAll} onChange={(e) => onOpenAll?.(e.target.checked)} />
              Mở tất cả xe và bài (chế độ phụ huynh)
            </label>
          </section>
        )}
        <section className="shaky" aria-label="Bài bé hay nhầm">
          <h3>Bài bé hay nhầm</h3>
          {shaky.length === 0 ? (
            <p className="small">Chưa có bài nào bé nhầm nhiều. Bé đang làm tốt!</p>
          ) : (
            <>
              <ul>
                {shaky.map((s) => (
                  <li key={s.id}>
                    <strong>{s.lesson?.title ?? s.id}</strong> — nhầm {s.misses} lần
                  </li>
                ))}
              </ul>
              <p className="small">Gợi ý: cho bé chơi lại các bài này (chạm vào mảnh bùn đã lau).</p>
            </>
          )}
        </section>
        {installHint && (
          <section className="install" aria-label="Thêm vào màn hình chính">
            <h3>Cài thành ứng dụng trên iPhone / iPad</h3>
            <p className="small">
              Trong Safari, chạm nút Chia sẻ (hình vuông có mũi tên lên), chọn “Thêm vào Màn hình chính”. Lần sau bé mở thẳng từ màn hình chính, không có thanh địa chỉ và chạy được cả khi không có mạng.
            </p>
          </section>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-sky" onClick={doExport}>Lưu tiến độ</button>
          <button type="button" className="btn btn-sky" onClick={() => fileRef.current?.click()}>Khôi phục từ tệp</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        <textarea
          aria-label="Dán nội dung tiến độ"
          className="paste"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Hoặc dán nội dung tiến độ vào đây"
          rows={3}
        />
        {text.trim() && (
          <button type="button" className="btn btn-sky" onClick={() => doImport(text)}>Khôi phục từ văn bản</button>
        )}
        {msg && <p className="small" role="status">{msg}</p>}
        <div className="modal-actions">
          <ConfirmButton className="btn-danger" label="Chơi lại từ đầu" confirm="Chắc chắn xoá hết?" onConfirm={() => { onReset(); setMsg('Đã xoá tiến độ.'); }} />
          <button type="button" className="btn btn-go" onClick={onClose}>Xong</button>
        </div>
        <p className="small">Phiên bản {__APP_VERSION__}</p>
      </div>
    </div>
  );
}
