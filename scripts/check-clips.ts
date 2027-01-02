/**
 * Listens to teacher clips with the speech recogniser of the parent area and lists those heard as something else.
 *   npm run asr:fetch                                     (once)
 *   npm run audio:check -- --set nam-thuc-doan-dem --only "ca,cà,cá"
 *   npm run audio:check -- --set all --lesson bai-1       (letters and words of one lesson, every voice)
 * Needs ffmpeg. The recogniser is often wrong about single letters and vần: the list says where a person should listen.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { activitySpeech } from '../src/content/speech';
import { ALL_LESSONS } from '../src/content/worlds';
import { createRecognizer, hear, sameWords } from '../src/lib/asr/core';
import { ASR_DIR } from '../src/lib/asr/files';
import { audioKey } from '../src/lib/audio';
import { modelText } from './lib/pronounce';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const opt = (n: string, d = '') => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const ROOT = join(process.cwd(), 'public', 'audio');

async function main() {
  const lesson = ALL_LESSONS.find((l) => l.id === opt('lesson'));
  const texts = opt('only')
    ? opt('only').split(',').map((t) => t.trim().normalize('NFC'))
    : [...new Set((lesson?.activities ?? []).flatMap(activitySpeech).map((t) => t.normalize('NFC').trim()))].filter((t) => t.split(' ').length <= 2);
  if (!texts.length) throw new Error('Say which clips: --only "ca,cà" or --lesson bai-1');
  const sets = opt('set', 'all') === 'all' ? readdirSync(ROOT).filter((d) => existsSync(join(ROOT, d, 'manifest.json'))) : opt('set').split(',');

  const model = (f: string) => {
    const path = join(process.cwd(), 'public', ASR_DIR, f);
    if (!existsSync(path)) throw new Error('No speech model yet: run npm run asr:fetch');
    return readFileSync(path);
  };
  const r = await createRecognizer(model('tinyasr.wasm'), gunzipSync(model('vi.tzf.bin')), gunzipSync(model('vad.bin')));
  for (const set of sets) {
    const other: string[] = [];
    let same = 0;
    for (const text of texts) {
      const file = join(ROOT, set, `${audioKey(text)}.mp3`);
      if (!existsSync(file)) continue;
      const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 'f32le', '-ar', '16000', '-ac', '1', '-'], { maxBuffer: 1 << 26 });
      const heard = hear(r, new Float32Array(new Uint8Array(raw).buffer));
      // "ât" is read "ất"
      if (sameWords(heard, text) || sameWords(heard, modelText(text))) same++;
      else other.push(`${text} -> ${heard || '(nothing)'}`);
    }
    console.log(`${set}: ${same} heard as written, ${other.length} to listen to${other.length ? `: ${other.join(' | ')}` : ''}`);
  }
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
