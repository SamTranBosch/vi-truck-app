/**
 * "What does a machine hear?" for the parent area: a teacher clip or a short recording, turned into text on the phone.
 * The sound is never saved or sent anywhere; the model files come from our own site.
 */
import { SAMPLE_RATE } from './core';
import type { WorkerAnswer, WorkerRequest } from './worker';

const MAX_RECORDING_MS = 5000;

export interface SpeechListener {
  /** downloads the model (once) and gets it ready */
  load(onProgress: (share: number) => void): Promise<void>;
  /** the words heard in an mp3 or a recording; '' = nothing recognised */
  listen(sound: ArrayBuffer): Promise<string>;
  close(): void;
}

/** Any sound the browser can play -> mono, 16 kHz, as the model wants it. */
async function toPcm(sound: ArrayBuffer): Promise<Float32Array> {
  // decoding makes the sound fit the context's rate
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const buf = await ctx.decodeAudioData(sound);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) buf.getChannelData(c).forEach((v, i) => { out[i] += v / buf.numberOfChannels; });
  return out;
}

export function createListener(base = import.meta.env.BASE_URL): SpeechListener {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { ok: (text: string) => void; fail: (e: Error) => void }>();
  let nextId = 1;
  let progress: (share: number) => void = () => {};
  const failAll = (e: Error) => { waiting.forEach((w) => w.fail(e)); waiting.clear(); };
  worker.onerror = () => failAll(new Error('worker'));
  worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
    if ('loaded' in data) return progress(data.total ? Math.min(1, data.loaded / data.total) : 0);
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error !== undefined) w?.fail(new Error(data.error));
    else w?.ok(data.text ?? '');
  };
  const ask = (pcm?: Float32Array) => new Promise<string>((ok, fail) => {
    const m: WorkerRequest = { id: nextId++, base: new URL(base, document.baseURI).href, pcm };
    waiting.set(m.id, { ok, fail });
    worker.postMessage(m, pcm ? [pcm.buffer] : []);
  });
  return {
    async load(onProgress) {
      progress = onProgress;
      await ask();
    },
    listen: async (sound) => ask(await toPcm(sound)),
    close() {
      worker.terminate();
      failAll(new Error('closed'));
    },
  };
}

const IDLE_MS = 90_000;
let shared: SpeechListener | null = null;
let idle = 0;
/** For the lessons: one listener for all of them, closed when nobody has spoken for a while (the model takes a lot of memory). */
export async function hearChild(sound: Blob, onProgress: (share: number) => void): Promise<string> {
  window.clearTimeout(idle);
  const l = (shared ??= createListener());
  try {
    await l.load(onProgress);
    return await l.listen(await sound.arrayBuffer());
  } catch (e) {
    l.close();
    if (shared === l) shared = null;
    throw e;
  } finally {
    window.clearTimeout(idle);
    idle = window.setTimeout(() => { shared?.close(); shared = null; }, IDLE_MS);
  }
}

export interface Recording {
  /** resolves when stopped, or by itself after 5 seconds; the microphone is off by then */
  done: Promise<Blob>;
  stop(): void;
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const off = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const rec = new MediaRecorder(stream);
    const parts: Blob[] = [];
    let timer = 0;
    const done = new Promise<Blob>((resolve, reject) => {
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => { window.clearTimeout(timer); off(); resolve(new Blob(parts, { type: rec.mimeType })); };
      rec.onerror = () => { window.clearTimeout(timer); off(); reject(new Error('recording')); };
    });
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    rec.start();
    timer = window.setTimeout(stop, MAX_RECORDING_MS);
    return { done, stop };
  } catch (e) {
    off();
    throw e;
  }
}
