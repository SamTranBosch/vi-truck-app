import type { Lesson } from '../content/types';
import type { Progress } from '../lib/progress';
import { Pic } from './Pic';

/** The child's own short list of the day: reviews first, then the new lesson. */
export function TodayList({ name, progress, lessons, onOpen }: { name: string; progress: Progress; lessons: Lesson[]; onOpen: (id: string) => void }) {
  const items = (progress.today?.ids ?? []).flatMap((id) => lessons.find((l) => l.id === id) ?? []);
  if (!items.length) return null;
  return (
    <section className="today" aria-label={`Bài hôm nay của ${name}`}>
      <h2>Bài hôm nay của {name}</h2>
      <div className="today-list">
        {items.map((l) => {
          const done = progress.today!.done.includes(l.id);
          const review = l.id in progress.completed;
          const kind = done ? 'đã xong' : review ? 'ôn lại' : 'bài mới';
          return (
            <button key={l.id} type="button" className={`today-item${done ? ' done' : ''}`} aria-label={`${l.title} — ${kind}`} onClick={() => onOpen(l.id)}>
              {done ? <span aria-hidden="true">✓</span> : <Pic emoji={review ? '🔁' : '⭐'} className="pic-ui" />}
              <span>{l.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
