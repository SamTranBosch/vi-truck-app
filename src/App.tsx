import { Pic } from './components/Pic';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PHRASES } from './content/phrases';
import { ALL_LESSONS, NORTHERN_LESSONS, NORTHERN_WORLDS, WORLDS, worldOpen } from './content/worlds';
import { Celebration } from './components/Celebration';
import { LessonPlayer } from './components/LessonPlayer';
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
import { applyTheme } from './lib/theme';
import { useAccess } from './lib/useAccess';

import { createSync, type Sync, type SyncStatus } from './lib/sync';

import { currentWorld, dayKey, finishLesson, needsStart, setPath, visibleIds, withToday, worldDone } from './lib/path';

/** trucks in the demo; the full version has all of them */
const DEMO_TRUCKS = 1;
const HOLD_MS = 1500;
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

  const access = useAccess(uid, backend, playing !== null || celebrate !== null);
  const { full, settled } = access;
  const trucks = full ? WORLDS.length : DEMO_TRUCKS;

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
  const wasFull = useRef<boolean | null>(null);
  const [day, setDay] = useState(() => dayKey());
  useEffect(() => {
    const onShow = () => setDay(dayKey());
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  useEffect(() => {
    if (!uid || !firstSync || !settled || !progress?.welcomed || (full && needsStart(progress))) return;
    const allowed = WORLDS.slice(0, trucks);
    const opened = full && wasFull.current === false; // just got the full version: start with a list from all trucks
    wasFull.current = full;
    change((p) => {
      const locked = p.today?.ids.some((id) => !allowed.some((w) => w.lessons.some((l) => l.id === id)));
      return withToday(opened || locked ? { ...p, today: null } : p, allowed);
    });
  }, [uid, firstSync, settled, full, trucks, progress, day, change]);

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

  const startHold = () => {
    setHolding(true);
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      setHolding(false);
      setParentOpen(true);
    }, HOLD_MS);
  };
  const endHold = () => {
    setHolding(false);
    if (holdTimer.current) {
      // let go too early: say how to open it (quietly, the child is not told)
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
      setHint('Dành cho phụ huynh: giữ nút ⚙️ khoảng 2 giây để mở.');
      window.setTimeout(() => setHint(''), 3500);
    }
  };

  if (!progress) return <div className="boot" role="status">Đang tải…</div>;

  // a new device: the account may have its settings and path in the cloud already
  if (!firstSync && (!progress.welcomed || needsStart(progress))) return <div className="boot" role="status">Đang tải…</div>;
  if (!settled) return <div className="boot" role="status">Đang tải…</div>;
  if (account && full && needsStart(progress)) {
    return <StartPicker name={account.name} worlds={worlds} onPick={(i) => update(setPath(progress, { start: i }))} />;
  }

  // the world on screen: the one picked, else the first that is not finished
  const allowed = worlds.slice(0, trucks);
  const worldIdx = Math.min(worldPick ?? currentWorld(allowed, progress), allowed.length - 1);
  const world = allowed[worldIdx];
  const WORLD = world.lessons;
  const ids = WORLD.map((l) => l.id);
  const nextWorld = allowed.at(worldIdx + 1);

  const lesson = playing ? WORLD.find((l) => l.id === playing) : undefined;
  const shown = visibleIds(world, progress);
  const done = doneCount(shown, progress);
  const allDone = done === shown.length;
  // trucks before the starting point are there for review: every tile is open
  const tilesOpen = openAll || worldIdx < (progress.path.start ?? 0);
  const allowedLessons = full ? lessons : allowed.flatMap((w) => w.lessons);
  const todayNext = account && !openAll ? progress.today?.ids.find((id) => allowedLessons.some((l) => l.id === id) && !progress.today!.done.includes(id)) : undefined;
  const nextOpen = !!nextWorld && worldOpen(allowed, worldIdx + 1, progress.completed, openAll, progress.path);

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
        <LessonPlayer
          key={`${lesson.id}:${northern}`}
          lesson={lesson}
          index={WORLD.indexOf(lesson)}
          startStep={resumeStep(progress, lesson.id)}
          onStep={(step) => change((p) => (p.completed[lesson.id] ? p : setResume(p, lesson.id, step)))}
          onFinish={() => finish(lesson.id)}
          onExit={() => setPlaying(null)}
        />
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
              aria-label="Dành cho phụ huynh: giữ 2 giây để mở"
              onPointerDown={startHold}
              onPointerUp={endHold}
              onPointerLeave={endHold}
              onPointerCancel={endHold}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Pic emoji="⚙️" className="pic-ui" />
            </button>
          </header>
          {worlds.length > 1 && (
            <nav className="worlds" aria-label="Chọn xe">
              {worlds.map((w, i) => {
                const open = i < trucks && worldOpen(worlds, i, progress.completed, openAll, progress.path);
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
          {account && <TodayList name={account.name} progress={progress} lessons={allowedLessons} onOpen={openToday} />}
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
            {hint || (!access.known ? 'Dành cho phụ huynh: kết nối mạng để mở lại các xe khác.' : allDone ? inWording(PHRASES.worldDone) : 'Chạm vào ngôi sao để lau bùn!')}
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
              <span className="play-tri" aria-hidden="true">▶</span>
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
              <Pic emoji={nextWorld.icon} className="pic-ui" /> <span className="play-tri" aria-hidden="true">▶</span>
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
            hasPrev={idx > 0 && !access.waiting}
            hasNext={idx < list.length - 1 && !access.waiting}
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
          worlds={allowed}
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
          onSignOut={signOut}
          access={access}
          store={backend}
          onReset={() => {
            update({ ...emptyProgress(), resetAt: Date.now(), path: progress.path, welcomed: true, soundOn: progress.soundOn, musicOn: progress.musicOn, voice: progress.voice, theme: progress.theme });
            setJustWiped(null);
            setWorldPick(null);
          }}
          onClose={() => setParentOpen(false)}
        />
      )}
    </div>
  );
}
