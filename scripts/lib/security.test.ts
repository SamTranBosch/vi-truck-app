import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkFile } from './security';

const rules = (path: string, text: string) => checkFile(path, text).map((f) => f.rule);

describe('security checks', () => {
  it('app code: unknown hosts, trackers and unsafe HTML', () => {
    expect(rules('src/a.ts', "fetch('https://evil.example/x')")).toEqual(['outside-host']);
    expect(rules('src/lib/report.ts', "const u = 'https://github.com/SamTranBosch/vi-truck-app/issues/new'")).toEqual([]);
    expect(rules('src/a.ts', "const u = 'https://github.com/a/b/issues/new'")).toEqual(['outside-host']);
    expect(rules('src/lib/report.ts', "const u = 'https://github.com/a/b'")).toEqual(['outside-host']);
    const user = 'src/components/ReportLink.tsx';
    expect(rules(user, 'const report = reportLink(voice, words);\n<a className="btn" href={report.url} rel="x">')).toEqual([]);
    for (const bad of ['const report = await fetch(reportLink(v, w).url)', 'const report = reportLink(v, w).url;', 'const { url } = report;', "send(report['url'])", 'void fetch(report.url)'])
      expect(rules(user, bad), bad).toEqual(['outside-host']);
    expect(rules('src/a.ts', 'const report = reportLink(voice, words);')).toEqual(['outside-host']);
    expect(rules('src/a.ts', "import { reportLink as x } from './lib/report';")).toEqual(['outside-host']);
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
    const real = readFileSync('firestore.rules', 'utf8');
    expect(rules('firestore.rules', real)).toEqual([]);
    expect(rules('firestore.rules', real.replace("allow read: if isAdmin();", 'allow read: if request.auth != null;'))).toEqual(['open-database']);
    expect(rules('firestore.rules', real.replace("data.get('admin', false) == true", "data.get('admin', true) == true"))).toEqual(['open-database']);
    expect(rules('firestore.rules', real.replace('allow read, write: if request.auth != null && request.auth.uid == uid && notBlocked();', 'allow read: if isAdmin();'))).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read: if request.auth != null;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read: if true || request.auth.uid == uid;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read;')).toEqual(['open-database']);
    expect(rules('firestore.rules', 'allow read:\n  if true;')).toEqual(['open-database']);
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
