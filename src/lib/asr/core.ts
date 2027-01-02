/**
 * Speech to text on the device with tinyasr (Apache-2.0, github.com/dkaraush/tinyasr), compiled to WebAssembly.
 * No browser APIs here: the app's worker and scripts/check-clips.ts use the same code.
 */
export const SAMPLE_RATE = 16000;
/** a clip of one short word is easier to find with silence around it */
const PAD_SECONDS = 0.5;

interface Exports {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asr: number, asrLen: number, vad: number, vadLen: number, err: number, errLen: number): number;
  tinyasr_file_new(m: number, lang: number, beam: number, err: number, errLen: number): number;
  tinyasr_file_push(f: number, pcm: number, n: number): void;
  tinyasr_file_finish(f: number): void;
  tinyasr_file_next(f: number): number;
  tinyasr_file_free(f: number): void;
}

export interface Recognizer {
  /** mono, 16 kHz, -1..1; '' when no speech was found */
  transcribe(pcm: Float32Array): string;
}

const REPEATS = 3;
const REPEAT_GAP_SECONDS = 0.2;
/** longer than this is a sentence, which the model hears well as it is */
const SHORT_SECONDS = 1.6;

/** Cuts the quiet at both ends (and keeps 0.05 s of it). */
export function trimQuiet(pcm: Float32Array): Float32Array {
  const top = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * 0.05;
  if (!top) return new Float32Array(0);
  let a = 0;
  let b = pcm.length - 1;
  while (Math.abs(pcm[a]) < top) a++;
  while (Math.abs(pcm[b]) < top) b--;
  const keep = SAMPLE_RATE * 0.05;
  return pcm.slice(Math.max(0, a - keep), b + keep);
}

/** "Ca ca cá" heard for a word played three times -> "ca": the version heard most often, or null when it makes no sense. */
export function mostHeard(text: string, times = REPEATS): string | null {
  const words = plainWords(text);
  if (!words.length || words.length % times) return null;
  const size = words.length / times;
  const counts = new Map<string, number>();
  for (let i = 0; i < words.length; i += size) {
    const w = words.slice(i, i + size).join(' ');
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const [best, n] = [...counts].sort((x, y) => y[1] - x[1])[0];
  return n * 2 > times ? best : null;
}

const plainWords = (text: string) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** Same words, whatever the capitals and punctuation. */
export const sameWords = (a: string, b: string) => plainWords(a).join(' ') === plainWords(b).join(' ');

/** What the model hears. One short word alone is often missed, so it is played to the model three times in a row. */
export function hear(r: Recognizer, pcm: Float32Array): string {
  const x = trimQuiet(pcm);
  if (x.length < SAMPLE_RATE * 0.1) return '';
  if (x.length < SAMPLE_RATE * SHORT_SECONDS) {
    const step = x.length + Math.round(REPEAT_GAP_SECONDS * SAMPLE_RATE);
    const three = new Float32Array(step * REPEATS);
    for (let i = 0; i < REPEATS; i++) three.set(x, i * step);
    const best = mostHeard(r.transcribe(three));
    if (best) return best;
  }
  return plainWords(r.transcribe(x)).join(' ');
}

const ERR_LEN = 512;

export async function createRecognizer(wasm: BufferSource, model: Uint8Array, vad: Uint8Array): Promise<Recognizer> {
  const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  const x = instance.exports as unknown as Exports;
  // memory can move when it grows, so the view is made again for every use
  const bytes = () => new Uint8Array(x.memory.buffer);
  const put = (data: Uint8Array) => {
    const p = x.tinyasr_alloc(data.length);
    bytes().set(data, p);
    return p;
  };
  const text = (p: number) => {
    const m = bytes();
    return new TextDecoder().decode(m.slice(p, m.indexOf(0, p)));
  };
  const err = x.tinyasr_alloc(ERR_LEN);
  const lang = put(new TextEncoder().encode('vi\0'));

  const mp = put(model);
  const vp = put(vad);
  const models = x.tinyasr_load(mp, model.length, vp, vad.length, err, ERR_LEN);
  x.tinyasr_dealloc(mp, model.length);
  x.tinyasr_dealloc(vp, vad.length);
  if (!models) throw new Error(`speech model: ${text(err)}`);

  return {
    transcribe(pcm) {
      const pad = Math.round(PAD_SECONDS * SAMPLE_RATE);
      const padded = new Float32Array(pcm.length + 2 * pad);
      padded.set(pcm, pad);
      const file = x.tinyasr_file_new(models, lang, 0, err, ERR_LEN);
      if (!file) throw new Error(`speech model: ${text(err)}`);
      const p = put(new Uint8Array(padded.buffer));
      x.tinyasr_file_push(file, p, padded.length);
      x.tinyasr_dealloc(p, padded.byteLength);
      x.tinyasr_file_finish(file);
      const words: string[] = [];
      for (let r = x.tinyasr_file_next(file); r; r = x.tinyasr_file_next(file)) {
        for (const w of JSON.parse(text(r)) as { text: string }[]) words.push(w.text);
      }
      x.tinyasr_file_free(file);
      return words.join(' ').replace(/\s+/g, ' ').trim();
    },
  };
}
