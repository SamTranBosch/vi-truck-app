import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLD1 } from '../content/world1';
import { setAudioBackend } from '../lib/audio';
import { SpeechCheck } from './SpeechCheck';

const fake = vi.hoisted(() => ({
  listener: { load: vi.fn(async () => {}), listen: vi.fn(async () => 'ca'), close: vi.fn() },
  recording: { done: Promise.resolve(new Blob(['x'])), stop: vi.fn() },
  startRecording: vi.fn(),
}));
vi.mock('../lib/asr/listen', () => ({ createListener: () => fake.listener, startRecording: fake.startRecording }));
vi.mock('../lib/audio', async (original) => ({ ...(await original<typeof import('../lib/audio')>()), clipUrl: () => '/clip.mp3' }));

const play = vi.fn(async () => {});
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (name: RegExp) => { fireEvent.click(screen.getByRole('button', { name })); await settle(); };
const BAI1 = WORLD1[1];

describe('SpeechCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fake.listener.load.mockResolvedValue(undefined);
    fake.listener.listen.mockResolvedValue('ca');
    fake.startRecording.mockResolvedValue(fake.recording);
    setAudioBackend({ play, stop: () => {} });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('mp3')));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  const open = () => render(<SpeechCheck lessons={WORLD1} startLesson={BAI1.id} />);

  it('plays the chosen word of a lesson and says what the machine hears in the clip', async () => {
    open();
    fireEvent.change(screen.getByLabelText('Chữ cần kiểm tra'), { target: { value: 'ca' } });
    await click(/Nghe cô đọc/);
    expect(play).toHaveBeenCalledWith('ca');
    await click(/Máy nghe thử giọng cô/);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Giọng cô: máy nghe được “ca” ✓'));
  });

  it('shows what was heard when it is another word, without calling it wrong', async () => {
    fake.listener.listen.mockResolvedValue('cà phê');
    open();
    fireEvent.change(screen.getByLabelText('Chữ cần kiểm tra'), { target: { value: 'ca' } });
    await click(/Máy nghe thử giọng cô/);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('máy nghe được “cà phê”'));
    expect(screen.getByRole('status')).not.toHaveTextContent('✓');
  });

  it('records, can be stopped, and turns the recording into text', async () => {
    let finish!: (b: Blob) => void;
    fake.startRecording.mockResolvedValue({ done: new Promise<Blob>((r) => { finish = r; }), stop: () => finish(new Blob(['x'])) });
    open();
    fireEvent.change(screen.getByLabelText('Chữ cần kiểm tra'), { target: { value: 'ca' } });
    await click(/Ghi âm/);
    await click(/Dừng/);
    await settle();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ghi âm: máy nghe được “ca” ✓'));
    expect(screen.getByRole('button', { name: /Nghe lại/ })).toBeInTheDocument();
  });

  it('explains a refused microphone and missing files', async () => {
    fake.startRecording.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    open();
    await click(/Ghi âm/);
    expect(screen.getByRole('alert')).toHaveTextContent(/micro/);
    fake.listener.load.mockRejectedValue(new Error('missing'));
    await click(/Máy nghe thử giọng cô/);
    expect(screen.getByRole('alert')).toHaveTextContent(/Chưa tải được bộ nghe/);
  });

  it('switches the microphone off when the parent leaves while recording', async () => {
    const stop = vi.fn();
    fake.startRecording.mockResolvedValue({ done: new Promise<Blob>(() => {}), stop });
    const view = open();
    await click(/Ghi âm/);
    view.unmount();
    expect(stop).toHaveBeenCalled();
  });
});
