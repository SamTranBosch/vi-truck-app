import { Arrow } from './components/Arrow';
import { Pic, picUrl } from './components/Pic';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PHRASES } from './content/phrases';
import { ALL_LESSONS, NORTHERN_LESSONS, NORTHERN_WORLDS, WORLDS, worldOpen } from './content/worlds';
import { Celebration } from './components/Celebration';
import { LessonPlayer } from './components/LessonPlayer';
import { PracticeContext } from './components/SayIt';
import { Settings } from './components/Settings';
import { StartPicker } from './components/StartPicker';
import { TodayList } from './components/TodayList';
import { TruckScene } from './components/TruckScene';
import { Welcome } from './components/Welcome';
import { chooseVoice, inWording, isNorthernWording, onWordingChange, setSoundEnabled, setSpeakingListener, sfx, speak, unlockAudio } from './lib/audio';
import type { Account, Backend } from './lib/account';
import { currentEnv, needsInstallHint } from './lib/install';
import { setMissListener } from './lib/misses';
import { duckMusic, setMusicEnabled, startMusic } from './lib/music';
import {
  doneCount,
  emptyProgress,
  loadProgress,
  recordMiss,
  requestPersistence,
  resumeStep,
  setResume,
  tileState,
  saveProgress,
  type Progress,
} from './lib/progress';
import { NO_ACCESS, sendDay, type Access } from './lib/people';
import { applyTheme } from './lib/theme';

import { createSync, type Sync, type SyncStatus } from './lib/sync';

import { currentWorld, dayKey, finishLesson, needsStart, setPath, visibleIds, withToday, worldDone } from './lib/path';

/** Loaded only when an admin opens it. */
const Admin = lazy(() => import('./components/Admin').then((m) => ({ default: m.Admin })));

const HOLD_MS = 1500;
/** the other way into the parent area: this many taps within this time */
const QUICK_TAPS = 3;
const QUICK_TAPS_MS = 1500;
/** a new device waits this long for the account's cloud copy before it asks anything */
const FIRST_SYNC_WAIT_MS = 5000;
/** signing out waits this long at most for the last upload; what is left stays on the device */
const SIGN_OUT_WAIT_MS = 4000;

interface Props {
  /** signed-in account; without one the progress is the device's own, as before accounts */
  account?: Account;
  /** null while the online service is loading */
  backend?: Backend | null;
  onSignOut?: () => Promise<void>;
}

export function App({ account, backend = null, onSignOut }: Props = {}) {
  const uid = account?.uid;
  const sync = useRef<Sync | null>(null);
  const [firstSync, setFirstSync] = useState(!uid);
  const missesAtOpen = useRef(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('pending');
  const [progress, setProgress] = useState<Progress | null>(null);
  const northern = useSyncExternalStore(onWordingChange, isNorthernWording);
  const worlds = northern ? NORTHERN_WORLDS : WORLDS;
  const lessons = northern ? NORTHERN_LESSONS : ALL_LESSONS;
  const [playing, setPlaying] = useState<string | null>(null);
  const [justWiped, setJustWiped] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<{ id: string; first: boolean } | null>(null);
  const [parentOpen, setParentOpen] = useState(false);
  const [hint, setHint] = useState('');
  const [worldPick, setWorldPick] = useState<number | null>(null);
  /** parent mode: all trucks and lessons can be opened (until the app is closed) */
  const [openAll, setOpenAll] = useState(false);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const taps = useRef<number[]>([]);
  const unlocked = useRef(false);
  const latest = useRef<Progress | null>(null);
  const playingRef = useRef<string | null>(null);
  playingRef.current = playing;

  useEffect(() => {
    let alive = true;
    void loadProgress(uid).then((p) => {
      if (!alive) return;
      setSoundEnabled(p.soundOn);
      setMusicEnabled(p.soundOn && p.musicOn);
      latest.current = p;
      setProgress(p);
      void chooseVoice(p.voice); // also loads the list of voices and the clips
    });
    setSpeakingListener(duckMusic);
    return () => {
      alive = false;
      setSpeakingListener(null);
      setMusicEnabled(false); // signed out: no music on the sign-in screen
    };
  }, [uid]);

  const theme = progress?.theme ?? 'day';
  useEffect(() => {
    applyTheme(theme);
    return () => applyTheme('day'); // the sign-in screen has no theme of its own
  }, [theme]);

  /** Show and save progress as it is. */
  const adopt = useCallback((p: Progress) => {
    latest.current = p;
    setSoundEnabled(p.soundOn);
    setMusicEnabled(p.soundOn && p.musicOn);
    void chooseVoice(p.voice);
    setProgress(p);
    void saveProgress(p, uid);
  }, [uid]);

  /** A change made here: newer than any other copy, so upload it. */
  const update = useCallback((p: Progress) => {
    adopt({ ...p, updatedAt: Math.max(Date.now(), p.updatedAt + 1) });
    sync.current?.schedule();
  }, [adopt]);

  const loaded = progress !== null;
  useEffect(() => {
    if (!uid || !backend || !loaded) return;
    const s = createSync({ uid, backend, getLocal: () => latest.current!, apply: adopt, onStatus: setSyncStatus });
    sync.current = s;
    void s.flush().then(() => setFirstSync(true));
    return () => {
      s.stop();
      sync.current = null;
    };
  }, [uid, backend, loaded, adopt]);

  useEffect(() => {
    const t = window.setTimeout(() => setFirstSync(true), FIRST_SYNC_WAIT_MS);
    return () => window.clearTimeout(t);
  }, []);

  const signOut = async () => {
    await Promise.race([sync.current?.flush(), new Promise((r) => window.setTimeout(r, SIGN_OUT_WAIT_MS))]);
    await onSignOut?.();
  };

  /** Change progress from the newest state, also from callbacks that were created earlier. */
  const change = useCallback(
    (fn: (p: Progress) => Progress) => {
      const cur = latest.current;
      if (!cur) return;
      const next = fn(cur);
      if (next !== cur) update(next);
    },
    [update],
  );

  // the list of the day: made after the first sync, and again when the app is opened on a new day
  const [day, setDay] = useState(() => dayKey());
  useEffect(() => {
    const onShow = () => setDay(dayKey());
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  /** what the account may do online; unknown (no network) counts as an ordinary account */
  const [access, setAccess] = useState<Access>(NO_ACCESS);
  const [adminOpen, setAdminOpen] = useState(false);
  useEffect(() => {
    if (!uid || !backend) return;
    let alive = true;
    const go = () => {
      const note = () => void sendDay(uid, day, (u, days) => backend.recordDays(u, days));
      backend.access(uid).then((a) => {
        if (alive) setAccess(a);
        if (!a.blocked) note();
      }, note); // offline: the day waits on the phone
    };
    go();
    window.addEventListener('online', go);
    return () => {
      alive = false;
      window.removeEventListener('online', go);
    };
  }, [uid, backend, day]);
  useEffect(() => {
    if (uid && firstSync && progress?.welcomed && !needsStart(progress)) change((p) => withToday(p, WORLDS));
  }, [uid, firstSync, progress, day, change]);

  // wrong answers are counted per lesson for the parent view
  useEffect(() => {
    setMissListener(() => {
      const id = playingRef.current;
      if (id) change((p) => recordMiss(p, id));
    });
    return () => setMissListener(null);
  }, [change]);

  const firstTap = () => {
    if (unlocked.current) return;
    unlocked.current = true;
    unlockAudio();
    startMusic();
  };

  const finish = (lessonId: string) => {
    if (!progress) return;
    const already = lessonId in progress.completed;
    const next = setResume(finishLesson(progress, lessonId, missesAtOpen.current), lessonId, 0);
    update(next);
    void requestPersistence();
    setPlaying(null);
    setCelebrate({ id: lessonId, first: !already });
    sfx('win');
    if (!already) {
      const all = worldDone(world, next);
      void speak(all ? PHRASES.worldDone : PHRASES.lessonDone);
    }
  };

  const openLesson = (id: string) => {
    setJustWiped(null);
    setCelebrate(null);
    missesAtOpen.current = latest.current?.misses[id] ?? 0;
    setPlaying(id);
  };

  /** a lesson of the day may belong to another truck than the one on screen */
  const openToday = (id: string) => {
    setWorldPick(WORLDS.findIndex((w) => w.lessons.some((l) => l.id === id)));
    openLesson(id);
  };

  const closeCelebration = () => {
    // the mud wipe is played on the map, after the celebration
    if (celebrate?.first) setJustWiped(celebrate.id);
    setCelebrate(null);
  };

  const showHint = (text: string) => {
    setHint(inWording(text));
    sfx('bad');
    void speak(text);
    window.setTimeout(() => setHint(''), 2200);
  };

  const openParentArea = () => {
    taps.current = [];
    setHint('');
    setParentOpen(true);
  };
  const startHold = () => {
    setHolding(true);
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      setHolding(false);
      openParentArea();
    }, HOLD_MS);
  };
  /** Some browsers (Chrome on iPhone) break off a long press with a menu of their own, so quick taps work as well. */
  const countTap = () => {
    endHold();
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < QUICK_TAPS_MS), now];
    if (taps.current.length >= QUICK_TAPS) openParentArea();
  };
  const endHold = () => {
    setHolding(false);
    if (holdTimer.current) {
      // let go too early: say how to open it (quietly, the child is not told)
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
      setHint('Dành cho phụ huynh: giữ nút ⚙️ khoảng 2 giây, hoặc chạm nhanh 3 lần.');
      window.setTimeout(() => setHint(''), 3500);
    }
  };

  if (!progress) return <div className="boot" role="status">Đang tải…</div>;

  // a new device: the account may have its settings and path in the cloud already
  if (!firstSync && (!progress.welcomed || needsStart(progress))) return <div className="boot" role="status">Đang tải…</div>;
  if (account && needsStart(progress)) {
    return <StartPicker name={account.name} worlds={worlds} onPick={(i) => update(setPath(progress, { start: i }))} />;
  }

  // the world on screen: the one picked, else the first that is not finished
  const worldIdx = Math.min(worldPick ?? currentWorld(worlds, progress), worlds.length - 1);
  const world = worlds[worldIdx];
  const WORLD = world.lessons;
  const ids = WORLD.map((l) => l.id);
  const nextWorld = worldIdx < worlds.length - 1 ? worlds[worldIdx + 1] : undefined;

  const lesson = playing ? WORLD.find((l) => l.id === playing) : undefined;
  const shown = visibleIds(world, progress);
  const done = doneCount(shown, progress);
  const allDone = done === shown.length;
  // trucks before the starting point are there for review: every tile is open
  const tilesOpen = openAll || worldIdx < (progress.path.start ?? 0);
  const todayNext = account && !openAll ? progress.today?.ids.find((id) => !progress.today!.done.includes(id)) : undefined;
  const nextOpen = !!nextWorld && worldOpen(worlds, worldIdx + 1, progress.completed, openAll, progress.path);

  if (!progress.welcomed) {
    return (
      <div className="app" onPointerDownCapture={firstTap}>
        <Welcome
          onStart={() => {
            update({ ...progress, welcomed: true });
            void speak(PHRASES.welcome);
          }}
        />
      </div>
    );
  }

  return (
    <div className="app" onPointerDownCapture={firstTap}>
      {lesson ? (
        <PracticeContext.Provider value={progress.practice}>
        <LessonPlayer
          key={`${lesson.id}:${northern}`}
          lesson={lesson}
          index={WORLD.indexOf(lesson)}
          startStep={resumeStep(progress, lesson.id)}
          onStep={(step) => change((p) => (p.completed[lesson.id] ? p : setResume(p, lesson.id, step)))}
          onFinish={() => finish(lesson.id)}
          onExit={() => setPlaying(null)}
        />
        </PracticeContext.Provider>
      ) : (
        <main className={`map${account && progress.today?.ids.length ? ' has-today' : ''}`}>
          <header className="map-bar">
            <h1 className="title">Xe Học Chữ</h1>
            <span className="count" aria-label={`Đã lau ${done} trên ${shown.length} mảnh bùn`}>
              <Pic emoji="🧽" className="pic-ui" /> {done}/{shown.length}
            </span>
            <button
              type="button"
              className={`btn btn-round btn-light gear${holding ? ' holding' : ''}`}
              aria-label="Dành cho phụ huynh: giữ 2 giây hoặc chạm nhanh 3 lần để mở"
              onPointerDown={startHold}
              onPointerUp={countTap}
              onPointerLeave={endHold}
              onPointerCancel={endHold}
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* a background, not an <img>: a long press on an image opens the browser's picture menu */}
              <span className="gear-icon" aria-hidden="true" style={{ backgroundImage: `url("${picUrl('⚙️')}")` }} />
            </button>
          </header>
          {worlds.length > 1 && (
            <nav className="worlds" aria-label="Chọn xe">
              {worlds.map((w, i) => {
                const open = worldOpen(worlds, i, progress.completed, openAll, progress.path);
                const clean = worldDone(w, progress);
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`world-chip${i === worldIdx ? ' on' : ''}${open ? '' : ' locked'}`}
                    aria-label={`${w.name}${open ? (clean ? ' — đã sạch' : '') : ' — chưa mở'}`}
                    aria-current={i === worldIdx ? 'true' : undefined}
                    onClick={() => {
                      if (!open) return showHint(PHRASES.notYet);
                      setJustWiped(null);
                      setWorldPick(i);
                    }}
                  >
                    <Pic emoji={open ? w.icon : '🔒'} className="pic-ui" />
                  </button>
                );
              })}
            </nav>
          )}
          {account && <TodayList name={account.name} progress={progress} lessons={lessons} onOpen={openToday} />}
          <TruckScene
            lessons={WORLD}
            truck={world.truck}
            name={world.name}
            progress={progress}
            openAll={tilesOpen}
            justWiped={justWiped}
            onOpen={openLesson}
            onLocked={() => showHint(PHRASES.notYet)}
          />
          <p className="banner" role="status" aria-live="polite">
            {hint || (allDone ? inWording(PHRASES.worldDone) : 'Chạm vào ngôi sao để lau bùn!')}
          </p>
          {(!allDone || todayNext) && (
            <button
              type="button"
              className="btn btn-go glow play-next"
              aria-label="Học bài tiếp theo"
              onClick={() => {
                if (todayNext) return openToday(todayNext);
                const next = WORLD.find((_, i) => tileState(ids, progress, i, tilesOpen) === 'current');
                if (next) openLesson(next.id);
              }}
            >
              <Arrow />
            </button>
          )}
          {allDone && !todayNext && nextWorld && nextOpen && (
            <button
              type="button"
              className="btn btn-go glow play-next"
              aria-label="Sang xe tiếp theo"
              onClick={() => {
                setJustWiped(null);
                setWorldPick(worldIdx + 1);
                void speak(PHRASES.nextTruck);
              }}
            >
              <Pic emoji={nextWorld.icon} className="pic-ui" /> <Arrow />
            </button>
          )}
        </main>
      )}
      {celebrate && (() => {
        const list = WORLD.filter((l) => shown.includes(l.id) || l.id === celebrate.id);
        const idx = list.findIndex((l) => l.id === celebrate.id);
        if (idx < 0) return null;
        return (
          <Celebration
            title={list[idx].title}
            label={list[idx].label}
            hasPrev={idx > 0}
            hasNext={idx < list.length - 1}
            onPrev={() => openLesson(list[idx - 1].id)}
            onNext={() => openLesson(list[idx + 1].id)}
            onMap={closeCelebration}
          />
        );
      })()}
      {parentOpen && (
        <Settings
          progress={progress}
          lessons={lessons}
          installHint={needsInstallHint(currentEnv())}
          worlds={worlds}
          openAll={openAll}
          onOpenAll={setOpenAll}
          onJump={(i) => {
            setOpenAll(true);
            setJustWiped(null);
            setWorldPick(i);
            setParentOpen(false);
          }}
          onChange={update}
          account={account}
          synced={syncStatus === 'synced'}
          blocked={access.blocked}
          onAdmin={access.admin && !access.blocked ? () => { setParentOpen(false); setAdminOpen(true); } : undefined}
          onSignOut={signOut}
          onReset={() => {
            update({ ...emptyProgress(), resetAt: Date.now(), path: progress.path, welcomed: true, soundOn: progress.soundOn, musicOn: progress.musicOn, voice: progress.voice, theme: progress.theme });
            setJustWiped(null);
            setWorldPick(null);
          }}
          onClose={() => setParentOpen(false)}
        />
      )}
      {adminOpen && account && backend && (
        <Suspense fallback={null}>
          <Admin backend={backend} account={account} lessons={lessons} voice={progress.voice} onClose={() => setAdminOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
