import { defineConfig } from 'vitest/config';

// Needs the Firestore emulator: npm run rules:test
export default defineConfig({ test: { environment: 'node', include: ['test/rules/**/*.test.ts'], fileParallelism: false } });
