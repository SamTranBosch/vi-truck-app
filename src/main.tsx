import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/vietnamese-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/vietnamese-800.css';
import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/vietnamese-400.css';
import '@fontsource/andika/latin-700.css';
import '@fontsource/andika/vietnamese-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountGate } from './components/AccountGate';
import { firebaseConfig } from './lib/firebase-config';
import './styles.css';

// Loaded separately, and only when the build has Firebase settings (docs/GOOGLE_LOGIN_SETUP.md).
const loadBackend = firebaseConfig ? () => import('./lib/firebase').then((m) => m.createBackend(firebaseConfig!)) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountGate loadBackend={loadBackend} />
  </StrictMode>,
);
