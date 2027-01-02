import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLD1 } from '../content/world1';
import { WORLDS } from '../content/worlds';
import { rememberAccount, type Account, type Backend } from '../lib/account';
import { setAudioBackend } from '../lib/audio';
import { emptyProgress, parseProgress, saveProgress, STORAGE_KEY, type Progress } from '../lib/progress';
import { NO_ACCESS, parsePeople, userCode, type Access } from '../lib/people';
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
  days: Record<string, string[]> = {};
  rights: Record<string, Access> = {};
  async recordDays(uid: string, days: string[]) {
    if (this.offline) throw new Error('offline');
    this.days[uid] = [...(this.days[uid] ?? []), ...days];
  }
  async access(uid: string) { return this.rights[uid] ?? NO_ACCESS; }
  async listPeople() { return parsePeople(new Map(Object.entries(this.days).map(([u, days]) => [u, { days }])), new Map(Object.entries(this.rights))); }
  async setAccess(uid: string, to: Partial<Access>) { return (this.rights[uid] = { ...(this.rights[uid] ?? NO_ACCESS), ...to }); }
}

const tick = (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const p = (o: Partial<Progress>): Progress => ({ ...emptyProgress(), welcomed: true, path: { start: 0, hidden: [], at: 1 }, ...o });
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
    await saveProgress(emptyProgress());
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
    await tick(1100);
    fireEvent.click(screen.getByRole('button', { name: 'Chắc chắn xoá hết?' }));
    await tick(3000);
    expect((b.cloud.an as Progress).completed).toEqual({});
    expect(count(0)).toBeInTheDocument();
  });

  describe('progress already on the device', () => {
    beforeEach(() => saveProgress(p({ completed: { [L1]: 1 } })));

    it('never gets in the way: each account opens its own lessons at once, and the old progress stays', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({});
      b.cloud.bi = p({ completed: { [L1]: 1, [L2]: 2 } });
      const view = await open(b);
      expect(count(0)).toBeInTheDocument();
      view.unmount();
      rememberAccount(null);
      b.current = BI;
      await open(b);
      expect(count(2)).toBeInTheDocument();
      expect(parseProgress(localStorage.getItem(STORAGE_KEY))?.completed).toEqual({ [L1]: 1 });
    });

    it('a new account starts by picking its own truck, not with somebody else\'s lessons', async () => {
      await open(new Fake(AN));
      expect(screen.getByRole('heading', { name: 'An bắt đầu từ đâu?' })).toBeInTheDocument();
    });

    it('no account hears about it: the parent area shows only what belongs to the account', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({});
      await open(b);
      await openParentArea();
      expect(screen.getByText('Đã xong 0 bài.')).toBeInTheDocument();
      expect(screen.getByRole('dialog')).not.toHaveTextContent(/Thiết bị này còn|chưa thuộc tài khoản|Chuyển .* bài/);
      expect((b.cloud.an as Progress).completed).toEqual({});
    });
  });

  describe('learning path', () => {
    const tile = (id: string) => document.querySelector(`[data-lesson="${id}"]`);
    const today = () => screen.getByRole('region', { name: /Bài hôm nay của/ });

    it('a new account picks its starting truck and gets lessons from there; it is saved in the cloud', async () => {
      const b = new Fake(AN);
      await open(b);
      fireEvent.click(screen.getByRole('button', { name: /3\. Xe container/ }));
      await tick();
      fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu chơi' }));
      await tick(3000);
      expect(tile(WORLDS[2].lessons[0].id)).toHaveClass('hit-current');
      expect(within(today()).getAllByRole('button')).toHaveLength(1);
      expect((b.cloud.an as Progress).path.start).toBe(2);
    });

    it('two accounts at the same place get different lessons of the day', async () => {
      const b = new Fake(AN);
      const completed = Object.fromEntries(WORLD1.slice(0, 4).map((l) => [l.id, 1]));
      b.cloud.an = p({ completed, misses: { [L1]: 5 } });
      b.cloud.bi = p({ completed, misses: { [L2]: 5 } });
      const labels = () => within(today()).getAllByRole('button').map((x) => x.getAttribute('aria-label'));
      const view = await open(b);
      const an = labels();
      view.unmount();
      rememberAccount(null);
      b.current = BI;
      await open(b);
      expect(an).toEqual([`${WORLD1[0].title} — ôn lại`, `${WORLD1[4].title} — bài mới`]);
      expect(labels()).toEqual([`${WORLD1[1].title} — ôn lại`, `${WORLD1[4].title} — bài mới`]);
    });

    it('an account with its path in the cloud is not asked again on a new device, even if the cloud is slow', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ path: { start: 1, hidden: [], at: 9 }, updatedAt: 9 });
      const quick = b.mergeRemote.bind(b);
      b.mergeRemote = async (u, m) => { await new Promise((r) => setTimeout(r, 2000)); return quick(u, m); };
      await open(b);
      expect(screen.getByRole('status')).toHaveTextContent('Đang tải');
      await tick(2500);
      expect(tile(WORLDS[1].lessons[0].id)).toHaveClass('hit-current');
    });

    it('a parent can hide a lesson: it is not counted, not served and has no button', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ path: { start: 0, hidden: [], at: 9 } });
      await open(b);
      await openParentArea();
      fireEvent.click(screen.getByRole('checkbox', { name: WORLD1[0].title }));
      await tick();
      expect(tile(L1)).toBeNull();
      expect(tile(L2)).toHaveClass('hit-current');
      expect(screen.getByLabelText(`Đã lau 0 trên ${COUNT - 1} mảnh bùn`)).toBeInTheDocument();
      expect(within(today()).getByRole('button')).toHaveAttribute('aria-label', `${WORLD1[1].title} — bài mới`);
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

  it('an admin sees the accounts and can block one; another parent sees only their own code', async () => {
    const b = new Fake(AN);
    b.rights.an = { admin: true, blocked: false };
    vi.setSystemTime(new Date('2027-02-10T05:00:00Z'));
    b.days.bi = ['2027-01-20'];
    b.cloud.an = p({});
    await open(b);
    await tick(3000);
    expect(b.days.an).toHaveLength(1);
    await openParentArea();
    expect(screen.getByText(userCode('an'))).toBeInTheDocument();
    expect(screen.queryByText(userCode('bi'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Quản trị' }));
    await act(async () => { await vi.dynamicImportSettled(); });
    await tick(200);
    const row = screen.getByRole('listitem', { name: userCode('bi') });
    b.rights.bi = { admin: true, blocked: false }; // changed by another admin while this list was open
    expect(within(screen.getByRole('listitem', { name: userCode('an') })).queryByRole('button')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Khoá' }));
    await tick(1500);
    fireEvent.click(within(row).getByRole('button', { name: 'Chắc chắn khoá?' }));
    await tick();
    expect(b.rights.bi).toEqual({ admin: true, blocked: true });
    expect(row).toHaveTextContent('Đã khoá');
    fireEvent.click(screen.getByRole('tab', { name: 'Báo cáo' }));
    expect(screen.getByRole('row', { name: 'Hôm nay 1' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Tất cả từ trước đến nay 2' })).toBeInTheDocument();
  });

  it('an ordinary or blocked account gets no admin page, and no day is noted while blocked', async () => {
    const b = new Fake(BI);
    b.cloud.bi = p({});
    b.rights.bi = { admin: true, blocked: true };
    await open(b);
    await tick(3000);
    expect(b.days.bi).toBeUndefined();
    await openParentArea();
    expect(screen.queryByRole('button', { name: 'Quản trị' })).toBeNull();
    expect(screen.getByText(/đã bị khoá/)).toBeInTheDocument();
  });
});
