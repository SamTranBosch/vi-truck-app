# Google Accounts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Google sign-in/out with separate progress per account, synced across devices.
**Architecture:** `AccountGate` wraps `App`: it shows sign-in, the "is this progress yours?" question, or `App` for one account.
`App` always plays from the device copy; `createSync` merges it with one Firestore document per account.
**Tech Stack:** React 19, Firebase Auth, `firebase/firestore/lite`, Vitest.
**Spec:** docs/superpowers/specs/2026-12-22-google-accounts-design.md

## Global Constraints
- UI copy in Vietnamese. No name or email in Firestore, only `Progress`.
- No `VITE_FIREBASE_*` settings in the build: the app behaves exactly as before.

## Review Focus
- Reset on one device, stale copy on another: old lessons must not return (Task 1).
- Restoring an old file after a reset: restored lessons must survive the next sync (Task 1).
- Cloud data this version cannot read: never overwritten (Task 2).
- A lesson finished while a sync is in flight: kept (Task 2).
- Opening with no network when already signed in: goes to the map, not sign-in (Task 3).

### Task 1: Progress per account and merging
Files: `src/lib/progress.ts`, `src/lib/merge.ts`, `src/lib/merge.test.ts`
- [ ] Failing tests, then: `Progress.resetAt/updatedAt: number` (default 0); `loadProgress(uid?)`, `saveProgress(p, uid?)`,
  `clearDeviceProgress()`; `mergeProgress(a, b)`, `claimProgress(account, device)`, `restoreProgress(file, now?)`, `sameProgress(a, b)`
- [ ] Commit

### Task 2: Sync engine
Files: `src/lib/account.ts` (types `Account`, `Backend`), `src/lib/sync.ts`, `src/lib/sync.test.ts`
- [ ] Failing tests, then: `createSync({ uid, backend, getLocal, apply, onStatus }) -> { schedule(), flush(), stop() }`
- [ ] Commit

### Task 3: Sign-in screen, claim question, sign-out
Files: `src/components/AccountGate.tsx` + test, `src/App.tsx`, `src/components/Settings.tsx`, `src/main.tsx`, `src/styles.css`
- [ ] Failing tests with a fake `Backend`, then implement
- [ ] Commit

### Task 4: Firebase, rules, deploy settings, setup guide
Files: `src/lib/firebase.ts`, `firestore.rules`, `.github/workflows/pages.yml`, `docker.yml`, `Dockerfile`, `README.md`, `docs/GOOGLE_LOGIN_SETUP.md`
- [ ] Implement; check rules and backend against the Firebase emulator; build with and without settings; look at it in a browser
- [ ] Commit and push
