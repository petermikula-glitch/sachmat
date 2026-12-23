// Úlohy v režimu „Zapiš celou variantu“ a cvičení „Ubraň horší pozici“.
// Úloha i pozice jsou napodobené (page.route), engine je skutečný Stockfish v prohlížeči.
import { Chess } from 'chess.js';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, ls, boardReady, boardInView, clickMove, pieceAt, arrows } from './helpers';

// Lichess 07CoK (rating posunutý do pásma „taktiky dne“): po 1… c4 vazba 2. Sb4 Dxb4 3. Dxb4+.
// Místní Stockfish (hloubka 20) po 2. Sb4: …Dxb4 +9,0 · …Je4 +9,2 (stejně dobrá obrana) · …Jg8 vynucený mat (horší obrana).
const PUZZLE = ['07CoK', '5k1r/1p1n1pp1/p2q1n1p/2pp4/P2P4/5N2/1PPB1PPP/R3Q1K1 b - - 0 18', 'c5c4 d2b4 d6b4 e1b4', 1300, 'crushing middlegame pin short'];

async function openPuzzle(page: Page, lineMode = true) {
  await page.route('**/data/lichess-puzzles.json', (r) => r.fulfill({ json: [PUZZLE] }));
  await seed(page, { 'sachmat.settings': { onboarded: true, puzzleLine: lineMode } });
  await open(page, 'ulohy/dnes');
  await boardReady(page);
}

/** Zapíše variantu tahy na šachovnici (obě strany) a zamkne ji. */
async function writeLine(page: Page, moves: string[]) {
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Zapiš celou variantu za bílého' })).toBeVisible();
  // soupeřův úvodní tah 1… c4 už je na šachovnici
  await expect.poll(() => pieceAt(page, 'c4')).toMatch(/black pawn/);
  for (const [i, u] of moves.entries()) {
    await boardInView(page);
    await clickMove(page, u.slice(0, 2), u.slice(2, 4));
    await expect(main.locator('.moves.line .ply')).toHaveCount(i + 1);
  }
}

/** Úlohu po zamčení vyřeší tahy řešení (odpověď soupeře zahraje aplikace). */
async function solve(page: Page) {
  await boardInView(page);
  await clickMove(page, 'd2', 'b4');
  await expect.poll(() => pieceAt(page, 'b4')).toMatch(/black queen/);
  await clickMove(page, 'e1', 'b4');
  await expect(page.locator('main').getByRole('heading', { name: /Vyřešeno/ })).toBeVisible();
}

test('zapsaná varianta: celé správně, přeneseno do statistiky a profilu', async ({ page }) => {
  await openPuzzle(page);
  const main = page.locator('main');
  // režim je zapnutý přepínačem nad úlohou; dokud se zapisuje, nápověda není
  await expect(main.getByLabel(/Zapiš celou variantu/)).toBeChecked();
  await expect(main.getByRole('button', { name: /Nápověda/ })).toHaveCount(0);
  await writeLine(page, ['d2b4', 'd6b4']);
  await expect(main).toContainText('Teď zadáváš: svůj tah');
  // poslední tah napsaný textem (česká písmena)
  await main.getByLabel('Tahy varianty textem').fill('Dxb4+');
  await main.getByRole('button', { name: 'Přidat' }).click();
  await expect(main.locator('.moves.line')).toHaveText(/^\s*1\.\s*Sb4\s*Dxb4\s*2\.\s*Dxb4\+\s*$/);
  await main.getByRole('button', { name: 'Zamknout variantu a hrát' }).click();
  // šachovnice je zpátky ve výchozí pozici a zamčená varianta zůstane vidět
  await expect.poll(() => pieceAt(page, 'd2')).toMatch(/white bishop/);
  await expect(main.locator('.locked')).toContainText('Sb4');
  await expect(main.getByRole('button', { name: /Nápověda/ })).toBeVisible();
  await solve(page);
  await expect(main.locator('.calc')).toContainText('Výpočet sedí');
  await expect(main.locator('.calc')).toContainText('Celou variantu jsi spočítal správně.');
  await expect.poll(() => ls(page, 'sachmat.lineCalc')).toEqual({ total: 1, ok: 1, own: 0, reply: 0, short: 0, fair: 0 });
  await expect(main).toContainText('Zapsané varianty – celá varianta správně: 1 z 1 (100 %).');
  // úloha sama se počítá jako obvykle
  expect((await ls(page, 'sachmat.stats'))?.puzzlesSolved).toBe(1);

  await open(page, 'pokrok');
  await expect(page.locator('main')).toContainText('Propočet celé varianty. Celá varianta správně: 1 z 1 (100 %)');
});

test('zapsaná varianta: soupeř se brání jinak (horší obrana) – rozdíl ověří engine', async ({ page }) => {
  test.slow();
  await openPuzzle(page);
  const main = page.locator('main');
  await writeLine(page, ['d2b4', 'f6g8', 'b4d6']);
  await main.getByRole('button', { name: 'Zamknout variantu a hrát' }).click();
  await solve(page);
  const calc = main.locator('.calc');
  await expect(calc).toContainText('Soupeř se brání jinak', { timeout: 30_000 });
  await expect(calc).toContainText('Tvůj výpočet se rozešel v 1. tahu: počítal jsi s odpovědí soupeře …Jg8, ale soupeř zahraje …Dxb4.');
  await expect(calc).toContainText(/Tahle obrana je pro soupeře (výrazně lepší|lepší asi o)/);
  // v zapsané variantě je chybný tah přeškrtnutý
  await expect(calc.locator('.wrong')).toHaveText('Jg8');
  await expect.poll(() => ls(page, 'sachmat.lineCalc')).toMatchObject({ total: 1, ok: 0, reply: 1 });
  await expect(main).toContainText('nejčastěji se rozchází: odpověď soupeře');
});

test('zapsaná varianta: stejně dobrá obrana soupeře není chyba', async ({ page }) => {
  test.slow();
  await openPuzzle(page);
  const main = page.locator('main');
  await writeLine(page, ['d2b4', 'f6e4', 'b4d6']);
  await main.getByRole('button', { name: 'Zamknout variantu a hrát' }).click();
  await solve(page);
  const calc = main.locator('.calc');
  await expect(calc).toContainText('Výpočet sedí', { timeout: 30_000 });
  await expect(calc).toContainText('V 1. tahu jsi počítal s obranou …Je4, řešení pokračuje …Dxb4. Podle motoru je tvoje obrana pro soupeře stejně dobrá');
  await expect.poll(() => ls(page, 'sachmat.lineCalc')).toMatchObject({ total: 1, ok: 1, fair: 1 });
});

test('zapsaná varianta: výpočet skončil předčasně; přepínač se pamatuje', async ({ page }) => {
  await openPuzzle(page);
  const main = page.locator('main');
  await writeLine(page, []);
  // text s chybou: přečtený tah zůstane, nepřečtený zbytek čeká na opravu
  await main.getByLabel('Tahy varianty textem').fill('Sb4 Dxe1');
  await main.getByRole('button', { name: 'Přidat' }).click();
  await expect(main.getByRole('alert')).toContainText('„Dxe1“ tu nejde zahrát (na řadě je tah soupeře)');
  await expect(main.getByLabel('Tahy varianty textem')).toHaveValue('Dxe1');
  await expect(main.locator('.moves.line .ply')).toHaveCount(1);
  await main.getByRole('button', { name: 'Zamknout variantu a hrát' }).click();
  await solve(page);
  const calc = main.locator('.calc');
  await expect(calc).toContainText('Výpočet skončil předčasně');
  await expect(calc).toContainText('Co jsi zapsal, sedí, ale řešení pokračuje dál: 1… Dxb4 2. Dxb4+.');
  await expect.poll(() => ls(page, 'sachmat.lineCalc')).toMatchObject({ total: 1, ok: 0, short: 1 });

  // vypnutí režimu se uloží do nastavení (a synchronizuje s ním)
  await main.getByLabel(/Zapiš celou variantu/).uncheck();
  await expect.poll(async () => (await ls(page, 'sachmat.settings'))?.puzzleLine).toBe(false);
});

test('bez režimu se úloha řeší jako dřív; zapnutím před prvním tahem se začne zapisovat', async ({ page }) => {
  await openPuzzle(page, false);
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Najdi nejlepší tah za bílého' })).toBeVisible();
  await main.getByLabel(/Zapiš celou variantu/).check();
  await expect(main.getByRole('heading', { name: 'Zapiš celou variantu za bílého' })).toBeVisible();
  // jednu úlohu jde vyřešit i bez zápisu
  await main.getByRole('button', { name: 'Tuhle úlohu bez zápisu' }).click();
  await solve(page);
  await expect(main.locator('.calc')).toHaveCount(0);
  expect(await ls(page, 'sachmat.lineCalc')).toBeNull();
});

// ---------- Ubraň horší pozici ----------

/** Rozestavení figur z obrazovky (první část FEN). */
function placement(page: Page): Promise<string> {
  return page.evaluate(() => {
    const board = document.querySelector('cg-board')!.getBoundingClientRect();
    const size = board.width / 8;
    const black = document.querySelector('.cg-wrap')!.classList.contains('orientation-black');
    const letter: Record<string, string> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
    const grid: string[][] = Array.from({ length: 8 }, () => Array<string>(8).fill(''));
    for (const p of document.querySelectorAll('cg-board piece:not(.ghost):not(.fading)')) {
      const r = p.getBoundingClientRect();
      let file = Math.round((r.left - board.left) / size);
      let row = Math.round((r.top - board.top) / size);
      if (black) {
        file = 7 - file;
        row = 7 - row;
      }
      const [color, role] = p.className.split(' ');
      if (grid[row]?.[file] !== undefined) grid[row][file] = color === 'white' ? letter[role].toUpperCase() : letter[role];
    }
    return grid.map((row) => row.map((c) => c || '1').join('').replace(/1+/g, (m) => String(m.length))).join('/');
  });
}

const position = (id: string, fen: string, cp: number, best: string, phase = 'koncovka') => ({ id, fen, cp, best, phase });

async function openDefend(page: Page, pos: ReturnType<typeof position>, data: Record<string, unknown> = {}) {
  await page.route('**/data/defend.json', (r) => r.fulfill({ json: { positions: [pos] } }));
  // databáze koncovek se v testu neptáme
  await page.route('https://tablebase.lichess.ovh/**', (r) => r.abort());
  await seed(page, { 'sachmat.settings': { onboarded: true }, ...data });
  await open(page, 'trenink/obrana');
  const main = page.locator('main');
  await expect(main.locator('h1')).toHaveText('Ubraň horší pozici');
  await expect(main).toContainText('Aktivita:');
  await expect(main).toContainText('Hledání protihry:');
  await main.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  return main;
}

test('Ubraň horší pozici: pár tahů s postupem k cíli, vzdání se uloží', async ({ page }) => {
  test.slow();
  // věžovka, černý má pěšce navíc (Stockfish: −1,7, nejlepší 1. Va1); soupeř nejsilnější úrovně, ať výhodu nerozhází
  const main = await openDefend(page, position('vez', 'r5k1/p4ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1', -166, 'c1a1'), {
    'sachmat.stats': { ratedGames: 10, gameRating: 2300, puzzleRating: 2000, gameRatingBasis: 'naostro' },
  });
  await expect(main).toContainText('Vydrž 25 tahů. Teď: 0/25, hodnocení −1,7');
  await expect(main).toContainText('soupeř Úroveň 8');
  const resign = main.getByRole('button', { name: 'Vzdát' });
  const next = main.getByRole('button', { name: 'Další pozice' });
  let played = 0;
  for (const pick of [['c1a1'], ['g1f1', 'h2h3', 'g2g3', 'a1b1']]) {
    const fen = `${await placement(page)} w - - 0 1`;
    const legal = new Set(new Chess(fen).moves({ verbose: true }).map((m) => m.lan));
    const uci = pick.find((u) => legal.has(u))!;
    await boardInView(page);
    await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
    played++;
    await expect(main).toContainText(`Teď: ${played}/25`);
    // soupeř odpoví a hráč je zase na tahu (kdyby engine výhodu přece jen rozházel, cvičení skončí úspěchem)
    await expect
      .poll(async () => (await next.isVisible()) || (await resign.isEnabled().catch(() => false)), { timeout: 30_000 })
      .toBe(true);
    if (await next.isVisible()) break;
  }
  await expect(main.locator('progress')).toHaveAttribute('value', String(played));
  const saved0 = await ls(page, 'sachmat.defend');
  if (await next.isVisible()) {
    // soupeř pustil vyrovnání – i to je úspěch obrany
    await expect(main).toContainText('pozici jsi vyrovnal. Ubráněno!');
    expect(saved0).toMatchObject({ tries: 1, ok: 1, attempts: [{ id: 'vez', ok: true, status: 'equal', moves: played }] });
    return;
  }
  expect(saved0).toBeNull();
  await resign.click();
  await expect(main).toContainText('Vzdal jsi.');
  await expect(next).toBeVisible();
  const saved = await ls(page, 'sachmat.defend');
  expect(saved).toMatchObject({ tries: 1, ok: 0, seen: ['vez'] });
  expect(saved.attempts).toHaveLength(1);
  expect(saved.attempts[0]).toMatchObject({ id: 'vez', ok: false, status: 'lost', moves: 2 });
});

test('Ubraň horší pozici: remíza je úspěch', async ({ page }) => {
  // bílý král sebere posledního pěšce: král proti králi a jezdci je remíza
  const main = await openDefend(page, position('remiza', '7k/8/8/8/3pK3/8/8/1n6 w - - 0 1', -150, 'e4d4'));
  await clickMove(page, 'e4', 'd4');
  await expect(main).toContainText('Remíza (nedostatek materiálu) – ubránil ses!');
  await expect(main.locator('.break')).toHaveCount(0);
  await expect.poll(() => ls(page, 'sachmat.defend')).toMatchObject({ tries: 1, ok: 1 });
  // výsledek je vidět v menu cvičení a na dlaždici v Tréninku
  await page.locator('a.back').click();
  await expect(main).toContainText('Tvoje obrany: ubráněno 1 z 1');
  await expect(main).toContainText('remíza');
  await open(page, 'trenink');
  await expect(page.locator('a.tile[href="#/trenink/obrana"]')).toContainText('ubráněno 1 z 1');
});

test('Ubraň horší pozici: zhroucení ukáže, kde se obrana zlomila, a lepší tah', async ({ page }) => {
  test.slow();
  // dámská koncovka o pěšce hůř; 1. Dc7?? nechá dámu bez ochrany proti De7
  const main = await openDefend(page, position('dama', '6k1/p3qpp1/7p/8/8/8/2Q2PPP/6K1 w - - 0 1', -294, 'h2h4'));
  await clickMove(page, 'c2', 'c7');
  await expect(main).toContainText('– tohle se už udržet nedá.', { timeout: 30_000 });
  const brk = main.locator('.break');
  await expect(brk.getByRole('heading', { name: 'Tady se obrana zlomila' })).toBeVisible();
  await expect(brk).toContainText(/V 1\. tahu: po Dc7 (kleslo hodnocení z −2,9 na −\d|má soupeř vynucený mat \(předtím −2,9\))/);
  await expect(brk).toContainText('Dáma na c7 zůstala bez ochrany.');
  await expect(brk).toContainText('Lepší obrana byla h4.');
  // na šachovnici: pozice před chybou, červeně zahraný tah, zeleně lepší obrana
  await brk.getByRole('button', { name: 'Ukaž to na šachovnici' }).click();
  await expect.poll(() => pieceAt(page, 'c2')).toMatch(/white queen/);
  await expect.poll(async () => (await arrows(page)).map((a) => `${a.brush}:${a.orig}${a.dest}`).sort()).toEqual(['green:h2h4', 'red:c2c7']);
  await brk.getByRole('button', { name: 'Zpět na konec partie' }).click();
  await expect.poll(() => arrows(page)).toEqual([]);
  await expect.poll(() => ls(page, 'sachmat.defend')).toMatchObject({ tries: 1, ok: 0, attempts: [{ id: 'dama', status: 'collapsed', moves: 1 }] });
});
