import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capital } from '../components/activities/Capital';
import { Combine } from '../components/activities/Combine';
import { FindLetter } from '../components/activities/FindLetter';
import { Hunt } from '../components/activities/Hunt';
import { Meet } from '../components/activities/Meet';
import { Pick } from '../components/activities/Pick';
import { Read } from '../components/activities/Read';
import { Spell } from '../components/activities/Spell';
import { Story } from '../components/activities/Story';
import { Trace } from '../components/activities/Trace';
import { setAudioBackend, type AudioBackend } from '../lib/audio';
import type { Activity } from './types';
import { collectSpeech } from './speech';
import { toNorthern } from './northern';
import { ALL_LESSONS, NORTHERN_LESSONS } from './worlds';

/**
 * The teacher voice is a set of pre-made clips, one per exact text (see audioKey). If an activity says a text that
 * collectSpeech does not list, `npm run audio:gen` never makes a clip for it and the child hears the phone's voice
 * (or nothing). This test plays every activity of every lesson, taps every button, and checks that each text the app
 * really speaks is one of the texts the clips are made for.
 */

function ActivityView({ activity }: { activity: Activity }) {
  const onDone = () => {};
  switch (activity.type) {
    case 'meet': return <Meet activity={activity} onDone={onDone} />;
    case 'spell': return <Spell activity={activity} onDone={onDone} />;
    case 'hunt': return <Hunt activity={activity} onDone={onDone} />;
    case 'findLetter': return <FindLetter activity={activity} onDone={onDone} />;
    case 'trace': return <Trace activity={activity} onDone={onDone} />;
    case 'pick': return <Pick activity={activity} onDone={onDone} />;
    case 'read': return <Read activity={activity} onDone={onDone} />;
    case 'story': return <Story activity={activity} onDone={onDone} />;
    case 'combine': return <Combine activity={activity} onDone={onDone} />;
    case 'capital': return <Capital activity={activity} onDone={onDone} />;
  }
}

const spoken: string[] = [];
const recorder: AudioBackend = {
  play: async (t: string) => {
    spoken.push(t);
  },
  stop: () => {},
};

const VERSIONS = [
  { name: 'Southern', lessons: ALL_LESSONS, wording: (t: string) => t },
  { name: 'Northern', lessons: NORTHERN_LESSONS, wording: toNorthern },
];

describe.each(VERSIONS)('every spoken text has a clip to be made: $name', ({ lessons, wording }) => {
  const known = new Set(collectSpeech(lessons, wording));
  beforeEach(() => {
    vi.useFakeTimers();
    spoken.length = 0;
    setAudioBackend(recorder);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  for (const lesson of lessons) {
    it(`${lesson.id}`, async () => {
      for (const activity of lesson.activities) {
        const { container, unmount } = render(<ActivityView activity={activity} />);
        await act(async () => { await vi.advanceTimersByTimeAsync(50); });
        // tap everything twice: a wrong tap and a right tap both speak
        for (let pass = 0; pass < 2; pass++) {
          for (const b of Array.from(container.querySelectorAll('button'))) {
            fireEvent.click(b);
            await act(async () => { await vi.advanceTimersByTimeAsync(20); });
          }
        }
        unmount();
      }
      const missing = [...new Set(spoken.map((t) => wording(t.normalize('NFC').trim())))].filter((t) => t && !known.has(t));
      expect(missing).toEqual([]);
    });
  }
});

describe.each(VERSIONS)('nothing is spoken in a form the voice model reads as English: $name', ({ lessons, wording }) => {
  const texts = collectSpeech(lessons, wording);
  it('has no digits (they get a Vietnamese name: "6" -> "sáu")', () => {
    expect(texts.filter((t) => /\d/.test(t))).toEqual([]);
  });
  it('has no letter that Vietnamese does not have (f, j, w, z) said bare', () => {
    expect(texts.filter((t) => /^[fjwz]$/i.test(t))).toEqual([]);
  });
});
