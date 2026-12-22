import { useEffect, useRef, useState } from 'react';
import { App } from '../App';
import { rememberAccount, rememberedAccount, type Account, type Backend } from '../lib/account';
import { claimProgress } from '../lib/merge';
import { clearDeviceProgress, loadProgress, saveProgress, type Progress } from '../lib/progress';
import { Mascot } from './Mascot';

interface Props {
  /** null = this build has no Firebase settings: play without accounts */
  loadBackend: (() => Promise<Backend>) | null;
}

export function AccountGate({ loadBackend }: Props) {
  return loadBackend ? <SignedInOnly loadBackend={loadBackend} /> : <App />;
}

function SignedInOnly({ loadBackend }: { loadBackend: () => Promise<Backend> }) {
  const [account, setAccount] = useState<Account | null>(rememberedAccount);
  const [backend, setBackend] = useState<Backend | null>(null);
  /** the online service has answered (or could not be loaded) */
  const [ready, setReady] = useState(false);
  const loader = useRef(loadBackend);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    loader.current().then(
      (b) => {
        if (!alive) return;
        setBackend(b);
        stop = b.watch((a) => {
          rememberAccount(a);
          setAccount(a);
          setReady(true);
        });
      },
      () => { if (alive) setReady(true); },
    );
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const signOut = async () => {
    // without the service the saved Google sign-in cannot be cleared, and the account would be back on the next open
    if (!backend) throw new Error('sign-in service not loaded');
    await backend.signOut();
  };

  if (account) {
    return (
      <DeviceProgress key={account.uid} account={account}>
        <App account={account} backend={backend} onSignOut={signOut} />
      </DeviceProgress>
    );
  }
  if (!ready) return <div className="boot" role="status">Đang tải…</div>;
  return <SignIn backend={backend} />;
}

function errorText(e: unknown): string {
  const code = (e as { code?: string } | null)?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/network-request-failed') return 'Cần có mạng để đăng nhập. Hãy kiểm tra Wi-Fi rồi thử lại.';
  if (code === 'auth/popup-blocked') return 'Trình duyệt đã chặn cửa sổ Google. Hãy cho phép cửa sổ bật lên rồi thử lại.';
  return `Chưa đăng nhập được. Hãy thử lại.${code ? ` (${code})` : ''}`;
}

function SignIn({ backend }: { backend: Backend | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(backend ? '' : 'Không tải được trang đăng nhập. Hãy kiểm tra mạng rồi mở lại ứng dụng.');

  const go = async () => {
    if (!backend) return;
    setBusy(true);
    setError('');
    try {
      await backend.signIn();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  return (
    <main className="welcome">
      <h1 className="title welcome-title">Xe Học Chữ</h1>
      <div className="welcome-mascot"><Mascot big forceMood="win" /></div>
      <button type="button" className="btn btn-light google-btn" disabled={busy || !backend} onClick={() => void go()}>
        <GoogleLogo /> Đăng nhập bằng Google
      </button>
      {error && <p className="signin-note" role="alert">{error}</p>}
    </main>
  );
}

const askedKey = (uid: string) => `xe-hoc-chu:asked:${uid}`;
function wasAsked(uid: string): boolean {
  try {
    return window.localStorage.getItem(askedKey(uid)) !== null;
  } catch {
    return false;
  }
}

/** Progress made on this device before accounts existed: ask once per account whether it is theirs. */
function DeviceProgress({ account, children }: { account: Account; children: React.ReactNode }) {
  const [device, setDevice] = useState<Progress | null>(null);
  const [checked, setChecked] = useState(() => wasAsked(account.uid));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (checked) return;
    let alive = true;
    void loadProgress().then((p) => {
      if (!alive) return;
      if (Object.keys(p.completed).length > 0) setDevice(p);
      else setChecked(true);
    });
    return () => { alive = false; };
  }, [checked]);

  const answer = async (mine: boolean) => {
    if (!device) return;
    setBusy(true);
    if (mine) {
      await saveProgress(claimProgress(await loadProgress(account.uid), device), account.uid);
      await clearDeviceProgress();
    } else {
      try {
        window.localStorage.setItem(askedKey(account.uid), '1');
      } catch {
        /* ignore: asked again next time */
      }
    }
    setChecked(true);
  };

  if (checked) return <>{children}</>;
  if (!device) return <div className="boot" role="status">Đang tải…</div>;
  return (
    <main className="welcome">
      <div className="modal-card">
        <h2>Tiến độ này của ai?</h2>
        <p>
          Thiết bị này đã có {Object.keys(device.completed).length} bài học xong. Có phải của tài khoản <strong>{account.name}</strong> không?
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-go" disabled={busy} onClick={() => void answer(true)}>Đúng, chuyển vào tài khoản</button>
          <button type="button" className="btn btn-light" disabled={busy} onClick={() => void answer(false)}>Không phải</button>
        </div>
      </div>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
