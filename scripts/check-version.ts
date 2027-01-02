/**
 * Every pull request raises the version of the app, so each change on the live site has its own number.
 *   npm run version:check [base, default origin/main]
 * Raise it with: npm version patch --no-git-tag-version   (minor for a new feature)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isHigher } from './lib/version';

const base = process.argv[2] ?? 'origin/main';
const version = (text: string) => (JSON.parse(text) as { version: string }).version;
const before = version(execFileSync('git', ['show', `${base}:package.json`], { encoding: 'utf8' }));
const now = version(readFileSync('package.json', 'utf8'));
const lock = version(readFileSync('package-lock.json', 'utf8'));

if (!isHigher(now, before) || lock !== now) {
  console.error(`Version: ${before} on ${base}, ${now} here (package-lock.json: ${lock}). Run: npm version patch --no-git-tag-version`);
  process.exit(1);
}
console.log(`Version ${before} -> ${now}`);
