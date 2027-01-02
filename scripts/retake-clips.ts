/**
 * Makes wrong-sounding clips again: two takes of each word per round, and the first one the speech recogniser hears correctly is kept.
 * When no take is heard correctly the old clip stays and the word is listed: a person has to listen to it.
 *   npm run audio:retake -- --set nam-thuc-doan-dem --only "dê,vờ"      [--rounds 5]
 *   REPORT="$(cat issue.txt)" npm run audio:retake -- --report --summary out.md    (used by .github/workflows/sound-fix.yml)
 * Needs what "npm run audio:gen" needs for VieNeu, and npm run asr:fetch. Raise CLIP_VERSION after it, or phones keep the old
 * clips (--report does that by itself).
 */
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { soundsLike } from '../src/lib/asr/same';
import { parseReport } from '../src/lib/report';
import { hearFile, loadRecognizer } from './lib/hear';
import { readRegistry, runVieneu } from './lib/vieneu';
import { allClips } from './list-audio';

const args = process.argv.slice(2);
const opt = (n: string, d = '') => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};

async function main() {
  const reg = await readRegistry();
  const fromReport = args.includes('--report');
  const texts = [...new Set([...allClips('south'), ...allClips('north')].map((c) => c.text))];
  const wanted = fromReport
    ? parseReport(process.env.REPORT ?? '', reg.sets.map((s) => s.id), texts)
    : { voice: opt('set'), words: opt('only').split(',').map((t) => t.trim().normalize('NFC')).filter(Boolean) };
  const def = reg.sets.find((s) => s.id === wanted?.voice);
  if (!wanted || !def) throw new Error('No known voice and words: --set <voice set> --only "dê,vờ"');
  const clips = allClips(def.wording).filter((c) => wanted.words.includes(c.text));
  if (!clips.length) throw new Error('This voice has none of these words.');

  const tmp = mkdtempSync(join(tmpdir(), 'takes-'));
  const file = (key: string, n: number) => join(tmp, `${key.slice(-200)}.${n}.mp3`);
  const r = await loadRecognizer();
  const better: string[] = [];
  let left = clips;
  for (let round = 0; round < Number(opt('rounds', '5')) && left.length; round++) {
    // alone and cut out of a sentence: one of them often works where the other does not
    runVieneu(left.flatMap((c) => [0, 1].map((n) => ({ text: c.text, out: file(c.key, n), context: n === 1 }))), def.voice, def);
    left = left.filter((c) => {
      const good = [0, 1].map((n) => file(c.key, n)).find((f) => existsSync(f) && soundsLike(hearFile(r, f), c.text, def.wording === 'north'));
      if (!good) return true;
      copyFileSync(good, join(process.cwd(), 'public', 'audio', def.id, `${c.key}.mp3`));
      better.push(c.text);
      return false;
    });
  }
  const same = left.map((c) => c.text);
  rmSync(tmp, { recursive: true });

  const lines = [`Voice: ${def.id}`, `Made again and heard correctly (${better.length}): ${better.join(', ') || '-'}`, `No take was heard correctly, the old clip stays (${same.length}): ${same.join(', ') || '-'}`];
  console.log(lines.join('\n'));
  if (opt('summary')) writeFileSync(opt('summary'), `${lines.join('\n\n')}\n`);
  if (fromReport && better.length) {
    const path = join(process.cwd(), 'src', 'lib', 'clip-version.ts');
    writeFileSync(path, readFileSync(path, 'utf8').replace(/(CLIP_VERSION = )(\d+)/, (_m, a: string, n: string) => a + (Number(n) + 1)));
  }
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
