import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, getFirestore, runTransaction } from 'firebase/firestore/lite';
import { parseAccess } from './access';
import type { Backend } from './account';
import type { FirebaseConfig } from './firebase-config';

/** Google sign-in plus one Firestore document per account: progress/{uid}. Access rules: firestore.rules. */
export function createBackend(config: FirebaseConfig): Backend {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const google = new GoogleAuthProvider();
  // always ask which account, so that after signing out someone else can sign in
  google.setCustomParameters({ prompt: 'select_account' });

  /** The database only answers a signed-in account, and the saved sign-in takes a moment to load. */
  const signedInAs = async (uid: string) => {
    await auth.authStateReady();
    if (auth.currentUser?.uid !== uid) throw new Error('not signed in as this account');
  };

  return {
    watch: (cb) => onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, name: u.displayName || u.email || 'Google' })),
    signIn: async () => {
      await signInWithPopup(auth, google);
    },
    signOut: () => signOut(auth),
    readAccess: async (uid) => {
      await signedInAs(uid);
      const [access, admin] = await Promise.all([getDoc(doc(db, 'access', uid)), getDoc(doc(db, 'admins', uid))]);
      return parseAccess(access.data(), admin.exists());
    },
    mergeRemote: async (uid, merge) => {
      await signedInAs(uid);
      const ref = doc(db, 'progress', uid);
      return runTransaction(db, async (tx) => {
        const merged = merge((await tx.get(ref)).data());
        tx.set(ref, merged);
        return merged;
      });
    },
  };
}
