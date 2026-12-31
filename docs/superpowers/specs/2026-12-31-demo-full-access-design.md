# Demo and full version

**Intent.** Let other families try the app for free, and open the full version by an admin's decision or a payment.

**Approved behaviour**
- Demo: the first truck (16 lessons). Other trucks show a lock; the child only hears the existing "not yet" line. Prices and payment
  appear only in the parent area.
- Full version: one payment, no expiry. The parent area shows the price, a bank QR and a short account code for the transfer note.
- An admin checks the bank account and confirms each payment by hand.
- Admin page, for admin accounts only: enter an account code, then Grant free, Paid, Remove or Block (and Unblock), with a history of
  who changed what and when.
- Block overrides everything, payment included: the account falls back to the demo and keeps its progress. Unblock restores what it had.
- The database lets only admins change access. The first admin is added by hand in the Firebase console.
- Offline, full access lasts 30 days after the last check. A block arrives the next time the phone is online.
- Existing accounts move to the demo with their progress kept, until an admin grants them access.

**Non-goals.** Automatic payment, refunds, subscriptions, several prices, a list of customers, invoices, a server.
**Anti-goals.** A child seeing a price; a name or e-mail stored online; a family losing progress.

**Approaches.** (1) Bank transfer confirmed by an admin: no fees, no server, the parent waits (picked). (2) A payment service that
unlocks by itself: needs a merchant account, a server and more security work.

**Builder's calls**
- The account code is the first 8 hex digits of SHA-256 of the account id, so it reveals nobody and the database can check it.
- Price and bank details are typed on the admin page and kept in the database, never in this public repository.
- The QR is drawn inside the app; no outside QR service is contacted.
- An access change never interrupts a lesson: it applies when the child is back on the map.
- Demo accounts are not asked for a starting truck. Their daily list uses the first truck only.
- Admins have the full version, unless blocked. A blocked admin loses the admin rights too; nobody can block their own account. Remove and Block ask for confirmation.
- Without accounts (no Firebase settings) nothing changes: everything is open.
