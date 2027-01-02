/**
 * Security rules of this project that a general scanner does not know: this is a child's app in a public repository, with no
 * trackers, no unknown hosts, and a database where everyone sees only their own record. Run by scripts/security-check.ts.
 *
 * Messages never repeat what was found: the log of a public repository can be read by anyone.
 */
export interface Finding {
  rule: string;
  path: string;
  line: number;
  message: string;
}

const ALLOWED_HOSTS = new Set(['www.w3.org']);
/** The one outside page a parent can open (a link, never contacted by the app): a new issue in this project, built in this file. */
const REPORT_LINK = { path: 'src/lib/report.ts', url: "'https://github.com/SamTranBosch/vi-truck-app/issues/new'" };
const REPORT_USER = 'src/components/ReportLink.tsx';
const IS_ADMIN =
  "function isAdmin() { return request.auth != null && exists(accessPath()) && get(accessPath()).data.get('admin', false) == true && get(accessPath()).data.get('blocked', false) == false; }";
const PUBLIC_ENV = /^VITE_FIREBASE_(API_KEY|AUTH_DOMAIN|PROJECT_ID|APP_ID)=/;
const TRACKERS = /firebase\/(analytics|performance|messaging|remote-config)|@sentry\/|mixpanel|amplitude|posthog|hotjar|segment-analytics|@segment\/|google-analytics|googletagmanager|react-ga|facebook-pixel|fullstory|logrocket/;
const UNSAFE = /dangerouslySetInnerHTML|\.(inner|outer)HTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/;
const EMAIL = /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
const SAFE_EMAIL = /^(noreply@|git@github\.com$)|@(example\.(com|org)|users\.noreply\.github\.com)$|\.(test|example)$/i;
const PHONE = /(?<![\w.])(?:\+84|0)[35789]\d{8}(?![\w.])/;
/** Values that whoever opens a pull request, or starts a workflow, can type. */
const TYPED_IN = /\$\{\{[^}]*\b(inputs\.|github\.event\.|github\.head_ref)/;

const isAppCode = (p: string) => (p.startsWith('src/') || p === 'index.html') && !/\.test\.tsx?$/.test(p) && !p.startsWith('src/test/');

export function checkFile(path: string, text: string): Finding[] {
  const out: Finding[] = [];
  const add = (rule: string, line: number, message: string) => out.push({ rule, path, line, message });
  const lines = text.split(/\r?\n/);
  const each = (fn: (line: string, n: number) => void) => lines.forEach((l, i) => fn(l, i + 1));
  const name = path.split('/').pop()!;

  if (isAppCode(path)) {
    each((l, n) => {
      const own = path === REPORT_LINK.path ? l.replace(REPORT_LINK.url, '') : l;
      const hosts = [...own.matchAll(/\b(?:https?|wss?):\/\/([^/\s'"`)<]*)/g)].map((m) => m[1]);
      if (hosts.some((h) => !ALLOWED_HOSTS.has(h)) || /sendBeacon|new WebSocket|new EventSource/.test(l))
        add('outside-host', n, 'The app may not contact outside services. If this is needed, agree on it, then add the host to scripts/lib/security.ts.');
      // one component may use the address, as the target of a link; it may not send anything itself
      const rest = l.replace('const report = reportLink(voice, words);', '').replace(/(<a [^>]*href=)\{report\.url\}/, '$1');
      if (path === REPORT_USER ? /reportLink\(|\burl\b|\breport\[|\bfetch\b|XMLHttpRequest|\blocation\b|window\./.test(rest) : path !== REPORT_LINK.path && /\breportLink\b|lib\/report'/.test(l))
        add('outside-host', n, 'The report address may only be used as a link that a parent taps.');
      if (UNSAFE.test(l)) add('unsafe-code', n, 'This can run text as code or HTML. Let React render the text instead.');
    });
  }
  if (isAppCode(path) || path === 'package.json')
    each((l, n) => TRACKERS.test(l) && add('tracker', n, "Analytics and tracking are not allowed in a child's app."));

  if (/^\.env(\.|$)/.test(name)) {
    if (path !== '.env.production') add('env-file', 1, 'Settings files with keys must not be committed. Remove it and replace any key it held.');
    else each((l, n) => l.trim() && !l.startsWith('#') && !PUBLIC_ENV.test(l) && add('env-file', n, 'Only the four public Firebase identifiers belong here. Put keys in GitHub Actions secrets.'));
  }

  if (path === 'firestore.rules') {
    for (const m of text.replace(/\/\/.*/g, (c) => ' '.repeat(c.length)).matchAll(/\ballow\b[^;]*;/g)) {
      const condition = m[0].replace(/\s+/g, ' ').split(/: ?if /)[1] ?? '';
      const record = [...text.slice(0, m.index).matchAll(/match \/(\w+)\/\{/g)].at(-1)?.[1];
      const owner = /^request\.auth != null && request\.auth\.uid == uid\b/.test(condition);
      // admins may see who uses the app, never a child's progress
      const admin = /^isAdmin\(\)(;| &&)/.test(condition) && ['users', 'access', 'feedback', 'replies'].includes(record ?? '');
      if (!(owner || admin) || condition.includes('||'))
        add('open-database', text.slice(0, m.index).split('\n').length, 'Every allow must start with the owner of the record (request.auth.uid == uid) or, outside progress, with isAdmin(), and have no "or".');
    }
    if (text.includes('isAdmin()') && !text.replace(/\s+/g, ' ').includes(IS_ADMIN))
      add('open-database', 1, 'isAdmin() was changed. Test the new rule in the Firestore emulator, then change IS_ADMIN here as well.');
  }

  if (name !== 'package-lock.json' && name !== 'security.test.ts')
    each((l, n) => {
      if ((l.match(EMAIL) ?? []).some((e) => !SAFE_EMAIL.test(e)) || PHONE.test(l))
        add('personal-data', n, 'This looks like an e-mail address or phone number. The repository is public.');
    });

  if (/^\.github\/workflows\/.+\.ya?ml$/.test(path)) {
    if (!lines.some((l) => /^\s*permissions:/.test(l))) add('no-permissions', 1, 'Set "permissions:" so the workflow gets only the access it needs.');
    let runIndent = -1; // indentation of the "run:" whose block we are in
    each((l, n) => {
      if (/^\s*(#|$)/.test(l)) return;
      const indent = l.search(/\S/);
      if (runIndent >= 0 && indent <= runIndent) runIndent = -1;
      const run = l.match(/^(\s*(?:- )?)run:/);
      if (run) runIndent = run[1].length;
      if (runIndent >= 0 && TYPED_IN.test(l)) add('script-injection', n, 'Typed-in text lands in a shell command. Pass it through "env:" and use "$NAME".');
      if (/\b(pull_request_target|workflow_run)\b/.test(l)) add('risky-trigger', n, 'This trigger can give code from a stranger access to secrets. Use pull_request.');
      const uses = l.match(/\buses:\s*([^\s#]+)/)?.[1];
      if (uses && !/^(\.\/|actions\/|github\/)/.test(uses) && !/@[0-9a-f]{40}$/.test(uses))
        add('unpinned-action', n, 'Pin actions from other publishers to a full commit id, so their content cannot change unnoticed.');
    });
  }
  return out;
}
