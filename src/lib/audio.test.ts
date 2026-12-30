import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserAudio, DEVICE_VOICE, audioKey, chooseVoice, inWording, isNorthernWording, onWordingChange, setAudioBackend, speak } from './audio';

/** A tiny fake of the files under public/audio/. */
function fakeSite(files: Record<string, unknown>) {
  const seen: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      seen.push(url);
      const hit = files[url];
      return hit === undefined ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => hit };
    }),
  );
  return seen;
}

const VOICES = { default: 'a', sets: [{ id: 'a', label: 'Giọng A' }, { id: 'b', label: 'Giọng B', note: 'thử' }] };

/** A fake speechSynthesis with the given voices; returns what was spoken. */
function fakeSpeech(voices: { lang: string }[]) {
  const spoken: string[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    lang = '';
    voice: unknown = null;
    rate = 1;
    pitch = 1;
    constructor(public text: string) {}
  });
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => voices,
    speak: (u: { text: string; onend: (() => void) | null }) => {
      spoken.push(u.text);
      u.onend?.();
    },
    cancel: () => {},
    addEventListener: () => {},
  });
  return spoken;
}

describe('device voice fallback (a line with no clip)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stays silent when the device has no Vietnamese voice, so no English voice reads Vietnamese', async () => {
    const spoken = fakeSpeech([{ lang: 'en-US' }]);
    const b = new BrowserAudio('/');
    await b.play('Con lau xong một mảnh bùn rồi nè!');
    expect(spoken).toEqual([]);
  });

  it('uses the device voice when it has a Vietnamese voice', async () => {
    const spoken = fakeSpeech([{ lang: 'en-US' }, { lang: 'vi-VN' }]);
    const b = new BrowserAudio('/');
    await b.play('Giỏi quá!');
    expect(spoken).toEqual(['Giỏi quá!']);
  });

  it('speaks with the device voice when the parent chose it on purpose, even without a Vietnamese voice', async () => {
    const spoken = fakeSpeech([{ lang: 'en-US' }]);
    const b = new BrowserAudio('/');
    b.setChoice(DEVICE_VOICE);
    await b.play('Giỏi quá!');
    expect(spoken).toEqual(['Giỏi quá!']);
  });

  it('the "listen" button of the device voice always speaks', async () => {
    const spoken = fakeSpeech([{ lang: 'en-US' }]);
    const b = new BrowserAudio('/');
    await b.preview(DEVICE_VOICE, 'cá');
    expect(spoken).toEqual(['cá']);
  });
});

describe('voice sets', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads the default set when nothing was chosen', async () => {
    fakeSite({ '/audio/voices.json': VOICES, '/audio/a/manifest.json': { clips: [audioKey('cá')] } });
    const b = new BrowserAudio('/');
    expect(await b.loadManifest()).toBe(1);
    expect(b.activeVoice()).toBe('a');
    expect(b.voiceSets().map((s) => s.id)).toEqual(['a', 'b']);
    expect(b.hasClip('cá')).toBe(true);
  });

  it('loads the chosen set, and falls back to the default when the choice no longer exists', async () => {
    fakeSite({
      '/audio/voices.json': VOICES,
      '/audio/a/manifest.json': { clips: [audioKey('cá')] },
      '/audio/b/manifest.json': { clips: [audioKey('cá'), audioKey('cà')] },
    });
    const b = new BrowserAudio('/');
    b.setChoice('b');
    expect(await b.loadManifest()).toBe(2);
    expect(b.activeVoice()).toBe('b');
    b.setChoice('gone');
    expect(await b.loadManifest()).toBe(1);
    expect(b.activeVoice()).toBe('a');
  });

  it('the device voice loads no clips at all', async () => {
    const seen = fakeSite({ '/audio/voices.json': VOICES, '/audio/a/manifest.json': { clips: ['63_e1'] } });
    const b = new BrowserAudio('/');
    b.setChoice(DEVICE_VOICE);
    expect(await b.loadManifest()).toBe(0);
    expect(b.activeVoice()).toBe(DEVICE_VOICE);
    expect(seen.some((u) => u.endsWith('/manifest.json'))).toBe(false);
  });

  it('works when no voices exist yet (everything is spoken by the device)', async () => {
    fakeSite({});
    const b = new BrowserAudio('/');
    expect(await b.loadManifest()).toBe(0);
    expect(b.voiceSets()).toEqual([]);
    expect(b.activeVoice()).toBe(DEVICE_VOICE);
  });

  it('setChoice reports whether the choice changed', () => {
    const b = new BrowserAudio('/');
    expect(b.setChoice('b')).toBe(true);
    expect(b.setChoice('b')).toBe(false);
  });

  it('prefetch downloads each clip of the active set once', async () => {
    const seen = fakeSite({
      '/audio/voices.json': VOICES,
      '/audio/a/manifest.json': { clips: ['63_e1', '63_e0', '63_1ea3'] },
    });
    const b = new BrowserAudio('/');
    await b.loadManifest();
    seen.length = 0;
    const progress: number[] = [];
    expect(await b.prefetch((d) => progress.push(d))).toBe(3);
    expect(seen.sort()).toEqual(['/audio/a/63_1ea3.mp3', '/audio/a/63_e0.mp3', '/audio/a/63_e1.mp3']);
    expect(progress).toHaveLength(3);
  });
});

describe('audioKey for long lines', () => {
  const long = 'Ông lão đi vô rừng, nghe tiếng kêu khẽ bên bờ nước. Ông thấy một chú sếu nhỏ bị thương.';

  it('keeps "<key>.mp3" within the 255-character file name limit', () => {
    expect(`${audioKey(long)}.mp3`.length).toBeLessThanOrEqual(255);
  });

  it('still gives different long lines different keys', () => {
    expect(audioKey(`${long} a`)).not.toBe(audioKey(`${long} b`));
  });

  it('leaves short keys as they were', () => {
    expect(audioKey('cá')).toBe('63_e1');
  });
});

describe('Northern wording follows the voice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is on only for a set marked north, and tells the app when it changes', async () => {
    fakeSite({
      '/audio/voices.json': { default: 'nam', sets: [{ id: 'nam', label: 'Nam' }, { id: 'bac', label: 'Bắc', wording: 'north' }] },
      '/audio/nam/manifest.json': { clips: ['61'] },
      '/audio/bac/manifest.json': { clips: ['61'] },
    });
    const b = new BrowserAudio('/');
    const play = vi.spyOn(b, 'play').mockResolvedValue();
    setAudioBackend(b);
    const changed = vi.fn();
    const stop = onWordingChange(changed);

    await chooseVoice(null);
    expect(isNorthernWording()).toBe(false);
    expect(inWording('Con đọc to nghen!')).toBe('Con đọc to nghen!');

    await chooseVoice('bac');
    expect(isNorthernWording()).toBe(true);
    expect(inWording('Con đọc to nghen!')).toBe('Con đọc to nhé!');
    await speak('Con đọc to nghen!');
    expect(play).toHaveBeenLastCalledWith('Con đọc to nhé!');

    await chooseVoice(DEVICE_VOICE);
    expect(isNorthernWording()).toBe(false);
    expect(changed).toHaveBeenCalledTimes(3);
    stop();
  });
});
