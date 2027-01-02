# Turn on the admin page (one time, about 5 minutes)

The app works without these steps; the admin page and the counting of days start after them.

## 1. Publish the database rules
1. https://console.firebase.google.com -> project `xe-hoc-chu` -> **Firestore Database** -> **Rules**.
2. Replace everything with the content of `firestore.rules` from the `main` branch -> **Publish**.

## 2. Make yourself the first admin
1. **Authentication** -> **Users** -> find your own account -> copy its **User UID**.
2. **Firestore Database** -> **Data** -> **Start collection** -> Collection ID `access`.
3. Document ID: paste the User UID. Add a field `admin`, type **boolean**, value **true** -> **Save**.

Do not write the UID in this repository. Give this right only to people you trust: an admin can block accounts and make other admins.

## 3. Check
Close and open the app, hold the gear: **Quản trị** is now in the account section. Accounts appear in the list once they have opened
the app after the rules were published.

## Good to know
- An account is shown by a code. A parent finds it in the parent area.
- Blocking stops saving and reading online. Lessons already on the phone still work.
- An admin cannot block or demote themselves. To remove the last admin, change the record in the console.
- To delete an account's data on request: delete its records in `progress`, `users`, `access`, `feedback` and `replies`, and the user
  under Authentication.
