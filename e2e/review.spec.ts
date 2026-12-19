// Hodnocení dohrané partie: „skvělý tah“ je v zápisu označený vykřičníkem a řádek hodnocení na něj skočí.
import { test, expect, seed, open, boardReady, pieceAt, START_FEN } from './helpers';

const review = (ply: number, uci: string, san: string, cls: string, only = false) => ({
  ply, uci, san, fenBefore: START_FEN, fenAfter: START_FEN, cls, drop: 0, accuracy: 98, bestUci: uci, bestSan: san, bestLine: [san],
  title: 'Nejlepší tah',
  lines: [only ? 'Skvělý tah! Tady byl jen jeden dobrý tah a ty jsi ho našel.' : 'Paráda.'],
  arrows: [],
  ...(only ? { only: true } : {}),
});

test('skvělý tah má v zápisu „!“ a ťuknutí na řádek hodnocení na něj skočí', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false },
    'sachmat.game': {
      startFen: START_FEN,
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'],
      myColor: 'w', level: 2,
      reviews: [review(1, 'e2e4', 'e4', 'best'), null, review(3, 'g1f3', 'Jf3', 'best', true), null, review(5, 'f1c4', 'Sc4', 'good'), null],
      result: 'Vzdal ses.', outcome: 'loss', tips: [], counted: true, recorded: true, mode: 'coach',
    },
  });
  await open(page, 'hra');
  await boardReady(page);

  // zápis partie: jen jeden tah je „skvělý“ a má vykřičník
  const moves = page.locator('.moves .mv');
  await expect(moves).toHaveCount(6);
  const only = page.locator('.moves .mv.only');
  await expect(only).toHaveCount(1);
  await expect(only).toHaveText(/^\s*Jf3\s*!\s*$/);
  await expect(only.locator('sup')).toHaveText('!');
  await expect(only).toHaveAttribute('title', 'Skvělý tah');
  // nejlepší tah bez „jediného tahu“ vykřičník nemá
  await expect(moves.first().locator('sup')).not.toHaveText('!');

  // hodnocení: řádek „Skvělé tahy“ s počtem 1 → skok na tah v zápisu
  const row = page.locator('.report button.row.only');
  await expect(row).toContainText('Skvělé tahy');
  await expect(row.locator('.n')).toHaveText('1');
  await expect(page.locator('.report button.row.best .n')).toHaveText('1');
  await row.click();
  await expect(page.locator('.moves .mv.active')).toHaveText(/Jf3/);
  // šachovnice ukazuje pozici po tomto tahu: jezdec stojí na f3
  await expect.poll(() => pieceAt(page, 'f3')).toContain('white knight');
  await expect.poll(() => pieceAt(page, 'c4'), { message: 'střelec se má vrátit z c4 (přesun je animovaný)' }).toBe('');

  // jiný řádek skočí na svůj tah
  await page.locator('.report button.row.best').click();
  await expect(page.locator('.moves .mv.active')).toHaveText(/^\s*e4/);
});
