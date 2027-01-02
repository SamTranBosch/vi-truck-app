/**
 * Makes wrong-sounding clips again: two takes of each word per round, and the first one the speech recogniser hears correctly is kept.
 * When no take is heard correctly the old clip stays and the word is listed: a person has to listen to it.
 *   npm run audio:retake -- --set nam-thuc-doan-dem --only "dê,vờ"      [--rounds 5]
 *   REPORT="$(cat issue.txt)" npm run audio:retake -- --report --summary out.md    (used by .github/workflows/sound-fix.yml)
 * --replace: words with no take heard correctly get a new clip as well. For clips known to be bad (something extra in them): every
 * take has the right length (scripts/vieneu_synth.py checks it), which the old clip may not have.
 * Needs what "npm run audio:gen" needs for VieNeu, and npm run asr:fetch. Raise CLIP_VERSION after it, or phones keep the old
 * clips (the workflow does that by itself).
 */
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sameRhyme, soundsLike } from '../src/lib/asr/same';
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
      const north = def.wording === 'north';
      const made = [1, 0].map((n) => file(c.key, n)).filter((f) => existsSync(f));
      const good = made.find((f) => { const h = hearFile(r, f); return soundsLike(h, c.text, north) || sameRhyme(h, c.text, north); });
      if (good) better.push(c.text);
      const use = good ?? (args.includes('--replace') ? made[0] : undefined);
      if (use) copyFileSync(use, join(process.cwd(), 'public', 'audio', def.id, `${c.key}.mp3`));
      return !good;
    });
  }
  const same = left.map((c) => c.text);
  rmSync(tmp, { recursive: true });

  const lines = [`Voice: ${def.id}`, `Made again and heard correctly (${better.length}): ${better.join(', ') || '-'}`, `No take was heard correctly, listen to these (${same.length}): ${same.join(', ') || '-'}`];
  console.log(lines.join('\n'));
  if (opt('summary')) writeFileSync(opt('summary'), `${lines.join('\n\n')}\n`);
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
