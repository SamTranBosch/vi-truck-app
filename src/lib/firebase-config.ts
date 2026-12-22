export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/** Public identifiers, not secrets: firestore.rules is what protects the data. null = this build has no accounts. */
export function readConfig(env: Record<string, unknown>): FirebaseConfig | null {
  const v = (name: string) => String(env[`VITE_FIREBASE_${name}`] ?? '').trim();
  const c = { apiKey: v('API_KEY'), authDomain: v('AUTH_DOMAIN'), projectId: v('PROJECT_ID'), appId: v('APP_ID') };
  return Object.values(c).every(Boolean) ? c : null;
}

export const firebaseConfig = readConfig(import.meta.env);
