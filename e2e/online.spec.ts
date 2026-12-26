// Online partie mezi přáteli: dva hráči (dva prohlížeče) proti skutečnému API – viz e2e/README.md.
import { test, expect, seed, open, hash, state, boardInView, clickMove, pieceAt, flipped, apiCall, serverSql, sentPushes } from './helpers';
import { status, moves, enter, createGame, joinByCode, play, quickGame, FOOLS_MATE } from './online-helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

/** Počká, až trenér dohranou partii rozebere (běží sám hned po konci partie). */
const reviewed = (page: Page) => expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible({ timeout: 90_000 });

test('partie na hodiny: pozvání kódem, tahy naživo, odmítnutá remíza, vzdání po 10 tazích a zápis výsledku i ratingu u obou hráčů', async ({ page: anna, newDevice }) => {
  test.slow();
  await seed(anna);
  const bara = await newDevice();

  // Anna založí partii, Bára se připojí kódem
  await enter(anna, 'Anna');
  const id = await createGame(anna, 'Bílé', { clock: true });
  // (upozornění se z testovacího serveru neposílají – jen se zapisuje, co by Anně přišlo)
  const push = `https://fcm.googleapis.com/fcm/send/e2e-${id}`;
  expect((await apiCall(anna, 'push/subscribe', { subscription: { endpoint: push, keys: { p256dh: 'x', auth: 'y' } } })).status).toBe(200);
  // upozornění se neposílají hráči, který má aplikaci na očích – tenhle test hlídá jejich obsah, proto Annu označíme za nepřítomnou
  await serverSql(anna, "UPDATE players SET away_at = NOW() + INTERVAL '1 day' WHERE id = (SELECT player_id FROM push_subscriptions WHERE endpoint = $1)", [push]);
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
  // na první tah je 10 minut; partie se začne počítat až po 10 tazích (nebo matem, patem, na čas)
  await expect(status(anna)).toContainText(/Na první tah máš ještě (9|10) min\./);
  await expect(status(bara)).toContainText(/Soupeř má na první tah ještě (9|10) min\./);
  for (const page of [anna, bara]) await expect(status(page)).toContainText('Do ratingu a skóre se počítá po 10 tazích, nebo když skončí matem, patem či na čas.');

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
  await expect(status(anna)).not.toContainText('Na první tah');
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
  // dohrají do 20 půltahů – od té chvíle je partie hodnocená, ať skončí jakkoli
  const rest: [string, string, string][] = [
    ['h7', 'h6', 'h6'], ['a2', 'a3', 'a3'], ['a7', 'a6', 'a6'], ['b2', 'b4', 'b4'], ['c5', 'a7', 'Sa7'],
    ['c1', 'e3', 'Se3'], ['a7', 'e3', 'Sxe3'], ['f2', 'e3', 'fxe3'], ['c8', 'e6', 'Se6'],
  ];
  for (const [i, [from, to, san]] of rest.entries()) {
    const [mover, other] = i % 2 === 0 ? [bara, anna] : [anna, bara];
    await play(mover, other, from, to, san);
  }
  for (const page of [anna, bara]) await expect(status(page)).toContainText('Hodnocená partie – počítá se do ratingu i vzájemného skóre.');

  // Bára se vzdá (potvrzovací dialog se přijme sám)
  await bara.getByRole('button', { name: /Vzdát/ }).click();
  await expect(status(bara)).toContainText('Prohrál jsi (vzdání)');
  await expect(status(anna)).toContainText('Vyhrál jsi (vzdání)');
  await expect(status(anna)).toContainText('Vzájemné skóre: Ty 1 : 0 Bára (1 partie)');
  await expect(status(bara)).toContainText('Vzájemné skóre: Ty 0 : 1 Anna (1 partie)');
  for (const page of [anna, bara]) await expect(status(page)).toContainText('Započítáno do ratingu i vzájemného skóre.');
  await expect(anna.locator('.clock.running')).toHaveCount(0);
  expect(await serverSql(anna, 'SELECT status, result, reason, moves, counted, rated FROM games WHERE id = $1', [id])).toEqual([
    {
      status: 'finished',
      result: '1-0',
      reason: 'resign',
      moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 h2h3 h7h6 a2a3 a7a6 b2b4 c5a7 c1e3 a7e3 f2e3 c8e6',
      counted: true,
      rated: true,
    },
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
  await expect(anna.locator('a.item')).toContainText(['online · 10 tahů']);

  // seznam partií, přátelé a žebříček (rating: výhra nad stejně silným soupeřem = +20)
  await open(anna, 'online');
  await expect(anna.locator(`a[href="#/online/${id}"]`)).toContainText(/Bára.*hraješ bílými · 20 půltahů.*Vyhrál jsi \(vzdání\)/s);
  await expect(anna.locator('.friends li')).toContainText(['Bára ⏱\uFE0E 1180? · skóre 1:0 (1 partie)']);
  await expect(anna.locator('.board li')).toContainText([/1\.\s*Anna \(ty\).*1220/s, /2\.\s*Bára.*1180/s]);
  await open(bara, 'online');
  await expect(bara.locator(`a[href="#/online/${id}"]`)).toContainText(/Anna.*hraješ černými · 20 půltahů.*Prohrál jsi \(vzdání\)/s);
  await expect(bara.locator('.friends li')).toContainText(['Anna ⏱\uFE0E 1220? · skóre 0:1 (1 partie)']);
  await expect(bara.locator('main')).toContainText('rating ⏱\uFE0E 1180');
});

test('odveta je nabídka: krátká partie se nepočítá, soupeř odvetu přijme a barvy se prohodí', async ({ page: anna, newDevice }) => {
  test.slow();
  await seed(anna);
  const bara = await newDevice();

  // první partie: Anna bílá, pozvánka odkazem (Bára ještě nemá přezdívku)
  await enter(anna, 'Anna');
  const first = await createGame(anna, 'Bílé');
  await enter(bara, 'Bára', `online/${first}`);
  await expect(bara.locator('main')).toContainText('Hráč Anna tě zve na partii. Budeš hrát černými.');
  await bara.getByRole('button', { name: 'Přijmout a hrát' }).click();
  // nová partie bez spěchu má výchozí limit 3 dny na tah (dřív „Bez limitu“)
  await expect(status(anna)).toContainText('(limit 3 dny)');
  await play(anna, bara, 'e2', 'e4', 'e4');
  await play(bara, anna, 'e7', 'e5', 'e5');
  await anna.getByRole('button', { name: /Vzdát/ }).click();
  await expect(status(bara)).toContainText('Vyhrál jsi (vzdání)');
  // dva půltahy a vzdání: do ratingu ani do vzájemného skóre se nepočítá (dřív +20 / −20 a skóre 1 : 0)
  for (const page of [anna, bara]) {
    await expect(status(page)).toContainText('Krátká partie (méně než 10 tahů) – do ratingu ani vzájemného skóre se nepočítá.');
    await expect(status(page)).not.toContainText('Vzájemné skóre');
  }
  expect(await serverSql(anna, 'SELECT counted, rated FROM games WHERE id = $1', [first])).toEqual([{ counted: false, rated: false }]);
  expect(await serverSql(anna, 'SELECT rating, rated_games FROM players WHERE id IN (SELECT white_id FROM games WHERE id = $1 UNION SELECT black_id FROM games WHERE id = $1)', [first])).toEqual([
    { rating: 1200, rated_games: 0 },
    { rating: 1200, rated_games: 0 },
  ]);

  // Anna nabídne odvetu: zůstává u dohrané partie a žádná partie zatím neběží
  await anna.getByRole('button', { name: /Nabídnout odvetu/ }).click();
  await expect(anna.locator('.rematch')).toContainText('Odveta nabídnuta – čekám, až ji Bára přijme.');
  expect(await hash(anna)).toBe(`/online/${first}`);
  const [offer] = await serverSql(anna, 'SELECT id, status, turn_started_at FROM games WHERE id = (SELECT rematch_id FROM games WHERE id = $1)', [first]);
  expect(offer).toMatchObject({ status: 'waiting', turn_started_at: null });
  const second = offer.id as string;

  // Bára nabídku uvidí u dohrané partie a přijme ji → oba jsou v nové partii, barvy prohozené
  await expect(bara.locator('.rematch')).toContainText('Anna nabízí odvetu (barvy se prohodí).');
  await bara.getByRole('button', { name: 'Přijmout odvetu' }).click();
  await expect.poll(() => hash(bara)).toBe(`/online/${second}`);
  await expect.poll(() => hash(anna)).toBe(`/online/${second}`);
  // šachovnice nové partie se otáčí až po načtení jejího stavu – proto s čekáním
  await expect.poll(() => flipped(anna)).toBe(true);
  await expect.poll(() => flipped(bara)).toBe(false);
  await expect(status(anna)).toContainText('Táhne Bára');

  // odveta: Bára bílá, Anna dá „bláznovský mat“ – krátká partie, ale matem, takže se počítá
  await play(bara, anna, 'f2', 'f3', 'f3');
  await play(anna, bara, 'e7', 'e5', 'e5');
  await play(bara, anna, 'g2', 'g4', 'g4');
  await expect(status(anna)).toContainText('Jsi na tahu');
  await boardInView(anna);
  await clickMove(anna, 'd8', 'h4');
  await expect(status(anna)).toContainText('Vyhrál jsi (mat)');
  await expect(status(bara)).toContainText('Prohrál jsi (mat)');
  await expect(moves(bara).last()).toHaveText('Dh4#');
  await expect(status(anna)).toContainText('Vzájemné skóre: Ty 1 : 0 Bára (1 partie)');
  await expect(status(anna)).toContainText('Započítáno do ratingu i vzájemného skóre.');

  // v seznamu jsou obě partie, ve skóre jen ta, která se počítá
  await open(bara, 'online');
  await expect(bara.locator(`a[href="#/online/${first}"]`)).toContainText('Vyhrál jsi (vzdání)');
  await expect(bara.locator(`a[href="#/online/${second}"]`)).toContainText('Prohrál jsi (mat)');
  await expect(bara.locator('.friends li')).toContainText(['Anna 1220? · skóre 0:1 (1 partie)']);
});

test('odvetu jde odmítnout nebo stáhnout – žádná partie nevznikne; starší aplikace taky jen nabízí', async ({ page: anna, newDevice }) => {
  await seed(anna);
  const bara = await newDevice();
  await enter(anna, 'Anna');
  await enter(bara, 'Bára');
  for (const page of [anna, bara]) await expect(page.locator('main')).toContainText('Hraješ jako');
  // dohraná partie (přes API, ať test neběží dlouho): Bára dala mat
  const first = (await quickGame(anna, bara, FOOLS_MATE)).id as string;
  await open(anna, `online/${first}`);
  await open(bara, `online/${first}`);
  await expect(status(anna)).toContainText('Prohrál jsi (mat)');
  const active = async () =>
    (await serverSql(anna, `SELECT COUNT(*)::int AS n FROM games WHERE status = 'active' AND white_id IN (SELECT white_id FROM games WHERE id = $1 UNION SELECT black_id FROM games WHERE id = $1)`, [first]))[0].n;

  // Bára nabídne, Anna odmítne → nabídka zmizí a Bára se to dozví
  await bara.getByRole('button', { name: /Nabídnout odvetu/ }).click();
  await expect(anna.locator('.rematch')).toContainText('Bára nabízí odvetu');
  await anna.getByRole('button', { name: 'Teď ne' }).click();
  await expect(bara.locator('.rematch')).toContainText('Anna nabídku nepřijal');
  await expect(anna.getByRole('button', { name: /Nabídnout odvetu/ })).toBeVisible();
  expect(await serverSql(anna, 'SELECT rematch_id FROM games WHERE id = $1', [first])).toEqual([{ rematch_id: null }]);
  expect(await active()).toBe(0);

  // Anna nabídne a pak si to rozmyslí
  await anna.getByRole('button', { name: /Nabídnout odvetu/ }).click();
  await expect(bara.getByRole('button', { name: 'Přijmout odvetu' })).toBeVisible();
  await anna.getByRole('button', { name: 'Stáhnout nabídku' }).click();
  await expect(bara.getByRole('button', { name: 'Přijmout odvetu' })).toHaveCount(0);
  await expect(bara.getByRole('button', { name: /Nabídnout odvetu/ })).toBeVisible();
  expect(await active()).toBe(0);

  // Starší verze aplikace volá stejnou adresu a čekala rozehranou partii. Dostane nabídku: nic neběží,
  // soupeři neběží čas a po týdnu čekání si z ní nikdo výhru nevezme.
  const old = await apiCall(bara, `games/${first}/rematch`, {});
  expect(old.status).toBe(201);
  expect(old.data).toMatchObject({ status: 'waiting', deadline: null, invited: { name: 'Anna', me: false } });
  await serverSql(anna, `UPDATE games SET created_at = NOW() - INTERVAL '6 days' WHERE id = $1`, [old.data.id]);
  expect((await apiCall(bara, `games/${old.data.id}/claim`, {})).status).toBe(409);
  expect(await active()).toBe(0);
  // Anna ji má mezi výzvami na úvodu Online a může ji odmítnout i tam
  await open(anna, 'online');
  const card = anna.locator('.challenge-in');
  await expect(card).toContainText('Bára tě vyzývá');
  await card.getByRole('button', { name: 'Odmítnout' }).click();
  await expect(card).toHaveCount(0);
  expect((await apiCall(bara, `games/${old.data.id}`)).status).toBe(404);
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

test('avatar: hráč si ho vybere, soupeř ho vidí u jména v partii i mezi přáteli', async ({ page: anna, newDevice }) => {
  await seed(anna);
  const bara = await newDevice();
  await enter(anna, 'Anna');
  // výběr avataru: tlačítko u jména, dvanáct obrázků, zvolený se uloží na server
  await anna.getByTestId('avatar-open').click();
  await expect(anna.getByTestId('avatar-picker').locator('.apick')).toHaveCount(12);
  await anna.locator('.apick[data-avatar="liska"]').click();
  await expect(anna.getByTestId('avatar-picker')).toBeHidden();
  await expect(anna.getByTestId('avatar-open').locator('img')).toHaveAttribute('src', /avatar-liska/);
  // (jiné testy mají v téže databázi své hráčky jménem Anna – počítá se ta s avatarem)
  await expect.poll(async () => (await serverSql(anna, "SELECT count(*)::int AS n FROM players WHERE name = 'Anna' AND avatar = 'liska'"))[0].n).toBe(1);
  // server odmítne hodnotu, která nevypadá jako klíč avataru
  expect((await apiCall(anna, 'player/avatar', { avatar: '<img>' })).status).toBe(400);

  const id = await createGame(anna, 'Bílé');
  await enter(bara, 'Bára');
  await joinByCode(bara, id);
  // Bára vidí Annin avatar nad šachovnicí; sama žádný nemá
  await expect(bara.locator('.player.top img')).toHaveAttribute('src', /avatar-liska/);
  await expect(bara.locator('.player:not(.top) img')).toHaveCount(0);
  // … a v seznamu přátel
  await open(bara, 'online');
  await expect(bara.locator('.friends li', { hasText: 'Anna' }).locator('img')).toHaveAttribute('src', /avatar-liska/);
  // žebříček: řádek s avatarem i bez něj drží jednu řadu – rating je vpravo, ne zalomený pod jménem
  for (const who of [bara, anna]) {
    await open(who, 'online');
    const rows = who.locator('ol.board li');
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      const li = (await row.boundingBox())!;
      const rating = (await row.locator('strong').boundingBox())!;
      const name = (await row.locator('.bname').boundingBox())!;
      expect(li.height).toBeLessThan(56);
      expect(rating.x).toBeGreaterThan(name.x + name.width - 1);
      expect(Math.abs(rating.y + rating.height / 2 - (name.y + name.height / 2))).toBeLessThan(8);
    }
  }
});

