// Kouřový test: každá obrazovka se načte, nevyhodí chybu a nepřeteče do šířky.
import { test, expect, seed, open } from './helpers';

const ROUTES = [
  '', 'hra', 'ulohy', 'ulohy/dnes', 'trenink', 'trenink/propocet', 'trenink/propocet/jezdec', 'trenink/propocet/naslepo',
  'trenink/propocet/sachy', 'trenink/bourka', 'trenink/plany', 'trenink/typicke', 'trenink/repertoar', 'trenink/repertoar/italska',
  'trenink/import/vlastni', 'trenink/repertoar/nova', 'trenink/repertoar/moje',
  'trenink/editor', 'trenink/strazce', 'trenink/chyby', 'knizka', 'knizka/italska', 'knizka/utok-na-krale', 'knizka/vezove-koncovky',
  'knizka/partie', 'knizka/partie/morphy-opera', 'knizka/slovnicek', 'knizka/slovnicek/arabsky-mat', 'nastaveni', 'pokrok', 'online',
  'trenink/propocet/zakryte', 'trenink/propocet/kandidati', 'knizka/prehled-zahajeni', 'ulohy?filtr=vidlicka', 'online/z/NEEXIST',
  'kurz', 'kurz/test', 'trenink/hodnoceni', 'trenink/technika', 'trenink/hadej', 'trenink/hadej/morphy-opera', 'trenink/datel',
  'profil', 'trenink/zmena', 'partie', 'trenink/koncovky', 'trenink/import', 'trenink/jetu', 'trenink/propocet/varianta', 'trenink/zasady',
  'problem', 'online/s', 'online/s/NEEXIST', 'ulohy?filtr=zakladni-rada', 'trenink/koncovky/opozice-vyhra',
  'novinky', 'zarizeni', 'sprava', 'trenink/sken', 'trenink/propocet/konec', 'trenink/najdi-plan', 'trenink/najdi-plan/iqp', 'trenink/struktury', 'trenink/obrana',
  'profil/mesic', 'profil/mesic/2026-12', 'profil/vypocet', 'cesta', 'prvni-kroky', 'prvni-kroky/n2', 'prvni-kroky/m1', 'prvni-kroky/o3', 'prvni-kroky/h2', 'prvni-kroky/a3', 'prvni-kroky/t1', 'prvni-kroky/d3',
];

// Známé vodorovné přetečení na šířce 402 px (formulář „Lichess / Chess.com / Načíst“ je o 7 px širší než okno).
// Až se opraví v aplikaci, výjimku smaž.
const KNOWN_OVERFLOW = new Set<string>();

// tři dávky vedle sebe, ať test netrvá dlouho
const BATCHES = 3;
for (let b = 0; b < BATCHES; b++) {
  const routes = ROUTES.filter((_, i) => i % BATCHES === b);
  test(`obrazovky se načtou bez chyb (${b + 1}/${BATCHES})`, async ({ page, problems }) => {
    await seed(page);
    await open(page);
    await expect(page.locator('main h1').first()).toBeVisible();
    const failures: string[] = [];
    for (const r of routes) {
      problems.page.length = 0;
      problems.console.length = 0;
      await page.evaluate((r) => (location.hash = '#/' + r), r);
      // obrazovka je načtená, když zmizí „Načítám…“ a je vidět nadpis
      const heading = page.locator('main h1, main h2').first();
      const loaded = await heading
        .waitFor({ state: 'visible', timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      await expect(page.locator('main .loading')).toHaveCount(0);
      // chvilka na doběhnutí načítání dat a případných pozdních chyb
      await page.waitForTimeout(500);
      const info = await page.evaluate(() => ({
        path: location.hash,
        scrollWidth: document.documentElement.scrollWidth,
        width: document.documentElement.clientWidth,
        length: (document.querySelector('main') as HTMLElement | null)?.innerText.length ?? 0,
        broken: /nepodařilo načíst/.test((document.querySelector('main') as HTMLElement | null)?.innerText ?? ''),
      }));
      const bad: string[] = [];
      if (!loaded) bad.push('chybí nadpis');
      if (info.broken) bad.push('obrazovka se nenačetla');
      if (info.length < 40) bad.push(`skoro prázdná obrazovka (${info.length} znaků)`);
      if (info.scrollWidth > info.width && !KNOWN_OVERFLOW.has(r)) bad.push(`vodorovné přetečení ${info.scrollWidth} > ${info.width}`);
      if (problems.page.length) bad.push('chyba stránky: ' + problems.page.join(' | '));
      if (problems.console.length) bad.push('konzole: ' + problems.console.join(' | '));
      if (bad.length) failures.push(`#/${r}: ${bad.join('; ')}`);
    }
    problems.page.length = 0;
    expect(failures, failures.join('\n')).toEqual([]);
  });
}
