// Mat v partii: nad šachovnicí se krátce objeví oslava (cedulka „Mat!“, kruhy kolem krále, jiskry).
import { test, expect, seed, open, boardReady, clickMove, waitForResult } from './helpers';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// 1.e4 e5 2.Sc4 Jc6 3.Dh5 Jf6 – bílý dá mat tahem Dxf7
const MOVES = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6'];

test('když hráč dá mat, oslava se ukáže nad šachovnicí, nic neblokuje a sama zmizí', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false, threatPrompt: false, guard: 'off', gameMode: 'real' },
    'sachmat.game': { startFen: START, moves: MOVES, myColor: 'w', level: 2, reviews: MOVES.map(() => null), result: null, tips: [], counted: false, mode: 'real', style: 'engine', at: Date.now() },
  });
  await open(page, 'hra');
  await boardReady(page);
  // otevření rozehrané partie nic neslaví
  await expect(page.getByTestId('mate-celebration')).toHaveCount(0);
  await clickMove(page, 'h5', 'f7');
  const banner = page.getByTestId('mate-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Mat!');
  await expect(banner).toContainText('Vyhrál jsi');
  expect(await waitForResult(page)).toBe('Vyhrál jsi matem!');
  // cedulka je na opačné polovině šachovnice než matovaný král (e8 je nahoře) a nezasahuje mimo desku
  const board = (await page.locator('cg-board').boundingBox())!;
  const box = (await banner.boundingBox())!;
  expect(box.y).toBeGreaterThan(board.y + board.height / 2);
  expect(box.x).toBeGreaterThanOrEqual(board.x - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(board.x + board.width + 1);
  // vrstva propouští dotyky – ovládání pod šachovnicí jde použít hned
  expect(await page.getByTestId('mate-celebration').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  // sama zmizí
  await expect(page.getByTestId('mate-celebration')).toHaveCount(0, { timeout: 6000 });
  // návrat k dohrané partii (nové načtení stránky) už neslaví
  await page.reload();
  await boardReady(page);
  await page.waitForTimeout(600);
  await expect(page.getByTestId('mate-celebration')).toHaveCount(0);
});
