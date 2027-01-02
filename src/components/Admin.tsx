import { useEffect, useState } from 'react';
import { activeVoice, chooseVoice, onWordingChange, voiceSets } from '../lib/audio';
import type { Account, Backend } from '../lib/account';
import type { Access, Person } from '../lib/people';
import type { Lesson } from '../content/types';
import { ConfirmButton } from './ConfirmButton';
import { SpeechCheck } from './SpeechCheck';

interface Props {
  backend: Backend;
  account: Account;
  lessons: Lesson[];
  /** the child's own voice, put back on closing */
  voice: string | null;
  onClose: () => void;
}

const TABS = ['Âm thanh', 'Người dùng'] as const;

/** For admins only. The database rules decide what is really allowed; hiding this page protects nothing. */
export function Admin({ backend, account, lessons, voice, onClose }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Người dùng');
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Quản trị">
      <div className="modal-card">
        <h2>Quản trị</h2>
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={t === tab} className={`btn ${t === tab ? 'btn-sky' : 'btn-light'}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>
        {tab === 'Âm thanh' ? <Voices lessons={lessons} accountId={account.uid} own={voice} /> : <People backend={backend} me={account.uid} />}
        <div className="modal-actions">
          <button type="button" className="btn btn-go" onClick={onClose}>Xong</button>
        </div>
      </div>
    </div>
  );
}

function Voices({ lessons, accountId, own }: { lessons: Lesson[]; accountId: string; own: string | null }) {
  const [, redraw] = useState(0);
  useEffect(() => onWordingChange(() => redraw((n) => n + 1)), []);
  useEffect(() => () => void chooseVoice(own), [own]);
  return (
    <section aria-label="Âm thanh">
      <label className="speech-pick">
        Giọng
        <select value={activeVoice()} onChange={(e) => void chooseVoice(e.target.value)}>
          {voiceSets().map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </label>
      <p className="small">Chỉ để nghe thử ở đây, không đổi giọng bé đang dùng.</p>
      <SpeechCheck key={activeVoice()} lessons={lessons} startLesson="bai-1" accountId={accountId} />
    </section>
  );
}

const date = (day?: string) => (day ? day.split('-').reverse().join('/') : 'chưa có');

function People({ backend, me }: { backend: Backend; me: string }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState('');
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let alive = true;
    backend.listPeople().then(
      (list) => alive && setPeople(list),
      () => alive && setError('Không tải được danh sách. Hãy kiểm tra mạng rồi mở lại trang này.'),
    );
    return () => { alive = false; };
  }, [backend]);

  const change = async (p: Person, to: Access) => {
    setBusy(p.uid);
    setError('');
    try {
      await backend.setAccess(p.uid, to);
      setPeople((list) => list?.map((x) => (x.uid === p.uid ? { ...x, ...to } : x)) ?? null);
    } catch {
      setError(`Chưa lưu được thay đổi cho ${p.code}. Hãy thử lại.`);
    }
    setBusy('');
  };

  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const shown = people?.filter((p) => plain(p.code).includes(plain(find))) ?? [];
  return (
    <section aria-label="Người dùng">
      {error && <p className="small" role="alert">{error}</p>}
      {!people && !error && <p className="small" role="status">Đang tải…</p>}
      {people && (
        <>
          <p className="small">{people.length} tài khoản. Phụ huynh thấy mã của mình trong “Dành cho phụ huynh”.</p>
          <input className="find" type="search" aria-label="Tìm theo mã" placeholder="Tìm theo mã" value={find} onChange={(e) => setFind(e.target.value)} />
          <ul className="people">
            {shown.map((p) => (
              <li key={p.uid} aria-label={p.code}>
                <p>
                  <strong>{p.code}</strong>
                  {p.uid === me && ' (bạn)'}
                  {p.admin && ' · Quản trị'}
                  {p.blocked && ' · Đã khoá'}
                </p>
                <p className="small">Lần đầu {date(p.days[0])}, gần nhất {date(p.days.at(-1))}, {p.days.length} ngày</p>
                {p.uid !== me && busy !== p.uid && (
                  <div className="modal-actions">
                    {p.blocked
                      ? <ConfirmButton className="btn-sky" label="Mở khoá" confirm="Chắc chắn mở khoá?" onConfirm={() => void change(p, { admin: p.admin, blocked: false })} />
                      : <ConfirmButton className="btn-danger" label="Khoá" confirm="Chắc chắn khoá?" onConfirm={() => void change(p, { admin: p.admin, blocked: true })} />}
                    {p.admin
                      ? <ConfirmButton className="btn-danger" label="Bỏ quyền quản trị" confirm="Chắc chắn bỏ quyền?" onConfirm={() => void change(p, { admin: false, blocked: p.blocked })} />
                      : <ConfirmButton className="btn-sky" label="Cho quyền quản trị" confirm="Chắc chắn cho quyền?" onConfirm={() => void change(p, { admin: true, blocked: p.blocked })} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!shown.length && <p className="small">Không có mã này.</p>}
        </>
      )}
    </section>
  );
}
