# Demo and Full Access Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Accounts get the first truck free; an admin opens or blocks the full version, also after a bank transfer.
**Architecture:** Access lives in Firestore documents apart from `progress`, so syncing progress can never change it. Pure rules in
`src/lib/access.ts` decide demo or full; `App` passes only the allowed worlds to the existing path functions. Firestore rules enforce who writes.
**Tech Stack:** React 19, Vitest, Firestore (`firebase/firestore/lite`), `qrcode-generator` (new, runtime), `@firebase/rules-unit-testing` (new, dev).
**Spec:** docs/superpowers/specs/2026-12-31-demo-full-access-design.md

## Global Constraints
- Demo = `WORLDS[0]` only. Offline limit = 30 days. Account code = first 8 hex digits of SHA-256(uid), upper case.
- UI text Vietnamese; code and docs English. No new spoken text (it would need new clips): locked trucks use `PHRASES.notYet`.
- No outside hosts. No names, e-mails, bank details or phone numbers in the repository or in Firestore (bank details: only `settings/sale`).
- Builds without Firebase settings behave exactly as before.

## Data
| Document | Fields | Read | Write |
|---|---|---|---|
| `admins/{uid}` | any | that account | nobody (console only) |
| `access/{uid}` | `grant: 'none'\|'free'\|'paid'`, `blocked: boolean`, `last: string` (history id) | that account, admins | admins |
| `access/{uid}/history/{id}` | `action: 'free'\|'paid'\|'remove'\|'block'\|'unblock'`, `by: uid`, `at: server time` | admins | admins, create only |
| `codes/{code}` | `uid` | admins | create by that account only |
| `settings/sale` | `price`, `bankBin`, `bankName`, `accountNumber`, `accountName` | signed-in | admins |

## Review Focus
- Access is removed while a lesson is open: the lesson can be finished, then the map shows the demo (Task 3).
- A demo account whose progress or restored file reaches truck 3: opens on truck 1, no crash, progress kept (Task 3).
- The phone's clock is set back: the 30 days do not become endless (Task 1).
- Checking access fails (offline, rules not published): the last known answer stays, it is not overwritten with demo (Task 3).
- A code typed with spaces, lower case or the `XHC` prefix is found; an unknown code says so (Task 4).

### Task 1: Access rules in the app
**Files:** Create `src/lib/access.ts`, `src/lib/access.test.ts`.
**Produces:**
```ts
type Grant = 'none' | 'free' | 'paid';
type Action = 'free' | 'paid' | 'remove' | 'block' | 'unblock';
interface Access { grant: Grant; blocked: boolean; admin: boolean }
function isFull(a: Access): boolean;
function applyAction(a: Pick<Access, 'grant' | 'blocked'>, action: Action): Pick<Access, 'grant' | 'blocked'>;
function parseAccess(raw: unknown, admin: boolean): Access;          // missing or malformed -> grant 'none', not blocked
function rememberAccess(uid: string, a: Access, now?: number): void; // localStorage 'xe-hoc-chu:access:<uid>'
function rememberedAccess(uid: string, now?: number): Access | null; // null when absent, malformed or out of date
function accountCode(uid: string): Promise<string>;                  // crypto.subtle
function normalizeCode(typed: string): string | null;                // 'xhc 1a2b 3c4d' -> '1A2B3C4D'
```
- [ ] Write failing tests: `isFull` true for free, paid, admin and false for each when blocked; block then unblock on `paid` gives `paid`;
  `remove` keeps `blocked`; remembered at day 0 is returned at day 30 and null after it; null when saved more than 1 day in the
  future; `accountCode('abc')` is `'BA7816BF'`; `normalizeCode('xyz')` is null.
- [ ] Run `npx vitest run src/lib/access.test.ts`: fails. Implement. Run: passes. Commit.

### Task 2: Database rules
**Files:** Modify `firestore.rules`, `scripts/lib/security.ts` and its test, `package.json`, `vite.config.ts`, `.github/workflows/ci.yml`.
Create `firebase.json` (Firestore emulator), `test/rules/firestore.rules.test.ts`.
**Produces:** the table above; `npm run rules:test` = `firebase-tools` at a pinned version through `npx`, `emulators:exec`, on a separate vitest run.
- [ ] Write failing emulator tests. Denied: a user writes own `access`, own `admins`, or `settings/sale`; reads another's `access`, any
  `codes` or `history`; creates a code that is not theirs; an admin reads another's `progress`, edits or deletes `history`, writes `access`
  without a matching history entry, uses another `by`, an unknown `grant` or an extra field. Allowed: every "yes" cell of the table.
- [ ] Write the rules. `codes`: `code == hashing.sha256(request.auth.uid).toHexString().upper()[0:8]`. `access`: `getAfter` the
  history entry named in `last`, whose `action` must fit the change; `at == request.time`. Everything not listed stays denied.
- [ ] Security check: keep `request.auth.uid == uid` with no "or" for `progress`; for the other documents accept only the conditions
  used here. Tests: `isAdmin()` on `progress` is reported; a new `allow read: if true` is reported.
- [ ] Run `npm run rules:test`, `npm run security`, `npm test`: all pass. Add `rules:test` to `ci.yml`. Commit.

### Task 3: Demo limits in the app
**Files:** Modify `src/lib/account.ts`, `src/lib/firebase.ts`, `src/App.tsx`, `src/components/AccountGate.test.tsx`. Create `src/lib/useAccess.ts`.
**Consumes:** Task 1. **Produces:** `Backend.readAccess(uid: string): Promise<Access>`;
`useAccess(uid: string | undefined, backend: Backend | null, busy: boolean): { full: boolean; admin: boolean }`.
- `useAccess` starts from `rememberedAccess`, reads on start, on `online` and when the app is shown again; holds a change while `busy`
  (a lesson is open). No `uid`: `{ full: true, admin: false }`.
- `App`: `allowed = full ? WORLDS : WORLDS.slice(0, 1)` goes to `currentWorld`, `withToday`, the picked world and `Settings`; the chips
  still show all trucks, locked. `StartPicker` only when full. Going from demo to full clears `today`, so the list is remade; in the
  demo a list holding other trucks' lessons is remade too.
- [ ] Write failing tests with the fake backend (existing tests get a `free` grant): demo opens truck 1 and is not asked for a
  start; tapping truck 2 says `PHRASES.notYet` and no price is on the map; "open all" and "Chọn xe nhanh" reach no other truck; a grant
  arriving on `visibilitychange` opens truck 2; plus the Review Focus lines marked Task 3.
- [ ] Implement. `npm test` and `npm run typecheck` pass. Commit.

### Task 4: Buying and the admin page
**Files:** Create `src/lib/vietqr.ts`, `src/lib/vietqr.test.ts`, `src/components/FullVersion.tsx`, `src/components/AdminPage.tsx` and a test for each.
Modify `Settings.tsx`, `App.tsx`, `account.ts`, `firebase.ts`, `styles.css`, `package.json`. Load skill `ui-ux-themes` first.
**Produces:**
```ts
interface Sale { price: number; bankBin: string; bankName: string; accountNumber: string; accountName: string }
interface HistoryEntry { action: Action; by: string; at: number }
function vietQr(s: Sale, note: string): string; // EMVCo text, CRC-16/CCITT-FALSE
// added to Backend
registerCode(uid: string, code: string): Promise<void>;   // already there = success
readSale(): Promise<Sale | null>;
saveSale(s: Sale): Promise<void>;
findAccount(code: string): Promise<{ uid: string; access: Access; history: HistoryEntry[] } | null>;
changeAccess(uid: string, action: Action): Promise<void>; // one transaction: access + history
```
- `FullVersion` (parent area, demo accounts): price as `199.000 ₫` style, QR as SVG, bank details as text, note `XHC<code>`,
  "Quyền sẽ được mở sau khi quản trị viên xác nhận." The code is registered before the QR is shown. No sale settings: show only the code
  and "Chưa mở bán.". A blocked account sees "Tài khoản đang bị khóa." and no QR. Full accounts see "Bản đầy đủ".
- `AdminPage` (button "Quản lý quyền" in the parent area, admins only): code field, current state, buttons "Cấp miễn phí",
  "Đã thanh toán", "Thu hồi", "Chặn"/"Bỏ chặn"; history with the admin's account code and time; a form for `Sale`.
- [ ] Write failing tests: CRC of `123456789` is `29B1`; QR text holds amount, note and a CRC that verifies; each `FullVersion` state
  above; the admin button is absent for others; "Chặn" acts only after confirming; a failed change shows an error and the old
  state; plus the Review Focus line marked Task 4.
- [ ] Implement; build SVG from the QR modules with React, not `innerHTML`. `npm test`, `npm run typecheck`, `npm run security` pass. Commit.

### Task 5: Documents and full check
**Files:** Modify `README.md`, `CLAUDE.md`, `docs/GOOGLE_LOGIN_SETUP.md`, `BACKLOG.md`.
- [ ] Setup steps in this order: publish the new rules, create `admins/<own uid>` in the console, only then merge to `main` (live),
  then enter the price and bank details and grant existing families.
- [ ] `npm run build`, `npm audit --audit-level=high`, and phone-size screenshots of demo map, buying and admin page, day and night. Then
  the `security-reviewer` agent. Fix what they find. Commit and push.
- [ ] Report as not verified: scanning the QR with a real bank app, the live Firebase project, a real iPhone.
