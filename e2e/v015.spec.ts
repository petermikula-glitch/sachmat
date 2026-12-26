// Verze 0.15: přehlednější Trénink a úvod, Co je nového, Zkouška zařízení, poslední známý stav v Online, „Zpomal“.
import { test, expect, seed, open, boardReady, clickMove, apiCall, START_FEN } from './helpers';

test.describe('bez serveru', () => {
  test('Trénink: čtyři skupiny, jedno doporučené cvičení, zbytek pod „Další“; úvod má nejvýš jedno upozornění', async ({ page }) => {
    await seed(page);
    await open(page, 'trenink');
    await expect(page.locator('h2.sec')).toHaveText([/^Pozornost/, /^Taktika a propočet/, /^Strategie/, /^Zahájení a koncovky/, 'Partie a rozbor']);
    // jedno doporučení na celou obrazovku (dřív svítilo ve všech čtyřech skupinách); ostatní skupiny mají jen důvod
    await expect(page.locator('.rec-chip')).toHaveCount(1);
    await expect(page.getByTestId('group-why')).toHaveCount(3);
    // profil a pokrok jsou pod záložkou Já, ne mezi odkazy Tréninku
    await expect(page.locator('nav.links a[href="#/profil"]')).toHaveCount(0);
    // sbalená cvičení jsou dostupná po rozbalení
    const hidden = page.locator('a.tile[href="#/trenink/zmena"]');
    await expect(hidden).toBeHidden();
    await page.locator('details.rest > summary').first().click();
    await expect(hidden).toBeVisible();
    await expect(page.locator('.links a')).toHaveCount(5);
    // první karta je krok dnešního plánu, druhá odkaz na cestu
    await page.locator('a.today').first().click();
    await expect(page.locator('main h1, main h2').first()).toBeVisible();

    await open(page);
    await expect(page.locator('.card.plan')).toBeVisible();
    // zdůvodnění má jen krok, který je na řadě
    await expect(page.locator('.steps li .txt .muted')).toHaveCount(1);
    await expect(page.locator('a.card.resume')).toHaveCount(0);
    await expect(page.locator('details.more-cards')).not.toHaveAttribute('open', '');
    await page.locator('details.more-cards > summary').click();
    await expect(page.locator('a.card.summary')).toBeVisible();
  });

  test('Co je nového: přehled novinek s odkazy', async ({ page }) => {
    await seed(page);
    await open(page, 'nastaveni');
    // na úzkém displeji je oddíl Aplikace sbalený – rozbalí se ťuknutím
    const appSection = page.locator('details[data-section="Aplikace"]');
    if (!(await appSection.evaluate((el: HTMLDetailsElement) => el.open))) await appSection.locator('summary').click();
    await page.getByRole('link', { name: /Co je nového/ }).click();
    await expect(page.locator('h1')).toHaveText('Co je nového');
    const first = page.locator('details.card').first();
    await expect(first).toHaveAttribute('open', '');
    await expect(first.locator('li')).not.toHaveCount(0);
    await first.getByRole('link', { name: 'Vyzkoušet →' }).first().click();
    await expect(page.locator('main h1').first()).toBeVisible();
  });

  test('„Zpomal“: slabý tah zahraný hned dostane upozornění', async ({ page }) => {
    test.slow();
    // 1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.d3 d6 5.Jc3 Jf6 6.Sg5 h6 – bílý na tahu, sedmý tah
    const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'd7d6', 'b1c3', 'g8f6', 'c1g5', 'h7h6'];
    await seed(page, {
      'sachmat.settings': { onboarded: true, guard: 'off', askWhy: false, coachPopup: false },
      'sachmat.game': { startFen: START_FEN, moves, myColor: 'w', level: 2, reviews: moves.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine' },
    });
    await open(page, 'hra');
    await boardReady(page);
    // střelec za pěšce: zjevně slabý tah, zahraný bez čekání
    await clickMove(page, 'c4', 'f7');
    await expect(page.locator('main')).toContainText('Zpomal', { timeout: 60_000 });
    await expect(page.locator('main')).toContainText('šachy, braní, hrozby');
  });
});

test.describe('se serverem', () => {
  test.use({ api: true });

  test('Zkouška zařízení projde všechny body a výsledek dorazí jako hlášení', async ({ page }) => {
    test.slow();
    await page.route('https://tablebase.lichess.ovh/**', (r) => r.fulfill({ json: { category: 'win', dtz: 5, dtm: 9, moves: [] }, headers: { 'access-control-allow-origin': '*' } }));
    await seed(page);
    await open(page, 'zarizeni');
    await page.getByRole('button', { name: 'Spustit zkoušku' }).click();
    await expect(page.locator('.checks li')).toHaveCount(9, { timeout: 90_000 });
    // rychlost startu změřená přímo na tomto zařízení (při každém spuštění se uloží)
    await expect(page.locator('.checks li', { hasText: 'Rychlost spouštění' })).toContainText(/Poslední start trval \d+,\d s: načtení dat/);
    await expect(page.locator('.checks li', { hasText: 'Šachový motor' })).toContainText('Rozbor výchozí pozice');
    await expect(page.locator('.checks li', { hasText: 'Soupeř Maia' })).toContainText('Nezkoušeno');
    await expect(page.locator('.checks li', { hasText: 'Server' })).toContainText('Odpověděl za');
    await expect(page.locator('.checks li', { hasText: 'Databáze koncovek' })).toContainText('Odpovídá');
    await expect(page.locator('.checks li.fail')).toHaveCount(0);
    await page.getByRole('button', { name: 'Poslat výsledek' }).click();
    await expect(page.locator('main')).toContainText('Odesláno, díky');
  });

  test('Online ukáže poslední známý stav hned, i když server odpovídá pomalu', async ({ page }) => {
    await seed(page);
    await open(page, 'online');
    await page.getByPlaceholder('např. Petr').fill('Karel');
    await page.getByRole('button', { name: 'Pokračovat' }).click();
    await expect(page.locator('main')).toContainText('Hraješ jako');
    const created = await apiCall(page, 'games', { color: 'w' });
    expect(created.status).toBe(201);
    await page.reload();
    await expect(page.locator('ul.games li')).toHaveCount(1);

    // příště server „spí“: seznam je vidět hned z paměti zařízení, s poznámkou
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/games', async (route) => {
      await gate;
      await route.continue();
    });
    await page.reload();
    await expect(page.locator('ul.games li')).toHaveCount(1);
    await expect(page.locator('main')).toContainText('Ukazuji stav z');
    release();
    await expect(page.locator('main')).not.toContainText('Ukazuji stav z');
    await expect(page.locator('ul.games li')).toHaveCount(1);
  });
});
