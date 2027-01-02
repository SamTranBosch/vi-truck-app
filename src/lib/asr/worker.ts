/** Runs the speech model away from the screen's thread. One message in, one answer out, in order. */
import { createRecognizer, hear, type Recognizer } from './core';
import { ASR_DIR } from './files';

export type WorkerRequest = { id: number; base: string; pcm?: Float32Array };
export type WorkerAnswer = { id: number; text?: string; error?: string } | { loaded: number; total: number };

const scope = self as unknown as { postMessage(m: WorkerAnswer): void; onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null };
let recognizer: Promise<Recognizer> | null = null;

async function load(base: string): Promise<Recognizer> {
  const answers = await Promise.all(['tinyasr.wasm', 'vi.tzf.bin', 'vad.bin'].map((f) => fetch(`${base}${ASR_DIR}/${f}`)));
  // a site built without the files may answer with its start page instead of "not found"
  if (answers.some((r) => !r.ok || r.headers.get('content-type')?.includes('text/html'))) throw new Error('missing');
  const total = answers.reduce((n, r) => n + Number(r.headers.get('content-length') ?? 0), 0);
  let loaded = 0;
  const count = () => new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, c) {
      loaded += chunk.length;
      scope.postMessage({ loaded, total });
      c.enqueue(chunk);
    },
  });
  const read = async (r: Response, zipped: boolean) => {
    const s = r.body!.pipeThrough(count());
    return new Uint8Array(await new Response(zipped ? s.pipeThrough(new DecompressionStream('gzip')) : s).arrayBuffer());
  };
  const [wasm, model, vad] = await Promise.all([read(answers[0], false), read(answers[1], true), read(answers[2], true)]);
  return createRecognizer(wasm, model, vad);
}

scope.onmessage = async ({ data }) => {
  try {
    recognizer ??= load(data.base);
    const r = await recognizer;
    scope.postMessage({ id: data.id, text: data.pcm ? hear(r, data.pcm) : '' });
  } catch (e) {
    recognizer = null; // the next try downloads again
    scope.postMessage({ id: data.id, error: (e as Error).message });
  }
};
