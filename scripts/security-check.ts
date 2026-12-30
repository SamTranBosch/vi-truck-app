/**
 * Checks every committed text file against the project's security rules (scripts/lib/security.ts).
 *   npm run security
 * Exit code 1 when something is found. In GitHub Actions each finding is shown on its line in the pull request.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { checkFile } from './lib/security';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\0')
  .filter((f) => f && !/\.(mp3|png|jpe?g|webp|ico|woff2?)$/i.test(f) && existsSync(f));
const found = files.flatMap((f) => checkFile(f, readFileSync(f, 'utf8')));

for (const f of found) {
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f.path},line=${f.line},title=Security: ${f.rule}::${f.message}`);
  else console.log(`${f.path}:${f.line}  ${f.rule}  ${f.message}`);
}
console.log(`${files.length} files checked, ${found.length} problem(s)`);
process.exit(found.length ? 1 : 0);
