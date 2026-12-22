import { expect, it } from 'vitest';
import { readConfig } from './firebase-config';

it('turns accounts on only when every setting is there', () => {
  const env = { VITE_FIREBASE_API_KEY: 'k', VITE_FIREBASE_AUTH_DOMAIN: 'd', VITE_FIREBASE_PROJECT_ID: 'p', VITE_FIREBASE_APP_ID: 'a ' };
  expect(readConfig(env)).toEqual({ apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' });
  expect(readConfig({ ...env, VITE_FIREBASE_APP_ID: '' })).toBeNull();
  expect(readConfig({})).toBeNull();
});
