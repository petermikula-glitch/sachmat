// Online partie mezi přáteli: dva hráči (dva prohlížeče) proti skutečnému API – viz e2e/README.md.
import { test, expect, seed, open, hash, state, boardInView, clickMove, pieceAt, flipped, apiCall, serverSql, sentPushes } from './helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

const status = (page: Page) => page.locator('.card.status');
const moves = (page: Page) => page.locator('.moves .mv');

/** Otevře Online a zvolí přezdívku (první návštěva: zařízení si založí hráče). */
async function enter(page: Page, name: string, route = 'online') {
  await open(page, route);
  await page.getByPlaceholder('např. Petr').fill(name);
  await page.getByRole('button', { name: 'Pokračovat' }).click();
}

/** Založí partii (barva: „Bílé“ / „Černé“) a vrátí její kód z pozvánky. */
async function createGame(page: Page, color: 'Bílé' | 'Černé', opts: { clock?: boolean } = {}): Promise<string> {
  await expect(page.locator('main')).toContainText('Hraješ jako');
  await page.getByRole('radio', { name: color }).check();
  if (opts.clock) await page.getByRole('radio', { name: /Na hodiny/ }).check();
  await page.getByRole('button', { name: 'Vytvořit partii a pozvat kamaráda' }).click();
  const code = page.getByLabel('Kód partie');
  await expect(code).toHaveText(/^[A-Z0-9]{6}$/);
  const id = await code.innerText();
  expect(await hash(page)).toBe(`/online/${id}`);
  return id;
}

/** Připojí se do partie kódem od kamaráda. */
async function joinByCode(page: Page, id: string) {
  await page.getByLabel('Kód partie').fill(id.toLowerCase()); // na velikosti písmen nezáleží
  await page.getByRole('button', { name: 'Připojit se' }).click();
  await page.getByRole('button', { name: 'Přijmout a hrát' }).click();
}

/** Zahraje tah (hráč musí být na tahu) a ověří, že ho bez obnovení stránky vidí obě strany. */
async function play(mover: Page, other: Page, from: string, to: string, san: string) {
  await expect(status(mover)).toContainText('Jsi na tahu');
  await expect(status(mover)).not.toContainText('odesílám');
  const before = await moves(mover).count();
  await boardInView(mover);
  await clickMove(mover, from, to);
  for (const page of [mover, other]) {
    await expect(moves(page), `tah ${san} v zápisu`).toHaveCount(before + 1);
    await expect(moves(page).last()).toHaveText(san);
  }
  await expect(status(other)).toContainText('Jsi na tahu');
}

/** Počká, až trenér dohranou partii rozebere (běží sám hned po konci partie). */
const reviewed = (page: Page) => expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible({ timeout: 90_000 });

test('partie na hodiny: pozvání kódem, tahy naživo, odmítnutá remíza, vzdání a zápis výsledku u obou hráčů', async ({ page: anna, newDevice }) => {
  test.slow();
  await seed(anna);
  const bara = await newDevice();

  // Anna založí partii, Bára se připojí kódem
  await enter(anna, 'Anna');
  const id = await createGame(anna, 'Bílé', { clock: true });
  // (upozornění se z testovacího serveru neposílají – jen se zapisuje, co by Anně přišlo)
  const push = `https://fcm.googleapis.com/fcm/send/e2e-${id}`;
  expect((await apiCall(anna, 'push/subscribe', { subscription: { endpoint: push, keys: { p256dh: 'x', auth: 'y' } } })).status).toBe(200);
  await enter(bara, 'Bára');
  await joinByCode(bara, id);

  // Anna se o soupeřce dozví bez obnovení stránky
  await expect(status(anna)).toContainText('Jsi na tahu');
  await expect(anna.locator('.player.top .pname')).toContainText('Bára');
  await expect(status(bara)).toContainText('Táhne Anna');
  await expect.poll(() => flipped(anna)).toBe(false);
  await expect.poll(() => flipped(bara)).toBe(true);
  await expect(status(anna)).toContainText('10 + 5 · hodiny se spustí po prvním tahu obou hráčů');
  await expect(anna.getByRole('timer')).toHaveText(['10:00', '10:00']);

  // deset půltahů střídavě
  const line: [string, string, string][] = [
    ['e2', 'e4', 'e4'], ['e7', 'e5', 'e5'], ['g1', 'f3', 'Jf3'], ['b8', 'c6', 'Jc6'], ['f1', 'c4', 'Sc4'],
    ['f8', 'c5', 'Sc5'], ['c2', 'c3', 'c3'], ['g8', 'f6', 'Jf6'], ['d2', 'd3', 'd3'], ['d7', 'd6', 'd6'],
  ];
  for (const [i, [from, to, san]] of line.entries()) {
    const [mover, other] = i % 2 === 0 ? [anna, bara] : [bara, anna];
    await play(mover, other, from, to, san);
    // tah soupeře se na šachovnici přehraje (figura na cílové pole dojede s krátkou animací)
    if (i === 0) await expect.poll(() => pieceAt(bara, 'e4')).toBe('white pawn');
    if (i === 1) await expect.poll(() => pieceAt(anna, 'e5')).toBe('black pawn');
  }
  // po prvním tahu obou běží hodiny tomu, kdo je na tahu, a za tah se přičetlo 5 s
  await expect(status(anna)).not.toContainText('hodiny se spustí');
  await expect(anna.locator('.player:not(.top) .clock')).toHaveClass(/running/);
  await expect(bara.locator('.player.top .clock')).toHaveClass(/running/);
  await expect(bara.locator('.player:not(.top) .clock')).toHaveText(/^(9:[0-5]|10:[0-2])\d$/);

  // Anna nabídne remízu, Bára odmítne – partie pokračuje
  const offerBtn = anna.locator('.side button', { hasText: 'remíz' });
  await offerBtn.click();
  await expect(offerBtn).toHaveText('Remíza nabídnuta');
  await expect(offerBtn).toBeDisabled();
  const offer = bara.locator('.card.offer');
  await expect(offer).toContainText('Anna nabízí remízu');
  await offer.getByRole('button', { name: 'Odmítnout' }).click();
  await expect(offer).toHaveCount(0);
  await expect(offerBtn).toHaveText('½ Nabídnout remízu');
  await expect(offerBtn).toBeEnabled();
  await play(anna, bara, 'h2', 'h3', 'h3');

  // Bára se vzdá (potvrzovací dialog se přijme sám)
  await bara.getByRole('button', { name: /Vzdát/ }).click();
  await expect(status(bara)).toContainText('Prohrál jsi (vzdání)');
  await expect(status(anna)).toContainText('Vyhrál jsi (vzdání)');
  await expect(status(anna)).toContainText('Vzájemné skóre: Ty 1 : 0 Bára (1 partie)');
  await expect(status(bara)).toContainText('Vzájemné skóre: Ty 0 : 1 Anna (1 partie)');
  await expect(anna.locator('.clock.running')).toHaveCount(0);
  expect(await serverSql(anna, 'SELECT status, result, reason, moves FROM games WHERE id = $1', [id])).toEqual([
    { status: 'finished', result: '1-0', reason: 'resign', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 h2h3' },
  ]);

  // Anně by přišla upozornění, že se soupeřka připojila a že se vzdala (tahy se v partii na hodiny neoznamují)
  const pushes = (await sentPushes(anna, push)).map((p) => p.payload);
  expect(pushes.map((p) => p.title)).toEqual(['Šachmat – Bára', 'Výhra!']);
  expect(pushes[0]).toMatchObject({ body: 'Bára přijal(a) pozvánku. Partie začíná! Jsi na tahu.', url: `/#/online/${id}`, badge: 1 });
  expect(pushes[1]).toMatchObject({ body: 'Bára se vzdal(a). Vyhrál(a) jsi.', gameId: id, badge: 0 });

  // trenér partii oběma rozebere; uloží se do historie i do archivu (Moje partie)
  for (const [page, outcome, opp] of [[anna, 'win', 'Bára'], [bara, 'loss', 'Anna']] as const) {
    await reviewed(page);
    const record = (await state.history(page)).find((h) => h.key === `online-${id}`);
    expect(record).toMatchObject({ source: 'online', outcome, label: `proti ${opp}` });
    expect((await state.archive(page)).map((g) => g.id)).toEqual([`online-${id}`]);
  }
  await open(anna, 'partie');
  await expect(anna.locator('a.item')).toContainText(['Výhra · Online · Bára']);
  await expect(anna.locator('a.item')).toContainText(['online · 6 tahů']);

  // seznam partií, přátelé a žebříček (rating: výhra nad stejně silným soupeřem = +20)
  await open(anna, 'online');
  await expect(anna.locator(`a[href="#/online/${id}"]`)).toContainText(/Bára.*hraješ bílými · 11 půltahů.*Vyhrál jsi \(vzdání\)/s);
  await expect(anna.locator('.friends li')).toContainText(['Bára 1180? · skóre 1:0 (1 partie)']);
  await expect(anna.locator('.board li')).toContainText([/1\.\s*Anna \(ty\).*1220/s, /2\.\s*Bára.*1180/s]);
  await open(bara, 'online');
  await expect(bara.locator(`a[href="#/online/${id}"]`)).toContainText(/Anna.*hraješ černými · 11 půltahů.*Prohrál jsi \(vzdání\)/s);
  await expect(bara.locator('.friends li')).toContainText(['Anna 1220? · skóre 0:1 (1 partie)']);
  await expect(bara.locator('main')).toContainText('rating 1180');
});

test('odveta: po partii ji jeden nabídne, druhý přijme a barvy se prohodí', async ({ page: anna, newDevice }) => {
  test.slow();
  await seed(anna);
  const bara = await newDevice();

  // první partie: Anna bílá, pozvánka odkazem (Bára ještě nemá přezdívku)
  await enter(anna, 'Anna');
  const first = await createGame(anna, 'Bílé');
  await enter(bara, 'Bára', `online/${first}`);
  await expect(bara.locator('main')).toContainText('Hráč Anna tě zve na partii. Budeš hrát černými.');
  await bara.getByRole('button', { name: 'Přijmout a hrát' }).click();
  await play(anna, bara, 'e2', 'e4', 'e4');
  await play(bara, anna, 'e7', 'e5', 'e5');
  await anna.getByRole('button', { name: /Vzdát/ }).click();
  await expect(status(bara)).toContainText('Vyhrál jsi (vzdání)');

  // Anna chce odvetu → Bára ji uvidí u dohrané partie
  await anna.getByRole('button', { name: /Odveta/ }).click();
  await expect.poll(() => hash(anna)).not.toBe(`/online/${first}`);
  const second = (await hash(anna)).split('/')[2];
  await expect(status(anna)).toContainText('Táhne Bára');
  // šachovnice nové partie se otáčí až po načtení jejího stavu – proto s čekáním
  await expect.poll(() => flipped(anna)).toBe(true);
  await bara.getByRole('button', { name: 'Odveta je připravená →' }).click();
  await expect.poll(() => hash(bara)).toBe(`/online/${second}`);
  await expect.poll(() => flipped(bara)).toBe(false);
  await expect(status(bara)).toContainText('Vzájemné skóre: Ty 1 : 0 Anna (1 partie)');

  // odveta: Bára bílá, Anna dá „bláznovský mat“
  await play(bara, anna, 'f2', 'f3', 'f3');
  await play(anna, bara, 'e7', 'e5', 'e5');
  await play(bara, anna, 'g2', 'g4', 'g4');
  await expect(status(anna)).toContainText('Jsi na tahu');
  await boardInView(anna);
  await clickMove(anna, 'd8', 'h4');
  await expect(status(anna)).toContainText('Vyhrál jsi (mat)');
  await expect(status(bara)).toContainText('Prohrál jsi (mat)');
  await expect(moves(bara).last()).toHaveText('Dh4#');
  await expect(status(anna)).toContainText('Vzájemné skóre: Ty 1 : 1 Bára (2 partie)');

  // v seznamu jsou obě partie a skóre 1:1
  await open(bara, 'online');
  await expect(bara.locator(`a[href="#/online/${first}"]`)).toContainText('Vyhrál jsi (vzdání)');
  await expect(bara.locator(`a[href="#/online/${second}"]`)).toContainText('Prohrál jsi (mat)');
  await expect(bara.locator('.friends li')).toContainText(['skóre 1:1 (2 partie)']);
});

test('tah mimo pořadí ani nepovolený tah neprojde – v aplikaci ani přímo na serveru; divák jen sleduje', async ({ page: anna, newDevice }) => {
  await seed(anna);
  const bara = await newDevice();
  await enter(anna, 'Anna');
  const id = await createGame(anna, 'Bílé');
  await enter(bara, 'Bára');
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');
  await expect(status(bara)).toContainText('Táhne Anna');
  const onServer = async () => (await serverSql(anna, 'SELECT moves FROM games WHERE id = $1', [id]))[0].moves;

  // Bára není na tahu: šachovnice její tah nevezme
  await clickMove(bara, 'e7', 'e5');
  expect(await pieceAt(bara, 'e7')).toBe('black pawn');
  expect(await pieceAt(bara, 'e5')).toBe('');
  // Anna je na tahu, ale tah je nepovolený (pěšec o tři pole, soupeřova figura)
  await clickMove(anna, 'e2', 'e5');
  await clickMove(anna, 'e7', 'e5');
  expect(await pieceAt(anna, 'e2')).toBe('white pawn');
  expect(await pieceAt(anna, 'e7')).toBe('black pawn');
  await expect(moves(anna)).toHaveCount(0);
  expect(await onServer()).toBe('');

  // totéž mimo aplikaci, přímo na server: odmítne
  const version = (await apiCall(anna, `games/${id}`)).data.version;
  expect(await apiCall(bara, `games/${id}/move`, { uci: 'e7e5', version, ply: 0 })).toMatchObject({ status: 409, data: { error: 'Nejsi na tahu.' } });
  expect(await apiCall(anna, `games/${id}/move`, { uci: 'e2e5', version, ply: 0 })).toMatchObject({ status: 400, data: { error: 'Nepovolený tah.' } });
  // tah do pozice, kterou hráč ještě neviděl (zastaralý stav), server taky nevezme
  expect((await apiCall(anna, `games/${id}/move`, { uci: 'e2e4', version: version - 1, ply: 1 })).status).toBe(409);
  expect(await onServer()).toBe('');

  // partie normálně pokračuje
  await play(anna, bara, 'e2', 'e4', 'e4');

  // třetí hráč (ne přítel) může partii sledovat, ale táhnout ne
  const cyril = await newDevice();
  await enter(cyril, 'Cyril', `online/${id}`);
  await expect(status(cyril)).toContainText('Sleduješ partii naživo');
  await expect(moves(cyril)).toHaveText(['e4']);
  await clickMove(cyril, 'e7', 'e5');
  expect(await pieceAt(cyril, 'e7')).toBe('black pawn');
  expect((await apiCall(cyril, `games/${id}/move`, { uci: 'e7e5', version: version + 1, ply: 1 })).status).toBe(403);
  await play(bara, anna, 'e7', 'e5', 'e5');
  await expect(moves(cyril)).toHaveText(['e4', 'e5']);
  expect(await onServer()).toBe('e2e4 e7e5');
});
