// Testovací server API pro prohlížečové testy: skutečná funkce netlify/functions/api.mts nad databází v paměti.
// Spouští ho Playwright (playwright.config.ts → webServer); ručně: `node e2e/api/server.mjs`.
//
// Funkce je TypeScript a čeká prostředí Netlify, proto ji načítá Vite (stejně jako Vitest):
// balíčky, které by sahaly ven, se při načtení vymění za náhrady z tests/support.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const support = (name) => fileURLToPath(new URL(`../../tests/support/${name}.ts`, import.meta.url));

const vite = await createServer({
  root,
  configFile: false,
  appType: 'custom',
  logLevel: 'warn',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  resolve: {
    alias: {
      '@netlify/database': support('netlify-database'), // Postgres v paměti (PGlite) se všemi migracemi
      'web-push': support('web-push'), // upozornění se neposílají, jen zapisují
      '@anthropic-ai/sdk': support('anthropic'), // AI trenér odpovídá pevným textem
    },
  },
});

const { start } = await vite.ssrLoadModule('/e2e/api/app.ts');
const port = Number(process.env.E2E_API_PORT ?? 4174);
const server = await start(port);
console.log(`Testovací API běží na http://127.0.0.1:${port}`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.closeAllConnections();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
