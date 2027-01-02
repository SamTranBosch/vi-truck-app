# Google accounts and per-account progress

**Intent.** People sign in with Google for quick access (no new password). Each account has its own progress over the same
lessons, and it follows the account to other devices.

**Goals.** Google sign-in screen first, sign-in required, remembered on the device; sign-out in the parent area next to the
account name; separate trucks, finished lessons, mistakes, resume point and sound settings per account; sync across devices;
lessons keep working offline once signed in.

**Non-goals.** Different lessons per person; several children per account; hiding lesson content (the site and repo are public).

**Anti-goals.** Losing progress already on a device; giving it to the wrong child; a child signing out by accident;
storing more about the child than learning progress.

## Rules (approved)
- First sign-in on a device that already has progress asks whether that progress belongs to this account.
  *Changed 2027-01-02:* the question stood in front of every new account. Each account now opens its own lessons at once; a parent can
  move the device's old progress into the account from the parent area.
- When devices differ, finished lessons from both are kept.
- Only learning progress is stored online, under the account ID. Google's sign-in service holds name and email.
- Each account can read and write only its own record.

## Approaches
1. **Firebase Authentication + Firestore (picked).** Works from a static site, free tier, access rules on the server.
   Needs a Google project created by the owner.
2. **Google sign-in, progress on the device only.** Nothing leaves the device, but a new phone starts from zero. Rejected by the owner.
3. **Own server and database.** Full control, but the app has no server today and one would have to be run and secured.

## Builder's calls
- The device copy (one per account ID) is what the app plays from; the cloud copy is merged in on open, on reconnect and
  when the app comes back to the foreground, and written after changes.
- "Start over" and "restore from file" record a time; lessons finished before it do not come back from another device.
- Settings, voice and resume point: the most recently changed copy wins.
- If the Firebase settings are missing from a build, the app behaves as it did before accounts, so a deploy before setup
  does not lock anyone out.
- Popup sign-in, because redirect sign-in is blocked by Safari when the app is not on Firebase's own domain.
