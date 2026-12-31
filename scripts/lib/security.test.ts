import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkFile } from './security';

const rules = (path: string, text: string) => checkFile(path, text).map((f) => f.rule);

describe('security checks', () => {
  it('app code: unknown hosts, trackers and unsafe HTML', () => {
    expect(rules('src/a.ts', "fetch('https://evil.example/x')")).toEqual(['outside-host']);
    expect(rules('src/a.ts', 'navigator.sendBeacon(u, d)')).toEqual(['outside-host']);
    expect(rules('src/a.ts', "import { getAnalytics } from 'firebase/analytics';")).toEqual(['tracker']);
    expect(rules('package.json', '"@sentry/react": "^9.0.0"')).toEqual(['tracker']);
    expect(rules('src/a.tsx', '<p dangerouslySetInnerHTML={{ __html: x }} />')).toEqual(['unsafe-code']);
    expect(rules('src/a.tsx', '<svg xmlns="http://www.w3.org/2000/svg" />')).toEqual([]);
    expect(rules('src/a.test.ts', "fetch('https://site.test')")).toEqual([]);
  });

  it('settings files: only the public Firebase identifiers may be committed', () => {
    expect(rules('.env.production', '# note\nVITE_FIREBASE_API_KEY=abc')).toEqual([]);
    expect(rules('.env.production', 'FPT_API_KEY=abc')).toEqual(['env-file']);
    expect(rules('.env.local', 'A=1')).toEqual(['env-file']);
  });

  it('Firestore: every allow must be limited to the owner of the record', () => {
    expect(rules('firestore.rules', 'allow read, write: if request.auth != null && request.auth.uid == uid;')).toEqual([]);
    expect(rules('firestore.rules', 'allow read: if request.auth != null;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read: if true || request.auth.uid == uid;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read:\n  if true;')).toEqual(['open-database']);
  });

  it('database: the real rules pass, and loosening any part of them is reported', () => {
    const real = readFileSync('firestore.rules', 'utf8');
    expect(rules('firestore.rules', real)).toEqual([]);
    const own = 'request.auth != null && request.auth.uid == uid;';
    const loosened: [string, string][] = [
      [`allow read, write: if ${own}`, 'allow read, write: if isAdmin();'], // progress is private from admins too
      [`allow read, write: if ${own}`, `allow read, write: if ${own}\n      allow get: if request.auth != null;`],
      ['allow create, update: if isAdmin() && isRecordedChange();', 'allow create, update: if isAdmin();'],
      ['allow create, update: if isAdmin() && isRecordedChange();', `allow create, update: if ${own}`],
      [`allow get: if ${own}\n    }`, `allow read, write: if ${own}\n    }`], // making yourself an admin
      ['allow get: if isAdmin();', 'allow get: if request.auth != null;'],
      ['allow create: if isAdmin() && isTrueEntry();', 'allow create, delete: if isAdmin() && isTrueEntry();'],
      ['      return request.auth != null\n        && exists(', '      return true || exists('],
      ['function isAdmin()', 'function isAdmin () { return true; }\n    function isAdmin()'],
      [`allow read, write: if ${own}`, `allow read, write: if ${own}\n      match /settings/sale { }\n      allow get: if request.auth != null;`],
      [`allow read, write: if ${own}`, `allow read, write: if ${own}\n      match /codes/{code} { }\n      allow get: if isAdmin();`],
      ['match /settings/sale {', 'match /settings/{any=**} {'],
      ['match /settings/sale {', 'match /{any=**} {'],
    ];
    for (const [from, to] of loosened) {
      expect(real).toContain(from);
      expect(rules('firestore.rules', real.replace(from, () => to)), to).toContain('open-database');
    }
  });

  it('personal data: e-mail addresses and phone numbers, without repeating them in the message', () => {
    const [f] = checkFile('docs/a.md', 'line\nwrite to some.one@company.vn');
    expect(f).toMatchObject({ rule: 'personal-data', line: 2 });
    expect(f.message).not.toContain('some.one');
    expect(rules('docs/a.md', 'call 0901234567')).toEqual(['personal-data']);
    expect(rules('docs/a.md', 'noreply@anthropic.com, a@example.com, x@users.noreply.github.com')).toEqual([]);
  });

  it('workflows: typed-in text in a shell command, dangerous triggers, missing limits, movable actions', () => {
    const wf = (body: string) => `on: pull_request\npermissions:\n  contents: read\n${body}`;
    const path = '.github/workflows/a.yml';
    expect(rules(path, wf('      - run: echo "${{ inputs.voice }}"'))).toEqual(['script-injection']);
    expect(rules(path, wf('      - run: |\n          echo ok\n          echo ${{ github.event.pull_request.title }}'))).toEqual(['script-injection']);
    expect(rules(path, wf('      - run: |\n          echo ok\n        env:\n          V: ${{ inputs.voice }}'))).toEqual([]);
    expect(rules(path, 'on: pull_request_target\npermissions:\n  contents: read')).toEqual(['risky-trigger']);
    expect(rules(path, 'on: push')).toEqual(['no-permissions']);
    expect(rules(path, wf('      - uses: someone/tool@v1'))).toEqual(['unpinned-action']);
    expect(rules(path, wf(`      - uses: someone/tool@${'a'.repeat(40)} # v1\n      - uses: actions/checkout@v4`))).toEqual([]);
  });
});
