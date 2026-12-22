import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getFirestore, runTransaction } from 'firebase/firestore/lite';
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

  return {
    watch: (cb) => onAuthStateChanged(auth, (u) => cb(u && { uid: u.uid, name: u.displayName || u.email || 'Google' })),
    signIn: async () => {
      await signInWithPopup(auth, google);
    },
    signOut: () => signOut(auth),
    mergeRemote: async (uid, merge) => {
      await auth.authStateReady();
      if (auth.currentUser?.uid !== uid) throw new Error('not signed in as this account');
      const ref = doc(db, 'progress', uid);
      return runTransaction(db, async (tx) => {
        const merged = merge((await tx.get(ref)).data());
        tx.set(ref, merged);
        return merged;
      });
    },
  };
}
