// Partie s počítačem: naostro na čas (hodiny, zápis do historie, profil), remíza opakováním, pád praporku.
import { test, expect, seed, open, ls, state, text, game, boardReady, clickMove, waitForMoves, waitForResult, START_FEN, editOptions } from './helpers';
import type { Page } from '@playwright/test';

const SETTINGS = { onboarded: true, coachPopup: false, color: 'w' };

/** Zahraje první tah ze seznamu, který pozice dovolí, a počká na odpověď soupeře. */
async function playOneOf(page: Page, candidates: [string, string][]) {
  const before = (await game(page)).moves.length;
  for (const [from, to] of candidates) {
    await clickMove(page, from, to);
    const accepted = await expect
      .poll(async () => (await game(page)).moves.length, { timeout: 1500 })
      .toBeGreaterThan(before)
      .then(() => true)
      .catch(() => false);
    if (accepted) {
      await waitForMoves(page, before + 2);
      return;
    }
  }
  throw new Error('žádný z připravených tahů nešel zahrát');
}

/** Zavře okna, která se po partii mohou objevit přes obrazovku (rada trenéra, sebereflexe). */
async function closeDialogs(page: Page) {
  for (let k = 0; k < 3; k++) {
    const b = page.getByRole('button', { name: /Rozumím|Přeskočit|Zavřít/ }).first();
    if (!(await b.isVisible().catch(() => false))) return;
    await b.click();
  }
}

test('partie naostro na čas: hodiny přežijí obnovení, partie se zapíše jednou a je vidět v profilu', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': SETTINGS });
  await open(page, 'hra');
  await page.locator('label.mode', { hasText: 'Naostro' }).click();
  // tréninková partie naostro: barvu, soupeře i hodiny si hráč volí sám (měřená partie barvu losuje)
  await editOptions(page);
  await page.locator('label', { hasText: 'Tréninková' }).click();
  await page.locator('label', { hasText: '5 + 3' }).click();
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  expect((await game(page)).mode).toBe('real');

  // klidné vývinové tahy; náhradní pro případ, že soupeřova odpověď hlavní tah znemožní
  const plan: [string, string][][] = [
    [['e2', 'e4']],
    [['g1', 'f3'], ['d2', 'd3']],
    [['f1', 'c4'], ['f1', 'e2'], ['d2', 'd3']],
    [['d2', 'd3'], ['b1', 'c3'], ['e1', 'g1']],
    [['b1', 'c3'], ['c2', 'c3'], ['e1', 'g1'], ['c1', 'd2']],
    [['c1', 'e3'], ['c1', 'd2'], ['e1', 'g1'], ['a2', 'a3'], ['h2', 'h3']],
  ];
  for (const candidates of plan) await playOneOf(page, candidates);

  // naostro: bez nápověd, bez vracení tahů, bez ukazatele hodnocení
  await expect(page.locator('.toolbar button')).toHaveCount(3);
  await expect(page.locator('.board-row .bar')).toHaveCount(0);
  await expect(page.locator('.clocks')).toContainText(/Ty \d:\d\d/);

  // hodiny běží na mém tahu a průběžně se ukládají
  const c1 = (await game(page)).clock;
  await expect.poll(async () => (await game(page)).clock.me, { timeout: 12_000, message: 'běžící hodiny se mají uložit' }).toBeLessThan(c1.me);
  const beforeReload = (await game(page)).clock.me;
  await page.reload();
  await boardReady(page);
  const c2 = (await game(page)).clock;
  expect(c2.me).toBeLessThanOrEqual(beforeReload);
  expect(c2.me).toBeGreaterThan(beforeReload - 15_000);
  expect(c2.opp).toBe(c1.opp);
  const shown = (await text(page, '.clocks')).match(/Ty (\d):(\d\d)/)!;
  expect(+shown[1] * 60 + +shown[2]).toBeLessThanOrEqual(Math.ceil(beforeReload / 1000));
  expect((await game(page)).moves.length).toBe(12);

  // vzdát → trenér rozebere celou partii
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  await expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible({ timeout: 120_000 });
  await closeDialogs(page);

  const history = await state.history(page);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ mode: 'real', outcome: 'loss' });
  const stats = await ls(page, 'sachmat.stats');
  expect(stats).toMatchObject({ games: 1, losses: 1, accuracyGames: 1 });

  // po obnovení stránky se partie nezapočítá podruhé
  await page.reload();
  await expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible({ timeout: 30_000 });
  await closeDialogs(page);
  const stats2 = await ls(page, 'sachmat.stats');
  expect(stats2).toMatchObject({ games: 1, losses: 1, accuracyGames: 1 });
  expect(stats2.accuracySum).toBe(stats.accuracySum);
  expect(await state.history(page)).toHaveLength(1);

  // průchod partií s trenérem
  await page.locator('.report button', { hasText: 'Projít partii' }).click();
  await page.getByRole('button', { name: 'Další tah ▶' }).click();
  await expect(page.locator('.walk').first()).toContainText('tah 1 / 12');

  // profil: úroveň, řádek partií naostro; jméno se propíše na úvodní obrazovku
  await open(page, 'profil');
  const main = page.locator('main');
  // bez započítané partie, úloh a testu aplikace úroveň netvrdí
  await expect(main).toContainText('Úroveň zatím neznám');
  // srovnání „naostro a s trenérem“ je v Podrobnostech
  await open(page, 'pokrok');
  await expect(main.locator('tr', { hasText: 'Naostro a online' }).locator('td').first()).toHaveText('1');
  // tréninková partie naostro se do ratingu nepočítá, takže úroveň zatím nemá z čeho vzniknout
  // a týdenní snímek se nezapíše (výchozí hodnoty by se jinak staly základem pro srovnání)
  expect(Object.keys((await ls(page, 'sachmat.profileLog')) ?? {})).toHaveLength(0);
  expect((await state.stats(page)).ratedGames ?? 0).toBe(0);
  await open(page, 'profil');
  await page.locator('button.link', { hasText: /jméno/ }).click();
  await page.fill('input[aria-label="Tvoje jméno"]', 'Tester');
  await page.getByRole('button', { name: 'Uložit' }).click();
  await expect.poll(async () => (await ls(page, 'sachmat.settings')).playerName).toBe('Tester');
  await open(page);
  await expect(page.locator('.hero h1')).toContainText('Tester');
});

test('trojí opakování pozice ukončí partii remízou', async ({ page }) => {
  // 2× tam a zpět jezdci; po mém Jg1 nastane výchozí pozice potřetí
  const moves = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6'];
  await seed(page, {
    'sachmat.settings': { ...SETTINGS, evalBar: true, guard: 'off' },
    'sachmat.game': { startFen: START_FEN, moves, myColor: 'w', level: 2, reviews: moves.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine' },
  });
  await open(page, 'hra');
  await boardReady(page);
  await clickMove(page, 'f3', 'g1');
  // kdyby tah zastavil Strážce pozornosti, zahrajeme ho i tak
  const anyway = page.getByRole('button', { name: 'Hrát přesto' });
  let result: string | null = null;
  await expect
    .poll(
      async () => {
        if (await anyway.isVisible().catch(() => false)) await anyway.click().catch(() => {});
        return (result = (await game(page)).result);
      },
      { timeout: 45_000, message: 'partie má skončit remízou' },
    )
    .not.toBeNull();
  expect(result).toBe('Remíza – trojí opakování pozice.');
  const g = await game(page);
  expect(g.outcome).toBe('draw');
  expect(g.moves).toHaveLength(11);
  await expect(page.locator('.status')).toContainText('Remíza – trojí opakování pozice.');
  expect((await ls(page, 'sachmat.stats')).draws).toBe(1);
});

test('pád praporku: když mi dojde čas, partie končí prohrou', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': SETTINGS,
    'sachmat.game': {
      startFen: START_FEN, moves: ['e2e4', 'e7e5'], myColor: 'w', level: 2, reviews: [null, null], result: null, tips: [], counted: false,
      mode: 'real', style: 'engine', clock: { me: 2500, opp: 600_000, inc: 0, label: '5 + 3' },
    },
  });
  await open(page, 'hra');
  await boardReady(page);
  await expect(page.locator('.clocks')).toContainText('Soupeř 10:00');
  expect(await waitForResult(page, 20_000)).toBe('Prohrál jsi na čas.');
  await expect(page.locator('.clocks')).toContainText('Ty 0:00');
  await expect(page.locator('.status')).toContainText('Prohrál jsi na čas.');
  const g = await game(page);
  expect(g.outcome).toBe('loss');
  expect((await ls(page, 'sachmat.stats')).losses).toBe(1);
});

// Regrese (opraveno ve v0.13): po pádu praporku se do uložené partie zapsal čas z předposledního tiknutí hodin
// (např. 250 ms místo 0), takže po obnovení stránky hodiny prohrané partie ukazovaly „Ty 0:01“.
test('po pádu praporku ukazují hodiny 0:00 i po obnovení stránky', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': SETTINGS,
    'sachmat.game': {
      startFen: START_FEN, moves: ['e2e4', 'e7e5'], myColor: 'w', level: 2, reviews: [null, null], result: null, tips: [], counted: false,
      mode: 'real', style: 'engine', clock: { me: 1200, opp: 600_000, inc: 0, label: '5 + 3' },
    },
  });
  await open(page, 'hra');
  expect(await waitForResult(page, 20_000)).toBe('Prohrál jsi na čas.');
  await expect.poll(async () => (await game(page)).reviewed, { timeout: 30_000 }).toBe(true);
  expect((await game(page)).clock.me).toBe(0);
  await page.reload();
  await expect(page.locator('.clocks')).toContainText('Ty 0:00');
});

test('tvář soupeře: v okně nové partie se mění s úrovní a stylem, nad šachovnicí zůstává', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true, level: 2, style: 'human' } });
  await open(page, 'hra');
  const dialog = page.locator('dialog[open], .dialog, [role="dialog"]').first();
  // shrnutí výchozích voleb má tvář hned; po „Upravit volby“ je u posuvníku síly
  await expect(page.getByTestId('new-summary').locator('img')).toHaveAttribute('src', /souper-clovek-3/);
  await page.getByRole('button', { name: /Upravit volby/ }).click();
  const face = dialog.locator('.oppline img');
  await expect(face).toHaveAttribute('src', /souper-clovek-3/);
  await dialog.getByLabel('Počítač').check();
  await expect(face).toHaveAttribute('src', /souper-pocitac-3/);
});

