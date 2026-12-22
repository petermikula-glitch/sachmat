// První kroky pro úplné začátečníky: jedna figura na šachovnici, úkol „dojdi na hvězdu“ / „seber figuru“.
import { test, expect, open, hash, ls, squareCenter, pieceAt, clickMove } from './helpers';

async function tap(page: import('@playwright/test').Page, sq: string) {
  const [x, y] = await squareCenter(page, sq);
  await page.mouse.click(x, y);
}

test('úvodní průvodce: „Šachy teprve poznávám“ vede rovnou na první kroky; věž dojde na hvězdu', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
  });
  await open(page);
  const ob = page.getByRole('dialog');
  await ob.locator('.levels button', { hasText: 'Šachy teprve poznávám' }).click();
  await ob.getByRole('button', { name: 'Naučit se tahy figur' }).click();
  await expect.poll(() => hash(page)).toBe('/prvni-kroky');
  // nejslabší soupeř a nejlehčí úlohy
  expect((await ls(page, 'sachmat.settings')).level).toBe(0);
  expect((await ls(page, 'sachmat.stats')).puzzleRating).toBe(600);

  await page.getByTestId('steps-next').click();
  await expect.poll(() => hash(page)).toBe('/prvni-kroky/r1');
  await expect(page.locator('main h1')).toHaveText('Dojdi věží na hvězdu.');
  await page.locator('cg-board').waitFor();
  // šikmo věž nemůže: úloha to řekne a nic se nestane
  await tap(page, 'b2');
  await expect(page.getByTestId('step-status')).toContainText('Sem věží nemůžeš');
  expect(await pieceAt(page, 'a1')).toMatch(/white rook/);
  // po sloupci na hvězdu
  await tap(page, 'a6');
  await expect(page.getByTestId('step-done')).toContainText('Hotovo!');
  await expect(page.getByTestId('step-done')).toContainText('★★★');
  expect(await ls(page, 'sachmat.firstSteps')).toEqual({ r1: 3 });
  await page.getByRole('link', { name: 'Další úloha →' }).click();
  await expect.poll(() => hash(page)).toBe('/prvni-kroky/r2');
});

test('pěšec bere šikmo a na poslední řadě se promění; přehled ukazuje postup', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
    localStorage.setItem('sachmat.firstSteps', JSON.stringify({ r1: 3, r2: 2, r3: 3 }));
  });
  await open(page, 'prvni-kroky');
  // věž je hotová, na řadě je střelec
  await expect(page.locator('.units li').first()).toContainText('✓ Věž');
  await expect(page.getByTestId('steps-next')).toContainText('Pokračovat: Střelec');

  await open(page, 'prvni-kroky/p2');
  await page.locator('cg-board').waitFor();
  await tap(page, 'd5');
  await expect.poll(() => pieceAt(page, 'd5')).toMatch(/white pawn/);
  await tap(page, 'd6');
  await expect(page.getByTestId('step-done')).toContainText('★★★');

  await open(page, 'prvni-kroky/p3');
  await page.locator('cg-board').waitFor();
  await tap(page, 'a8');
  await expect(page.locator('main')).toContainText('Pěšec se proměnil v dámu.');
  await expect.poll(() => pieceAt(page, 'a8')).toMatch(/white queen/);
  await tap(page, 'h8');
  await expect(page.getByTestId('step-done')).toBeVisible();
});

test('šach, mat a pat: odpovědi tlačítkem i tahem, špatná odpověď dostane radu', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
  });
  // je král v šachu? – napoprvé správně
  await open(page, 'prvni-kroky/s1');
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Ano, je v šachu' }).click();
  await expect(page.getByTestId('rule-done')).toContainText('Správně napoprvé');
  await expect(page.locator('main')).toContainText('Věž na e2 míří po sloupci e');
  await page.getByRole('link', { name: 'Další úloha →' }).click();
  await expect.poll(() => hash(page)).toBe('/prvni-kroky/s2');

  // mat, nebo pat? – nejdřív špatně, pak správně
  await open(page, 'prvni-kroky/m2');
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Mat', exact: true }).click();
  await expect(page.getByTestId('rule-hint')).toContainText('Je král v šachu?');
  await page.getByRole('button', { name: 'Pat', exact: true }).click();
  await expect(page.getByTestId('rule-done')).toHaveText('Správně.');

  // zakryj šach: uhnutí králem je taky cesta, ale chce se zakrytí
  await open(page, 'prvni-kroky/z2');
  await page.locator('cg-board').waitFor();
  await clickMove(page, 'e1', 'f1');
  await expect(page.getByTestId('rule-hint')).toContainText('To je taky cesta ze šachu (uhni králem)');
  await expect.poll(() => pieceAt(page, 'e1')).toMatch(/white king/);
  await clickMove(page, 'd2', 'e3');
  await expect(page.getByTestId('rule-done')).toBeVisible();

  // mat jedním tahem
  await open(page, 'prvni-kroky/j1');
  await page.locator('cg-board').waitFor();
  await clickMove(page, 'a1', 'a8');
  await expect(page.getByTestId('rule-done')).toContainText('Správně napoprvé');
  expect(await ls(page, 'sachmat.firstSteps')).toEqual({ s1: 3, m2: 1, z2: 1, j1: 3 });

  // přehled ukazuje obě části
  await open(page, 'prvni-kroky');
  await expect(page.locator('main h2')).toHaveText('Šach, mat a pat');
  await expect(page.locator('.units li', { hasText: 'Mat jedním tahem' })).toContainText('1 / 3');
});
