import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { arrayUnion, collection, doc, getDoc, getDocs, getFirestore, runTransaction, setDoc } from 'firebase/firestore/lite';
import type { Backend } from './account';
import type { FirebaseConfig } from './firebase-config';
import { parseAccess, parsePeople } from './people';

/** Google sign-in plus Firestore records per account: progress, users (days opened), access. Access rules: firestore.rules. */
export function createBackend(config: FirebaseConfig): Backend {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const google = new GoogleAuthProvider();
  // always ask which account, so that after signing out someone else can sign in
  google.setCustomParameters({ prompt: 'select_account' });

  const mustBe = async (uid: string) => {
    await auth.authStateReady();
    if (auth.currentUser?.uid !== uid) throw new Error('not signed in as this account');
  };
  const all = async (name: string) => new Map<string, unknown>((await getDocs(collection(db, name))).docs.map((d) => [d.id, d.data()]));

  return {
    watch: (cb) => onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, name: u.displayName || u.email || 'Google' })),
    signIn: async () => {
      await signInWithPopup(auth, google);
    },
    signOut: () => signOut(auth),
    mergeRemote: async (uid, merge) => {
      await mustBe(uid);
      const ref = doc(db, 'progress', uid);
      return runTransaction(db, async (tx) => {
        const merged = merge((await tx.get(ref)).data());
        tx.set(ref, merged);
        return merged;
      });
    },
    recordDays: async (uid, days) => {
      await mustBe(uid);
      await setDoc(doc(db, 'users', uid), { days: arrayUnion(...days) }, { merge: true });
    },
    access: async (uid) => {
      await mustBe(uid);
      return parseAccess((await getDoc(doc(db, 'access', uid))).data());
    },
    listPeople: async () => {
      const [users, access] = await Promise.all([all('users'), all('access')]);
      return parsePeople(users, access);
    },
    setAccess: (uid, change) => {
      const ref = doc(db, 'access', uid);
      return runTransaction(db, async (tx) => {
        const next = { ...parseAccess((await tx.get(ref)).data()), ...change };
        tx.set(ref, next);
        return next;
      });
    },
  };
}
