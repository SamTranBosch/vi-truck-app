/** The voice sets of scripts/voice-sets.json, and the call to the model that speaks them (scripts/vieneu_synth.py). */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Wording } from '../list-audio';
import { loadOverrides, modelText, needsVietnameseContext, spokenText } from './pronounce';

export interface SetDef {
  id: string;
  label: string;
  note?: string;
  voice: string;
  method: 'plain' | 'pad' | 'carrier';
  tempo: number;
  shortTempo?: number;
  /** 'north' = this voice says the Northern texts (src/content/northern.ts); default 'south' */
  wording?: Wording;
}

export async function readRegistry(): Promise<{ default: string; sets: SetDef[] }> {
  return JSON.parse(await readFile(join(process.cwd(), 'scripts', 'voice-sets.json'), 'utf8'));
}

/**
 * VieNeu-TTS runs here, not behind a web API: one Python process makes all the clips (the model loads once).
 * `context: true` asks for a word cut out of a spoken sentence, whatever the text is.
 */
export function runVieneu(jobs: { out: string; text: string; context?: boolean }[], voice: string, def: Pick<SetDef, 'method' | 'tempo' | 'shortTempo'>): number {
  const file = join(tmpdir(), `vieneu-jobs-${process.pid}.json`);
  // "say" = what the model is given when scripts/pronunciation.json corrects the text; the clip keeps the original key.
  // "context" = a bare letter or English look-alike ("i", "in"): vieneu_synth.py speaks it inside a Vietnamese carrier phrase
  const overrides = loadOverrides(join(process.cwd(), 'scripts', 'pronunciation.json'));
  const job = (j: { text: string; context?: boolean }) => {
    const own = spokenText(j.text, overrides);
    return { say: own === j.text ? modelText(j.text) : own, context: j.context || needsVietnameseContext(own) };
  };
  writeFileSync(file, JSON.stringify(jobs.map((j) => ({ ...j, ...job(j) }))));
  const extra = ['--method', def.method, '--tempo', String(def.tempo), ...(def.shortTempo ? ['--short-tempo', String(def.shortTempo)] : [])];
  const r = spawnSync(process.env.PYTHON ?? 'python3', [join(process.cwd(), 'scripts', 'vieneu_synth.py'), '--jobs', file, '--voice', voice, ...extra], { stdio: 'inherit' });
  return r.status ?? 1;
}
