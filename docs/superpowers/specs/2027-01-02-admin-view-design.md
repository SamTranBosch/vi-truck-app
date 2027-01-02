# Admin view

**Intent.** The owner wants to run the app for other families: test the voices, see who uses it, block an account, know how many
people come back, and read and answer feedback.

**Goals.** A page only admins can open, with tabs: voices, accounts, numbers, feedback. Three releases in that order (voices and
accounts first), each with its own version.

**Non-goals.** Names or e-mail addresses in the app's data; seeing a child's progress; counting visits from before the release.

**Anti-goals.** One family seeing anything of another; an admin locking everybody out; the app failing when the new database rules
are not published yet.

## Rules (approved by the owner)
- Accounts appear as a short code. The parent sees the same code in the parent area and can pass it on.
- Stored per account: the days the app was opened. Parents are told on the sign-in screen and in the parent area.
- A blocked account cannot read or write its online record. What is on the phone keeps working.
- Admins read the list of accounts, never a progress record.

## Approaches
1. **More Firestore records, guarded by rules (picked).** No server, free tier. The admin's phone reads one small record per account,
   which is fine for thousands of accounts.
2. **Google Analytics.** Ready-made charts, but tracking in a child's app, and no blocking. Rejected.
3. **Cloud functions.** Ready sums and real account locks, but needs a paid plan and a server to look after.

## Builder's calls
- The code is computed from the account id, so it needs no storage and cannot be faked.
- Records: `users/{uid}` `{ days: ['2027-01-02', …] }`, `access/{uid}` `{ admin, blocked }`, and for the last release
  `feedback/{uid}` (written by the parent) and `replies/{uid}` (written by an admin). The rules for all of them ship now, so the
  owner publishes them once.
- The first admin is made by hand in the Firebase console. Admins cannot change their own record, so one always remains.
- Days used offline wait on the phone and are sent later.

# Plan for the first release
1. `firestore.rules` for all records, a stricter check in `scripts/lib/security.ts`, both tested (rules in the emulator).
2. `src/lib/people.ts`: `userCode(uid)`, `parseUsers(users, access)`, waiting days; `Backend` gets `recordDays`, `access`,
   `listUsers`, `setAccess`; `firebase.ts` implements them.
3. `App.tsx` sends the day and reads the access; `Settings.tsx` shows code, notice, block message and the "Quản trị" button.
4. `Admin.tsx`: tabs "Âm thanh" (voice choice + `SpeechCheck`, the child's own voice comes back on closing) and "Người dùng".
5. `docs/ADMIN_SETUP.md` for the owner; privacy rules in `CLAUDE.md`, README and the security-reviewer agent.
