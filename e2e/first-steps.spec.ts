// První kroky pro úplné začátečníky: jedna figura na šachovnici, úkol „dojdi na hvězdu“ / „seber figuru“.
import { test, expect, open, hash, ls, squareCenter, pieceAt, clickMove, arrows } from './helpers';
import type { Page } from '@playwright/test';
import { Chess } from 'chess.js';
import { RULE_TASKS, matingMoves, escapeWay } from '../src/lib/firstRules';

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
  await expect(page.locator('main h2')).toHaveText(['Šach, mat a pat', 'Zvláštní tahy a hodnota figur', 'Šachovnice, zápis a remízy', 'Závěrečná zkouška', 'První partie']);
  await expect(page.locator('.units li', { hasText: 'Mat jedním tahem' })).toContainText('1 / 3');
});

test('zvláštní tahy a hodnota figur: rošáda, braní mimochodem, proměna, výhodná výměna', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
  });
  // malá rošáda: jiný tah králem dostane radu, správný tah přesune i věž
  await open(page, 'prvni-kroky/o1');
  await page.locator('cg-board').waitFor();
  await clickMove(page, 'e1', 'f1');
  await expect(page.getByTestId('rule-hint')).toContainText('Rošáda se hraje králem');
  await clickMove(page, 'e1', 'g1');
  await expect(page.getByTestId('rule-done')).toBeVisible();
  await expect.poll(() => pieceAt(page, 'f1')).toMatch(/white rook/);
  await expect.poll(() => pieceAt(page, 'g1')).toMatch(/white king/);

  // přes napadené pole král nesmí
  await open(page, 'prvni-kroky/o3');
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Ne, nesmí' }).click();
  await expect(page.locator('main')).toContainText('přes napadené pole král nesmí');

  // braní mimochodem: černý pěšec zmizí
  await open(page, 'prvni-kroky/x1');
  await page.locator('cg-board').waitFor();
  await clickMove(page, 'e5', 'd6');
  await expect(page.getByTestId('rule-done')).toBeVisible();
  await expect.poll(() => pieceAt(page, 'd5')).toBe('');

  // proměna v dámu
  await open(page, 'prvni-kroky/x2');
  await page.locator('cg-board').waitFor();
  await clickMove(page, 'a7', 'a8');
  await expect(page.getByTestId('rule-done')).toBeVisible();
  await expect.poll(() => pieceAt(page, 'a8')).toMatch(/white queen/);

  // hodnota figur: špatná odpověď připomene tabulku, správná vysvětlí
  await open(page, 'prvni-kroky/h4');
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Ano, vyplatí' }).click();
  await expect(page.getByTestId('rule-hint')).toContainText('pěšec 1, jezdec 3, střelec 3, věž 5, dáma 9');
  await page.getByRole('button', { name: 'Ne, nevyplatí' }).click();
  await expect(page.locator('main')).toContainText('ztratíš dámu za 9');
  // otázka bez pozice nemá šachovnici
  await open(page, 'prvni-kroky/h1');
  await expect(page.locator('main h1')).toHaveText('Která figura má větší hodnotu?');
  await expect(page.locator('cg-board')).toHaveCount(0);
});

test('názvy polí a zápis tahů: ťuknutí na pole, bez popisků, výběr zápisu se šipkou', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
  });
  await open(page, 'prvni-kroky/a1');
  await page.locator('cg-board').waitFor();
  await tap(page, 'd4');
  await expect(page.getByTestId('rule-hint')).toContainText('To je pole d4');
  await tap(page, 'e4');
  await expect(page.getByTestId('rule-done')).toBeVisible();

  // třetí úloha je bez popisků na okraji šachovnice
  await open(page, 'prvni-kroky/a3');
  await page.locator('cg-board').waitFor();
  await expect(page.locator('.cg-wrap coords')).toHaveCount(0);
  await tap(page, 'h8');
  await expect(page.getByTestId('rule-done')).toContainText('Správně napoprvé');

  // zápis tahu: šipka ukazuje tah, vybírá se ze tří zápisů
  await open(page, 'prvni-kroky/t3');
  await page.locator('cg-board').waitFor();
  await expect.poll(async () => (await arrows(page, 'green')).map((a) => a.orig + a.dest)).toEqual(['e4d5']);
  await page.getByRole('button', { name: 'exd5', exact: true }).click();
  await expect(page.locator('main')).toContainText('sloupec, ze kterého bere');

  // remíza: král a střelec mat nedají
  await open(page, 'prvni-kroky/d2');
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Ne', exact: true }).click();
  await expect(page.locator('main')).toContainText('nedostatek materiálu');
});

test('nováček: První kroky jsou stupeň 0 na Cestě a první krok dnešního plánu; první partie nastaví nejslabšího soupeře', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    // volba „Šachy teprve poznávám“: nejlehčí úlohy, nic odehráno; věž už má za sebou
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true, level: 0 }));
    localStorage.setItem('sachmat.stats', JSON.stringify({ puzzleRating: 600, gameRating: 600, gameRatingBasis: 'naostro' }));
    localStorage.setItem('sachmat.firstSteps', JSON.stringify({ r1: 3, r2: 3, r3: 2 }));
  });
  await open(page, 'cesta');
  const now = page.getByTestId('path-now');
  await expect(now).toContainText('Stupeň 0: První kroky');
  await expect(now).toContainText('Hotovo 1 z 16');
  await expect(now.getByRole('link', { name: /Na řadě: Střelec/ })).toHaveAttribute('href', '#/prvni-kroky/b1');

  // dnešní plán začíná Prvními kroky
  await open(page);
  await expect(page.locator('.card.plan')).toContainText('První kroky: Střelec');

  // první partie: s trenérem proti nejslabšímu soupeři
  await open(page, 'prvni-kroky');
  const card = page.getByTestId('first-game');
  await expect(card).toContainText('Pěšcem do středu.');
  await card.getByRole('button', { name: 'Zahrát první partii' }).click();
  await expect.poll(() => hash(page)).toBe('/hra?rezim=trener');
  const s = await ls(page, 'sachmat.settings');
  expect(s).toMatchObject({ level: 0, opponentStyle: 'engine', guard: 'mistake' });
  // v partii běží živý seznam tří zásad (odškrtávání podle tahů hlídá tests/firstGame.test.ts)
  const list = page.getByTestId('opening-checklist');
  await expect(list).toContainText('○ Pěšcem do středu');
  await expect(list).toContainText('Vyveď jezdce a střelce (0 / 3)');
});

/** Vyřeší úlohu na pravidla, která je právě na obrazovce (podle jejího id a dat aplikace). */
async function solveRule(page: Page) {
  const id = await page.locator('.rule-play').getAttribute('data-task');
  const t = RULE_TASKS.find((x) => x.id === id)!;
  const btn = (name: string | RegExp) => page.locator('.rule-play').getByRole('button', { name, exact: typeof name === 'string' }).click();
  if (t.kind === 'check') await btn(t.answer ? 'Ano, je v šachu' : 'Ne, není');
  else if (t.kind === 'castle') await btn(t.answer ? 'Ano, smí' : 'Ne, nesmí');
  else if (t.kind === 'verdict') await btn(t.answer === 'mat' ? 'Mat' : t.answer === 'pat' ? 'Pat' : 'Jen šach');
  else if (t.kind === 'choice') await btn(t.options[t.answer]);
  else if (t.kind === 'square') {
    await page.locator('cg-board').waitFor();
    await tap(page, t.target);
  } else {
    const uci =
      t.kind === 'move'
        ? t.accept[0]
        : t.kind === 'mate1'
          ? matingMoves(t.fen)[0]
          : new Chess(t.fen).moves({ verbose: true }).map((m) => m.from + m.to).find((u) => escapeWay(t.fen, u) === t.way)!;
    await page.locator('cg-board').waitFor();
    await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
  }
  await expect(page.getByTestId('rule-done')).toBeVisible();
}

test('závěrečná zkouška: patnáct úloh, výsledek a nejlepší skóre v přehledu', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__e2e_seeded')) return;
    sessionStorage.setItem('__e2e_seeded', '1');
    localStorage.clear();
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
  });
  await open(page, 'prvni-kroky');
  await page.getByTestId('exam-card').getByRole('link', { name: 'Spustit zkoušku' }).click();
  for (let k = 0; k < 15; k++) {
    await expect(page.getByTestId('exam-progress')).toContainText(`úloha ${k + 1} z 15`);
    await solveRule(page);
    await page.getByRole('button', { name: k < 14 ? 'Další úloha →' : 'Vyhodnotit zkoušku' }).click();
  }
  const res = page.getByTestId('exam-result');
  await expect(res).toContainText('Zkouška splněna!');
  await expect(res).toContainText('15 z 15 napoprvé');
  await expect(res.getByRole('button', { name: 'Zahrát první partii' })).toBeVisible();
  expect((await ls(page, 'sachmat.firstSteps')).zkouska).toBe(15);
  await open(page, 'prvni-kroky');
  await expect(page.getByTestId('exam-card')).toContainText('Tvůj nejlepší výsledek: 15 z 15 – splněno ✓');
});
