// Vlastní partie (zápis → rozbor → Moje partie) a vlastní varianta v Trenažéru zahájení.
import { test, expect, seed, open, ls, hash, boardReady, clickMove, text } from './helpers';

// italská hra, 12 tahů každého; černý ve 12. tahu nechá viset figuru
const PGN = `[Event "Klubový přebor"]
[Date "2026.11.07"]
[White "Já"]
[Black "Petr Svoboda"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 {klidná varianta} 8. Bb3 Ba7 9. h3 h6
10. Nbd2 Re8 11. Nf1 Be6 12. Ng3 Qd7 1-0`;

test('vložený zápis: chyba se ukáže přesně, opravená partie se rozebere a je v Mých partiích', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'trenink/import');
  await page.getByRole('link', { name: 'Vlastní partie' }).click();
  expect(await hash(page)).toBe('/trenink/import/vlastni');
  await expect(page.locator('main h1')).toHaveText('Zadat vlastní partii');

  const area = page.getByLabel('Zápis partie');
  const run = page.getByRole('button', { name: 'Rozebrat partii' });

  // nemožný tah: hláška jmenuje první tah, který nejde přečíst
  await area.fill('1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.Sd5 Jf6 5.Sb7');
  await expect(page.getByRole('alert')).toContainText('5. tah bílého „Sb7“');
  await expect(run).toBeDisabled();

  // koncept přežije odchod z obrazovky
  await open(page, 'trenink');
  await open(page, 'trenink/import/vlastni');
  await expect(area).toHaveValue(/5\.Sb7/);

  await area.fill(PGN);
  await expect(page.getByRole('status')).toContainText('Přečteno 12 tahů');
  // výsledek a soupeř se předvyplní ze zápisu, jakmile je jasná barva
  await expect(run).toBeDisabled();
  await page.getByLabel(/bílými/).check();
  await expect(page.getByLabel('výhra')).toBeChecked();
  await expect(page.getByPlaceholder('Jméno soupeře')).toHaveValue('Petr Svoboda');
  expect((await ls(page, 'sachmat.ownGameDraft'))?.color).toBe('w');

  await run.click();
  await expect(page.getByText('Partie je rozebraná')).toBeVisible({ timeout: 150_000 });
  // koncept je pryč, partie je v historii, v zahájeních i v archivu
  expect(await ls(page, 'sachmat.ownGameDraft')).toBeNull();
  const archive = await ls(page, 'sachmat.archive');
  expect(archive).toHaveLength(1);
  expect(archive[0]).toMatchObject({ source: 'vlastni', myColor: 'w', outcome: 'win', opponent: 'Petr Svoboda', date: '2026-11-07' });
  expect(archive[0].moves).toHaveLength(24);
  expect(archive[0].reviews.filter(Boolean)).toHaveLength(12);
  expect(archive[0].evals).toHaveLength(25);
  const history = await ls(page, 'sachmat.history');
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ source: 'import', outcome: 'win', moves: 12 });
  expect(await ls(page, 'sachmat.openingLog')).toHaveLength(1);

  // Moje partie: partie je v seznamu a otevře se s rozborem
  await page.getByRole('link', { name: 'Projít partii s trenérem' }).click();
  await boardReady(page);
  await expect(page.locator('main')).toContainText('Petr Svoboda');
  await expect(page.locator('main')).toContainText('vlastní partie');
  await expect(page.locator('.moves .mv')).toHaveCount(24);
  await open(page, 'partie');
  await expect(page.locator('.list .item')).toHaveCount(1);
  expect(await text(page, '.list .item')).toMatch(/Výhra · Petr Svoboda.*7\. 11\. 2026 · vlastní partie · 12 tahů/);
});

test('tahy zahrané na šachovnici: zpět o tah, koncept a přenos ze zápisu', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/import/vlastni');
  await page.getByLabel('Zahrát na šachovnici').check();
  await boardReady(page);
  await clickMove(page, 'e2', 'e4');
  await clickMove(page, 'e7', 'e5');
  await clickMove(page, 'g1', 'f3');
  await expect(page.getByLabel('Zadané tahy')).toHaveText('1.e4 e5 2.Jf3');
  await page.getByRole('button', { name: /Zpět o tah/ }).click();
  await expect(page.getByLabel('Zadané tahy')).toHaveText('1.e4 e5');
  expect((await ls(page, 'sachmat.ownGameDraft'))?.moves).toEqual(['e2e4', 'e7e5']);
  await expect(page.getByRole('button', { name: 'Rozebrat partii' })).toBeDisabled();

  // po návratu na obrazovku je šachovnice tam, kde byla
  await open(page, 'partie');
  await open(page, 'trenink/import/vlastni');
  await boardReady(page);
  await expect(page.getByLabel('Zadané tahy')).toHaveText('1.e4 e5');

  // prázdný zápis se při přepnutí doplní z šachovnice
  await page.getByLabel('Vložit zápis').check();
  await expect(page.getByLabel('Zápis partie')).toHaveValue('1.e4 e5');
});
