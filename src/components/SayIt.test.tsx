import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PHRASES } from '../content/phrases';
import { setAudioBackend } from '../lib/audio';
import { PracticeContext, SayIt } from './SayIt';

const fake = vi.hoisted(() => ({ startRecording: vi.fn(), hearChild: vi.fn(), stop: vi.fn() }));
vi.mock('../lib/asr/listen', () => ({ startRecording: fake.startRecording, hearChild: fake.hearChild }));

const play = vi.fn(async (_t: string) => {});
const spoken = () => play.mock.calls.map(([t]) => t);
const view = (text: string, on = true) => <PracticeContext.Provider value={on}><SayIt text={text} /></PracticeContext.Provider>;
const say = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Con đọc vào micro' }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

describe('speaking practice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAudioBackend({ play, stop: () => {} });
    fake.startRecording.mockResolvedValue({ done: Promise.resolve(new Blob(['x'])), stop: fake.stop });
  });

  it('is there only when a parent turned it on', () => {
    render(view('cá', false));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('praises the child when the word was heard, also when most of a line was', async () => {
    fake.hearChild.mockResolvedValue('bé hà bờ hồ');
    render(view('Bé Hà ở bờ hồ'));
    await say();
    expect(PHRASES.praise).toContain(spoken()[0]);
  });

  it('otherwise the teacher says it again and the child may go on trying', async () => {
    fake.hearChild.mockResolvedValue('');
    render(view('cá'));
    await say();
    expect(spoken()).toEqual([PHRASES.tryAgain[0], 'cá']);
    expect(screen.getByRole('button', { name: 'Con đọc vào micro' })).toBeEnabled();
  });

  it('says so when the microphone is refused', async () => {
    fake.startRecording.mockRejectedValue(new Error('no'));
    render(view('cá'));
    await say();
    expect(screen.getByRole('status')).toHaveTextContent(/Chưa dùng được micro/);
  });

  it('switches the microphone off and stays quiet when the child goes on to another word', async () => {
    fake.startRecording.mockResolvedValue({ done: new Promise(() => {}), stop: fake.stop });
    const v = render(view('cá'));
    await say();
    v.rerender(view('cà'));
    expect(fake.stop).toHaveBeenCalled();
    expect(fake.hearChild).not.toHaveBeenCalled();
    expect(spoken()).toEqual([]);
  });
});
