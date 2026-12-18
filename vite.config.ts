import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import netlify from '@netlify/vite-plugin';
import pkg from './package.json' with { type: 'json' };

const buildTime = new Date().toISOString();

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  plugins: [
    svelte(),
    // ve vývoji spouští Netlify Functions a lokální databázi
    netlify(),
    VitePWA({
      // Nová verze se po nasazení stáhne a aktivuje sama, bez ptaní.
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: '/',
        name: 'Šachmat – můj trenér',
        short_name: 'Šachmat',
        description: 'Šachový trenér: hra s vysvětlováním, taktické úlohy a knížka o šachu.',
        lang: 'cs',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#1c1a17',
        theme_color: '#1c1a17',
        categories: ['education', 'games'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          // vektorová ikona (iOS 26 / Safari 26 umí SVG ikony na ploše)
          { src: '/icons/icon-full.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,json,webmanifest}'],
        // Stockfish WASM má ~1,9 MB – musí se vejít do precache kvůli offline hře.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        // API se nikdy necachuje
        navigateFallbackDenylist: [/^\/api\//],
        // obsluha push notifikací (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  build: { target: 'es2022' },
});
