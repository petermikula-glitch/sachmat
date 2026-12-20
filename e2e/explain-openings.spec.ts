// Vysvětlení úloh z Lichess slovy a „Co hrají hráči tvé úrovně“ v Trenažéru zahájení.
// Data úloh i knihy zahájení jsou napodobená (page.route), aby test nezávisel na velkých souborech.
import { test, expect, seed, open, hash, boardReady, boardInView, clickMove, arrows, pieceAt } from './helpers';

// skutečná úloha z databáze Lichess (Jtq2i): po 1…Kb4 vidlička 2.Jd3+ a 3.Jxe5
// (rating posunutý do pásma „taktiky dne“, aby ji aplikace vybrala)
const PUZZLE = ['Jtq2i', '8/8/p7/1pk1b3/4Pp2/1P3Pp1/P5K1/2N5 b - - 1 37', 'c5b4 c1d3 b4a3 d3e5', 1500, 'crushing endgame fork short'];

test('úloha z Lichess: po ukázání řešení konkrétní vysvětlení slovy', async ({ page }) => {
  await page.route('**/data/lichess-puzzles.json', (r) => r.fulfill({ json: [PUZZLE] }));
  await seed(page);
  await open(page, 'ulohy/dnes');
  await boardReady(page);
  const reveal = page.getByRole('button', { name: 'Ukaž řešení' });
  await expect(reveal).toBeEnabled();
  await reveal.click();
  // úloha dne se ptá, jestli to myslíš vážně; řešení pak ukazuje šipkou a táhne se podle ní
  await page.getByRole('button', { name: /Opravdu\?/ }).click();
  await boardInView(page);
  await expect.poll(async () => (await arrows(page, 'green')).map((a) => a.orig + a.dest)).toEqual(['c1d3']);
  await clickMove(page, 'c1', 'd3');
  // soupeř uhne králem (Ka3)
  await expect.poll(() => pieceAt(page, 'a3')).toMatch(/black king/);
  await clickMove(page, 'd3', 'e5');
  const main = page.locator('main');
  await expect(main).toContainText('Vidlička: jezdec na d3 napadá krále na b4 i střelce na e5.', { timeout: 15_000 });
  await expect(main).toContainText('Král musí uhnout a Jxe5 bere střelce.');
  // pole ve vysvětlení jdou ukázat na šachovnici
  await expect(main.locator('.coach-text button.sq[data-sq="d3"]').first()).toBeVisible();
});

// malá kniha zahájení: [tah, partie, výhry bílého, remízy]
const BOOK = {
  '': [['e4', 1000, 520, 50]],
  e4: [
    ['e5', 600, 300, 60],
    ['c5', 250, 120, 20],
    ['d5', 120, 70, 10],
    ['a6', 20, 15, 0],
  ],
  'e4 e5': [['Nf3', 500, 260, 40]],
  'e4 e5 Nf3': [
    ['Nc6', 300, 150, 30],
    ['d6', 100, 50, 10],
    ['f6', 80, 64, 4],
  ],
  'e4 e5 Nf3 f6': [
    ['Nxe5', 50, 40, 2],
    ['Bc4', 25, 15, 2],
  ],
};

test('Co hrají hráči tvé úrovně: odpovědi s procenty, nepokrytá odpověď otevře editor, past', async ({ page }) => {
  await page.route('**/data/book/*.json', (r) => r.fulfill({ json: BOOK }));
  await seed(page);
  await open(page, 'trenink/repertoar');
  await page.locator('.level-links').getByRole('link', { name: 'Bílý: 1.e4 a italská hra' }).click();
  await expect.poll(() => hash(page)).toBe('/trenink/repertoar/italska?uroven');
  await expect(page.locator('main h1')).toHaveText('Co hrají hráči tvé úrovně');

  const first = page.locator('.point').filter({ hasText: 'Po 1.e4' }).first();
  await expect(first).toContainText('990 partií');
  const rows = first.locator('.replies li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('1…e5');
  await expect(rows.nth(0)).toContainText('61 %');
  await expect(rows.nth(0)).toContainText('✓ v repertoáru');
  await expect(rows.nth(1)).toContainText('1…c5');
  await expect(rows.nth(1)).toContainText('25 %');
  const d5 = rows.nth(2);
  await expect(d5).toContainText('1…d5');
  await expect(d5).toContainText('12 %');
  await expect(d5).toContainText('Tohle v repertoáru nemáš – přidej odpověď.');
  await expect(first).toContainText('ostatní tahy: 2 %');

  // past: 2…f6?! hraje 17 % soupeřů
  const trap = page.locator('.trap');
  await expect(trap).toContainText('Po 1.e4 e5 2.Jf3 hraje 17 % soupeřů 2…f6?! – víš, co dál?');
  await expect(trap).toContainText('tvoje strana uhraje 83 %');
  await trap.getByRole('button', { name: 'Ukaž odpověď' }).click();
  await expect(trap).toContainText('Nejúspěšnější častá odpověď: 3.Jxe5');

  // nepokrytá odpověď → editor vlastní varianty s předvyplněnými tahy
  await d5.getByRole('link', { name: 'Přidat odpověď do repertoáru' }).click();
  await expect.poll(() => hash(page)).toBe('/trenink/repertoar/nova?tahy=e2e4.d7d5&barva=w&zdroj=odchylka');
  await expect(page.locator('main h1')).toHaveText('Odpověď na soupeřův tah');
  await boardReady(page);
  await expect(page.getByLabel('Tahy varianty').locator('.mv')).toHaveText(['1.e4', 'd5']);
});

test('Co hrají hráči tvé úrovně bez připojení: srozumitelná hláška a nový pokus', async ({ page }) => {
  let online = false;
  await page.route('**/data/book/*.json', (r) => (online ? r.fulfill({ json: BOOK }) : r.abort('internetdisconnected')));
  await seed(page);
  await open(page, 'trenink/repertoar/italska?uroven');
  await expect(page.locator('main')).toContainText('Statistiku se nepodařilo stáhnout.');
  online = true;
  await page.getByRole('button', { name: 'Zkusit znovu' }).click();
  await expect(page.locator('.point').first()).toContainText('Po 1.e4');
});
