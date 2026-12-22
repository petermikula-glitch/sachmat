// „Jak častá je tahle chyba u hráčů tvé úrovně?“ – věta v rozboru partie podle sítě Maia (src/components/HumanShare.svelte):
// bez stažené sítě jen nabídka a žádné stahování; po přijetí věta s procenty; nepovedené stažení rozbor nerozbije.
import type { Page } from '@playwright/test';
import { test, expect, seed, open, text, boardReady } from './helpers';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const GAME_ID = 'e2e-human-share';
// 1.e4 e5 2.Jf3 d6 3.Sc4 Sg4 4.Jc3 g6 5.Jxe5 Sxd1 6.Sxf7+ Ke7 7.Jd5# – hráč (černý) spadl do Légalovy pasti
const MOVES = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'];

function review(ply: number, uci: string, san: string, cls: string, best: [string, string] | null, line: string) {
  return {
    ply,
    uci,
    san,
    cls,
    drop: cls === 'blunder' ? 60 : cls === 'mistake' ? 25 : 2,
    accuracy: cls === 'blunder' ? 10 : cls === 'mistake' ? 45 : 90,
    bestUci: best?.[0] ?? null,
    bestSan: best?.[1] ?? null,
    bestLine: best ? [best[1]] : [],
    title: '',
    lines: [line],
    arrows: [],
  };
}

const ARCHIVE = [
  {
    id: GAME_ID,
    date: '2026-12-01',
    at: 1796000000000,
    source: 'hra',
    mode: 'real',
    startFen: START,
    moves: MOVES,
    myColor: 'b',
    result: 'Prohrál jsi matem.',
    outcome: 'loss',
    opponent: 'Lidský soupeř · Začátečník',
    accuracy: 62,
    blunders: 1,
    mistakes: 1,
    reviews: [
      null,
      review(2, 'e7e5', 'e5', 'ok', null, 'Dobrý tah do centra.'),
      null,
      review(4, 'd7d6', 'd6', 'ok', null, 'Kryješ pěšce.'),
      null,
      review(6, 'c8g4', 'Sg4', 'ok', null, 'Vazba na jezdce.'),
      null,
      // chyba bez známého nejlepšího tahu → věta jen o zahraném tahu
      review(8, 'g7g6', 'g6', 'mistake', null, 'Tenhle tah nic neřeší.'),
      null,
      review(10, 'g4d1', 'Sxd1', 'blunder', ['d6e5', 'dxe5'], 'Dáma byla návnada – přichází mat.'),
      null,
      review(12, 'e8e7', 'Ke7', 'ok', null, 'Jediný tah.'),
      null,
    ],
  },
];

const SEED = {
  'sachmat.settings': { onboarded: true, coachPopup: false },
  // hráč s odehranými partiemi → odhad úrovně 1100 („hráčů tvé úrovně“)
  'sachmat.stats': { gameRating: 1100, ratedGames: 12, games: 12, gameRatingBasis: 'naostro' },
  'sachmat.archive': ARCHIVE,
};

const MODEL_FILES = /\/maia\/.*\.onnx|ort-wasm/;
const SENTENCE = /Tenhle tah tu hraje (jen )?(asi \d+ %|méně než 1 %|přes 95 %) hráčů tvé úrovně – /;

interface MaiaTrace {
  state: { status: string; cached: boolean };
  probs: { calls: number; lastMs: number; maxMs: number };
  load: { ms: number; filesMs: number; cached: boolean } | null;
}
const maia = (page: Page): Promise<MaiaTrace | null> =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { __sachmatMaia?: MaiaTrace }).__sachmatMaia ?? null)));

/** Otevře partii z archivu a ukáže rozbor tahu se zadaným zápisem. */
async function openMove(page: Page, san: string) {
  await open(page, `partie/${GAME_ID}`);
  await boardReady(page);
  await showMove(page, san);
}
async function showMove(page: Page, san: string) {
  await page.locator('.moves .mv', { hasText: san }).click();
  await expect(page.locator('article.msg h3')).toContainText(san);
}

test('bez sítě jen nabídka a nic se nestahuje; po přijetí věta s procenty, příště z mezipaměti', async ({ page, context }) => {
  test.slow();
  const modelRequests: string[] = [];
  context.on('request', (r) => {
    if (MODEL_FILES.test(r.url())) modelRequests.push(r.url());
  });
  await seed(page, SEED);
  await openMove(page, 'Sxd1');
  const card = page.locator('article.msg');
  const share = card.locator('.human-share');

  // nabídka: jedna řádka u hrubé chyby, zbytek rozboru beze změny
  await expect(share).toContainText('Jak častá je tahle chyba u hráčů tvé úrovně?');
  await expect(share.getByRole('button', { name: 'Stáhnout Maiu (asi 14 MB)' })).toBeVisible();
  await expect(card).toContainText('Dáma byla návnada');
  expect((await maia(page))?.state.status).toBe('idle');
  // u dobrého tahu se neukazuje nic, u další chyby zase nabídka – a pořád se nic nestáhlo
  await showMove(page, 'Sg4');
  await expect(page.locator('.human-share')).toHaveCount(0);
  await showMove(page, 'g6');
  await expect(share).toContainText('Jak častá je tahle chyba');
  expect(modelRequests).toEqual([]);

  // přijetí → stáhne se model a běhové prostředí, objeví se věta
  await showMove(page, 'Sxd1');
  await share.getByRole('button', { name: /Stáhnout Maiu/ }).click();
  await expect(share).toContainText(SENTENCE, { timeout: 90_000 });
  await expect(share).toContainText(/Nejlepší tah dxe5 /);
  await expect(share).toContainText('Odhad sítě Maia pro rating kolem 1100');
  await expect(share.locator('button.link')).toHaveCount(0); // nabídka zmizela (zbývá jen tah, který jde ukázat na šachovnici)
  expect(modelRequests.length).toBe(2);
  // do Légalovy pasti padá velká část hráčů – síť to ví (kolem 1100 přes polovinu)
  const blunder = await share.innerText();
  const pct = Number(/asi (\d+) %/.exec(blunder)?.[1]);
  expect(pct).toBeGreaterThanOrEqual(35);
  expect(pct % 5).toBe(0);
  expect(blunder).toMatch(/těžké místo|častá chyba/);

  // chyba bez známého nejlepšího tahu: jen věta o zahraném tahu; dobrý tah nic
  await showMove(page, 'g6');
  await expect(share).toContainText(SENTENCE);
  await expect(share).not.toContainText('Nejlepší tah');
  await showMove(page, 'Ke7');
  await expect(page.locator('.human-share')).toHaveCount(0);

  // průchod partií s trenérem ukazuje tutéž větu
  await page.getByRole('button', { name: /Projít partii s trenérem/ }).click();
  const walk = page.locator('section.walk');
  await walk.getByRole('button', { name: /Další chyba/ }).click();
  await expect(walk.locator('h3')).toContainText('g6');
  await expect(walk.locator('.human-share')).toContainText(SENTENCE);
  await walk.getByRole('button', { name: /Další chyba/ }).click();
  await expect(walk.locator('h3')).toContainText('Sxd1');
  await expect(walk.locator('.human-share')).toContainText(blunder.split('\n')[0].trim());

  const trace = (await maia(page))!;
  expect(trace.probs.calls).toBe(2); // dvě pozice, každá spočítaná jednou (návraty se berou z paměti)
  expect(trace.probs.maxMs).toBeLessThan(2000);
  test.info().annotations.push({ type: 'maia', description: `výpočet pravděpodobností: poslední ${trace.probs.lastMs.toFixed(0)} ms, nejdelší ${trace.probs.maxMs.toFixed(0)} ms; načtení ${trace.load?.ms} ms` });
  console.log(`[human-share] výpočet sítě: poslední ${trace.probs.lastMs.toFixed(1)} ms, nejdelší ${trace.probs.maxMs.toFixed(1)} ms; první načtení ${trace.load?.ms} ms (soubory ${trace.load?.filesMs} ms)`);

  // příště: síť je v mezipaměti → žádná nabídka, žádné stahování, věta se ukáže sama (i bez připojení)
  await context.route(MODEL_FILES, (r) => r.abort('internetdisconnected'));
  modelRequests.length = 0;
  await page.reload();
  await boardReady(page);
  await showMove(page, 'Sxd1');
  await expect(share).toContainText(blunder.split('\n')[0].trim(), { timeout: 60_000 });
  expect(await text(page)).not.toContain('Stáhnout Maiu');
  expect(modelRequests).toEqual([]);
  expect((await maia(page))?.load?.cached).toBe(true);
});

test('odmítnutá nabídka se do zavření aplikace neukáže a nic se nestáhne', async ({ page, context }) => {
  const modelRequests: string[] = [];
  context.on('request', (r) => {
    if (MODEL_FILES.test(r.url())) modelRequests.push(r.url());
  });
  await seed(page, SEED);
  await openMove(page, 'Sxd1');
  const share = page.locator('.human-share');
  await share.getByRole('button', { name: 'Teď ne' }).click();
  await expect(share).toHaveCount(0);
  await expect(page.locator('article.msg')).toContainText('Dáma byla návnada');
  await showMove(page, 'g6');
  await expect(share).toHaveCount(0);

  await page.reload();
  await boardReady(page);
  await showMove(page, 'Sxd1');
  await expect(page.locator('article.msg')).toContainText('Dáma byla návnada');
  // stav sítě je zjištěný (kód Maii běží), a přesto se nabídka neukázala
  await expect.poll(async () => (await maia(page))?.state.status).toBe('idle');
  await expect(share).toHaveCount(0);
  expect(modelRequests).toEqual([]);
});

test('když se síť nepodaří stáhnout, řekne to srozumitelně a rozbor funguje dál; „Zkusit znovu“ ji stáhne', async ({ page, context }) => {
  test.slow();
  await context.route('**/maia/**', (r) => r.abort('failed'));
  await seed(page, SEED);
  await openMove(page, 'Sxd1');
  const card = page.locator('article.msg');
  const share = card.locator('.human-share');
  await share.getByRole('button', { name: /Stáhnout Maiu/ }).click();
  await expect(share).toContainText('Maiu se nepodařilo stáhnout (jsi připojený?)', { timeout: 60_000 });
  await expect(share.getByRole('button', { name: 'Zkusit znovu' })).toBeVisible();
  expect((await maia(page))?.state.status).toBe('failed');

  // zbytek rozboru funguje: text trenéra, přechod na jiný tah, průchod partií
  await expect(card).toContainText('Dáma byla návnada');
  await showMove(page, 'g6');
  await expect(card).toContainText('Tenhle tah nic neřeší.');
  await expect(share).toContainText('Maiu se nepodařilo stáhnout');
  await showMove(page, 'Sg4');
  await expect(card).toContainText('Vazba na jezdce.');
  await page.getByRole('button', { name: /Projít partii s trenérem/ }).click();
  const walk = page.locator('section.walk');
  await walk.getByRole('button', { name: /Další chyba/ }).click();
  await expect(walk).toContainText('Tenhle tah nic neřeší.');
  await expect(walk.locator('.human-share')).toContainText('Maiu se nepodařilo stáhnout');

  // připojení je zpět → „Zkusit znovu“ stáhne síť hned (bez čekání na další pokus)
  await context.unroute('**/maia/**');
  await walk.locator('.human-share').getByRole('button', { name: 'Zkusit znovu' }).click();
  await expect(walk.locator('.human-share')).toContainText(SENTENCE, { timeout: 90_000 });
});
