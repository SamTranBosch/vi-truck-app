import type { World } from '../content/types';
import { Pic } from './Pic';

/** First sign-in of an account: the parent picks the truck this child starts from. */
export function StartPicker({ name, worlds, onPick }: { name: string; worlds: World[]; onPick: (index: number) => void }) {
  return (
    <main className="welcome">
      <div className="modal-card start-picker">
        <h2>{name} bắt đầu từ đâu?</h2>
        <p className="small">Dành cho phụ huynh. Các xe trước vẫn mở để ôn. Có thể đổi sau: giữ nút ⚙️ hoặc chạm nhanh 3 lần.</p>
        {worlds.map((w, i) => (
          <button key={w.id} type="button" className="btn btn-light start-row" onClick={() => onPick(i)}>
            <Pic emoji={w.icon} className="pic-ui" />
            <span>
              {i + 1}. {w.name}
              <small>{i === 0 ? 'Từ đầu' : `Từ ${w.lessons[0].title}`}</small>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}
