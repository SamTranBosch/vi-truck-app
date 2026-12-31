import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getFirestore, runTransaction } from 'firebase/firestore/lite';
import { createAccessStore } from './accessStore';
import type { Backend } from './account';
import type { FirebaseConfig } from './firebase-config';

/** Google sign-in plus progress/{uid} and the access documents in Firestore. Access rules: firestore.rules. */
export function createBackend(config: FirebaseConfig): Backend {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const google = new GoogleAuthProvider();
  // always ask which account, so that after signing out someone else can sign in
  google.setCustomParameters({ prompt: 'select_account' });

  /** The database only answers a signed-in account, and the saved sign-in takes a moment to load. */
  const signedIn = async () => {
    await auth.authStateReady();
    if (!auth.currentUser) throw new Error('not signed in');
    return auth.currentUser.uid;
  };

  return {
    ...createAccessStore(db, signedIn),
    watch: (cb) => onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, name: u.displayName || u.email || 'Google' })),
    signIn: async () => {
      await signInWithPopup(auth, google);
    },
    signOut: () => signOut(auth),
    mergeRemote: async (uid, merge) => {
      if ((await signedIn()) !== uid) throw new Error('not signed in as this account');
      const ref = doc(db, 'progress', uid);
      return runTransaction(db, async (tx) => {
        const merged = merge((await tx.get(ref)).data());
        tx.set(ref, merged);
        return merged;
      });
    },
  };
}
