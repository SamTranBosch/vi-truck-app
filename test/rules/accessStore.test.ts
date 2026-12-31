import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { doc, setDoc, type Firestore } from 'firebase/firestore';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { accountCode } from '../../src/lib/access';
import { createAccessStore } from '../../src/lib/accessStore';

// The app's own database code against the real rules.
let env: RulesTestEnvironment;
const apps: FirebaseApp[] = [];
const PROJECT = 'demo-xe-hoc-chu-store';
function storeOf(uid: string) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'x' }, uid);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8085, { mockUserToken: { sub: uid } });
  return createAccessStore(db, async () => uid);
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore() as unknown as Firestore, 'admins/boss'), { ok: true }));
});
afterAll(async () => {
  await Promise.all(apps.map(deleteApp));
  await env.cleanup();
});

it('a family registers its code, an admin confirms the payment, blocks and unblocks', async () => {
  const an = storeOf('an');
  const boss = storeOf('boss');
  const code = await accountCode('an');
  expect(await an.readAccess('an')).toEqual({ grant: 'none', blocked: false, admin: false });
  expect((await boss.readAccess('boss')).admin).toBe(true);
  expect(await boss.findAccount(code)).toBeNull();
  await an.registerCode('an', code);
  await an.registerCode('an', code);
  await boss.changeAccess('an', 'paid');
  expect(await an.readAccess('an')).toEqual({ grant: 'paid', blocked: false, admin: false });
  await boss.changeAccess('an', 'block');
  await boss.changeAccess('an', 'unblock');
  const found = await boss.findAccount(code);
  expect(found).toMatchObject({ uid: 'an', access: { grant: 'paid', blocked: false } });
  expect(found!.history.map((h) => [h.action, h.by])).toEqual([['unblock', 'boss'], ['block', 'boss'], ['paid', 'boss']]);
  expect(Math.abs(found!.history[0].at - Date.now())).toBeLessThan(60_000);
  await expect(an.changeAccess('an', 'free')).rejects.toThrow();
  await expect(an.findAccount(code)).rejects.toThrow();
});

it('an admin sets the price, families read it', async () => {
  const sale = { price: 199000, bankBin: '970436', bankName: 'Ngân hàng Thử', accountNumber: '1234567', accountName: 'NGUOI THU' };
  const bi = storeOf('bi');
  expect(await bi.readSale()).toBeNull();
  await storeOf('boss2').saveSale(sale).then(() => { throw new Error('should be refused'); }, () => {});
  const boss = createAccessStore(getFirestore(apps.find((a) => a.name === 'boss')!), async () => 'boss');
  await boss.saveSale(sale);
  expect(await bi.readSale()).toEqual(sale);
});
