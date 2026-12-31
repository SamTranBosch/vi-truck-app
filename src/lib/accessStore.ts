import { collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc, type Firestore, type Timestamp } from 'firebase/firestore/lite';
import { applyAction, parseAccess, type Access, type Action } from './access';
import { parseSale, type Sale } from './vietqr';

export interface HistoryEntry {
  action: Action;
  /** the admin's account id */
  by: string;
  at: number;
}

/** The database side of demo and full version. firestore.rules decides who may do what; admins only below the line. */
export interface AccessStore {
  /** Demo, full version or blocked, as the database has it now. */
  readAccess(uid: string): Promise<Access>;
  /** Lets an admin find this account by its code. Doing it again is fine. */
  registerCode(uid: string, code: string): Promise<void>;
  /** null = nothing is for sale yet */
  readSale(): Promise<Sale | null>;
  // --- admins
  saveSale(s: Sale): Promise<void>;
  findAccount(code: string): Promise<{ uid: string; access: Access; history: HistoryEntry[] } | null>;
  changeAccess(uid: string, action: Action): Promise<void>;
}

const HISTORY_SHOWN = 50;

/** `signedIn` waits for the saved sign-in and gives the account id, or throws. */
export function createAccessStore(db: Firestore, signedIn: () => Promise<string>): AccessStore {
  const sale = doc(db, 'settings', 'sale');
  const historyOf = (uid: string) => collection(db, 'access', uid, 'history');

  return {
    readAccess: async (uid) => {
      if ((await signedIn()) !== uid) throw new Error('not signed in as this account');
      const [access, admin] = await Promise.all([getDoc(doc(db, 'access', uid)), getDoc(doc(db, 'admins', uid))]);
      return parseAccess(access.data(), admin.exists());
    },
    registerCode: async (uid, code) => {
      if ((await signedIn()) !== uid) throw new Error('not signed in as this account');
      await setDoc(doc(db, 'codes', code), { uid });
    },
    readSale: async () => {
      await signedIn();
      return parseSale((await getDoc(sale)).data());
    },
    saveSale: async (s) => {
      await signedIn();
      await setDoc(sale, s);
    },
    findAccount: async (code) => {
      await signedIn();
      const uid = (await getDoc(doc(db, 'codes', code))).data()?.uid as string | undefined;
      if (!uid) return null;
      const [access, history] = await Promise.all([getDoc(doc(db, 'access', uid)), getDocs(query(historyOf(uid), orderBy('at', 'desc'), limit(HISTORY_SHOWN)))]);
      return {
        uid,
        access: parseAccess(access.data(), false),
        history: history.docs.map((d) => {
          const h = d.data() as { action: Action; by: string; at: Timestamp };
          return { action: h.action, by: h.by, at: h.at.toMillis() };
        }),
      };
    },
    changeAccess: async (uid, action) => {
      const by = await signedIn();
      const access = doc(db, 'access', uid);
      const entry = doc(historyOf(uid));
      await runTransaction(db, async (tx) => {
        const now = applyAction(parseAccess((await tx.get(access)).data(), false), action);
        tx.set(access, { ...now, last: entry.id });
        tx.set(entry, { action, by, at: serverTimestamp() });
      });
    },
  };
}
