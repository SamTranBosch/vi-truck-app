import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-xe-hoc-chu', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());

const code = (uid: string) => createHash('sha256').update(uid).digest('hex').slice(0, 8).toUpperCase();
const as = (uid: string | null) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;
const SALE = { price: 199000, bankBin: '970436', bankName: 'Bank', accountNumber: '1234567', accountName: 'TEST' };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'admins/boss'), { ok: true });
    await setDoc(doc(db, 'progress/an'), { version: 1 });
    await setDoc(doc(db, 'access/an'), { grant: 'paid', blocked: false, last: 'h0' });
    await setDoc(doc(db, 'access/an/history/h0'), { action: 'paid', by: 'boss', at: new Date() });
    await setDoc(doc(db, `codes/${code('an')}`), { uid: 'an' });
    await setDoc(doc(db, 'settings/sale'), SALE);
  });
});

/** The access record and its history entry, written together as the app does. */
function change(who: string, uid: string, access: object, entry: object | null, id = 'h1') {
  const db = as(who);
  const b = writeBatch(db);
  b.set(doc(db, `access/${uid}`), { last: id, ...access });
  if (entry) b.set(doc(db, `access/${uid}/history/${id}`), { by: who, at: serverTimestamp(), ...entry });
  return b.commit();
}

describe('progress', () => {
  it('only its own account, not even an admin', async () => {
    await assertSucceeds(getDoc(doc(as('an'), 'progress/an')));
    await assertSucceeds(setDoc(doc(as('an'), 'progress/an'), { version: 1 }));
    for (const who of ['bi', 'boss', null]) {
      await assertFails(getDoc(doc(as(who), 'progress/an')));
      await assertFails(setDoc(doc(as(who), 'progress/an'), { version: 1 }));
    }
  });
});

describe('admins', () => {
  it('an account can see whether it is an admin, and nobody can make one', async () => {
    await assertSucceeds(getDoc(doc(as('boss'), 'admins/boss')));
    await assertSucceeds(getDoc(doc(as('an'), 'admins/an')));
    await assertFails(getDoc(doc(as('an'), 'admins/boss')));
    await assertFails(getDocs(collection(as('an'), 'admins')));
    await assertFails(setDoc(doc(as('an'), 'admins/an'), { ok: true }));
    await assertFails(setDoc(doc(as('boss'), 'admins/an'), { ok: true }));
  });
});

describe('access', () => {
  it('is read by its account and by admins', async () => {
    await assertSucceeds(getDoc(doc(as('an'), 'access/an')));
    await assertSucceeds(getDoc(doc(as('bi'), 'access/bi')));
    await assertSucceeds(getDoc(doc(as('boss'), 'access/an')));
    await assertFails(getDoc(doc(as('bi'), 'access/an')));
    await assertFails(getDocs(collection(as('bi'), 'access')));
    await assertFails(getDoc(doc(as(null), 'access/an')));
  });

  it('cannot be changed by the account itself', async () => {
    await assertFails(change('bi', 'bi', { grant: 'free', blocked: false }, { action: 'free' }));
    await assertFails(setDoc(doc(as('bi'), 'access/bi'), { grant: 'free', blocked: false, last: 'h1' }));
    await assertFails(updateDoc(doc(as('an'), 'access/an'), { grant: 'free' }));
    await assertFails(deleteDoc(doc(as('an'), 'access/an')));
  });

  it('an admin can do each action', async () => {
    await assertSucceeds(change('boss', 'bi', { grant: 'free', blocked: false }, { action: 'free' }, 'h1'));
    await assertSucceeds(change('boss', 'bi', { grant: 'paid', blocked: false }, { action: 'paid' }, 'h2'));
    await assertSucceeds(change('boss', 'bi', { grant: 'paid', blocked: true }, { action: 'block' }, 'h3'));
    await assertSucceeds(change('boss', 'bi', { grant: 'paid', blocked: false }, { action: 'unblock' }, 'h4'));
    await assertSucceeds(change('boss', 'bi', { grant: 'none', blocked: false }, { action: 'remove' }, 'h5'));
    await assertSucceeds(change('boss', 'ca', { grant: 'none', blocked: true }, { action: 'block' }, 'h1'));
  });

  it('a blocked admin is no longer an admin; nobody blocks their own account', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore() as unknown as Firestore, 'admins/boss2'), { ok: true }));
    await assertSucceeds(getDoc(doc(as('boss2'), 'access/an')));
    await assertFails(change('boss', 'boss', { grant: 'none', blocked: true }, { action: 'block' }));
    await assertSucceeds(change('boss', 'boss2', { grant: 'none', blocked: true }, { action: 'block' }));
    await assertFails(change('boss2', 'boss2', { grant: 'none', blocked: false }, { action: 'unblock' }, 'h2'));
    await assertFails(change('boss2', 'bi', { grant: 'free', blocked: false }, { action: 'free' }, 'h2'));
    await assertFails(getDoc(doc(as('boss2'), 'access/an')));
    await assertFails(setDoc(doc(as('boss2'), 'settings/sale'), SALE));
    // an admin with an ordinary record keeps working
    await assertSucceeds(change('boss', 'boss', { grant: 'free', blocked: false }, { action: 'free' }, 'h3'));
    await assertSucceeds(getDoc(doc(as('boss'), 'access/an')));
  });

  it('every change needs a new, true history entry', async () => {
    const free = { grant: 'free', blocked: false };
    await assertFails(change('boss', 'bi', free, null));
    await assertFails(change('boss', 'an', { grant: 'free', blocked: false }, null, 'h0'));
    await assertFails(change('boss', 'bi', free, { action: 'paid' }));
    await assertFails(change('boss', 'bi', { grant: 'free', blocked: true }, { action: 'free' }));
    await assertFails(change('boss', 'an', { grant: 'none', blocked: true }, { action: 'block' }));
    await assertFails(change('boss', 'bi', free, { action: 'free', by: 'other' }));
    await assertFails(change('boss', 'bi', free, { action: 'free', at: new Date(0) }));
    await assertFails(change('boss', 'bi', free, { action: 'free', note: 'x' }));
    await assertFails(change('boss', 'bi', { ...free, name: 'x' }, { action: 'free' }));
    await assertFails(change('boss', 'bi', { grant: 'gold', blocked: false }, { action: 'gold' }));
  });
});

describe('history', () => {
  it('is for admins only and is never rewritten', async () => {
    await assertSucceeds(getDocs(collection(as('boss'), 'access/an/history')));
    await assertFails(getDocs(collection(as('an'), 'access/an/history')));
    await assertFails(getDoc(doc(as('an'), 'access/an/history/h0')));
    await assertFails(updateDoc(doc(as('boss'), 'access/an/history/h0'), { action: 'free' }));
    await assertFails(deleteDoc(doc(as('boss'), 'access/an/history/h0')));
    await assertFails(setDoc(doc(as('boss'), 'access/an/history/h9'), { action: 'free', by: 'boss', at: serverTimestamp() }));
    await assertFails(deleteDoc(doc(as('boss'), 'access/an')));
  });
});

describe('codes', () => {
  it('an account registers its own code, also a second time', async () => {
    await assertSucceeds(setDoc(doc(as('bi'), `codes/${code('bi')}`), { uid: 'bi' }));
    await assertSucceeds(setDoc(doc(as('bi'), `codes/${code('bi')}`), { uid: 'bi' }));
  });

  it('nobody registers another code, or a code for someone else', async () => {
    await assertFails(setDoc(doc(as('bi'), `codes/${code('ca')}`), { uid: 'bi' }));
    await assertFails(setDoc(doc(as('bi'), 'codes/00000000'), { uid: 'bi' }));
    await assertFails(setDoc(doc(as('bi'), `codes/${code('bi')}`), { uid: 'an' }));
    await assertFails(setDoc(doc(as('bi'), `codes/${code('bi')}`), { uid: 'bi', name: 'x' }));
    await assertFails(setDoc(doc(as(null), `codes/${code('bi')}`), { uid: 'bi' }));
  });

  it('a code that already belongs to another account is not taken over', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore() as unknown as Firestore, `codes/${code('bi')}`), { uid: 'an' }));
    await assertFails(setDoc(doc(as('bi'), `codes/${code('bi')}`), { uid: 'bi' }));
  });

  it('only admins look codes up', async () => {
    expect((await assertSucceeds(getDoc(doc(as('boss'), `codes/${code('an')}`)))).data()).toEqual({ uid: 'an' });
    await assertFails(getDoc(doc(as('bi'), `codes/${code('an')}`)));
    await assertFails(getDocs(collection(as('bi'), 'codes')));
  });
});

describe('sale settings', () => {
  it('signed-in people read them, admins write them', async () => {
    await assertSucceeds(getDoc(doc(as('bi'), 'settings/sale')));
    await assertFails(getDoc(doc(as(null), 'settings/sale')));
    await assertSucceeds(setDoc(doc(as('boss'), 'settings/sale'), { ...SALE, price: 99000 }));
    await assertFails(setDoc(doc(as('bi'), 'settings/sale'), SALE));
  });

  it('refuses values that make no sense', async () => {
    for (const bad of [{ price: 0 }, { price: 1.5 }, { price: '199000' }, { bankBin: '97' }, { accountNumber: '' }, { accountNumber: '12 34' }, { extra: 1 }])
      await assertFails(setDoc(doc(as('boss'), 'settings/sale'), { ...SALE, ...bad }));
  });
});

it('everything else is closed, also for admins', async () => {
  await assertFails(getDoc(doc(as('boss'), 'other/x')));
  await assertFails(setDoc(doc(as('boss'), 'settings/other'), { a: 1 }));
  await assertFails(setDoc(doc(as('boss'), 'settings/other'), SALE));
  await assertFails(getDoc(doc(as('boss'), 'settings/other')));
});
