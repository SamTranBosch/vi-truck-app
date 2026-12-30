/**
 * Lists every sentence/word the app can speak, with the clip file name it expects.
 *   npm run audio:list            -> table to stdout
 *   npm run audio:list -- --json  -> JSON ({ text, key }[]) to stdout
 *   add --north for the Northern wording
 */
import { collectSpeech } from '../src/content/speech';
import { toNorthern } from '../src/content/northern';
import { ALL_LESSONS, NORTHERN_LESSONS } from '../src/content/worlds';
import { audioKey } from '../src/lib/audio';

export type Wording = 'south' | 'north';

export function allClips(wording: Wording = 'south'): { text: string; key: string }[] {
  const texts = wording === 'north' ? collectSpeech(NORTHERN_LESSONS, toNorthern) : collectSpeech(ALL_LESSONS);
  return texts.map((text) => ({ text, key: audioKey(text) }));
}

if (process.argv[1]?.endsWith('list-audio.ts')) {
  const clips = allClips(process.argv.includes('--north') ? 'north' : 'south');
  if (process.argv.includes('--json')) console.log(JSON.stringify(clips, null, 2));
  else {
    for (const c of clips) console.log(`${c.key.padEnd(24)} ${c.text}`);
    console.error(`\n${clips.length} clips`);
  }
}
