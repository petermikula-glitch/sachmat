// Vlastní partie (zápis → rozbor → Moje partie) a vlastní varianta v Trenažéru zahájení.
import { test, expect, seed, open, ls, hash, boardReady, clickMove, text, arrows, pieceAt } from './helpers';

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
  expect(await ls(page, 'sachmat.ownGameDraft')).toMatchObject({ text: '', moves: [], color: null, outcome: null });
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
  // zahájení partie jde poslat do editoru vlastní varianty (prvních 6 tahů, končí mým tahem)
  const toRep = page.getByRole('link', { name: /Uložit zahájení do repertoáru/ });
  await expect(toRep).toHaveAttribute('href', /nova\?tahy=e2e4\.e7e5\.g1f3\.b8c6.*&barva=w&delka=11&zdroj=partie$/);
  await open(page, 'partie');
  await expect(page.locator('.list .item')).toHaveCount(1);
  expect(await text(page, '.list .item')).toMatch(/Výhra · Petr Svoboda.*7\. 11\. 2026 · vlastní partie · 12 tahů/);
});

test('tahy zahrané na šachovnici: zpět o tah, koncept a přenos ze zápisu', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/import/vlastni');
  await page.getByLabel('Zahrát na šachovnici').check();
  await boardReady(page);
  // po každém tahu počkáme, až ho obrazovka zapíše (šachovnice mezitím přepne stranu na tahu)
  for (const [from, to, written] of [['e2', 'e4', '1.e4'], ['e7', 'e5', '1.e4 e5'], ['g1', 'f3', '1.e4 e5 2.Jf3']]) {
    await clickMove(page, from, to);
    await expect(page.getByLabel('Zadané tahy')).toHaveText(written);
  }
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

test('vlastní varianta: přidání na šachovnici, je v seznamu, trénuje se, jde přejmenovat a smazat', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/repertoar');
  await page.getByRole('link', { name: '+ Přidat vlastní variantu' }).click();
  expect(await hash(page)).toBe('/trenink/repertoar/nova');
  await boardReady(page);
  const save = page.getByRole('button', { name: 'Uložit variantu' });
  await expect(save).toBeDisabled();

  // lotyšský gambit: 1.e4 e5 2.Jf3 f5 3.Jxe5 (tahy za obě strany)
  const line = page.getByLabel('Tahy varianty');
  const moves = [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['f7', 'f5'], ['f3', 'e5'], ['d8', 'f6']];
  for (const [i, [from, to]] of moves.entries()) {
    await clickMove(page, from, to);
    await expect(line.locator('.mv')).toHaveCount(i + 1);
  }
  await expect(line.locator('.mv')).toHaveText(['1.e4', 'e5', '2.Jf3', 'f5', '3.Jxe5', 'Df6']);
  // zkrácení: ťuknutím na tah varianta končí tam, zbytek se neuloží
  await line.locator('.mv', { hasText: '3.Jxe5' }).click();
  await expect(line.locator('.mv.cut')).toHaveText(['Df6']);
  await expect(save).toBeDisabled();
  await page.getByLabel('bílými').check();
  await page.getByLabel('Název varianty').fill('Lotyšský gambit');
  await page.getByLabel(/Poznámka/).fill('Po 3…Df6 hraju 4.d4.');
  await save.click();

  // přehled: hláška, karta „Moje varianty“ a varianta v seznamu
  await expect.poll(() => hash(page)).toBe('/trenink/repertoar');
  await expect(page.getByRole('status')).toContainText('„Lotyšský gambit“ je uložená');
  const stored = await ls(page, 'sachmat.repCustom');
  expect(stored.lines).toHaveLength(1);
  expect(stored.lines[0]).toMatchObject({ name: 'Lotyšský gambit', side: 'w', moves: ['e4', 'e5', 'Nf3', 'f5', 'Nxe5'], note: 'Po 3…Df6 hraju 4.d4.' });
  const id: string = stored.lines[0].id;
  const item = page.locator('.manage li');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Lotyšský gambit');
  await expect(item).toContainText('bílými · 1.e4 e5 2.Jf3 f5 3.Jxe5');
  await expect(item).toContainText('nová – ještě jsi ji netrénoval');

  // trénink: nová varianta se hraje podle šipek, soupeř odpovídá sám, špatný tah se nepočítá
  await page.getByRole('link', { name: /Moje varianty.*1 varianta/ }).click();
  expect(await hash(page)).toBe('/trenink/repertoar/moje');
  await boardReady(page);
  await expect(page.locator('.side')).toContainText('Lotyšský gambit · nová varianta');
  await expect.poll(async () => (await arrows(page, 'green'))[0]).toMatchObject({ orig: 'e2', dest: 'e4' });
  await clickMove(page, 'e2', 'e4');
  await expect(page.locator('.side .moves')).toHaveText('1.e4 e5');
  await clickMove(page, 'd2', 'd4');
  // chybný tah je půl vteřiny vidět, pak se deska vrátí (do té doby šachovnice tahy nebere)
  await expect.poll(() => pieceAt(page, 'd4'), { intervals: [50] }).toContain('pawn');
  await expect(page.locator('.side .note')).toContainText('V repertoáru tu hraješ Jf3');
  await expect.poll(() => pieceAt(page, 'd4'), { intervals: [50] }).toBe('');
  await expect(page.locator('.side .moves')).toHaveText('1.e4 e5');
  await clickMove(page, 'g1', 'f3');
  await expect(page.locator('.side .moves')).toHaveText('1.e4 e5 2.Jf3 f5');
  await clickMove(page, 'f3', 'e5');
  await expect(page.locator('.side')).toContainText('Hotovo (1 chyba)');
  await expect(page.locator('.side .note')).toContainText('Po 3…Df6 hraju 4.d4.');
  expect((await ls(page, 'sachmat.rep'))[id]).toMatchObject({ box: 1 });

  // přejmenování a smazání (i s postupem opakování)
  await open(page, 'trenink/repertoar');
  await item.getByRole('button', { name: 'Přejmenovat' }).click();
  await item.getByLabel('Název varianty').fill('Proti lotyšskému gambitu');
  await item.getByRole('button', { name: 'Uložit' }).click();
  await expect(item.locator('strong')).toHaveText('Proti lotyšskému gambitu');
  expect((await ls(page, 'sachmat.repCustom')).lines[0].name).toBe('Proti lotyšskému gambitu');
  await item.getByRole('button', { name: 'Smazat' }).click(); // potvrzení přijímají pomůcky testů
  await expect(item).toHaveCount(0);
  const after = await ls(page, 'sachmat.repCustom');
  expect(after.lines).toEqual([]);
  expect(Object.keys(after.removed)).toEqual([id]);
  expect((await ls(page, 'sachmat.rep'))[id]).toBeUndefined();
});

test('odpověď na soupeřův tah: editor se otevře s tahy, trenér navrhne odpověď a varianta se uloží', async ({ page }) => {
  // dvě partie, ve kterých soupeř po 1.e4 e5 2.Jf3 zahrál 2…f5 (v repertoáru není)
  const g = (d: string) => ({ d, c: 'w', m: ['e2e4', 'e7e5', 'g1f3', 'f7f5', 'f3e5', 'd8f6', 'd2d4', 'd7d6'] });
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.openingLog': [g('2026-12-01'), g('2026-12-08')] });
  await open(page, 'trenink/repertoar');
  const dev = page.locator('.devs li', { hasText: 'tenhle tah v repertoáru nemáš' });
  await expect(dev).toContainText('Po 1.e4 e5 2.Jf3 přišlo 2…f5');
  await dev.getByRole('link', { name: 'Přidat odpověď do repertoáru' }).click();
  await expect.poll(() => hash(page)).toBe('/trenink/repertoar/nova?tahy=e2e4.e7e5.g1f3.f7f5&barva=w&zdroj=odchylka');
  await expect(page.locator('main h1')).toHaveText('Odpověď na soupeřův tah');
  await boardReady(page);
  await expect(page.getByLabel('Tahy varianty').locator('.mv')).toHaveText(['1.e4', 'e5', '2.Jf3', 'f5']);
  await expect(page.getByLabel('bílými')).toBeChecked();

  // návrh trenéra: zelená šipka a tlačítko „Přijmout návrh“
  const accept = page.getByRole('button', { name: 'Přijmout návrh' });
  await expect(accept).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('.hint')).toContainText(/Trenér navrhuje 3\./);
  await expect.poll(() => arrows(page, 'green'), { timeout: 3000 }).toHaveLength(1);
  await accept.click();
  await expect(page.getByLabel('Tahy varianty').locator('.mv')).toHaveCount(5);
  await page.getByLabel('Název varianty').fill('Proti lotyšskému gambitu');
  await page.getByRole('button', { name: 'Uložit variantu' }).click();
  await expect.poll(() => hash(page)).toBe('/trenink/repertoar');
  const stored = await ls(page, 'sachmat.repCustom');
  expect(stored.lines[0]).toMatchObject({ name: 'Proti lotyšskému gambitu', side: 'w' });
  expect(stored.lines[0].moves.slice(0, 4)).toEqual(['e4', 'e5', 'Nf3', 'f5']);
  expect(stored.lines[0].moves).toHaveLength(5);
  // partie podle nové varianty už soupeřovou odchylkou není
  await expect(page.locator('.manage li')).toHaveCount(1);
  await expect(dev).toHaveCount(0);
});
