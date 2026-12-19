import { defineConfig } from '@playwright/test';

// Prohlížečové testy (e2e) běží proti produkčnímu sestavení (vite preview) – včetně service workeru.
// Lokálně se použije už běžící server na portu 4173; v CI se aplikace sestaví a spustí sama.
const PORT = 4173;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  // testy závislé na šachovém enginu potřebují na pomalém stroji až minutu; dlouhé scénáře si berou test.slow()
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // engine (Stockfish ve WebWorkeru) je náročný na procesor – víc souběžných testů než jader by rozhodilo časování
  workers: CI ? 2 : 3,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    screenshot: 'only-on-failure',
    // service worker by v každém testu znovu stahoval ~6 MB do mezipaměti; povoluje ho jen offline.spec.ts
    serviceWorkers: 'block',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 402, height: 874 },
        isMobile: true,
        hasTouch: true,
        locale: 'cs-CZ',
        launchOptions: {
          // jen pro prostředí, kde si Playwright prohlížeč sám nenajde (PW_CHROMIUM_PATH=/cesta/k/chrome)
          executablePath: process.env.PW_CHROMIUM_PATH || undefined,
        },
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
