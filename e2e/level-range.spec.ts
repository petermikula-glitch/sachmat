// Odhad síly: vždy rozsah na stupnici Lichess rapid, zdroje s počty, stránka „Jak se to počítá“.
import { test, expect, seed, open } from './helpers';

test('profil: rozsah místo jednoho čísla, zdroje a vysvětlení výpočtu', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 70, puzzlesFailed: 30, gameRating: 1300, ratedGames: 12, games: 20, gameRatingBasis: 'naostro' },
  });
  await open(page, 'profil');
  const card = page.locator('.card.level');
  // úlohy 1500 → 1277 (změřený rozdíl úlohy − partie), partie 1300; rozptyl převodu ± 210 dává široký rozsah
  await expect(card.getByTestId('strength-range')).toHaveText('1000–1570');
  await expect(card).toContainText('nejspíš kolem 1290');
  await expect(card).toContainText('stupnici Lichess (rapid)');
  await expect(card).toContainText('Měřené partie: 12');
  await expect(card).toContainText('Úlohy: 100');
  // rozsah přes dvě úrovně se nevydává za jednu
  await expect(card).toContainText('Hráč pro radost až Pokročilý');
  await card.getByRole('link', { name: /Jak se to počítá/ }).click();
  const main = page.locator('main');
  await expect(main.locator('h1')).toHaveText('Jak se počítá odhad síly');
  await expect(main).toContainText('1000–1570');
  await expect(main).toContainText('Odečítám proto 223 bodů');
  // úvodní obrazovka říká totéž co profil
  await open(page);
  await expect(page.locator('a.lvl')).toContainText('Hráč pro radost až Pokročilý');
});

test('profil: téma úloh prokazatelně pod průměrem se ukáže s rozdílem v bodech', async ({ page }) => {
  // 120 hodnocených úloh kolem ratingu 1500: vidličky všechny zkažené, ostatní témata většinou správně
  // (témat se testuje víc naráz, proto je hranice přísnější než 2 směrodatné chyby – THEME_Z)
  const tags = ['fork', 'pin', 'mateIn2', 'hangingPiece'];
  const puzzles = Array.from({ length: 120 }, (_, i) => {
    const t = tags[i % 4];
    return { at: 1000 + i, id: `p${i}`, r: 1450 + (i % 5) * 25, w: t === 'fork' ? 0 : i % 8 === 1 ? 0 : 1, t: [t] };
  });
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 60, puzzlesFailed: 60, gameRatingBasis: 'naostro' },
    'sachmat.ratedLog': { v: 1, gb: { r: 1000, n: 0, at: -1 }, pb: { r: 1500, n: 0, at: 0 }, games: [], puzzles },
  });
  await open(page, 'profil');
  const box = page.getByTestId('theme-perf');
  await expect(box).toContainText('Témata úloh proti tvému průměru');
  const fork = box.locator('li', { hasText: 'Vidličky' });
  await expect(fork).toContainText(/o \d+ ± \d+ bodů pod tvým průměrem · 30 úloh/);
  await expect(fork.locator('a')).toHaveAttribute('href', '#/ulohy?filtr=vidlicka');
});

test('bez dat: žádné číslo ani název úrovně, jen výzva k testu', async ({ page }) => {
  await seed(page);
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card).toContainText('Úroveň zatím neznám');
  await expect(card.getByTestId('strength-range')).toHaveCount(0);
  await expect(card.getByRole('link', { name: 'Udělat vstupní test' })).toBeVisible();
  await open(page);
  await expect(page.locator('a.lvl')).toContainText('Zjisti svou úroveň');
});

test('pokročilému hráči se jednou ubere pomoc trenéra, s možností vrátit', async ({ page }) => {
  // rating úloh 2000 z 300 úloh → odhad síly kolem 1710 (rozdíl úlohy − partie je u 2000 asi 290 bodů)
  await seed(page, {
    'sachmat.settings': { onboarded: true, guard: 'blunder', threatPrompt: true, evalBar: false },
    'sachmat.stats': { puzzleRating: 2000, puzzlesSolved: 200, puzzlesFailed: 100, gameRatingBasis: 'naostro' },
  });
  await open(page);
  const notice = page.locator('.help-notice');
  await expect(notice).toContainText('Ubral jsem ti pomoc: menší pomoc');
  await expect(notice).toContainText('Podle odhadu síly (kolem 1710)');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.settings')!).threatPrompt)).toBe(false);
  // vrácení platí – podruhé už aplikace pomoc podle síly nemění
  await notice.getByRole('button', { name: 'Vrátit zpět' }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.locator('.help-notice')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.settings')!).threatPrompt)).toBe(true);
});

test('profil: dovednosti jsou na stupnici úrovně s rozsahem; slabší místo jen prokazatelné', async ({ page }) => {
  // 240 hodnocených úloh: vícetahové skoro všechny zkažené, ostatní napůl
  const puzzles = Array.from({ length: 240 }, (_, i) => {
    const long = i % 2 === 0;
    return { at: 1000 + i, id: `p${i}`, r: 1450 + (i % 5) * 25, w: long ? (i % 20 === 0 ? 1 : 0) : Math.floor(i / 2) % 2, t: [long ? 'long' : 'fork'] };
  });
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 120, puzzlesFailed: 120, gameRatingBasis: 'naostro' },
    'sachmat.ratedLog': { v: 1, gb: { r: 1000, n: 0, at: -1 }, pb: { r: 1500, n: 0, at: 0 }, games: [], puzzles },
  });
  await open(page, 'profil');
  const list = page.getByTestId('skills');
  await expect(list.locator('li')).toHaveCount(6);
  const calc = list.locator('[data-skill="propocet"]');
  await expect(calc).toContainText('slabší místo');
  // podrobnosti (z čeho číslo je) jsou sbalené, dokud si je hráč nerozbalí
  await expect(calc).not.toContainText('Vícetahové úlohy');
  await page.getByTestId('skill-detail-toggle').click();
  await expect(calc).toContainText('Vícetahové úlohy (120 hodnocených)');
  await expect(calc.locator('.rng')).toHaveText(/^\d+–\d+$/);
  // taktika je základ: číslo s rozsahem, bez nálepky
  const tac = list.locator('[data-skill="taktika"]');
  await expect(tac.locator('.rng')).toHaveText(/^\d+–\d+$/);
  await expect(tac).not.toContainText('místo');
  // co se neměří, to o sobě řekne
  await expect(list.locator('[data-skill="strategie"]')).toContainText('ještě 12 úloh');
  await expect(list.locator('[data-skill="pozornost"]')).toContainText('ještě 8 partií');
  await expect(page.locator('main')).not.toContainText('Stupnice 0–100');
  // doporučení vychází ze slabé dovednosti
  await expect(page.getByTestId('focus')).toContainText('Propočet: o');
  // stejné řádky jsou i v přehledu Tréninku
  await open(page, 'trenink');
  const rows = page.getByTestId('skill-rows');
  await expect(rows.locator('li')).toHaveCount(6);
  await expect(rows.locator('[data-skill="propocet"]')).toContainText('slabší místo');
});

test('profil: rating z Lichess je zdroj odhadu síly a vysvětlení ho popisuje', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 70, puzzlesFailed: 30, gameRatingBasis: 'naostro' },
    'sachmat.import': { platform: 'lichess', user: 'nekdo', lastCheck: '2099-01-01', rating: { platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120, at: Date.now() } },
  });
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card).toContainText('Lichess rapid: 120');
  // rozsah je užší než jen z úloh (±250) a leží kolem skutečného ratingu
  const [lo, hi] = (await card.getByTestId('strength-range').innerText()).split('–').map(Number);
  expect(hi - lo).toBeLessThan(250);
  expect(lo).toBeLessThan(1640);
  expect(hi).toBeGreaterThan(1500);
  await open(page, 'profil/vypocet');
  await expect(page.getByTestId('how-outside')).toContainText('Lichess rapid: 120 partií');
});

test('pozornost: trend hrubých chyb, převažující typ přehlédnutí a cvičení podle něj', async ({ page }) => {
  const iso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  // dvacet partií z Lichess: starších deset po třech hrubých chybách, novějších deset bez nich
  const history = Array.from({ length: 20 }, (_, i) => ({ date: iso(25 - i), accuracy: 70, blunders: i < 10 ? 3 : 0, mistakes: 1, inaccuracies: 1, moves: 30, source: 'import', dated: true, key: `import-lichess-${i}`, outcome: 'win' }));
  // chyby za poslední měsíc: hlavně přehlédnuté soupeřovy hrozby
  const mistake = (i: number, kind: string) => ({ id: `m${i}`, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', played: 'e2e4', playedSan: 'e4', best: 'd2d4', bestSan: 'd4', bestLine: [], cls: 'blunder', title: 't', lines: [], source: 'import', added: iso(10), box: 0, due: iso(-30), ok: 0, fail: 0, kind });
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.history': history,
    // aspoň 12 chyb a jeden typ výrazně navrch (OVERSIGHT_MIN, OVERSIGHT_Z)
    'sachmat.mistakes': [...Array.from({ length: 10 }, (_, i) => mistake(i, 'sach')), mistake(10, 'visici'), mistake(11, 'pozicni')],
  });
  await open(page, 'profil');
  const card = page.getByTestId('attention-card');
  await expect(card).toContainText('zlepšuje se');
  await expect(card.getByTestId('attention-trend')).toContainText('0,0 hrubé chyby na partii (posledních 10 partií proti lidem) – prokazatelně méně než v předchozích 10 (3,0)');
  await expect(card.getByTestId('attention-type')).toContainText('přehlížíš, co soupeř svým tahem hrozí');
  await expect(card.getByTestId('attention-type')).toContainText('10 z 12 chyb');
  await expect(card.getByRole('link', { name: /Trénovat: Co se změnilo\?/ })).toHaveAttribute('href', '#/trenink/zmena');
  // stejná věta je v týdenním přehledu na úvodní obrazovce
  await open(page);
  await expect(page.getByTestId('week-attention')).toContainText('prokazatelně méně');
});

test('pozornost: se stavem hodin karta rozliší časovou tíseň od spěchu', async ({ page }) => {
  const iso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  // deset partií z Lichess: v každé šest tahů v tísni a dvě chyby v nich, mimo tíseň skoro bez chyb
  const history = Array.from({ length: 10 }, (_, i) => ({ date: iso(12 - i), accuracy: 70, blunders: 1, mistakes: 1, inaccuracies: 1, moves: 30, source: 'import', dated: true, key: `import-lichess-t${i}`, outcome: 'loss', timedMoves: 30, fastMoves: 4, timedErr: 3, fastErr: 1, tKnown: 30, tLow: 6, tLowErr: 2, tCalmFast: 4, tCalmFastErr: 0, tErr: 3 }));
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': history });
  await open(page, 'profil');
  const line = page.getByTestId('attention-trouble');
  await expect(line).toContainText('Dostáváš se do tísně');
  await expect(line).toContainText('v 10 z 10 partií');
  await expect(line).toContainText('Hospodař s časem dřív');
  // k tísni patří obrázek přesýpacích hodin
  await expect(line.locator('img')).toHaveAttribute('src', /pozornost-tisen/);
});


test('profil: graf úrovně za celou dobu s pásmem nejistoty a značkou změny zdrojů', async ({ page }) => {
  // pondělí před `w` týdny (klíč týdenního záznamu)
  const monday = (w: number) => {
    const d = new Date(Date.now() - w * 7 * 86_400_000);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  const stats = { puzzleRating: 1500, puzzlesSolved: 70, puzzlesFailed: 30, gameRatingBasis: 'naostro' };
  const snap = (r: number, src: string) => ({ r, pr: r + 220, gr: 1000, sk: {}, pn: 60, gn: 0, b: 2, src, sc: 60, u: 200 });
  // jediný týdenní záznam z tohoto týdne: graf ještě není z čeho kreslit
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.stats': stats, 'sachmat.profileLog': { [monday(0)]: snap(1280, 'puzzles') } });
  await open(page, 'profil');
  await expect(page.getByTestId('level-chart-wait')).toContainText('příští týden');
  await expect(page.getByTestId('level-chart')).toHaveCount(0);

  // čtyři starší týdny: první dva z partií a úloh, pak už jen z úloh → čára, pásmo a značka změny zdrojů
  await page.evaluate(
    ([log]) => localStorage.setItem('sachmat.profileLog', log),
    [JSON.stringify({ [monday(4)]: snap(1150, 'games+puzzles'), [monday(3)]: snap(1180, 'games+puzzles'), [monday(2)]: snap(1240, 'puzzles'), [monday(1)]: snap(1260, 'puzzles') })],
  );
  await page.reload();
  const chart = page.getByTestId('level-chart');
  await expect(chart).toBeVisible();
  await expect(chart.locator('circle.dot')).toHaveCount(5);
  await expect(chart.locator('path.band')).toHaveCount(1);
  await expect(chart.locator('line.src')).toHaveCount(1);
  await expect(page.getByTestId('level-chart-note')).toContainText('Skok v tom místě není změna tvé hry');
  // klepnutí na první bod ukáže hodnotu a rozsah toho týdne
  await chart.locator('rect.hit').first().click({ force: true });
  await expect(chart.locator('figcaption')).toContainText('1150');
  await expect(chart.locator('figcaption')).toContainText('(820–1480)');
  // graf se vejde do karty
  const c = (await chart.boundingBox())!;
  const card = (await page.locator('.card.level').boundingBox())!;
  expect(c.x).toBeGreaterThanOrEqual(card.x);
  expect(c.x + c.width).toBeLessThanOrEqual(card.x + card.width + 1);
});

test('deník přehlédnutí: otázka k chybě na úvodní obrazovce, odpověď se zapíše a souhrn je v kartě Pozornost', async ({ page }) => {
  const iso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const mistake = (i: number, days: number) => ({ id: `w${i}`, fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', played: 'g8f6', playedSan: 'Jf6', best: 'g7g6', bestSan: 'g6', bestLine: [], cls: 'blunder', title: 't', lines: [], source: 'import', from: 'Lichess proti Karlovi', added: iso(days), box: 0, due: iso(-3), ok: 0, fail: 0, kind: 'sach' });
  const history = Array.from({ length: 20 }, (_, i) => ({ date: iso(25 - i), accuracy: 70, blunders: 1, mistakes: 1, inaccuracies: 1, moves: 30, source: 'import', dated: true, key: `import-lichess-w${i}`, outcome: 'loss' }));
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': history, 'sachmat.mistakes': [mistake(1, 1), mistake(2, 2)] });
  await open(page);
  const ask = page.getByTestId('why-ask');
  await expect(ask).toContainText('Co se tu stalo?');
  await expect(ask).toContainText('Zahrál jsi Jf6, lepší bylo g6');
  await expect(ask.locator('.opts button[data-cause]')).toHaveCount(5);
  await expect(ask).toContainText('Lichess proti Karlovi. Zahrál jsi');
  // na telefonu je šachovnice přes celou šířku karty (ne úzký sloupec vedle odpovědí) a odpovědi jsou pod ní
  const board = (await ask.locator('cg-board').boundingBox())!;
  const first = (await ask.locator('.opts button[data-cause]').first().boundingBox())!;
  expect(board.width).toBeGreaterThan(280);
  expect(first.y).toBeGreaterThan(board.y + board.height - 1);
  // tablet na šířku (iPad Air 1180 × 820): karta je v polovině obrazovky – šachovnice vedle odpovědí, ale zabírá větší díl karty
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect.poll(async () => (await ask.locator('cg-board').boundingBox())!.width).toBeGreaterThan(220);
  const wide = (await ask.locator('cg-board').boundingBox())!;
  const beside = (await ask.locator('.opts button[data-cause]').first().boundingBox())!;
  expect(beside.x).toBeGreaterThan(wide.x + wide.width - 1);
  expect(wide.width).toBeGreaterThan(beside.width);
  await page.setViewportSize({ width: 402, height: 874 });
  await expect.poll(async () => (await ask.locator('cg-board').boundingBox())!.width).toBeGreaterThan(280);
  // pozice se šipkami: zahraný tah a lepší tah
  await expect(ask.locator('svg.cg-shapes g line')).toHaveCount(2);
  await ask.locator('button[data-cause="hrozba"]').click();
  // další nezodpovězená chyba; tu přeskočíme
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: /přeskočit/ }).click();
  await expect(ask).toHaveCount(0);
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.whyLog')!));
  expect(log.w1.c).toBe('hrozba');
  expect(log.w2.c).toBe('skip');
  // souhrn na profilu
  await open(page, 'profil');
  await expect(page.getByTestId('attention-why')).toContainText('u 1 chyby');
  await expect(page.getByTestId('attention-why')).toContainText('1× neviděná hrozba');
});
