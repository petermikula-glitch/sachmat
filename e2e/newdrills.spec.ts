// Cvičení „Taktika, nebo klid?“ a „Celá varianta zpaměti“: celé kolo skončí souhrnem a výsledek se uloží.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, ls, arrows, flipped, squareCenter, boardReady } from './helpers';

/** Rozestavení figur na šachovnici (první část FEN) přečtené z obrazovky. */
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
    return grid
      .map((row) => {
        let out = '';
        let empty = 0;
        for (const c of row) {
          if (!c) empty++;
          else {
            out += (empty || '') + c;
            empty = 0;
          }
        }
        return out + (empty || '');
      })
      .join('/');
  });
}

const PROMO: Record<string, string> = { q: 'Dáma', r: 'Věž', b: 'Střelec', n: 'Jezdec' };

// Šachovnice si nepoužitá zvýrazněná pole nechává skrytá v zásobě – počítají se proto jen ta viditelná.
const DEST = 'cg-board square.move-dest:visible';
const LAST_MOVE = 'cg-board square.last-move:visible';

/** Zahraje tah v zápisu UCI (dvě ťuknutí, případně volba figury při proměně). */
async function playUci(page: Page, uci: string) {
  const a = await squareCenter(page, uci.slice(0, 2));
  await page.mouse.click(a[0], a[1]);
  await expect(page.locator(DEST).first()).toBeVisible();
  const b = await squareCenter(page, uci.slice(2, 4));
  await page.mouse.click(b[0], b[1]);
  if (uci[4]) await page.getByRole('button', { name: PROMO[uci[4]] }).click();
}

/** Zahraje libovolný legální tah stranou, která je dole (tedy hráčem). */
async function playAnyMove(page: Page) {
  const color = (await flipped(page)) ? 'black' : 'white';
  const centers = await page.evaluate(
    (color) =>
      [...document.querySelectorAll(`cg-board piece.${color}:not(.ghost):not(.fading)`)].map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      }),
    color,
  );
  for (const [x, y] of centers) {
    await page.mouse.click(x, y);
    // možné cíle tahu chessground dokreslí až v dalším snímku
    const dest = page.locator(DEST).first();
    const movable = await dest.waitFor({ state: 'visible', timeout: 400 }).then(() => true).catch(() => false);
    if (!movable) continue;
    const box = await dest.boundingBox();
    if (!box) continue;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const promo = page.locator('.promo-btn').first();
    if (await promo.isVisible().catch(() => false)) await promo.click();
    return;
  }
  throw new Error('na šachovnici se nepodařilo zahrát žádný tah');
}

/** Dnešní datum tak, jak ho aplikace ukládá (místní čas prohlížeče). */
function today(page: Page): Promise<string> {
  return page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
}

test('„Taktika, nebo klid?“: celé kolo skončí souhrnem a uloží výsledek', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'trenink/jetu');
  const card = page.locator('.side .card').first();
  const nextBtn = card.locator('button.primary.wide');
  const ROUNDS = 10;

  for (let i = 0; i < ROUNDS; i++) {
    // klidné pozice ověřuje engine – první pozice může chvíli trvat
    await expect(card.getByRole('heading', { name: 'Je tu kombinace, nebo je pozice klidná?' })).toBeVisible({ timeout: 60_000 });
    await expect(card).toContainText(`Pozice ${i + 1}/${ROUNDS}`);
    await boardReady(page);
    // rozhodování nesmí nic prozradit: žádná šipka ani zvýrazněný poslední tah
    // (šipky z rozboru předchozí pozice mizí až s dalším snímkem prohlížeče – proto s čekáním)
    await expect.poll(() => arrows(page), { timeout: 3000 }).toEqual([]);
    await expect(page.locator(LAST_MOVE)).toHaveCount(0);

    if (i % 3 === 1) {
      await card.getByRole('button', { name: 'Je tu kombinace' }).click();
      await expect(card.getByRole('heading', { name: /zahraj první tah/ })).toBeVisible();
      if (i === 1) {
        // rozhodnutí jde vzít zpět, dokud není zahraný tah
        await card.getByRole('button', { name: /Zpět k rozhodnutí/ }).click();
        await card.getByRole('button', { name: 'Je tu kombinace' }).click();
      }
      await playAnyMove(page);
      await expect(card).toContainText(/Planý poplach|Kombinace tu je, ale začíná jinak|Přesně – kombinace tu byla/);
    } else {
      await card.getByRole('button', { name: 'Klidná pozice' }).click();
      await expect(card).toContainText(/Správně – tady nic nebylo|Tady kombinace byla/);
    }

    // zpětná vazba ukáže, co v pozici bylo: u kombinace řešení, u klidné pozice nejlepší tah šipkou
    const text = await card.innerText();
    if (/tady nic nebylo/.test(text)) {
      await expect.poll(async () => (await arrows(page, 'green')).length, { message: 'zelená šipka nejlepšího tahu' }).toBeGreaterThan(0);
      await expect(card.locator('.moves')).toHaveCount(0);
    } else {
      await expect(card.locator('.moves .ply').first()).toBeVisible();
    }
    await expect(nextBtn).toHaveText(i === ROUNDS - 1 ? 'Výsledek' : 'Další pozice');
    await nextBtn.click();
  }

  await expect(card.locator('h2')).toHaveText(/Správně \d+ z 10/);
  await expect(card).toContainText('Nalezené kombinace:');
  await expect(card).toContainText('Poznané klidné pozice:');
  await expect(card).toContainText('Průměrný čas na pozici:');
  await expect(card).toContainText('Odehraná kola: 1');

  const saved = await ls(page, 'sachmat.jetu');
  expect(saved).toMatchObject({ sessions: 1, total: ROUNDS });
  // zhruba polovina pozic je taktických a všechny se započítaly
  expect(saved.tactics).toBeGreaterThanOrEqual(4);
  expect(saved.tactics).toBeLessThanOrEqual(6);
  expect(saved.tactics + saved.quiet).toBe(ROUNDS);
  expect(saved.hits + saved.missed + saved.wrong).toBe(saved.tactics);
  expect(saved.ok).toBe(saved.hits + (saved.quiet - saved.falseAlarms));
  expect(saved.best).toBe(saved.ok);
  expect(saved.seenTactics).toHaveLength(saved.tactics);
  expect(saved.seenQuiet).toHaveLength(saved.quiet);
  // „Klidná pozice“ zazněla sedmkrát a klidné pozice jsou aspoň čtyři – něco tedy muselo být správně
  expect(saved.ok).toBeGreaterThan(0);

  // kolo se počítá do dnešního tréninku (série, „Tento týden“) a do statistiky pozornosti
  const day = await today(page);
  expect((await ls(page, 'sachmat.stats'))?.days?.[day]?.drills).toBe(1);
  const drill = (await ls(page, 'sachmat.drill'))?.days?.[day];
  expect(drill.ok + drill.fail).toBe(ROUNDS);
  expect(drill.ok).toBe(saved.ok);

  // další kolo začne od první pozice a ukazuje rekord
  await card.getByRole('button', { name: 'Další kolo' }).click();
  await expect(card.getByRole('heading', { name: 'Je tu kombinace, nebo je pozice klidná?' })).toBeVisible({ timeout: 60_000 });
  await expect(card).toContainText(`Pozice 1/${ROUNDS}`);
  await expect(card).toContainText(`Rekord ${saved.best}`);
  await expect(card).toContainText('Správně 0');

  // rekord je vidět na dlaždici v Tréninku
  await open(page, 'trenink');
  await expect(page.locator('a.tile[href="#/trenink/jetu"]')).toContainText(`rekord ${saved.best}/10`);
});

test('„Celá varianta zpaměti“: celé kolo skončí souhrnem a uloží výsledek', async ({ page }) => {
  test.slow();
  await seed(page);

  // řešení úloh podle rozestavení po úvodním tahu soupeře – aby šlo jednu variantu zadat celou správně
  type Raw = [string, string, string, number, string];
  const solutions = new Map<string, string[]>();
  for (const [, fen, moves] of JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[]) {
    const m = moves.split(' ');
    const c = new Chess(fen);
    c.move({ from: m[0].slice(0, 2), to: m[0].slice(2, 4), promotion: m[0][4] });
    solutions.set(c.fen().split(' ')[0], m.slice(1));
  }

  await open(page, 'trenink/propocet/varianta');
  const card = page.locator('.side .card').first();
  const nextBtn = card.getByRole('button', { name: /^(Další úloha|Výsledek)$/ });
  const done = card.getByRole('button', { name: 'Hotovo – zkontrolovat' });
  const line = card.locator('.moves.line').first();
  const ROUNDS = 6;

  for (let i = 0; i < ROUNDS; i++) {
    await expect(card.getByRole('heading', { name: 'Zadej celou variantu' })).toBeVisible({ timeout: 30_000 });
    await expect(card).toContainText(`Úloha ${i + 1}/${ROUNDS}`);
    await expect(line).toContainText('Zatím žádný tah');
    await expect(done).toBeDisabled();
    // úvodní tah soupeře se na desce chvilku přesouvá – čekáme, až rozestavení odpovídá některé úloze
    let solution: string[] | undefined;
    await expect.poll(async () => !!(solution = solutions.get(await placement(page))), { message: 'pozice má odpovídat úloze z databáze' }).toBe(true);
    const sol = solution!;
    expect(sol.length).toBeGreaterThanOrEqual(3);

    if (i === 0) {
      // celá varianta správně: moje tahy i odpovědi soupeře, bez jakéhokoli potvrzování po cestě
      for (const [k, uci] of sol.entries()) {
        await playUci(page, uci);
        await expect(line.locator('.ply')).toHaveCount(k + 1);
        await expect(card.locator('.good-text, .bad-text')).toHaveCount(0);
      }
      await done.click();
      await expect(card).toContainText('Celá varianta správně.');
      await expect(card).toContainText(`Shoda s řešením: ${sol.length} / ${sol.length}`);
    } else if (i === 1) {
      // zpět o tah a začít znovu; pak „Nevím“
      // aplikace se o tahu dozví až po chvilce – další tah proto až po zápisu předchozího
      await playUci(page, sol[0]);
      await expect(line.locator('.ply')).toHaveCount(1);
      await playUci(page, sol[1]);
      await expect(line.locator('.ply')).toHaveCount(2);
      await card.getByRole('button', { name: /Zpět o tah/ }).click();
      await expect(line.locator('.ply')).toHaveCount(1);
      await card.getByRole('button', { name: 'Začít znovu' }).click();
      await expect(line).toContainText('Zatím žádný tah');
      await card.getByRole('button', { name: /Nevím/ }).click();
      await expect(card).toContainText('Varianta není dopočítaná do konce.');
      await expect(card).toContainText(`Shoda s řešením: 0 / ${sol.length}`);
    } else if (i === 2) {
      // jen první tah: správný, ale nedopočítaný
      await playUci(page, sol[0]);
      await expect(line.locator('.ply')).toHaveCount(1);
      await done.click();
      await expect(card).toContainText('Varianta není dopočítaná do konce.');
      await expect(card).toContainText(`Shoda s řešením: 1 / ${sol.length}`);
      // řešení jde přehrát tah po tahu
      await card.getByRole('button', { name: /Přehrát/ }).click();
      await expect(card.locator('.replay')).toContainText(`tah ${sol.length} / ${sol.length}`);
      await card.getByRole('button', { name: 'O tah zpět' }).click();
      await expect(card.locator('.replay')).toContainText(`tah ${sol.length - 1} / ${sol.length}`);
    } else {
      // libovolný tah – většinou špatně
      await playAnyMove(page);
      await expect(line.locator('.ply')).toHaveCount(1);
      await done.click();
      await expect(card).toContainText(/Hned první tah je jinak|Varianta není dopočítaná do konce|Celá varianta správně/);
      if (/Hned první tah je jinak/.test(await card.innerText())) {
        // v místě chyby je vidět zadaný tah (červeně) i správný (zeleně)
        await expect.poll(async () => (await arrows(page, 'red')).length).toBe(1);
        await expect.poll(() => arrows(page, 'green'), { timeout: 3000 }).toHaveLength(1);
        await expect(card).toContainText(`Shoda s řešením: 0 / ${sol.length}`);
      }
    }
    await expect(nextBtn).toHaveText(i === ROUNDS - 1 ? 'Výsledek' : 'Další úloha');
    await nextBtn.click();
  }

  await expect(card.locator('h2')).toHaveText(/Celá varianta správně: \d z 6/);
  await expect(card).toContainText('Průměrná hloubka propočtu:');
  await expect(card).toContainText('Odehraná kola: 1');

  const saved = await ls(page, 'sachmat.fullline');
  expect(saved).toMatchObject({ sessions: 1, total: ROUNDS });
  expect(saved.perfect).toBeGreaterThanOrEqual(1);
  expect(saved.best).toBe(saved.perfect);
  expect(saved.seen).toHaveLength(ROUNDS);
  expect(saved.depth).toBeGreaterThanOrEqual(3);
  expect(saved.length).toBeGreaterThanOrEqual(ROUNDS * 2);
  expect((await ls(page, 'sachmat.stats'))?.days?.[await today(page)]?.drills).toBe(1);

  // další kolo začne od první úlohy
  await card.getByRole('button', { name: 'Další kolo' }).click();
  await expect(card.getByRole('heading', { name: 'Zadej celou variantu' })).toBeVisible();
  await expect(card).toContainText(`Úloha 1/${ROUNDS}`);
  await expect(card).toContainText(`Rekord ${saved.best}`);
  await expect(card).toContainText('Celé správně 0');
  // nedokončené kolo se do statistiky nepočítá
  expect((await ls(page, 'sachmat.fullline'))?.sessions).toBe(1);

  // rekord je vidět v přehledu cvičení propočtu i na dlaždici v Tréninku
  await open(page, 'trenink/propocet');
  await expect(page.locator('a.link-card[href="#/trenink/propocet/varianta"]')).toContainText(`rekord ${saved.best} / 6`);
  await open(page, 'trenink');
  await expect(page.locator('a.tile[href="#/trenink/propocet/varianta"]')).toContainText(`rekord ${saved.best}/6`);
});
