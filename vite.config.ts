import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { version } from './package.json';
import { clipCacheName } from './src/lib/clip-version';

// base './' lets the built files be hosted at any path (Cloudflare Pages, GitHub Pages, a folder).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        name: 'Xe Học Chữ',
        short_name: 'Xe Học Chữ',
        description: 'Học chữ cùng xe cứu hỏa: bé lau bùn để lộ chiếc xe.',
        lang: 'vi',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#BFE4F2',
        theme_color: '#BFE4F2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app itself is precached. Teacher-voice clips are NOT: there are several voice sets (about 2 MB each) and
        // only the chosen one is needed. The app downloads the chosen set once (src/lib/audio.ts) and this rule keeps it.
        // rangeRequests: Safari asks for audio in byte ranges and only plays a cached file when the answer supports them.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => /\/audio\/[^/]+\/[^/]+\.mp3$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: clipCacheName(),
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }: { url: URL }) => /\/audio\/(voices|[^/]+\/manifest)\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'teacher-voice-lists', networkTimeoutSeconds: 3 },
          },
          {
            // the speech model of the parent area (40 MB): kept after the first use, never downloaded before
            urlPattern: ({ url }: { url: URL }) => /\/asr\/v\d+\/[^/]+$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'speech-check', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 3 } },
          },
        ],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
