import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { accountCode, CODE_PREFIX } from '../lib/access';
import type { AccessStore } from '../lib/accessStore';
import type { AccessState } from '../lib/useAccess';
import { formatPrice, vietQr, type Sale } from '../lib/vietqr';

interface Props {
  uid: string;
  access: Pick<AccessState, 'full' | 'blocked' | 'known'>;
  /** null while the online service is loading */
  store: AccessStore | null;
}

/** Parent area: what this account has, and how to get the full version. */
export function FullVersion({ uid, access, store }: Props) {
  const [note, setNote] = useState('');
  /** undefined = not known yet */
  const [sale, setSale] = useState<Sale | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const code = await accountCode(uid);
      if (!alive) return;
      setNote(CODE_PREFIX + code);
      if (!store) return;
      setFailed(false);
      try {
        await store.registerCode(uid, code); // first: a payment with an unknown code could not be matched
        const s = await store.readSale();
        if (alive) setSale(s);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, [uid, store]);

  return (
    <section className="full-version" aria-label="Bản đầy đủ">
      <h3>{access.full ? 'Bản đầy đủ' : 'Bản dùng thử'}</h3>
      {access.full && <p className="small">Tất cả các xe đã được mở.</p>}
      {access.blocked && <p>Tài khoản đang bị khóa.</p>}
      {!access.known && <p className="small">Chưa kiểm tra được quyền của tài khoản. Hãy kết nối mạng rồi mở lại ứng dụng.</p>}
      <p className="small">Mã tài khoản: <strong className="code">{note}</strong></p>
      {!access.full && !access.blocked && access.known && (
        <>
          <p className="small">Bản dùng thử có xe đầu tiên (16 bài). Bản đầy đủ mở tất cả các xe, trả một lần, không hết hạn.</p>
          {failed && <p role="alert">Chưa tải được thông tin thanh toán. Hãy kết nối mạng rồi mở lại phần này.</p>}
          {!failed && sale === null && <p className="small">Chưa mở bán.</p>}
          {!failed && sale && <Pay sale={sale} note={note} />}
        </>
      )}
    </section>
  );
}

function Pay({ sale, note }: { sale: Sale; note: string }) {
  return (
    <>
      <p className="price">{formatPrice(sale.price)}</p>
      <Qr text={vietQr(sale, note)} />
      <dl className="bank">
        <dt>Ngân hàng</dt><dd>{sale.bankName}</dd>
        <dt>Số tài khoản</dt><dd>{sale.accountNumber}</dd>
        <dt>Chủ tài khoản</dt><dd>{sale.accountName}</dd>
        <dt>Nội dung chuyển khoản</dt><dd className="code">{note}</dd>
      </dl>
      <p className="small">Hãy ghi đúng mã này trong nội dung chuyển khoản. Quyền sẽ được mở sau khi quản trị viên xác nhận.</p>
    </>
  );
}

const QUIET = 4; // empty border the QR standard asks for

function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
    return { size: n + 2 * QUIET, path: d };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Mã QR chuyển khoản" shapeRendering="crispEdges">
      {/* black on white in both themes: bank apps do not read an inverted code */}
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
