// Cvičení „Rychlý sken“ a „Jak to skončí?“: celé (krátké) kolo nad pevnou sadou úloh, souhrn a uložení výsledku.
import type { Page } from '@playwright/test';
import type { Square } from 'chess.js';
import { test, expect, seed, open, ls, squareCenter, boardReady, boardInView, pieceAt } from './helpers';
import { scanAnswers, tappable } from '../src/lib/scan';

// Pevná sada úloh místo základního výběru (formát public/data/lichess-puzzles.json: id, pozice, tahy, rating, témata).
// Tři pozice pro sken (úlohy na jeden tah – do „Jak to skončí?“ se nehodí) a dvě ručně ověřené varianty,
// které mají na sken málo figur – méně než 14 (viz tests/lineend.test.ts).
const FIXTURE = [
  ['9uDOU', '5rk1/5Qpp/8/2n1p3/pq2P3/1B6/P4PP1/3R2K1 b - - 0 28', 'g8h8 f7f8', 599, 'mate mateIn1 oneMove'],
  ['nR9IL', 'r2qkbnr/p2b1p1p/1pn1p1p1/2p1P3/3pNP2/3P1N2/PPPBB1PP/R2QK2R b KQkq - 1 9', 'g8e7 e4d6', 609, 'mate mateIn1 oneMove'],
  ['LGvbu', 'r4kr1/pp3p1p/4pp2/3p1B2/3P3q/2P5/PP2QP2/R3R2K w - - 0 23', 'f5h3 h4h3', 621, 'mate mateIn1 oneMove'],
  ['br', '3r2k1/4qppp/8/8/8/8/3R1PPP/3R2K1 b - - 0 1', 'e7e8 d2d8 e8d8 d1d8', 1400, 'backRankMate mateIn2'],
  ['lq', '3r3k/5p2/8/8/2B5/8/PP6/3Q2K1 b - - 0 1', 'h8g8 c4f7 g8f7 d1d5', 1500, 'sacrifice'],
];

/** Snímky obrazovky pro kontrolu rozvržení – jen když je nastavená proměnná SHOTS (složka). */
async function shot(page: Page, name: string) {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
}

/** Stránka nepřetéká do šířky (telefon 402 px). */
async function noOverflow(page: Page) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(w[0], 'vodorovné přetečení').toBeLessThanOrEqual(w[1]);
}

async function useFixture(page: Page) {
  await page.route('**/data/lichess-puzzles.json', (r) => r.fulfill({ json: FIXTURE }));
}

async function tap(page: Page, sq: string) {
  const [x, y] = await squareCenter(page, sq);
  await page.mouse.click(x, y);
}

const scan = (page: Page) => page.locator('section.scan');
const SQUARES = [...'abcdefgh'].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}` as Square));

async function currentFen(page: Page): Promise<string> {
  await expect(scan(page)).toHaveAttribute('data-phase', 'scan');
  return (await scan(page).getAttribute('data-fen'))!;
}

test('Rychlý sken: kolo „Nekryté figury“ – přesně, s omylem a po vypršení času', async ({ page }) => {
  test.slow();
  await seed(page);
  await useFixture(page);
  await open(page, 'trenink');
  // ve skupině Pozornost je sken mezi dalšími cvičeními (sbalené pod „Další“)
  await page.locator('details.rest > summary').first().click();
  await page.getByRole('link', { name: /Rychlý sken/ }).click();
  await expect(page.locator('main h1')).toHaveText('Rychlý sken');
  await page.getByRole('radio', { name: /Nekryté figury/ }).click();
  await page.getByRole('radio', { name: '5 s', exact: true }).click();
  await shot(page, 'sken-nastaveni');
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);

  // 1) všechny nekryté figury → přesně
  let fen = await currentFen(page);
  let answers = scanAnswers(fen, 'nekryte');
  await boardInView(page);
  for (const sq of answers) await tap(page, sq);
  await expect(page.getByRole('button', { name: `Hotovo (${answers.length})` })).toBeVisible();
  await shot(page, 'sken-behem');
  await noOverflow(page);
  await page.getByRole('button', { name: /^Hotovo/ }).click();
  await expect(scan(page)).toHaveAttribute('data-phase', 'result');
  await expect(page.locator('.side')).toContainText('Přesně – všechno sedí');
  await page.getByRole('button', { name: 'Další pozice' }).click();

  // 2) jen jedna krytá figura (omyl), nekryté přehlédnuté
  fen = await currentFen(page);
  answers = scanAnswers(fen, 'nekryte');
  const covered = SQUARES.find((sq) => tappable(fen, 'nekryte', sq) && !answers.includes(sq))!;
  await boardInView(page);
  // ťuknutí na pěšce, krále nebo prázdné pole se nepočítá
  await tap(page, SQUARES.find((sq) => !tappable(fen, 'nekryte', sq))!);
  await tap(page, covered);
  await expect(page.getByRole('button', { name: 'Hotovo (1)' })).toBeVisible();
  await page.getByRole('button', { name: /^Hotovo/ }).click();
  await expect(page.locator('.side')).toContainText(`Našel jsi 0 z ${answers.length}, omylem 1`);
  await expect(page.locator('.lines li.wrong')).toContainText(/je kryt[áý]:/);
  await expect(page.locator('.lines li.missed')).toHaveCount(answers.length);
  await expect(page.locator('.lines li.missed').first()).toContainText('nikdo');
  await shot(page, 'sken-vysledek-pozice');
  await noOverflow(page);
  await page.getByRole('button', { name: 'Další pozice' }).click();

  // 3) nic neoznačím a nechám vypršet čas
  await currentFen(page);
  await expect(page.locator('.timer')).toContainText('Čas vypršel', { timeout: 10_000 });
  await expect(scan(page)).toHaveAttribute('data-phase', 'result');
  await page.getByRole('button', { name: 'Výsledek' }).click();

  await expect(page.locator('main')).toContainText('Bez chyby 1 z 3 pozic');
  await shot(page, 'sken-souhrn');
  const saved = await ls(page, 'sachmat.scan');
  expect(saved).toMatchObject({ sessions: 1, positions: 3, perfect: 1, wrong: 1, last: 'nekryte-5' });
  // neúplné kolo (3 pozice z 10) rekord nezakládá
  expect(saved.best).toEqual({});
  expect(saved.log).toHaveLength(1);
  expect(saved.seen.sort()).toEqual(['9uDOU', 'LGvbu', 'nR9IL']);
  // cvičení pozornosti se počítá do dnešních rozhodnutí
  const drill = await ls(page, 'sachmat.drill');
  expect(Object.values(drill.days as Record<string, { ok: number; fail: number }>)[0]).toMatchObject({ ok: 1, fail: 2 });
});

test('Rychlý sken: kolo „Kdo může útočit“ bez chyby', async ({ page }) => {
  test.slow();
  await seed(page);
  await useFixture(page);
  await open(page, 'trenink/sken');
  await page.getByRole('radio', { name: /Kdo může útočit/ }).click();
  await page.getByRole('radio', { name: '15 s' }).click();
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  for (let i = 0; i < 3; i++) {
    const fen = await currentFen(page);
    const answers = scanAnswers(fen, 'utok');
    await boardInView(page);
    for (const sq of answers) await tap(page, sq);
    await page.getByRole('button', { name: `Hotovo (${answers.length})` }).click();
    await expect(page.locator('.side')).toContainText('Přesně');
    // u nalezených figur je vidět, čím berou nebo šachují (česká notace)
    await expect(page.locator('.lines li.found').first()).toContainText(/[KDVSJ]?x?[a-h][1-8]/);
    await page.getByRole('button', { name: i < 2 ? 'Další pozice' : 'Výsledek' }).click();
  }
  await expect(page.locator('main')).toContainText('Bez chyby 3 z 3 pozic');
  expect(await ls(page, 'sachmat.scan')).toMatchObject({ sessions: 1, perfect: 3, last: 'utok-15' });
  // volba se pamatuje
  await page.getByRole('button', { name: 'Změnit nastavení' }).click();
  await expect(page.getByRole('radio', { name: /Kdo může útočit/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: '15 s' })).toHaveAttribute('aria-checked', 'true');
});

test('Jak to skončí?: kolo dvou variant – odpovědi, odhalení konečné pozice, souhrn', async ({ page }) => {
  test.slow();
  await seed(page);
  await useFixture(page);
  await open(page, 'trenink/propocet');
  await page.getByRole('link', { name: /Jak to skončí\?/ }).click();
  await expect(page.locator('main h1')).toHaveText('Jak to skončí?');
  await boardReady(page);
  const section = page.locator('section.lineend');
  const q = (id: string) => page.locator(`fieldset[data-q="${id}"]`);

  // 1) mat na poslední řadě – všechno správně
  await expect(section).toHaveAttribute('data-task', 'br');
  await expect(page.locator('.line')).toHaveText(/1\.\s*Vxd8\s*Dxd8\s*2\.\s*Vxd8#/);
  // výchozí pozice: na d8 stojí černá věž, konec varianty není vidět
  expect(await pieceAt(page, 'd8')).toBe('black rook');
  const show = page.getByRole('button', { name: /Odpověz na všechny otázky|Ukázat konec varianty/ });
  await expect(show).toBeDisabled();
  await q('material').getByRole('button', { name: 'Bílý má o 5 bodů víc (≈ věž)' }).click();
  await q('end').getByRole('button', { name: 'Mat', exact: true }).click();
  await shot(page, 'konec-otazky');
  await noOverflow(page);
  await q('hang').getByRole('button', { name: 'Nic nevisí' }).click();
  await page.getByRole('button', { name: 'Ukázat konec varianty' }).click();
  await expect(page.locator('.side')).toContainText('Konec varianty jsi viděl přesně.');
  await expect(page.locator('fieldset .good-text')).toHaveCount(3);
  await boardInView(page);
  await expect.poll(() => pieceAt(page, 'd8')).toBe('white rook');
  await expect.poll(() => pieceAt(page, 'd1')).toBe('');
  // přehrání varianty od začátku
  await page.getByRole('button', { name: 'Na začátek' }).click();
  await expect.poll(() => pieceAt(page, 'd1')).toBe('white rook');
  await page.getByRole('button', { name: 'O tah dál' }).click();
  await expect(page.locator('.line .cur')).toHaveText('Vxd8');
  await page.getByRole('button', { name: 'Další varianta' }).click();

  // 2) šach, ne mat, a visící dáma – materiál špatně
  await expect(section).toHaveAttribute('data-task', 'lq');
  await expect(page.locator('.line')).toHaveText(/1\.\s*Sxf7\+\s*Kxf7\s*2\.\s*Dd5\+/);
  await q('material').getByRole('button', { name: 'Bílý má o 8 bodů víc' }).click();
  await q('end').getByRole('button', { name: 'Šach, ale ne mat' }).click();
  await q('hang').getByRole('button', { name: 'Dáma d5' }).click();
  await page.getByRole('button', { name: 'Ukázat konec varianty' }).click();
  await expect(q('material').locator('.bad-text')).toContainText('Na konci: bílý má o 6 bodů víc');
  await expect(q('material').locator('button.right')).toHaveText('Bílý má o 6 bodů víc');
  await expect(q('hang').locator('.good-text')).toContainText('Dáma d5 visí: napadá ji věž d8');
  await boardInView(page);
  await expect.poll(() => pieceAt(page, 'd5')).toBe('white queen');
  await shot(page, 'konec-odhaleni');
  await noOverflow(page);
  await page.getByRole('button', { name: 'Výsledek' }).click();

  await expect(page.locator('main')).toContainText('Celá varianta správně: 1 z 2');
  await expect(page.locator('main')).toContainText('Správné odpovědi: 5 z 6');
  await expect(page.locator('main')).toContainText('Materiál: 1 z 2');
  await shot(page, 'konec-souhrn');
  const saved = await ls(page, 'sachmat.lineend');
  expect(saved).toMatchObject({ best: 0, sessions: 1, lines: 2, perfect: 1, questions: 6, correct: 5 });
  expect(saved.byKind.material).toEqual({ ok: 1, n: 2 });
  expect(saved.log).toHaveLength(1);
  expect(saved.seen.sort()).toEqual(['br', 'lq']);
});
