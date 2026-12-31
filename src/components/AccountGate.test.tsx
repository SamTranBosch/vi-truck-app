import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLD1 } from '../content/world1';
import { WORLDS } from '../content/worlds';
import { rememberAccount, type Account, type Backend } from '../lib/account';
import { PHRASES } from '../content/phrases';
import { NO_ACCESS, rememberAccess, type Access } from '../lib/access';
import { setAudioBackend } from '../lib/audio';
import { clearDeviceProgress, emptyProgress, parseProgress, saveProgress, STORAGE_KEY, type Progress } from '../lib/progress';
import { FakeStore } from '../test/fakeStore';
import { AccountGate } from './AccountGate';

const AN: Account = { uid: 'an', name: 'An' };
const BI: Account = { uid: 'bi', name: 'Bi' };
const L1 = WORLD1[0].id;
const L2 = WORLD1[1].id;
const COUNT = WORLD1.length;

class Fake extends FakeStore implements Backend {
  cb: ((a: Account | null) => void) | null = null;
  cloud: Record<string, unknown> = {};
  next: Account = AN;
  error: unknown = null;
  offline = false;
  noAccessAnswer = false;
  /** accounts have the full version unless a test says otherwise */
  otherwise: Partial<Access> = { grant: 'free' };
  constructor(public current: Account | null = null) { super(); }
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
  async readAccess(uid: string): Promise<Access> {
    if (this.offline || this.noAccessAnswer) throw new Error('offline');
    return super.readAccess(uid);
  }
  async mergeRemote(uid: string, merge: (r: unknown) => Progress) {
    if (this.offline) throw new Error('offline');
    const m = merge(this.cloud[uid]);
    this.cloud[uid] = m;
    return m;
  }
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
    rememberAccess('an', { ...NO_ACCESS, grant: 'free' });
    const b = new Fake();
    b.offline = true;
    await open(b);
    expect(count(1)).toBeInTheDocument();
  });

  it('says so when signing out is not possible yet, and stays signed in', async () => {
    rememberAccount(AN);
    await saveProgress(p({}), 'an');
    rememberAccess('an', { ...NO_ACCESS, grant: 'free' });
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

  describe('demo and full version', () => {
    const tile = (id: string) => document.querySelector(`[data-lesson="${id}"]`);
    const truck = (i: number) => screen.getByRole('button', { name: new RegExp(`^${WORLDS[i].name}`) });
    const first = (i: number) => WORLDS[i].lessons[0].id;
    const back = async () => { fireEvent(document, new Event('visibilitychange')); await tick(); };
    const doneUpTo = (n: number) => Object.fromEntries(WORLDS.slice(0, n).flatMap((w) => w.lessons).map((l) => [l.id, 1]));
    const demo = () => {
      const b = new Fake(AN);
      b.access.an = { grant: 'none' };
      return b;
    };
    const DAY = 86_400_000;

    it('a new demo account is not asked for a truck and starts with truck 1', async () => {
      const b = demo();
      await open(b);
      expect(screen.queryByText(/bắt đầu từ đâu/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu chơi' }));
      await tick();
      expect(tile(L1)).toHaveClass('hit-current');
      expect(within(screen.getByRole('region', { name: /Bài hôm nay của/ })).getAllByRole('button')).toHaveLength(1);
    });

    it('other trucks are locked, also when truck 1 is finished; the child hears "not yet" and sees no price', async () => {
      const spoken: string[] = [];
      setAudioBackend({ play: async (t) => { spoken.push(t); }, stop: () => {} });
      const b = demo();
      b.cloud.an = p({ completed: doneUpTo(1) });
      await open(b);
      expect(screen.queryByRole('button', { name: 'Sang xe tiếp theo' })).toBeNull();
      expect(truck(1)).toHaveAccessibleName(/chưa mở/);
      fireEvent.click(truck(1));
      await tick();
      expect(spoken).toContain(PHRASES.notYet);
      expect(tile(L1)).not.toBeNull();
      expect(document.body.textContent).not.toMatch(/₫|thanh toán|mua/i);
    });

    it('progress from further on is kept, but the demo opens on truck 1 with lessons from it', async () => {
      const b = demo();
      const far = p({ completed: doneUpTo(2), misses: { [first(1)]: 9 }, path: { start: 2, hidden: [], at: 9 }, today: { day: '2020-01-01', at: 1, ids: [first(2)], done: [], demo: false } });
      b.cloud.an = far;
      await open(b);
      await tick(3000);
      expect(count(16)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /bài mới/ })).toBeNull();
      expect((b.cloud.an as Progress).completed).toEqual(far.completed);
      expect((b.cloud.an as Progress).path.start).toBe(2);
    });

    it('the list of the day drops lessons that are not in the demo', async () => {
      const b = demo();
      const now = new Date();
      const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      b.cloud.an = p({ today: { day, at: Date.now(), ids: [first(2)], done: [], demo: false } });
      await open(b);
      expect(screen.getByRole('button', { name: `${WORLD1[0].title} — bài mới` })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Học bài tiếp theo' }));
      await tick();
      expect(document.querySelector('.map')).toBeNull();
    });

    it('the parent area cannot open other trucks', async () => {
      const b = demo();
      b.cloud.an = p({});
      await open(b);
      await openParentArea();
      expect(screen.queryByRole('region', { name: /chọn xe/ })).toBeNull();
      expect(screen.getByRole('combobox').querySelectorAll('option')).toHaveLength(1);
    });

    it('only admins get to the admin page', async () => {
      const b = demo();
      b.cloud.an = p({});
      const view = await open(b);
      await openParentArea();
      expect(screen.getByRole('region', { name: 'Bản đầy đủ' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Quản lý quyền' })).toBeNull();
      view.unmount();
      b.access.an = { admin: true };
      await open(b);
      await openParentArea();
      fireEvent.click(screen.getByRole('button', { name: 'Quản lý quyền' }));
      expect(screen.getByRole('dialog', { name: 'Quản lý quyền' })).toBeInTheDocument();
    });

    it('a grant arrives when the app is shown again, and the list of the day is made anew', async () => {
      const b = demo();
      b.cloud.an = p({ completed: doneUpTo(1) });
      await open(b);
      expect(tile(first(1))).toBeNull();
      b.access.an = { grant: 'paid' };
      await back();
      expect(tile(first(1))).toHaveClass('hit-current');
      expect(screen.getByRole('button', { name: `${WORLDS[1].lessons[0].title} — bài mới` })).toBeInTheDocument();
    });

    it('a grant given while the app was closed also gives a new list of the day', async () => {
      const b = demo();
      b.cloud.an = p({ path: { start: 2, hidden: [], at: 9 } });
      const view = await open(b);
      await tick(3000);
      expect((b.cloud.an as Progress).today?.ids).toEqual([L1]);
      view.unmount();
      b.access.an = { grant: 'paid' };
      await open(b);
      await tick(3000);
      expect((b.cloud.an as Progress).today?.ids).toEqual([first(2)]);
    });

    it('a list from a device whose clock is ahead is replaced once, not again and again', async () => {
      const b = demo();
      b.cloud.an = p({});
      const view = await open(b);
      await tick(3000);
      const day = (b.cloud.an as Progress).today!.day;
      view.unmount();
      await saveProgress(emptyProgress(), 'an');
      b.cloud.an = p({ today: { day, at: Date.now() + 3_600_000, ids: [first(2)], done: [], demo: false } });
      let uploads = 0;
      const merge = b.mergeRemote.bind(b);
      b.mergeRemote = async (u, m) => { uploads++; return merge(u, m); };
      await open(b);
      for (let i = 0; i < 60; i++) await tick(1000); // in steps, so that the screen updates in between
      expect(uploads).toBeLessThanOrEqual(3);
      expect((b.cloud.an as Progress).today?.ids).toEqual([L1]);
    });

    it('a block during a lesson waits until the child is back on the map', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ completed: doneUpTo(1) });
      await open(b);
      fireEvent.click(screen.getByRole('button', { name: 'Học bài tiếp theo' }));
      await tick();
      b.access.an = { grant: 'paid', blocked: true };
      await back();
      expect(document.querySelector('.map')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /bản đồ|Thoát|Về/i }));
      await tick();
      expect(tile(L1)).not.toBeNull();
      expect(truck(1)).toHaveAccessibleName(/chưa mở/);
    });

    it('a failed check keeps the last answer', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ completed: doneUpTo(1) });
      await open(b);
      b.noAccessAnswer = true;
      await back();
      expect(tile(first(1))).toHaveClass('hit-current');
    });

    it('without a network the full version works for 30 days, then the app asks to go online', async () => {
      rememberAccount(AN);
      await saveProgress(p({ completed: doneUpTo(1) }), 'an');
      const b = new Fake(AN);
      b.offline = true;
      rememberAccess('an', { ...NO_ACCESS, grant: 'paid' }, Date.now() - 29 * DAY);
      const view = await open(b);
      expect(tile(first(1))).toHaveClass('hit-current');
      view.unmount();
      rememberAccess('an', { ...NO_ACCESS, grant: 'paid' }, Date.now() - 31 * DAY);
      await open(b);
      await tick(6000);
      expect(tile(first(1))).toBeNull();
      expect(screen.getByText(/kết nối mạng để mở lại/)).toBeInTheDocument();
      b.offline = false;
      fireEvent(window, new Event('online'));
      await tick();
      expect(tile(first(1))).toHaveClass('hit-current');
    });

    it('a full account on a new device never sees the demo first', async () => {
      const b = new Fake(AN);
      b.cloud.an = p({ completed: doneUpTo(1) });
      const quick = b.readAccess.bind(b);
      b.readAccess = async (u) => { await new Promise((r) => setTimeout(r, 2000)); return quick(u); };
      await open(b);
      expect(screen.getByRole('status')).toHaveTextContent('Đang tải');
      await tick(2500);
      expect(tile(first(1))).toHaveClass('hit-current');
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
