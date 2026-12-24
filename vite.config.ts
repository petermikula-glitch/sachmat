import { defineConfig, type Plugin } from 'vite';
import type { OutputChunk } from 'rollup';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import netlify from '@netlify/vite-plugin';
import pkg from './package.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const buildTime = new Date().toISOString();
/** revize souboru do precache = otisk obsahu (změněný obrázek se stáhne znovu) */
const fileRevision = (path: string) => createHash('md5').update(readFileSync(path)).digest('hex').slice(0, 12);
const illustrationRevision = (name: string) => fileRevision(`public/ilustrace/${name}.webp`);
/** adresa testovacího serveru API (nastavuje playwright.config.ts) */
const e2eApi = process.env.E2E_API;

/**
 * Rychlejší start: main.ts načítá další části aplikace postupně (data → přepočty → App → úvodní obrazovka),
 * protože stav se čte až po načtení dat. Prohlížeč se tak o každém dalším souboru dozvěděl, až když doběhl ten předchozí.
 * Tady jejich seznam zapíšeme do index.html jako modulepreload: stáhnou se hned a souběžně, spustí se až ve správný čas.
 */
const PRELOAD_ENTRIES = ['src/App.svelte', 'src/views/Home.svelte', 'src/lib/gameRatingFix.svelte.ts', 'src/lib/ratedLog.svelte.ts'];
function preloadStartup(): Plugin {
  return {
    name: 'sachmat-preload-startup',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const chunks = Object.values(bundle).filter((c): c is OutputChunk => c.type === 'chunk');
        const want = new Set<string>();
        const add = (file: string) => {
          if (want.has(file)) return;
          const chunk = bundle[file];
          if (!chunk || chunk.type !== 'chunk') return;
          want.add(file);
          chunk.imports.forEach(add);
        };
        for (const entry of PRELOAD_ENTRIES) {
          const chunk = chunks.find((c) => c.facadeModuleId?.replace(/\\/g, '/').endsWith('/' + entry) || c.moduleIds.at(-1)?.replace(/\\/g, '/').endsWith('/' + entry));
          if (chunk) add(chunk.fileName);
        }
        const tags = [...want]
          .filter((file) => !html.includes(`/${file}"`))
          .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` }, injectTo: 'head' as const }));
        return { html, tags };
      },
    },
  };
}

/**
 * Méně souborů při startu. Automatické dělení dávalo skoro každému sdílenému modulu vlastní soubor – start jich stahoval kolem 90,
 * z toho třetinu menší než 1,5 kB. Moduly se proto slučují po fázích startu, a jen v rámci jedné fáze, takže se pořadí
 * spouštění nemění (stav aplikace se smí číst až po načtení dat ze zařízení a z účtu – viz src/main.ts):
 *   jádro    – co potřebuje main.ts hned (ukládání, synchronizace, hlášení chyb); to zůstává rozdělené jako dřív,
 *   priprava – jednorázový přepočet po načtení dat (gameRatingFix) a to, co k němu patří,
 *   aplikace – App.svelte, úvodní obrazovka a Trénink.
 * Obrazovky načítané až při otevření zůstávají každá ve svém souboru.
 */
const prepModules = new Set<string>();
const appModules = new Set<string>();
function startGroups(): Plugin {
  return {
    name: 'sachmat-start-groups',
    apply: 'build',
    buildEnd() {
      const norm = (id: string) => id.replace(/\\/g, '/');
      const collect = (entries: string[], into: Set<string>, skip?: Set<string>) => {
        const visit = (id: string) => {
          if (into.has(id) || skip?.has(id)) return;
          const info = this.getModuleInfo(id);
          if (!info || info.isExternal) return;
          into.add(id);
          info.importedIds.forEach(visit);
        };
        for (const id of this.getModuleIds()) if (entries.some((e) => norm(id).endsWith('/' + e))) visit(id);
      };
      prepModules.clear();
      appModules.clear();
      // jádro = vše, co staticky potřebuje main.ts; do skupin nesmí (spouští se dřív, než jsou načtená data)
      const core = new Set<string>();
      collect(['src/main.ts'], core);
      // 1. krok přípravy: přepočet ratingu z partií
      collect(['src/lib/gameRatingFix.svelte.ts'], prepModules, core);
      // 2. krok přípravy (ratedLog) se neslučuje: jeho stav se zakládá ze statistik až po 1. kroku,
      // v jednom souboru s ním by se založil dřív. Do skupiny aplikace ale taky nesmí – spustil by se pozdě.
      const second = new Set<string>();
      collect(['src/lib/ratedLog.svelte.ts'], second, new Set([...core, ...prepModules]));
      collect(['src/App.svelte'], appModules, new Set([...core, ...prepModules, ...second]));
      this.info(`skupiny startu: jádro ${core.size} modulů, příprava ${prepModules.size}, druhý krok ${second.size}, aplikace ${appModules.size}`);
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  plugins: [
    svelte(),
    startGroups(),
    preloadStartup(),
    // ve vývoji spouští Netlify Functions a lokální databázi
    // projekt nemá edge funkce – jejich emulace (Deno) lokálně jen zdržuje start
    netlify({ edgeFunctions: { enabled: false } }),
    VitePWA({
      // Nová verze se po nasazení stáhne sama, ale aktivuje se až ve vhodnou chvíli (viz src/lib/pwa.svelte.ts):
      // stránka se neobnovuje uprostřed práce. Proto 'prompt' – nový service worker čeká, dokud mu aplikace neřekne.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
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
        background_color: '#17150f',
        theme_color: '#17150f',
        categories: ['education', 'games'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          // ikony vznikají z design/ilustrace/ikona.png skriptem scripts/build-icons.mjs (dřívější vektorový král skončil)
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,json,webmanifest,woff2}'],
        // Z ilustrací (WebP, globPatterns je nezahrnují) se předem stahují jen tři z úvodního průvodce – ostatní až při
        // zobrazení (runtimeCaching níž). Varianta 640 px: tu si telefon (hustota 2–3×) při výšce 112–140 px vybere.
        additionalManifestEntries: [
          // díly spouštěcí obrazovky (index.html) – ať je vidět i při startu bez připojení
          ...['kun', 'stojan', 'stinitko', 'paprsky'].map((n) => ({ url: `/splash/${n}.webp`, revision: fileRevision(`public/splash/${n}.webp`) })),
          ...['vitej-640', 'pozornost-640', 'kazdy-den-640'].map((n) => ({
            url: `/ilustrace/${n}.webp`,
            revision: illustrationRevision(n),
          })),
          // sada figur „Ilustrované“ (12 × ~4 kB) – ať funguje i offline hned po výběru
          ...['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].map((n) => ({
            url: `/pieces/ilustrovane/${n}.webp`,
            revision: fileRevision(`public/pieces/ilustrovane/${n}.webp`),
          })),
        ],
        // rozšířená sada úloh (~5 MB) a „lidská“ kniha zahájení se nestahují předem – jen co hráč použije
        // zkušební soupeř Maia (model 10,7 MB + běhové prostředí ONNX 14,8 MB) si soubory stáhne a uloží sám,
        // až když si ho hráč vybere (src/lib/maia.worker.ts) – do instalace aplikace nepatří
        // šachový motor (dvě varianty po ~1,8 MB) se nestahuje předem: zařízení použije jen jednu a tu si stáhne
        // chvíli po spuštění (lib/prefetchEngine) – z mezipaměti „motor“ pak funguje i bez připojení
        globIgnores: ['data/puzzles/**', 'data/book/**', '**/*vietnamese*', 'maia/**', '**/ort-wasm*', 'engine/*.wasm'],
        runtimeCaching: [
          {
            // motor: soubor se s verzí motoru jmenuje jinak, takže stačí „nejdřív z mezipaměti“
            urlPattern: ({ url }) => url.pathname.startsWith('/engine/') && url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            options: { cacheName: 'motor-v1', expiration: { maxEntries: 4 } },
          },
          {
            // ilustrace: stáhnou se poprvé, když jsou vidět, pak fungují i offline (soubory se nemění – nová verze = nové jméno cache)
            urlPattern: ({ url }) => url.pathname.startsWith('/ilustrace/'),
            handler: 'CacheFirst',
            // obrázků je přes sto, každý až ve třech šířkách – při 120 položkách by se navzájem vytlačovaly a offline chyběly
            options: { cacheName: 'ilustrace-v1', expiration: { maxEntries: 400 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/data/puzzles/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'ulohy', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/data/book/'),
            handler: 'StaleWhileRevalidate',
            // v2: kniha nese i výsledky partií – stará uložená kniha (jen počty) se nesmí vrátit z mezipaměti
            options: { cacheName: 'kniha-zahajeni-v2', expiration: { maxEntries: 8 } },
          },
        ],
        // Stockfish WASM má ~1,9 MB – musí se vejít do precache kvůli offline hře.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        // čeká na pokyn z aplikace (SKIP_WAITING); do té doby stránku obsluhuje starý worker se starými soubory
        skipWaiting: false,
        navigateFallback: '/index.html',
        // API se nikdy necachuje
        navigateFallbackDenylist: [/^\/api\//],
        // obsluha push notifikací (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          // jen to, co je v nasbíraných množinách – jinak by skupina přibrala i moduly jádra a spustila se s ním
          includeDependenciesRecursively: false,
          groups: [
            // Jádro (co main.ts potřebuje hned) se neslučuje: main.ts čeká na data (top-level await) a později načítané
            // soubory jádro potřebují – kdyby byly v jednom souboru s ním, čekaly by na sebe navzájem a start by se zasekl.
            // Moduly jádra do těchto skupin nepatří: nasbírané množiny je neobsahují (viz startGroups).
            { name: 'priprava', test: (id: string) => prepModules.has(id), priority: 2 },
            { name: 'aplikace', test: (id: string) => appModules.has(id), priority: 1 },
          ],
        },
      },
    },
  },
  // stejné hlavičky jako na Netlify (vícevláknový engine)
  server: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
  },
  preview: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
    // jen pro prohlížečové testy: /api/* obslouží testovací server (e2e/api), běžný náhled nic nepřeposílá
    proxy: e2eApi ? { '/api': e2eApi, '/__e2e': e2eApi } : undefined,
  },
});
