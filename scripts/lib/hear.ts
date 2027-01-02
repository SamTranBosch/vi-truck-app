/** The speech recogniser of the app, for files on this computer. Needs ffmpeg and `npm run asr:fetch`. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createRecognizer, hear, type Recognizer } from '../../src/lib/asr/core';
import { ASR_DIR } from '../../src/lib/asr/files';

export async function loadRecognizer(): Promise<Recognizer> {
  const model = (f: string) => {
    const path = join(process.cwd(), 'public', ASR_DIR, f);
    if (!existsSync(path)) throw new Error('No speech model yet: run npm run asr:fetch');
    return readFileSync(path);
  };
  return createRecognizer(model('tinyasr.wasm'), gunzipSync(model('vi.tzf.bin')), gunzipSync(model('vad.bin')));
}

export function hearFile(r: Recognizer, file: string): string {
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 'f32le', '-ar', '16000', '-ac', '1', '-'], { maxBuffer: 1 << 26 });
  return hear(r, new Float32Array(new Uint8Array(raw).buffer));
}
