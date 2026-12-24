// Start aplikace: sloučené soubory se nesmí spouštět dřív, než jsou načtená data, a start nesmí čekat na spící server.
import { readFileSync } from 'node:fs';
import { test, expect, seed } from './helpers';

test('sestavení: vstupní soubor sloučené části startu jen přednačítá, nespouští je', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const entry = html.match(/<script type="module"[^>]*src="\/(assets\/[^"]+)"/)![1];
  const code = readFileSync(`dist/${entry}`, 'utf8');
  const statics = [...code.matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g)].map((m) => m[1]);
  // Stav aplikace se čte při načtení modulů – smí se spustit až po datech ze zařízení a z účtu (src/main.ts).
  // Kdyby vstupní soubor skupiny importoval staticky, spustily by se s prázdným stavem.
  expect(statics.filter((f) => /^(priprava|aplikace)-/.test(f))).toEqual([]);
  // v index.html jsou jako modulepreload: stáhnou se hned a souběžně, spustí se až ve správný čas
  const preloads = [...html.matchAll(/rel="modulepreload"[^>]*href="\/assets\/([^"]+)"/g)].map((m) => m[1]);
  expect(preloads.some((f) => f.startsWith('priprava-'))).toBe(true);
  expect(preloads.some((f) => f.startsWith('aplikace-'))).toBe(true);
  // start nemá stahovat desítky drobných souborů (před sloučením jich bylo přes 90)
  expect(preloads.length).toBeLessThan(40);
  // plné texty knížky, kurzu a strategických úloh se při startu nestahují
  expect(preloads.filter((f) => /^(book|curriculum|plans)-/.test(f))).toEqual([]);
});

test('přihlášený hráč: aplikace se ukáže, i když server neodpovídá', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.online': { id: 'start-test', name: 'Start', token: 'a'.repeat(64) },
    'sachmat.sync': { enabled: true },
  });
  let answered = false;
  await page.route('**/api/**', async (route) => {
    // spící server: odpověď přijde až za 4 vteřiny
    await new Promise((r) => setTimeout(r, 4000));
    answered = true;
    await route.abort().catch(() => {});
  });
  await page.goto('/#/');
  await expect(page.locator('.card.plan')).toBeVisible({ timeout: 3500 });
  expect(answered).toBe(false);
});

test('spouštěcí obrazovka: je vidět, dokud se aplikace nenačte, pak zmizí a nepřekáží', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true } });
  // aplikaci zdržíme, ať je spouštěcí obrazovka vidět
  await page.route('**/assets/index-*.js', async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await page.goto('/#/', { waitUntil: 'commit' });
  const splash = page.locator('#splash');
  await expect(splash).toBeVisible();
  await expect(splash).toContainText('Šachmat');
  // scéna je čtverec uprostřed obrazovky; spouštěcí obrázek systému je její první snímek (scripts/build-splash.mjs)
  const view = page.viewportSize()!;
  const motif = (await splash.locator('.scene').boundingBox())!;
  // všechny čtyři díly se načetly
  await expect.poll(() => splash.locator('.scene img').evaluateAll((els) => els.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length)).toBe(4);
  expect(Math.abs(motif.width - Math.min(view.width, view.height, 520))).toBeLessThan(1);
  expect(Math.abs(motif.x + motif.width / 2 - view.width / 2)).toBeLessThan(1);
  expect(Math.abs(motif.y + motif.height / 2 - view.height / 2)).toBeLessThan(1);
  // po načtení aplikace zmizí a obsah jde hned ovládat
  await expect(page.locator('.card.plan')).toBeVisible();
  await expect(splash).toHaveCount(0);
});

test('spouštěcí obrazovka: při prvním otevření zůstane chvíli vidět, při obnovení stránky už nezdržuje', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true } });
  // testy jinak nečekají (navigator.webdriver) – tady si nejkratší dobu vynutíme
  await page.addInitScript(() => ((window as unknown as { __splashMin: boolean }).__splashMin = !sessionStorage.getItem('sachmat.splash')));
  const t0 = Date.now();
  await page.goto('/#/');
  const splash = page.locator('#splash');
  // aplikace je pod ní načtená dřív, než spouštěcí obrazovka zmizí
  await expect(page.locator('.card.plan')).toBeAttached();
  await expect(splash).toBeVisible();
  await expect(splash).toHaveCount(0, { timeout: 7000 });
  // animace doběhne (2,1 s) a hotový obrázek ještě chvíli stojí
  expect(Date.now() - t0).toBeGreaterThan(2600);
  // obnovení stránky za běhu (data z účtu, aktualizace): bez čekání
  const t1 = Date.now();
  await page.reload();
  await expect(page.locator('.card.plan')).toBeVisible();
  await expect(splash).toHaveCount(0);
  expect(Date.now() - t1).toBeLessThan(1400);
});
