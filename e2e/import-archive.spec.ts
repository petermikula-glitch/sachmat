// Import z Lichess s údaji hodin (napodobená odpověď) → rozbor → Moje partie s větou o čase na tah;
// Moje partie s velkým archivem: filtr, hledání, stránkování, pořadí.
import { test, expect, seed, open, ls, state, hash, boardReady, text, START_FEN } from './helpers';
import { lichessGame, chesscomGame } from '../tests/fixtures/importGames';

const day = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const noOverflow = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('partie z Lichess s hodinami: čas na tah, Moje partie, týden podle dne partie, opakovaný import', async ({ page }) => {
  test.slow();
  const now = Date.now();
  // jedna partie dohraná právě teď, druhá půl roku stará (hromadný import starých partií)
  const fresh = lichessGame({ id: 'abcd1234', createdAt: now - 2000, lastMoveAt: now - 1000 });
  const old = lichessGame({ id: 'wxyz9876', black: 'Davny', blackRating: 1490, createdAt: now - 200 * 86_400_000 });
  const urls: string[] = [];
  await page.route('https://lichess.org/api/games/user/**', async (route) => {
    urls.push(route.request().url());
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: `${JSON.stringify(fresh)}\n${JSON.stringify(old)}\n` });
  });
  await seed(page);
  await open(page, 'trenink/import');
  await page.getByLabel('Uživatelské jméno').fill('tester');
  await page.getByRole('button', { name: 'Načíst' }).click();
  await expect(page.locator('.games .game')).toHaveCount(2);
  // aplikace si o údaje hodin řekne
  expect(urls[0]).toContain('/api/games/user/tester?');
  expect(urls[0]).toContain('clocks=true');

  // rozbor čerstvé partie: bílý dal ve 3. tahu dámu za 1,5 s
  await page.locator('.games .game').first().click();
  await expect(page.locator('main')).toContainText('Přesnost', { timeout: 150_000 });
  await expect(page.locator('main')).toContainText('do 5 vteřin');
  expect(await noOverflow(page)).toBe(true);

  const archive = await state.archive(page);
  expect(archive).toHaveLength(1);
  expect(archive[0]).toMatchObject({
    id: 'import-lichess-abcd1234',
    source: 'import',
    site: 'Lichess',
    url: 'https://lichess.org/abcd1234',
    opponent: 'Souper',
    oppRating: 1532,
    myColor: 'w',
    outcome: 'loss',
    date: day(now - 2000),
    playedAt: now - 1000,
  });
  expect(archive[0].moves).toHaveLength(24);
  // časy jen u vlastních (bílých) tahů: 0 s, 2,5 s, 1,5 s, pak po 3 s
  expect(archive[0].times).toHaveLength(24);
  expect(archive[0].times.slice(0, 8)).toEqual([0, null, 2500, null, 1500, null, 3000, null]);
  expect(archive[0].blunders).toBeGreaterThanOrEqual(1);
  let history = await state.history(page);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ source: 'import', key: 'import-lichess-abcd1234', outcome: 'loss', date: day(now - 2000), dated: true, at: now - 1000, moves: 12 });
  // souhrn tempa jako u partie v aplikaci: chyby se změřeným časem a kolik z nich ve spěchu
  expect(history[0].timedErr).toBeGreaterThanOrEqual(1);
  expect(history[0].fastErr).toBe(history[0].timedErr);
  expect(history[0].avgMs).toBeGreaterThan(2000);
  expect(history[0].avgMs).toBeLessThan(3000);

  // odkaz z rozboru vede do Mých partií: popisek, soupeř s ratingem, věta o čase na tah
  await page.getByRole('link', { name: 'Projít celou partii s trenérem' }).click();
  expect(await hash(page)).toBe('/partie/import-lichess-abcd1234');
  await boardReady(page);
  await expect(page.locator('.card.head')).toContainText('Souper (1532) · Lichess');
  await expect(page.getByRole('link', { name: 'otevřít originál' })).toHaveAttribute('href', 'https://lichess.org/abcd1234');
  await expect(page.locator('.report .tempo:not(.crit)')).toContainText('do 5 vteřin');
  await expect(page.locator('.moves .mv')).toHaveCount(24);
  // AI trenér je jen pro hráče s přístupovým kódem
  await expect(page.getByText('Rozbor partie s AI trenérem')).toHaveCount(0);
  expect(await noOverflow(page)).toBe(true);

  // stará partie: patří do svého dne, ne do dneška
  await open(page, 'trenink/import');
  await expect(page.locator('.games .game')).toHaveCount(2);
  await expect(page.locator('.games .game').first()).toContainText('rozebráno');
  await page.locator('.games .game').nth(1).click();
  await expect(page.locator('main')).toContainText('Přesnost', { timeout: 150_000 });
  history = await state.history(page);
  // historie je seřazená podle dne partie: stará partie je před čerstvou
  expect(history.map((h) => h.key)).toEqual(['import-lichess-wxyz9876', 'import-lichess-abcd1234']);
  expect(history[0]).toMatchObject({ date: day(now - 200 * 86_400_000), dated: true });

  // opakovaný import téže partie nic nezdvojí
  await page.getByRole('button', { name: '← Seznam partií' }).click();
  await page.locator('.games .game').first().click();
  await expect(page.locator('main')).toContainText('Přesnost', { timeout: 150_000 });
  expect((await state.archive(page)).map((g) => g.id).sort()).toEqual(['import-lichess-abcd1234', 'import-lichess-wxyz9876']);
  expect(await state.history(page)).toHaveLength(2);

  // Moje partie: čerstvá partie je nahoře, stará pod ní
  await open(page, 'partie');
  await expect(page.locator('.list .item')).toHaveCount(2);
  expect(await text(page, '.list .item')).toMatch(/Prohra · Souper \(1532\).*Lichess · 12 tahů/);
  await expect(page.locator('.list .item').nth(1)).toContainText('Davny (1490)');

  // týdenní čísla: počítá se jen partie hraná tento týden (jako partie bez pomoci), stará ne
  // týdenní čísla jsou na úvodní obrazovce (na profilu už ne – duplikovala se)
  await open(page);
  const week = page.locator('section[aria-label="Tento týden"]');
  await expect(week.locator('.nums')).toContainText('1 partie');
  await expect(week.locator('.goals li').nth(1)).toContainText('1 z 1');
});

test('partie z Chess.com: časy z komentářů [%clk] v PGN, korespondenční partie bez časů', async ({ page }) => {
  test.slow();
  const end = Math.floor(Date.now() / 1000) - 60;
  const live = chesscomGame({ endTime: end });
  const daily = { ...chesscomGame({ uuid: 'daily-1', timeControl: '1/259200', timeClass: 'daily', clocks: null, endTime: end - 3600 }), url: 'https://www.chess.com/game/daily/987' };
  await page.route('https://api.chess.com/pub/player/tester/games/archives', (route) =>
    route.fulfill({ status: 200, json: { archives: ['https://api.chess.com/pub/player/tester/games/2026/12'] } }),
  );
  await page.route('https://api.chess.com/pub/player/tester/games/2026/12', (route) => route.fulfill({ status: 200, json: { games: [daily, live] } }));
  await seed(page);
  await open(page, 'trenink/import');
  await page.getByLabel('Chess.com').check();
  await page.getByLabel('Uživatelské jméno').fill('tester');
  await page.getByRole('button', { name: 'Načíst' }).click();
  const games = page.locator('.games .game');
  await expect(games).toHaveCount(2);

  // partie na čas: věta o spěchu a časy v archivu
  await games.filter({ hasText: 'blitz' }).click();
  await expect(page.locator('main')).toContainText('Přesnost', { timeout: 150_000 });
  await expect(page.locator('main')).toContainText('do 5 vteřin');
  // korespondenční partie: rozbor proběhne, ale o čase na tah se nic netvrdí
  await page.getByRole('button', { name: '← Seznam partií' }).click();
  await games.filter({ hasText: 'daily' }).click();
  await expect(page.locator('main')).toContainText('Přesnost', { timeout: 150_000 });
  await expect(page.locator('main')).not.toContainText('vteřin');

  const archive = await state.archive(page);
  const byId = Object.fromEntries(archive.map((g) => [g.id, g]));
  const liveGame = byId['import-chesscom-11111111-2222-3333-4444-555555555555'];
  expect(liveGame).toMatchObject({ source: 'import', site: 'Chess.com', opponent: 'Souper', oppRating: 1532, url: 'https://www.chess.com/game/live/123456789', playedAt: end * 1000 });
  expect(liveGame.times.slice(0, 6)).toEqual([0, null, 2500, null, 1500, null]);
  expect(byId['import-chesscom-daily-1']).toMatchObject({ source: 'import', site: 'Chess.com' });
  expect(byId['import-chesscom-daily-1'].times).toBeUndefined();
  const history = await state.history(page);
  expect(history).toHaveLength(2);
  const rec = Object.fromEntries(history.map((h) => [h.key, h]));
  expect(rec['import-chesscom-11111111-2222-3333-4444-555555555555'].fastErr).toBeGreaterThanOrEqual(1);
  expect(rec['import-chesscom-daily-1'].timedErr).toBeUndefined();
  for (const h of history) expect(h).toMatchObject({ source: 'import', dated: true });

  await open(page, 'partie');
  await expect(page.locator('.list .item')).toHaveCount(2);
  await expect(page.locator('.list .item').first()).toContainText('Chess.com');
});

// ---------- velký archiv ----------

const MOVES = 'e2e4 e7e5 d1h5 b8c6 h5e5 c6e5 d2d4 e5c6 g1f3 g8f6 f1d3 d7d5 e4e5 f6e4 e1g1 f8e7 c2c3 e8g8 b1d2 f7f5 e5f6 e4f6 f1e1 e7d6'.split(' ');
const OPENINGS = ['Sicilská obrana: Najdorfova varianta', 'Italská hra', 'Dámský gambit', 'Španělská hra', 'Francouzská obrana'];
const OUTCOMES = ['win', 'loss', 'draw'] as const;

/** 60 partií: i-tá je z dne 1. 12. 2026 minus i dní; druh, výsledek a zahájení se střídají */
function bigArchive() {
  return Array.from({ length: 60 }, (_, i) => {
    const k = i % 5;
    const d = new Date(2026, 11, 1 - i, 12);
    return {
      id: `seed${i}`,
      date: day(d.getTime()),
      // uloženo v jiném pořadí, než se hrálo – seznam se má řadit podle dne partie
      at: 1_000_000 + ((i * 7) % 60),
      source: k === 2 ? 'online' : k === 3 ? 'import' : k === 4 ? 'vlastni' : 'hra',
      mode: k === 1 ? 'real' : k === 0 ? 'coach' : undefined,
      site: k === 3 ? (i % 2 ? 'Lichess' : 'Chess.com') : undefined,
      oppRating: k === 3 ? 1500 + i : undefined,
      startFen: START_FEN,
      moves: MOVES,
      myColor: i % 2 ? 'b' : 'w',
      result: 'Partie skončila.',
      outcome: OUTCOMES[i % 3],
      opponent: k === 2 ? `Přítel ${i}` : k === 3 ? `Hrac${i}` : k === 4 ? 'Šárka Čermáková' : 'Počítač (úroveň 3)',
      opening: OPENINGS[i % 5],
      accuracy: 60 + (i % 30),
      blunders: i % 3,
      mistakes: i % 2,
      reviews: MOVES.map(() => null),
      evals: MOVES.map(() => 50).concat(50),
    };
  });
}

test('Moje partie s 60 partiemi: stránky, filtr podle výsledku a druhu, hledání, pořadí', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true, aiCode: 'TEST-KOD' }, 'sachmat.archive': bigArchive() });
  await open(page, 'partie');
  const items = page.locator('.list .item');
  const count = page.locator('.count');
  const more = page.getByRole('button', { name: /Zobrazit další/ });

  // po stránkách: 20 → 40 → 60, pak tlačítko zmizí
  await expect(items).toHaveCount(20);
  await expect(count).toContainText('V archivu je 60 partií');
  // od naposledy hrané (1. 12.), bez ohledu na pořadí uložení
  await expect(items.first()).toContainText('1. 12. 2026');
  await expect(items.nth(1)).toContainText('30. 11. 2026');
  expect(await noOverflow(page)).toBe(true);
  await expect(more).toContainText('20 z 40');
  await more.click();
  await expect(items).toHaveCount(40);
  await more.click();
  await expect(items).toHaveCount(60);
  await expect(more).toHaveCount(0);
  await expect(items.last()).toContainText('3. 10. 2026');

  // celý archiv je v zařízení uložený zvlášť (synchronizuje se jen část, která se vejde do limitu)
  await expect.poll(async () => ((await ls(page, 'sachmat.archiveAll')) ?? []).length).toBe(60);
  expect(await state.archive(page)).toHaveLength(60);

  // filtr podle výsledku
  const result = page.getByLabel('Výsledek');
  const kind = page.getByLabel('Druh partie');
  const search = page.getByLabel('Hledat v partiích');
  await result.selectOption('loss');
  await expect(count).toContainText('Nalezeno 20 partií z 60');
  await expect(items).toHaveCount(20);
  for (const t of await items.locator('strong').allInnerTexts()) expect(t).toMatch(/^Prohra/);
  // k tomu druh partie: import (každá pátá) – prohry mezi nimi jsou 4
  await kind.selectOption('import');
  await expect(count).toContainText('Nalezeno 4 partie z 60');
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText(/Hrac\d+ \(15\d\d\) /);
  await expect(items.first()).toContainText(/Lichess|Chess\.com/);
  await result.selectOption('vse');
  await expect(count).toContainText('Nalezeno 12 partií z 60');
  for (const [value, n] of [['trener', 12], ['naostro', 12], ['online', 12], ['vlastni', 12]] as const) {
    await kind.selectOption(value);
    await expect(count).toContainText(`Nalezeno ${n} partií z 60`);
  }
  await expect(items.first()).toContainText('vlastní partie');

  // hledání: bez háčků a velkých písmen, v zahájení i ve jménu soupeře
  await kind.selectOption('vse');
  await search.fill('sicilska');
  await expect(count).toContainText('Nalezeno 12 partií z 60');
  await expect(items.first()).toContainText('Sicilská obrana');
  await search.fill('ŠÁRKA');
  await expect(count).toContainText('Nalezeno 12 partií z 60');
  await search.fill('hrac33');
  await expect(items).toHaveCount(1);
  await expect(count).toContainText('Nalezeno 1 partie z 60');
  await search.fill('nic takového');
  await expect(items).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Žádná partie neodpovídá hledání');
  expect(await noOverflow(page)).toBe(true);

  // filtr přežije otevření partie a návrat
  await search.fill('italska');
  await result.selectOption('win');
  await expect(count).toContainText('Nalezeno 4 partie z 60');
  await items.first().click();
  await boardReady(page);
  await expect(page.locator('.moves .mv')).toHaveCount(24);
  // hráč s přístupovým kódem má u partie AI trenéra stejně jako po dohrané partii
  await expect(page.getByText('Rozbor partie s AI trenérem')).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  await page.getByRole('link', { name: '← Moje partie' }).click();
  await expect(search).toHaveValue('italska');
  await expect(result).toHaveValue('win');
  await expect(items).toHaveCount(4);
  await page.getByRole('button', { name: 'Zrušit filtr' }).click();
  await expect(count).toContainText('V archivu je 60 partií');
  await expect(items).toHaveCount(20);

  // odstranění partie: zmizí ze seznamu a po novém načtení se nevrátí
  await items.first().click();
  await boardReady(page);
  await page.getByRole('button', { name: 'Odstranit z archivu' }).click();
  await expect(count).toContainText('V archivu je 59 partií');
  expect(Object.keys((await ls(page, 'sachmat.archiveRemoved')) ?? {})).toEqual(['seed0']);
  await page.reload();
  await expect(page.locator('.count')).toContainText('V archivu je 59 partií');
  await expect(page.locator('.list .item').first()).toContainText('30. 11. 2026');
});
