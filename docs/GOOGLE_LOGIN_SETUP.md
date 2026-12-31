# Turn on Google sign-in (one time, about 10 steps, free plan)

Already done for this repository (project `xe-hoc-chu`). Follow it again only to use another Firebase project.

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

## 4. Put them in the app
Write the four values in `.env.production` and push to `main`; the site is deployed by itself. Reload the app twice on the phone.

## 5. Check on the iPhone
From the home-screen icon: sign in, finish a lesson, open the app on a second device with the same account, sign out
(hold the gear -> Đăng xuất), sign in with another account and see that it starts empty.

## 6. Demo and full version
Do the steps in this order. **Merging to `main` puts the app live, and from then on every account without access has the demo only**
(progress is kept). If the new rules are not published yet, nobody can be given access.

1. **Publish the rules:** Firestore Database -> **Rules** -> replace everything with `firestore.rules` from the branch -> **Publish**.
   The version of the app that is live now keeps working with them.
2. **Make yourself an admin:** Authentication -> **Users** -> copy your **User UID**. Firestore Database -> **Data** -> Start collection
   -> Collection ID `admins` -> Document ID = your User UID -> add any field, for example `ok` = `true` -> Save.
   To remove an admin, delete the document. Blocking an admin on the admin page also takes away the admin rights; nobody can block
   their own account. If two admins block each other out, set `blocked` to `false` in `access/<User UID>` here in the console.
3. **Merge to `main`** and wait for the deployment. Reload the app twice.
4. **Set the price:** hold the gear -> **Quản lý quyền** -> "Giá và ngân hàng". The BIN is your bank's 6-digit NAPAS number. Then scan
   the QR of a demo account with your bank app and check name, amount and note **before** telling anyone. Until this is filled in,
   parents see "Chưa mở bán".
5. **Families that already use the app:** ask them to open the parent area once and send you their account code (XHC...), then choose
   **Cấp miễn phí**.

Daily use: when a transfer arrives, check the amount in your bank app, type the code from the note on the admin page and choose
**Đã thanh toán**. The family gets the full version the next time the app is opened online.

## If something goes wrong
- An admin does not see "Quản lý quyền": the document ID in `admins` is not exactly the User UID, or the rules are not published.
- "Không tìm thấy mã này": the family has not opened the parent area online yet, or the code has a typing mistake.
- `auth/unauthorized-domain`: step 1.3 is missing or misspelled.
- `auth/operation-not-allowed`: Google is not enabled (step 1.2).
- The parent area keeps saying progress is waiting to sync while online: the database or its rules are missing (step 2).
- To turn accounts off again: empty the values in `.env.production` and push. Progress made in accounts stays in Firebase.
