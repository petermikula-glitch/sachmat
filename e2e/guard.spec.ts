// Strážce (cvičení pozornosti): modrá šipka kandidátního tahu musí být vidět v KAŽDÉ pozici „Je to bezpečné?“
// – i když se mezi dvěma pozicemi otočí šachovnice (regrese: po otočení desky šipka zmizela).
import { test, expect, seed, open, arrows, flipped, pieceAt } from './helpers';
import type { Page } from '@playwright/test';

type State = 'loading' | 'decide' | 'refute' | 'next' | 'summary' | 'error';

function state(page: Page): Promise<State> {
  return page.evaluate(() => {
    const side = document.querySelector('.side .card');
    if (!side) return 'loading';
    if (side.querySelector('.bad-text') && !side.querySelector('button')) return 'error';
    if (side.querySelector('button.danger')) return 'decide';
    const primary = [...side.querySelectorAll('button.primary')].map((b) => b.textContent ?? '').join('|');
    if (/Další kolo/.test(primary)) return 'summary';
    if (/Další pozice|Výsledek/.test(primary)) return 'next';
    if (/Co hrozí\?|nejsilnější odpověď/.test(side.textContent ?? '')) return 'refute';
    return 'loading';
  });
}

/** Zahraje za soupeře libovolný tah (fáze „Co hrozí?“) – stačí k tomu, aby cvičení pokračovalo. */
async function playAnyOpponentMove(page: Page) {
  const color = (await flipped(page)) ? 'white' : 'black';
  const squares = await page.evaluate((color) => {
    const board = document.querySelector('cg-board')!.getBoundingClientRect();
    return [...document.querySelectorAll(`cg-board piece.${color}`)].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2].map((v, i) => v - (i ? board.top : board.left));
    });
  }, color);
  const board = (await page.locator('cg-board').boundingBox())!;
  for (const [x, y] of squares) {
    await page.mouse.click(board.x + x, board.y + y);
    // možné cíle tahu chessground dokreslí až v dalším snímku
    const dest = page.locator('cg-board square.move-dest').first();
    const movable = await dest.waitFor({ state: 'attached', timeout: 400 }).then(() => true).catch(() => false);
    if (!movable) continue;
    const box = await dest.boundingBox();
    if (!box) continue;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const promo = page.locator('.promo-btn').first();
    if (await promo.isVisible().catch(() => false)) await promo.click();
    if ((await state(page)) !== 'refute') return;
  }
}

test('Strážce: modrá šipka je v každé pozici „Je to bezpečné?“', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'trenink/strazce');

  const MIN_POSITIONS = 12;
  const MIN_FLIPS = 2;
  const missing: string[] = [];
  let seen = 0;
  let flips = 0;
  let lastOrientation: boolean | null = null;

  for (let i = 0; i < 90 && (seen < MIN_POSITIONS || flips < MIN_FLIPS); i++) {
    let s = 'loading' as State;
    await expect.poll(async () => (s = await state(page)), { timeout: 45_000, message: 'cvičení má připravit pozici' }).not.toBe('loading');
    expect(s, await page.locator('.side .card').innerText()).not.toBe('error');

    if (s === 'decide') {
      seen++;
      const black = await flipped(page);
      if (lastOrientation !== null && lastOrientation !== black) flips++;
      lastOrientation = black;
      const heading = await page.locator('.side .card h2').innerText();
      // šipka musí být opravdu nakreslená (čára v SVG), ne jen evidovaná.
      // Šachovnice ji dokresluje až v dalším snímku prohlížeče – na pomalém stroji to chvilku trvá,
      // proto se čeká; šipka, která chybí doopravdy (regrese), se neobjeví ani po čekání.
      let blue = await arrows(page, 'blue');
      let drawn = 0;
      await expect
        .poll(
          async () => {
            blue = await arrows(page, 'blue');
            drawn = await page.locator('svg.cg-shapes g[cgHash$="blue"] line').count();
            return blue.length === 1 && drawn === 1;
          },
          { timeout: 3000 },
        )
        .toBe(true)
        .catch(() => {});
      if (blue.length !== 1 || drawn !== 1) {
        missing.push(`pozice ${seen} (${black ? 'dole černý' : 'dole bílý'}): „${heading}“ – modrých šipek ${blue.length}, nakreslených ${drawn}`);
      } else {
        // šipka vede z pole, kde stojí figura hráče na tahu
        // (figury se na nové místo chvilku přesouvají – proto s čekáním)
        let piece = '';
        await expect.poll(async () => (piece = await pieceAt(page, blue[0].orig)), { timeout: 3000 }).toContain(black ? 'black' : 'white').catch(() => {});
        if (!piece.includes(black ? 'black' : 'white')) missing.push(`pozice ${seen}: šipka ${blue[0].orig}→${blue[0].dest} nezačíná na figuře hráče (${piece || 'prázdné pole'})`);
      }
      await page.locator('button.primary', { hasText: 'Bezpečné' }).click();
    } else if (s === 'refute') {
      await playAnyOpponentMove(page);
    } else {
      await page.locator('.side .card button.primary', { hasText: s === 'summary' ? 'Další kolo' : /Další pozice|Výsledek/ }).click();
    }
    // počkej, až se stav změní (další pozice se připravuje enginem)
    await expect.poll(async () => (await state(page)) !== s || s === 'decide' || s === 'refute', { timeout: 5000 }).toBe(true).catch(() => {});
  }

  expect(missing, missing.join('\n')).toEqual([]);
  expect(seen, 'počet zkontrolovaných pozic').toBeGreaterThanOrEqual(MIN_POSITIONS);
  expect(flips, 'kolikrát se mezi pozicemi otočila šachovnice').toBeGreaterThanOrEqual(MIN_FLIPS);
});
