import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLD1 } from '../content/world1';
import { rememberAccount, type Account, type Backend } from '../lib/account';
import { setAudioBackend } from '../lib/audio';
import { clearDeviceProgress, emptyProgress, parseProgress, saveProgress, STORAGE_KEY, type Progress } from '../lib/progress';
import { AccountGate } from './AccountGate';

const AN: Account = { uid: 'an', name: 'An' };
const BI: Account = { uid: 'bi', name: 'Bi' };
const L1 = WORLD1[0].id;
const L2 = WORLD1[1].id;
const COUNT = WORLD1.length;

class Fake implements Backend {
  cb: ((a: Account | null) => void) | null = null;
  cloud: Record<string, unknown> = {};
  next: Account = AN;
  error: unknown = null;
  offline = false;
  constructor(public current: Account | null = null) {}
  watch(cb: (a: Account | null) => void) {
    this.cb = cb;
    if (!this.offline) cb(this.current);
    return () => { this.cb = null; };
  }
  async signIn() {
    if (this.error) throw this.error;
    this.current = this.next;
    this.cb?.(this.current);
  }
  async signOut() {
    this.current = null;
    this.cb?.(null);
  }
  async mergeRemote(uid: string, merge: (r: unknown) => Progress) {
    if (this.offline) throw new Error('offline');
    const m = merge(this.cloud[uid]);
    this.cloud[uid] = m;
    return m;
  }
}

const tick = (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const p = (o: Partial<Progress>): Progress => ({ ...emptyProgress(), welcomed: true, ...o });
const count = (n: number) => screen.getByLabelText(`Đã lau ${n} trên ${COUNT} mảnh bùn`);
const signInButton = () => screen.queryByRole('button', { name: 'Đăng nhập bằng Google' });
async function open(b: Backend | null) {
  const loader = b ? async () => b : null;
  const view = render(<AccountGate loadBackend={loader} />);
  await tick();
  return view;
}
async function openParentArea() {
  fireEvent.pointerDown(screen.getByRole('button', { name: /Dành cho phụ huynh/ }));
  await tick(1600);
}

describe('AccountGate', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    // storage also has an in-memory fallback, which outlives localStorage.clear()
    await clearDeviceProgress();
    await saveProgress(emptyProgress(), 'an');
    await saveProgress(emptyProgress(), 'bi');
    localStorage.clear();
    setAudioBackend({ play: async () => {}, stop: () => {} });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('without Firebase settings the app opens as before, with no account section', async () => {
    await saveProgress(p({ completed: { [L1]: 1 } }));
    await open(null);
    expect(count(1)).toBeInTheDocument();
    await openParentArea();
    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull();
  });

  it('asks to sign in first, then opens the account with its cloud progress', async () => {
    const b = new Fake();
    b.cloud.an = p({ completed: { [L1]: 1, [L2]: 2 } });
    await open(b);
    expect(document.querySelector('.map')).toBeNull();
    fireEvent.click(signInButton()!);
    await tick();
    expect(count(2)).toBeInTheDocument();
  });

  it('signing out returns to sign-in, and the next account sees only its own progress', async () => {
    const b = new Fake(AN);
    b.cloud.an = p({ completed: { [L1]: 1 } });
    b.cloud.bi = p({});
    await open(b);
    expect(count(1)).toBeInTheDocument();
    await openParentArea();
    expect(screen.getByText('An')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await tick();
    b.next = BI;
    fireEvent.click(signInButton()!);
    await tick();
    expect(count(0)).toBeInTheDocument();
    expect(Object.keys((b.cloud.an as Progress).completed)).toEqual([L1]);
  });

  it('opens straight to the map without a network when signed in before', async () => {
    rememberAccount(AN);
    await saveProgress(p({ completed: { [L1]: 1 } }), 'an');
    const b = new Fake();
    b.offline = true;
    await open(b);
    expect(count(1)).toBeInTheDocument();
  });

  it('says so when signing out is not possible yet, and stays signed in', async () => {
    rememberAccount(AN);
    await saveProgress(p({}), 'an');
    render(<AccountGate loadBackend={() => Promise.reject(new Error('offline'))} />);
    await tick();
    await openParentArea();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await tick();
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa đăng xuất được');
    expect(count(0)).toBeInTheDocument();
  });

  it('a reset by the parent also clears the cloud copy', async () => {
    const b = new Fake(AN);
    b.cloud.an = p({ completed: { [L1]: 1 } });
    await open(b);
    await openParentArea();
    fireEvent.click(screen.getByRole('button', { name: 'Chơi lại từ đầu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chắc chắn xoá hết?' }));
    await tick(3000);
    expect((b.cloud.an as Progress).completed).toEqual({});
    expect(count(0)).toBeInTheDocument();
  });

  describe('progress already on the device', () => {
    beforeEach(() => saveProgress(p({ completed: { [L1]: 1 } })));

    it('moves into the account when it is theirs, even if the account was reset before', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ resetAt: 500, updatedAt: 500 });
      await open(b);
      fireEvent.click(screen.getByRole('button', { name: /Đúng/ }));
      await tick();
      expect(count(1)).toBeInTheDocument();
      expect(Object.keys((b.cloud.an as Progress).completed)).toEqual([L1]);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('stays on the device when it is not theirs, and the same account is not asked again', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({}); // has seen the welcome screen
      const view = await open(b);
      fireEvent.click(screen.getByRole('button', { name: /Không/ }));
      await tick();
      expect(count(0)).toBeInTheDocument();
      expect(parseProgress(localStorage.getItem(STORAGE_KEY))?.completed).toEqual({ [L1]: 1 });
      view.unmount();
      const again = await open(b);
      expect(count(0)).toBeInTheDocument();
      again.unmount();
      rememberAccount(null);
      await open(new Fake(BI));
      expect(screen.getByRole('button', { name: /Đúng/ })).toBeInTheDocument();
    });
  });

  it('says nothing when the parent closes the Google window, and explains other failures', async () => {
    const b = new Fake();
    b.error = { code: 'auth/popup-closed-by-user' };
    await open(b);
    fireEvent.click(signInButton()!);
    await tick();
    expect(screen.queryByRole('alert')).toBeNull();
    b.error = { code: 'auth/network-request-failed' };
    fireEvent.click(signInButton()!);
    await tick();
    expect(screen.getByRole('alert')).toHaveTextContent(/mạng/);
  });
});
