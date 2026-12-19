// Offline: jakmile service worker uloží aplikaci do mezipaměti, musí bez sítě fungovat i obrazovky,
// které hráč ještě neotevřel, a šachový motor musí odpovídat na tahy.
// (Potřebuje produkční sestavení se service workerem – proto testy běží proti „vite preview“.)
import { test, expect, seed, open, boardReady, playAndWaitReply, game } from './helpers';

test.use({ serviceWorkers: 'allow' });

const ROUTES = [
  'profil', 'trenink/zmena', 'kurz', 'kurz/myslenkovy-postup', 'knizka/pozornost', 'knizka/slovnicek', 'trenink/strazce',
  'trenink/propocet/naslepo', 'trenink/koncovky', 'trenink/hadej', 'trenink/datel', 'trenink/bourka', 'trenink/repertoar',
  'trenink/plany', 'trenink/typicke', 'trenink/hodnoceni', 'trenink/technika', 'trenink/editor', 'trenink/chyby', 'pokrok',
  'nastaveni', 'online', 'partie', 'hra', 'ulohy', 'ulohy?filtr=vidlicka&serie=5', 'ulohy/dnes',
];

test('offline: dosud neotevřené obrazovky se vykreslí a engine odpoví na tah', async ({ page, context, problems }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { onboarded: true, coachPopup: false, color: 'w' } });
  await open(page);

  // service worker je aktivní a má v mezipaměti celou aplikaci (včetně enginu)
  const precached = () =>
    page.evaluate(async () => {
      let n = 0;
      let engine = false;
      for (const name of await caches.keys()) {
        const keys = await (await caches.open(name)).keys();
        n += keys.length;
        if (keys.some((r) => /\/engine\/.*\.wasm/.test(r.url))) engine = true;
      }
      return { n, engine };
    });
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await expect.poll(async () => (await precached()).n, { timeout: 90_000, message: 'service worker má uložit aplikaci do mezipaměti' }).toBeGreaterThan(150);
  await expect.poll(async () => (await precached()).engine, { timeout: 30_000 }).toBe(true);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  // síť je opravdu pryč: co není v mezipaměti, se nenačte
  expect(await page.evaluate(() => fetch('/neexistuje-' + Date.now()).then((r) => r.status, () => 'offline'))).toBe('offline');
  problems.console.length = 0;

  const failures: string[] = [];
  for (const r of ROUTES) {
    await page.evaluate((r) => (location.hash = '#/' + r), r);
    const loaded = await page
      .locator('main h1, main h2')
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const main = document.querySelector('main') as HTMLElement | null;
      const t = main?.innerText ?? '';
      return { length: t.length, broken: /nepodařilo načíst|Načítám/.test(t) };
    });
    if (!loaded || info.broken || info.length < 60) failures.push(`#/${r}: ${!loaded ? 'chybí nadpis' : info.broken ? 'nenačteno' : `jen ${info.length} znaků`}`);
  }
  expect(failures, failures.join('\n')).toEqual([]);

  // obnovení celé aplikace bez sítě
  await open(page);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();

  // tah v partii: engine se načte z mezipaměti a odpoví
  await open(page, 'hra');
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  await playAndWaitReply(page, 'e2', 'e4', 60_000);
  expect((await game(page)).moves[0]).toBe('e2e4');
  await expect(page.locator('.engine-down')).toHaveCount(0);
});
