import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      disable: !!process.env.VITEST,
      // Installing/updating is silent: the new worker waits and takes over on the next full open,
      // so a running session (and any text typed in the day editor) is never reloaded under the user.
      registerType: 'prompt',
      injectRegister: 'script',
      includeAssets: ['icon.svg', 'favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Priority Calendar',
        short_name: 'Priority Calendar',
        description: 'A calendar for what is due and what matters most each day.',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        theme_color: '#fcfcfb',
        background_color: '#fcfcfb',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
        // The account API is never answered from the cache or the shell.
        navigateFallbackDenylist: [/^\/api\//, /^\/mcp$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
