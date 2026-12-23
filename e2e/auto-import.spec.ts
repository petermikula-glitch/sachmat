// Automatický rozbor nových partií z Lichess: po otevření úvodní obrazovky se nová partie sama stáhne, rozebere
// a chyba se uloží do Mých chyb. Lichess nahrazuje vzorová odpověď (žádné volání ven).
import { test, expect, seed, open, ls, hash } from './helpers';

// bílý (hráč „nekdo“) v osmém tahu vymění jezdce za pěšce: 8. Jxg5?? hxg5
const PGN = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 d6 5. Nc3 Nf6 6. Bg5 h6 7. Bh4 g5 8. Nxg5 hxg5 9. Bxg5 Be6 10. O-O Qd7 *';
// stav hodin po každém půltahu v setinách vteřiny: 10 minut, bílý od šestého tahu pod minutou (tíseň)
const CLOCKS = Array.from({ length: 20 }, (_, i) => (i % 2 ? 59000 - i * 100 : i < 10 ? 58000 - i * 500 : 5000 - i * 100));
const game = (id: string, createdAt: number, speed = 'rapid') =>
  JSON.stringify({ id, variant: 'standard', speed, createdAt, lastMoveAt: createdAt + 600_000, winner: 'black', players: { white: { user: { name: 'nekdo' }, rating: 1500 }, black: { user: { name: 'souper' }, rating: 1520 } }, pgn: PGN, clock: { initial: 600, increment: 0 }, clocks: CLOCKS });

test('nová partie z Lichess se sama rozebere a chyba čeká v Mých chybách; vypnutí to zastaví', async ({ page }) => {
  test.slow();
  const now = Date.now();
  await page.route('https://lichess.org/api/games/user/**', (r) =>
    // jedna nová rapid partie a jedna bullet (ta se automaticky nerozebírá)
    r.fulfill({ contentType: 'application/x-ndjson', body: [game('abcd1234', now - 3_600_000), game('bull0001', now - 1_800_000, 'bullet')].join('\n') + '\n' }),
  );
  await page.route('https://lichess.org/api/user/**', (r) => r.fulfill({ json: { perfs: { rapid: { games: 80, rating: 1500, rd: 60 } } } }));
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.import': { platform: 'lichess', user: 'nekdo', since: now - 7 * 86_400_000 },
  });
  await open(page);
  const card = page.getByTestId('auto-import');
  await expect(card).toContainText('Rozebírám tvé nové partie', { timeout: 20_000 });
  await expect(card).toContainText('1 partie rozebrána z Lichess', { timeout: 120_000 });
  await expect(card).toContainText(/chyb[ay]? ček/);
  // chyba je v Mých chybách a partie v historii; bullet zůstala stranou
  const mistakes = await ls(page, 'sachmat.mistakes');
  expect(Array.isArray(mistakes) && mistakes.length).toBeGreaterThan(0);
  expect((await ls(page, 'sachmat.import')).auto.count).toBe(1);
  // z hodin partie se uložilo, kolik tahů padlo v časové tísni (pod minutou z deseti)
  const rec = (await ls(page, 'sachmat.history')).find((h: { key?: string }) => h.key === 'import-lichess-abcd1234');
  expect(rec.tKnown).toBe(10);
  expect(rec.tLow).toBeGreaterThanOrEqual(4);
  expect(JSON.stringify(mistakes)).toContain('Lichess proti souper');
  await card.click();
  await expect.poll(() => hash(page)).toBe('/trenink/chyby');

  // automatický rozbor jde vypnout
  await open(page, 'trenink/import');
  await page.getByTestId('auto-toggle').getByRole('checkbox').uncheck();
  expect((await ls(page, 'sachmat.settings')).autoImport).toBe(false);
});
