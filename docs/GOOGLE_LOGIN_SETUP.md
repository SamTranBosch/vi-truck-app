# Turn on Google sign-in (one time, about 10 steps, free plan)

Until step 4 is done and the site is deployed again, the app works as before, without accounts.

## 1. Create the Firebase project
1. Open https://console.firebase.google.com with your Google account -> **Create a project** (Google Analytics: off).
2. **Authentication** -> Get started -> **Sign-in method** -> **Google** -> Enable -> choose a support email -> Save.
3. Authentication -> **Settings** -> **Authorized domains** -> Add domain: `samtranbosch.github.io`
   (the address of the site without `https://` and without the part after `/`; add your own domain too if you use one).

## 2. Create the database
1. **Firestore Database** -> Create database -> Standard edition, a location near you (for example Singapore) -> **production mode**.
2. Open the **Rules** tab, replace everything with the content of `firestore.rules` from this repository -> **Publish**.
   This is what keeps each account's progress private. Do not use "test mode".

## 3. Get the four settings
**Project settings** (gear) -> General -> Your apps -> Web `</>` -> register an app (no Hosting). Note `apiKey`, `authDomain`,
`projectId` and `appId`. They are public identifiers that ship with every web app, not passwords.

## 4. Give them to GitHub
Repository -> Settings -> Secrets and variables -> Actions -> **Variables** tab -> New repository variable:

| Name | Value |
|---|---|
| `FIREBASE_API_KEY` | `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_APP_ID` | `appId` |

Then Actions -> **Deploy to GitHub Pages** -> Run workflow (branch `main`). Reload the app twice on the phone.

## 5. Check on the iPhone
From the home-screen icon: sign in, finish a lesson, open the app on a second device with the same account, sign out
(hold the gear -> Đăng xuất), sign in with another account and see that it starts empty.

## If something goes wrong
- `auth/unauthorized-domain`: step 1.3 is missing or misspelled.
- `auth/operation-not-allowed`: Google is not enabled (step 1.2).
- The parent area keeps saying progress is waiting to sync while online: the database or its rules are missing (step 2).
- To turn accounts off again: delete the four variables and deploy. Progress made in accounts stays in Firebase.
