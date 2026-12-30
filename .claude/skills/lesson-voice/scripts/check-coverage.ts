/**
 * Read-only check: does every voice set have an mp3 for every text the app can say?
 *   npx tsx .claude/skills/lesson-voice/scripts/check-coverage.ts [set-id ...]
 * Exit code 1 when a clip is missing, a manifest disagrees with its folder, or a set has no clips.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { allClips, type Wording } from '../../../../scripts/list-audio';

const ROOT = join(process.cwd(), 'public', 'audio');
const registry = JSON.parse(readFileSync(join(process.cwd(), 'scripts', 'voice-sets.json'), 'utf8')) as { sets: { id: string; wording?: Wording }[] };
const known = registry.sets.map((s) => s.id);
const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !known.includes(id));
if (unknown.length) {
  console.error(`Unknown voice set: ${unknown.join(', ')}. Known: ${known.join(', ')}`);
  process.exit(1);
}

let bad = false;
for (const id of wanted.length ? wanted : known) {
  const wording = registry.sets.find((s) => s.id === id)?.wording ?? 'south';
  const clips = allClips(wording);
  const dir = join(ROOT, id);
  if (!existsSync(join(dir, 'manifest.json'))) {
    console.log(`${id}: NO CLIPS YET`);
    bad = true;
    continue;
  }
  const files = new Set(readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)));
  const manifest = new Set((JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { clips: string[] }).clips);
  const keys = new Set(clips.map((c) => c.key));
  const missing = clips.filter((c) => !files.has(c.key));
  const unlisted = [...files].filter((k) => !manifest.has(k));
  const dangling = [...manifest].filter((k) => !files.has(k));
  const tiny = [...files].filter((k) => statSync(join(dir, `${k}.mp3`)).size < 800);
  const unused = [...files].filter((k) => !keys.has(k));
  if (missing.length || unlisted.length || dangling.length || tiny.length) bad = true;
  console.log(`${id} (${wording}): ${clips.length - missing.length}/${clips.length} made, ${missing.length} missing, ${unlisted.length} not in manifest, ${dangling.length} manifest entries without file, ${tiny.length} empty, ${unused.length} no longer used`);
  missing.slice(0, 20).forEach((c) => console.log(`  missing: ${c.text}`));
  if (missing.length > 20) console.log(`  ... and ${missing.length - 20} more`);
}
process.exit(bad ? 1 : 0);
