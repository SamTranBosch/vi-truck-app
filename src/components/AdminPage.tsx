import { useEffect, useState } from 'react';
import { accountCode, CODE_PREFIX, normalizeCode, type Access, type Action } from '../lib/access';
import type { AccessStore, HistoryEntry } from '../lib/accessStore';
import { formatPrice, parseSale, type Sale } from '../lib/vietqr';

interface Found {
  uid: string;
  code: string;
  access: Access;
  history: (HistoryEntry & { admin: string })[];
}

const ACTION: Record<Action, string> = { free: 'Cấp miễn phí', paid: 'Đã thanh toán', remove: 'Thu hồi', block: 'Chặn', unblock: 'Bỏ chặn' };
const GRANT: Record<Access['grant'], string> = { none: 'Bản dùng thử', free: 'Bản đầy đủ (miễn phí)', paid: 'Bản đầy đủ (đã thanh toán)' };

/** For admins: open, take back or block the full version of one account, and set the price. The database checks who is an admin. */
export function AdminPage({ uid, store, onClose }: { uid: string; store: AccessStore; onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Quản lý quyền">
      <div className="modal-card admin">
        <h2>Quản lý quyền</h2>
        <Accounts uid={uid} store={store} />
        <SaleForm store={store} />
        <div className="modal-actions">
          <button type="button" className="btn btn-go" onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  );
}

function Accounts({ uid, store }: { uid: string; store: AccessStore }) {
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** an action that takes something away waits for a second tap */
  const [confirm, setConfirm] = useState<Action | null>(null);

  const load = async (code: string): Promise<Found | null> => {
    const a = await store.findAccount(code);
    if (!a) return null;
    return { ...a, code, history: await Promise.all(a.history.map(async (h) => ({ ...h, admin: CODE_PREFIX + (await accountCode(h.by)) }))) };
  };

  const find = async () => {
    setFound(null);
    setConfirm(null);
    setError('');
    const code = normalizeCode(typed);
    if (!code) return setError('Mã gồm 8 ký tự 0–9, A–F, ví dụ XHC1A2B3C4D.');
    setBusy(true);
    try {
      const a = await load(code);
      setFound(a);
      if (!a) setError('Không tìm thấy mã này. Người dùng cần mở khu vực phụ huynh một lần khi có mạng.');
    } catch {
      setError('Chưa tìm được. Hãy kiểm tra mạng rồi thử lại.');
    }
    setBusy(false);
  };

  const act = async (action: Action) => {
    if (!found) return;
    if ((action === 'block' || action === 'remove') && confirm !== action) return setConfirm(action);
    setConfirm(null);
    setError('');
    setBusy(true);
    try {
      await store.changeAccess(found.uid, action);
    } catch {
      setError('Chưa lưu được. Hãy kiểm tra mạng rồi thử lại.');
      setBusy(false);
      return;
    }
    try {
      setFound(await load(found.code));
    } catch {
      setFound(null); // do not show the old state as if nothing had changed
      setError('Đã lưu, nhưng chưa tải lại được. Hãy tìm lại mã này.');
    }
    setBusy(false);
  };

  const button = (action: Action, look: string) => (
    <button type="button" className={`btn ${look}`} disabled={busy} onClick={() => void act(action)}>
      {confirm === action ? `Chắc chắn ${ACTION[action].toLowerCase()}?` : ACTION[action]}
    </button>
  );

  return (
    <>
      <form className="admin-find" onSubmit={(e) => { e.preventDefault(); void find(); }}>
        <label>
          Mã tài khoản
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} />
        </label>
        <button type="submit" className="btn btn-sky" disabled={busy}>Tìm</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {found && (
        <section aria-label="Tài khoản tìm thấy">
          <h3 className="code">{CODE_PREFIX + found.code}</h3>
          {found.uid === uid && <p>Đây là tài khoản của bạn, không thể tự chặn.</p>}
          <p>{found.access.blocked ? `Đang bị chặn. Khi bỏ chặn: ${GRANT[found.access.grant].toLowerCase()}.` : GRANT[found.access.grant]}</p>
          <div className="modal-actions">
            {button('paid', 'btn-sky')}
            {button('free', 'btn-sky')}
            {found.access.grant !== 'none' && button('remove', confirm === 'remove' ? 'btn-danger' : 'btn-light')}
            {found.access.blocked ? button('unblock', 'btn-light') : found.uid !== uid && button('block', confirm === 'block' ? 'btn-danger' : 'btn-light')}
          </div>
          {found.history.length > 0 && (
            <ul className="small" aria-label="Lịch sử">
              {found.history.map((h) => (
                <li key={`${h.at}:${h.action}`}>{ACTION[h.action]} — {new Date(h.at).toLocaleString('vi-VN')}, bởi {h.admin}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

const FIELDS: [keyof Sale, string][] = [
  ['price', 'Giá (đồng)'],
  ['bankBin', 'Mã BIN ngân hàng (6 số)'],
  ['bankName', 'Tên ngân hàng'],
  ['accountNumber', 'Số tài khoản'],
  ['accountName', 'Tên chủ tài khoản'],
];
const EMPTY: Record<keyof Sale, string> = { price: '', bankBin: '', bankName: '', accountNumber: '', accountName: '' };

function SaleForm({ store }: { store: AccessStore }) {
  const [values, setValues] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    let alive = true;
    store.readSale().then(
      (s) => {
        if (!alive) return;
        if (s) setValues({ ...s, price: String(s.price) });
        setReady(true);
      },
      () => { if (alive) setError('Chưa tải được giá hiện tại. Hãy kiểm tra mạng rồi mở lại trang này.'); },
    );
    return () => { alive = false; };
  }, [store]);

  const save = async () => {
    setSaved('');
    setError('');
    const sale = parseSale({
      price: /^(\d+|\d{1,3}([., ]\d{3})+)$/.test(values.price.trim()) ? Number(values.price.replace(/\D/g, '')) : NaN,
      bankBin: values.bankBin.trim(),
      bankName: values.bankName.trim(),
      accountNumber: values.accountNumber.replace(/\s/g, ''),
      accountName: values.accountName.trim(),
    });
    if (!sale) return setError('Hãy điền đủ và đúng: giá là số tiền, mã BIN 6 số, số tài khoản không có dấu.');
    setReady(false);
    try {
      await store.saveSale(sale);
      setSaved(formatPrice(sale.price));
    } catch {
      setError('Chưa lưu được. Hãy kiểm tra mạng rồi thử lại.');
    }
    setReady(true);
  };

  return (
    <form className="admin-sale" aria-label="Giá và ngân hàng" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h3>Giá và ngân hàng</h3>
      <p className="small">Mọi người đã đăng nhập đều thấy các thông tin này. Sau khi lưu, hãy quét thử mã QR bằng ứng dụng ngân hàng.</p>
      {FIELDS.map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            value={values[key]}
            inputMode={key === 'price' || key === 'bankBin' ? 'numeric' : undefined}
            autoComplete="off"
            onChange={(e) => { setSaved(''); setValues({ ...values, [key]: e.target.value }); }}
          />
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Đã lưu. Giá: {saved}</p>}
      <button type="submit" className="btn btn-sky" disabled={!ready}>Lưu giá và ngân hàng</button>
    </form>
  );
}
