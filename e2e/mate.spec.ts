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

test('jiný konec partie než mat: cedulka nad šachovnicí bez jisker (vzdání)', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false, threatPrompt: false, guard: 'off', gameMode: 'real' },
    'sachmat.game': { startFen: START, moves: MOVES, myColor: 'w', level: 2, reviews: MOVES.map(() => null), result: null, tips: [], counted: false, mode: 'real', style: 'engine', at: Date.now() },
  });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  const banner = page.getByTestId('mate-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Prohra');
  await expect(banner).toContainText('vzdal ses');
  // jiskry a kruhy patří jen k matu
  await expect(page.locator('[data-testid=mate-celebration] .spark')).toHaveCount(0);
  await expect(page.locator('[data-testid=mate-celebration] .ring')).toHaveCount(0);
  await expect(page.getByTestId('mate-celebration')).toHaveCount(0, { timeout: 6000 });
});

test('průběžné hodnocení partie: číslo a slovo z pohledu hráče, v tmavém vzhledu ztlumená šachovnice', async ({ page }) => {
  // bílý stojí podle uložených hodnot čím dál líp; hráč hraje černými, takže pro něj je to „horší“
  const evals = [50, 55, 58, 62, 66, 70, 74];
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false, threatPrompt: false, guard: 'off', evalBar: true, appTheme: 'dark' },
    'sachmat.game': { startFen: START, moves: MOVES, myColor: 'b', level: 2, reviews: MOVES.map(() => null), evals, result: 'Vzdal ses.', outcome: 'loss', tips: [], counted: true, mode: 'coach', style: 'engine', at: Date.now() },
  });
  await open(page, 'hra');
  await boardReady(page);
  const chip = page.getByTestId('eval-chip');
  await expect(chip).toBeVisible();
  // šance bílého 74 % ≈ +2,9 pěšce pro bílého → pro černého záporné číslo a „horší“
  await expect(chip).toContainText('−');
  await expect(chip).toContainText('horší');
  await expect(chip).toHaveClass(/bad/);
  // stavový řádek zůstává na jednom řádku i s výsledkem partie
  const status = (await page.locator('.status').boundingBox())!;
  expect(status.height).toBeLessThan(44);
  // a stránka kvůli němu nepřeteče do strany
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // tmavý vzhled: přes pole šachovnice je průsvitná vrstva (figury jsou nad ní)
  const overlay = await page.locator('cg-board').evaluate((el) => getComputedStyle(el, '::after').backgroundColor);
  expect(overlay).toMatch(/rgba\(24, 17, 6, 0\.2\)/);
  // poslední tah je zvýrazněný jantarově, ne výchozí žlutozelenou
  const last = await page.locator('cg-board square.last-move').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(last).toMatch(/rgba\(236, 172, 58/);
});

test('sebraný materiál u jména soupeře a zápis tahů figurkami', async ({ page }) => {
  // 1.e4 e5 2.Dh5 Jc6 3.Sc4 g6 4.Dxe5+ Jxe5 – bílý (hráč) ztratil dámu za pěšce
  const moves = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g7g6', 'h5e5', 'c6e5'];
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false, threatPrompt: false, guard: 'off', figurines: true },
    'sachmat.game': { startFen: START, moves, myColor: 'w', level: 2, reviews: moves.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine', at: Date.now() },
  });
  await open(page, 'hra');
  await boardReady(page);
  const chip = page.getByTestId('opp-chip');
  // soupeř sebral dámu (bílý znak), hráč pěšce; hráč ztrácí 8
  await expect(chip).toContainText('♕');
  const mine = page.getByTestId('material');
  await expect(mine).toContainText('♟');
  await expect(mine).toContainText('−8');
  await expect(mine.locator('.lead')).toHaveClass(/behind/);
  // řádek se jménem soupeře se nezalomí a stránka nepřeteče
  expect((await chip.boundingBox())!.height).toBeLessThan(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // zápis tahů: figurky místo písmen
  await expect(page.locator('main')).toContainText('♞');
  await expect(page.locator('main')).not.toContainText('Jxe5');
  // figurky kreslí vlastní písmo aplikace (na každém zařízení stejně), ne písmo systému
  expect(await page.evaluate(async () => (await document.fonts.load("16px 'Sachmat Figurky'", '♞')).length)).toBe(1);
});
