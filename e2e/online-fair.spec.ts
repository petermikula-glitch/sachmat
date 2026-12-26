// Férové online partie: zrušení před začátkem, limit na první tah v partii na hodiny, denní limit hodnocených
// partií a pořadatelův seznam partií. Dva hráči (dva prohlížeče) proti skutečnému API – viz e2e/README.md.
// (Která partie se počítá a odveta jako nabídka jsou v online.spec.ts; pravidla po jednom hlídá tests/online-fair.test.ts.)
import { test, expect, seed, open, hash, boardInView, clickMove, apiCall, serverSql, sentPushes } from './helpers';
import { status, moves, enter, createGame, joinByCode, play, playerId, quickGame, FOOLS_MATE } from './online-helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

const abortBtn = (page: Page) => page.getByRole('button', { name: 'Zrušit partii' });
const ratings = (page: Page, ids: string[]) =>
  serverSql<{ rating: number; rated_games: number }>(page, 'SELECT rating, rated_games FROM players WHERE id IN ($1, $2) ORDER BY name', ids);

/** Dva hráči s přezdívkami; vrací druhou stránku a id obou. */
async function two(anna: Page, newDevice: () => Promise<Page>) {
  await seed(anna);
  const bara = await newDevice();
  await enter(anna, 'Anna');
  await enter(bara, 'Bára');
  for (const page of [anna, bara]) await expect(page.locator('main')).toContainText('Hraješ jako');
  return { bara, ids: [await playerId(anna), await playerId(bara)] };
}

test('partii jde zrušit, dokud oba neodehráli první tah – bez výsledku, ratingu i skóre', async ({ page: anna, newDevice }) => {
  const { bara, ids } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé', { clock: true });
  const push = `https://fcm.googleapis.com/fcm/send/e2e-abort-${id}`;
  expect((await apiCall(anna, 'push/subscribe', { subscription: { endpoint: push, keys: { p256dh: 'x', auth: 'y' } } })).status).toBe(200);
  // upozornění se neposílají hráči, který má aplikaci na očích – tenhle test hlídá jejich obsah, proto Annu označíme za nepřítomnou
  await serverSql(anna, "UPDATE players SET away_at = NOW() + INTERVAL '1 day' WHERE id = (SELECT player_id FROM push_subscriptions WHERE endpoint = $1)", [push]);
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');

  // před prvním tahem není co vzdávat ani remizovat: oba mají jen „Zrušit partii“
  for (const page of [anna, bara]) {
    await expect(abortBtn(page)).toBeVisible();
    await expect(page.locator('.abort-hint')).toHaveText('Než oba zahrajete první tah, jde partie zrušit – nic se nepočítá.');
    await expect(page.getByRole('button', { name: /Vzdát/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /remíz/ })).toHaveCount(0);
  }

  // zruší ji Bára, která ani není na tahu (potvrzovací dialog se přijme sám)
  await abortBtn(bara).click();
  await expect(status(bara)).toContainText('Partie zrušena před začátkem');
  await expect(status(anna)).toContainText('Partie zrušena – soupeř ji zrušil před začátkem');
  for (const page of [anna, bara]) {
    await expect(status(page)).toContainText('Zrušená partie se nikam nepočítá.');
    await expect(status(page)).not.toContainText('Vzájemné skóre');
    await expect(abortBtn(page)).toHaveCount(0);
    // není co rozebírat ani sdílet
    await expect(page.locator('.together')).toHaveCount(0);
  }
  expect(await serverSql(anna, 'SELECT status, result, reason, aborted_by, counted, rated, moves FROM games WHERE id = $1', [id])).toEqual([
    { status: 'finished', result: null, reason: 'aborted', aborted_by: 'b', counted: false, rated: false, moves: '' },
  ]);
  expect(await ratings(anna, ids)).toEqual([{ rating: 1200, rated_games: 0 }, { rating: 1200, rated_games: 0 }]);
  expect((await sentPushes(anna, push)).map((p) => p.payload.body)).toContain('Bára zrušil(a) partii před začátkem. Nic se nepočítá.');

  // v seznamu je jako zrušená a skóre s Bárou zůstává prázdné
  await open(anna, 'online');
  await expect(anna.locator(`a[href="#/online/${id}"] .chip`)).toHaveText('Zrušena');
  await expect(anna.locator('.friends li')).toContainText(['Bára 1200? · skóre 0:0 (0 partií)']);

  // po prvním tahu obou už zrušit nejde – jen remíza a vzdání
  const next = await createGame(anna, 'Bílé');
  await open(bara, 'online');
  await joinByCode(bara, next);
  await play(anna, bara, 'e2', 'e4', 'e4');
  // po jednom tahu ještě ano
  await expect(abortBtn(anna)).toBeVisible();
  await play(bara, anna, 'e7', 'e5', 'e5');
  for (const page of [anna, bara]) {
    await expect(abortBtn(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Vzdát/ })).toBeVisible();
  }
  expect(await apiCall(bara, `games/${next}/abort`, {})).toMatchObject({ status: 409, data: { error: 'Partie už začala – teď ji můžeš jen vzdát.' } });
});

test('partie na hodiny: kdo do 10 minut nezačne, tomu se partie zruší sama', async ({ page: anna, newDevice }) => {
  const { bara, ids } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé', { clock: true });
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText(/Na první tah máš ještě (9|10) min\./);
  await expect(status(bara)).toContainText(/Soupeř má na první tah ještě (9|10) min\./);
  // před vypršením si soupeř nic nárokovat nemůže
  expect(await apiCall(bara, `games/${id}/claim`, {})).toMatchObject({ status: 409, data: { error: 'Soupeři ještě čas nedošel.' } });

  // 11 minut bez tahu (čas posuneme v databázi; změna verze probudí čekající stránky)
  await serverSql(anna, `UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes', version = version + 1 WHERE id = $1`, [id]);
  await expect(status(anna)).toContainText('Partie zrušena – první tah nepřišel včas');
  await expect(status(bara)).toContainText('Partie zrušena – soupeř nezačal hrát');
  expect(await serverSql(anna, 'SELECT status, result, reason, aborted_by FROM games WHERE id = $1', [id])).toEqual([
    { status: 'finished', result: null, reason: 'nostart', aborted_by: 'w' },
  ]);
  expect(await ratings(anna, ids)).toEqual([{ rating: 1200, rated_games: 0 }, { rating: 1200, rated_games: 0 }]);

  // totéž platí pro první tah černého: limit běží od tahu bílého
  await open(anna, 'online');
  const next = await createGame(anna, 'Bílé', { clock: true });
  await open(bara, 'online');
  await joinByCode(bara, next);
  await play(anna, bara, 'e2', 'e4', 'e4');
  await expect(status(bara)).toContainText(/Na první tah máš ještě (9|10) min\./);
  await expect(anna.getByRole('timer')).toHaveText(['10:00', '10:00']);
  await serverSql(anna, `UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes', version = version + 1 WHERE id = $1`, [next]);
  await expect(status(bara)).toContainText('Partie zrušena – první tah nepřišel včas');
  await expect(status(anna)).toContainText('Partie zrušena – soupeř nezačal hrát');
  await expect(moves(anna)).toHaveText(['e4']);
  // zrušená partie na hodiny nikomu čas ani rating nevzala a nikdo na ní „neprohrál“
  expect(await serverSql(anna, 'SELECT result, aborted_by, counted FROM games WHERE id = $1', [next])).toEqual([{ result: null, aborted_by: 'b', counted: false }]);
});

test('denní limit: šestá partie se stejným soupeřem je nehodnocená a aplikace to říká předem', async ({ page: anna, newDevice }) => {
  test.slow();
  const { bara, ids } = await two(anna, newDevice);
  // pět hodnocených partií za sebou (přes API): Bára pokaždé dá mat
  for (let i = 0; i < 5; i++) expect(await quickGame(anna, bara, FOOLS_MATE)).toMatchObject({ status: 'finished', rated: true });
  const before = await ratings(anna, ids);
  expect(before.map((r) => r.rated_games)).toEqual([5, 5]);
  expect(before[0].rating).toBeLessThan(1200);

  // šestá partie v aplikaci: už při hře je vidět, že se do ratingu nepočítá
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  for (const page of [anna, bara]) await expect(status(page)).toContainText('Nehodnocená partie – dnes už spolu máte 5 hodnocených. Rating se nezmění.');
  await play(anna, bara, 'f2', 'f3', 'f3');
  await play(bara, anna, 'e7', 'e5', 'e5');
  await play(anna, bara, 'g2', 'g4', 'g4');
  await expect(status(bara)).toContainText('Jsi na tahu');
  await boardInView(bara);
  await clickMove(bara, 'd8', 'h4');
  await expect(status(bara)).toContainText('Vyhrál jsi (mat)');
  for (const page of [anna, bara]) await expect(status(page)).toContainText('Do ratingu se nepočítá – dnes už spolu máte 5 hodnocených partií. Do vzájemného skóre ano.');
  // rating se nehnul, vzájemné skóre partii započítalo
  expect(await ratings(anna, ids)).toEqual(before);
  await expect(status(bara)).toContainText('Vzájemné skóre: Ty 6 : 0 Anna (6 partií)');
  expect(await serverSql(anna, 'SELECT counted, rated FROM games WHERE id = $1', [id])).toEqual([{ counted: true, rated: false }]);
  await open(anna, 'online');
  await expect(anna.locator('.board')).toContainText('5 partií');
  await expect(anna.locator('main')).toContainText('Se stejným soupeřem se hodnotí nejvýš 5 partií denně.');
});

test('zápas na hodiny: zrušená partie se hraje znovu; kdo nezačne včas, partii prohrává, až si soupeř výhru vezme', async ({ page: anna, newDevice }) => {
  const { bara, ids } = await two(anna, newDevice);
  // přátelé = už spolu hráli; pak zápas na 2 partie na hodiny (přes API, rozhraní zápasu je v jiných testech)
  await quickGame(anna, bara, FOOLS_MATE);
  const before = await ratings(anna, ids);
  const ev = (await apiCall(anna, 'events', { kind: 'match', gamesCount: 2, clock: '5+3', opponent: ids[1] })).data;
  const joined = (await apiCall(bara, `events/${ev.id}/join`, {})).data;
  const g1 = joined.games[0];
  const [white, black] = g1.white.id === ids[0] ? [anna, bara] : [bara, anna];

  // bílý partii zruší → hraje se znovu se stejnými barvami a jeho zrušení je vybrané
  await open(white, `online/${g1.id}`);
  await open(black, `online/${g1.id}`);
  await expect(white.locator('.abort-hint')).toHaveText('Než oba zahrajete první tah, jde partie jednou zrušit – hraje se pak znovu.');
  await expect(white.getByRole('button', { name: /Vzdát/ })).toBeVisible();
  await abortBtn(white).click();
  await expect(status(white)).toContainText('Partie zrušena před začátkem');
  await expect(status(black)).toContainText('Partie zrušena – soupeř ji zrušil před začátkem');
  await black.getByRole('button', { name: 'Hraje se znovu →' }).click();
  await white.getByRole('button', { name: 'Hraje se znovu →' }).click();
  await expect.poll(() => hash(white)).not.toBe(`/online/${g1.id}`);
  const g1b = (await hash(white)).split('/')[2];
  await expect.poll(() => hash(black)).toBe(`/online/${g1b}`);
  await expect(status(white)).toContainText('Jsi na tahu');
  await expect(abortBtn(white)).toHaveCount(0);
  await expect(white.getByRole('button', { name: /Vzdát/ })).toBeVisible();
  await expect(abortBtn(black)).toBeVisible();
  expect(await apiCall(white, `games/${g1b}/abort`, {})).toMatchObject({ status: 409 });

  // bílý nezačne do 10 minut: partie neskončí sama, soupeř si může vzít výhru (nebo počkat)
  await serverSql(anna, `UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes', version = version + 1 WHERE id = $1`, [g1b]);
  await expect(status(white)).toContainText('Čas na první tah vypršel – zahraj hned, jinak partii prohraješ.');
  const offer = black.locator('.card.offer');
  await expect(offer).toContainText('nezačal hrát včas');
  await offer.getByRole('button', { name: /vzít si výhru/ }).click();
  await expect(status(black)).toContainText('Vyhrál jsi (vypršel čas na tah)');
  await expect(status(white)).toContainText('Prohrál jsi (vypršel čas na tah)');
  // bod do zápasu ano, do ratingu ani vzájemného skóre ne (partie nezačala)
  await expect(status(black)).toContainText('Krátká partie (méně než 10 tahů) – do ratingu ani vzájemného skóre se nepočítá. Do tabulky ano.');
  expect(await ratings(anna, ids)).toEqual(before);
  const after = (await apiCall(anna, `events/${ev.id}`)).data;
  expect(after.games.map((g: { round: number; status: string }) => [g.round, g.status])).toEqual([[1, 'finished'], [2, 'active']]);
  expect(after.standings.map((r: { points: number }) => r.points)).toEqual([1, 0]);
});

test('pořadatel turnaje má v „Moje partie“ jen partie, ve kterých sám hraje', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  const cyril = await newDevice();
  const dana = await newDevice();
  await enter(cyril, 'Cyril');
  await enter(dana, 'Dana');
  for (const page of [cyril, dana]) await expect(page.locator('main')).toContainText('Hraješ jako');
  const ev = (await apiCall(anna, 'events', { kind: 'tournament', name: 'Čtyřka', moveLimitHours: 72 })).data;
  for (const page of [bara, cyril, dana]) expect((await apiCall(page, `events/${ev.id}/join`, {})).status).toBe(200);
  const started = (await apiCall(anna, `events/${ev.id}/start`, {})).data;
  expect(started.games).toHaveLength(6);

  // dřív tu pořadatelka viděla všech šest partií, tři z nich cizí jako „Táhne soupeř“
  // (Anna na přehledu Online už je – načteme ho znovu, ať nečekáme na pravidelné obnovení)
  await anna.reload();
  const list = anna.locator('.games a[href^="#/online/"]:not([href^="#/online/z/"])');
  await expect(list).toHaveCount(3);
  for (const name of ['Bára', 'Cyril', 'Dana']) await expect(list.filter({ hasText: name })).toHaveCount(1);
});

test('tematická partie: začne z vybrané pozice a oba vidí, že se nepočítá', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  await anna.getByTestId('theme-select').selectOption('italska');
  await expect(anna.getByTestId('theme-note')).toContainText('nepočítá se do ratingu');
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');
  for (const page of [anna, bara]) await expect(page.locator('.rated-note')).toHaveText('Tematická partie: Italská hra – cvičení, do ratingu ani vzájemného skóre se nepočítá.');
  // na šachovnici stojí pozice po 3. tahu italské hry: střelci na c4 a c5
  await boardInView(anna);
  const [row] = await serverSql<{ start_fen: string }>(anna, 'SELECT start_fen FROM games WHERE id = $1', [id]);
  expect(row.start_fen.startsWith('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w')).toBe(true);
  // tah z té pozice projde: rošáda bílého
  await clickMove(anna, 'e1', 'g1');
  await expect(status(bara)).toContainText('Jsi na tahu');
});

test('přátelská partie: oba vidí, že rating nemění; reakce soupeře jdou ztlumit', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  await anna.getByRole('checkbox', { name: /Přátelská partie/ }).check();
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');
  for (const page of [anna, bara]) await expect(page.locator('.rated-note')).toContainText('Přátelská partie – rating nemění');
  // Anna si ztlumí reakce soupeře; Bářina reakce se jí pak neukáže, Báře její vlastní ano
  await anna.getByRole('button', { name: 'Poslat reakci' }).click();
  await anna.getByRole('button', { name: /Ztlumit reakce soupeře/ }).click();
  await expect(anna.getByRole('button', { name: /Zase ukazovat reakce soupeře/ })).toBeVisible();
  await bara.getByRole('button', { name: 'Poslat reakci' }).click();
  await bara.getByRole('button', { name: 'Reakce 👍' }).click();
  await expect(bara.locator('.bubble')).toHaveText('👍');
  // reakce ke Anně dorazila (verze partie se zvýšila), bublina se ale neukázala
  await expect.poll(async () => (await serverSql<{ reaction_b: string }>(anna, 'SELECT reaction_b FROM games WHERE id = $1', [id]))[0].reaction_b).toContain('👍');
  await anna.waitForTimeout(2500);
  await expect(anna.locator('.bubble')).toHaveCount(0);
});

test('společné shrnutí: po rozboru vidí oba přesnost a klíčové momenty obou stran', async ({ page: anna, newDevice }) => {
  test.slow();
  const { bara } = await two(anna, newDevice);
  const id: string = (await quickGame(anna, bara, FOOLS_MATE)).id;
  for (const page of [anna, bara]) await open(page, `online/${id}`);
  for (const page of [anna, bara]) {
    const card = page.getByTestId('shared-review');
    await expect(card).toBeVisible({ timeout: 90_000 });
    // oba řádky mají přesnost v procentech, jakmile rozbor doběhne na obou zařízeních
    await expect(card.locator('tbody tr')).toHaveCount(2);
    await expect(card.locator('tr[data-side="me"] td').first()).toHaveText(/^\d+ %$/, { timeout: 90_000 });
    await expect(card.locator('tr[data-side="opp"] td').first()).toHaveText(/^\d+ %$/, { timeout: 90_000 });
  }
  // bílý dostal mat ve dvou tazích – jeho chyba je mezi klíčovými momenty a ťuknutí ukáže pozici
  const first = anna.getByTestId('shared-review').locator('li button').first();
  await expect(first).toHaveText(/^\d+\. /);
  await first.click();
  const [row] = await serverSql<{ review_w: string; review_b: string }>(anna, 'SELECT review_w, review_b FROM games WHERE id = $1', [id]);
  expect(JSON.parse(row.review_w).moments.length).toBeGreaterThan(0);
  expect(JSON.parse(row.review_b)).toMatchObject({ blunders: 0 });
});

test('blokování: zablokovaný přítel zůstane v seznamu k odblokování a nemůže vyzvat', async ({ page: anna, newDevice }) => {
  const { bara, ids } = await two(anna, newDevice);
  await quickGame(anna, bara, FOOLS_MATE);
  // přehled se sám obnovuje jednou za 45 s – načteme ho znovu
  await anna.reload();
  const row = anna.locator('.friends li', { hasText: 'Bára' });
  // potvrzovací dialog se přijme sám (pomocník testů)
  await row.locator('.fmenu summary').click();
  await row.getByRole('button', { name: 'Blokovat hráče Bára' }).click();
  await expect(row).toContainText('zablokován');
  await expect(row.getByRole('button', { name: /Vyzvat/ })).toHaveCount(0);
  // Bára Annu vyzvat nemůže a nedozví se proč
  const res = await apiCall(bara, 'games', { color: 'w', opponent: ids[0] });
  expect(res.status).toBe(403);
  expect(res.data.error).toBe('Tento hráč teď výzvy nepřijímá.');
  await row.getByRole('button', { name: 'Odblokovat' }).click();
  await expect(row.getByRole('button', { name: /Vyzvat/ })).toBeVisible();
  expect((await apiCall(bara, 'games', { color: 'w', opponent: ids[0] })).status).toBe(201);
});

test('všichni hráči: nový hráč je vidět a jde vyzvat, i když jsme spolu ještě nehráli; kdo se skryje, zmizí', async ({ page: anna, newDevice }) => {
  const { bara, ids } = await two(anna, newDevice);
  const all = anna.getByTestId('all-players');
  // jen s přezdívkou (bez registrovaného účtu) Bára v seznamu není
  await anna.reload();
  await expect(all).toBeVisible();
  await expect(all.locator(`li[data-id="${ids[1]}"]`)).toHaveCount(0);
  // obě si založí účet (zkratka přes databázi – registraci hlídají testy účtů)
  await serverSql(anna, "UPDATE players SET login = 'e2e-' || id::text WHERE id IN ($1, $2)", ids);
  await anna.reload();
  // (databáze testů je společná – hráče hledáme podle id, ne podle jména)
  const row = all.locator(`li[data-id="${ids[1]}"]`);
  await expect(row).toContainText('Bára');
  await expect(row).toContainText('online');
  // mezi přáteli Bára není – ještě spolu nehrály
  await expect(anna.locator('.friends-empty')).toBeVisible();
  // výzva hráči ze seznamu projde (dřív šlo vyzvat jen toho, s kým už jsem hrál)
  await row.getByRole('button', { name: /Vyzvat/ }).click();
  await expect(anna.locator('#nova-partie')).toContainText('Bára');
  expect((await apiCall(anna, 'games', { color: 'w', opponent: ids[1] })).status).toBe(201);

  // Bára se ze seznamu skryje: Anna ji přestane vidět a cizí hráč ji už nevyzve
  await open(bara, 'online');
  const me = bara.getByTestId('all-players').getByRole('checkbox', { name: /Ukazovat mě ostatním hráčům/ });
  await expect(me).toBeChecked();
  await me.uncheck();
  await expect.poll(async () => (await serverSql(bara, 'SELECT listed FROM players WHERE id = $1', [ids[1]]))[0].listed).toBe(false);
  await anna.reload();
  await expect(all).toBeVisible();
  await expect(row).toHaveCount(0);
  const cizi = await newDevice();
  await enter(cizi, 'Cyril');
  await expect(cizi.locator('main')).toContainText('Hraješ jako');
  const res = await apiCall(cizi, 'games', { color: 'w', opponent: ids[1] });
  expect(res.status).toBe(400);
  expect(res.data.error).toBe('Tento hráč výzvy od neznámých hráčů nepřijímá.');
  // Cyril vidí Annu, Báru ne
  await open(cizi, 'online');
  await expect(cizi.getByTestId('all-players').locator(`li[data-id="${ids[0]}"]`)).toContainText('Anna');
  await expect(cizi.getByTestId('all-players').locator(`li[data-id="${ids[1]}"]`)).toHaveCount(0);
});

test('zdržené potvrzení tahu neblokuje další tah: soupeř mezitím odpověděl a figurky reagují', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');
  // server tah přijme hned, ale odpověď se k Anně dostane až za 8 s (mobilní síť)
  let held = 0;
  await anna.route(`**/api/games/${id}/move`, async (route) => {
    const res = await route.fetch();
    if (held++ === 0) await new Promise((r) => setTimeout(r, 8000));
    await route.fulfill({ response: res }).catch(() => {});
  });
  await boardInView(anna);
  await clickMove(anna, 'e2', 'e4');
  // Bára tah vidí a odpoví; Anna se o odpovědi dozví dotazováním, i když potvrzení svého tahu ještě nemá
  await expect(moves(bara)).toHaveCount(1);
  await boardInView(bara);
  await clickMove(bara, 'e7', 'e5');
  await expect(moves(anna)).toHaveCount(2, { timeout: 6000 });
  await expect(status(anna)).toContainText('Jsi na tahu');
  // dřív figurky nereagovaly, dokud nedorazilo potvrzení prvního tahu
  await boardInView(anna);
  await clickMove(anna, 'g1', 'f3');
  await expect(moves(bara)).toHaveCount(3, { timeout: 6000 });
  await expect(moves(bara).last()).toHaveText('Jf3');
  // opožděné potvrzení prvního tahu nesmí pozici vrátit zpátky
  await anna.waitForTimeout(6000);
  await expect(moves(anna)).toHaveCount(3);
  expect((await serverSql(anna, 'SELECT moves FROM games WHERE id = $1', [id]))[0].moves).toBe('e2e4 e7e5 g1f3');
});

test('upozornění na tah: hráči u otevřené partie se neposílá, po odchodu z aplikace ano', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé');
  const push = `https://fcm.googleapis.com/fcm/send/e2e-present-${id}`;
  expect((await apiCall(anna, 'push/subscribe', { subscription: { endpoint: push, keys: { p256dh: 'x', auth: 'y' } } })).status).toBe(200);
  await joinByCode(bara, id);
  // Anna má partii otevřenou: tah soupeře vidí sama, upozornění by jen rušilo (a Safari by ho muselo zahodit)
  await play(anna, bara, 'e2', 'e4', 'e4');
  await play(bara, anna, 'e7', 'e5', 'e5');
  expect((await sentPushes(anna, push)).filter((p) => p.payload.gameId === id && /táhl|tahu/.test(p.payload.body ?? ''))).toHaveLength(0);
  await play(anna, bara, 'g1', 'f3', 'Jf3');
  // Anna zamkne telefon: aplikace to serveru ohlásí a další tah už upozornění pošle
  const away = anna.waitForRequest((r) => r.url().endsWith('/api/away') && r.method() === 'POST');
  await anna.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await away;
  await expect.poll(async () => (await serverSql(anna, 'SELECT away_at > present_at AS away FROM players WHERE name = $1 ORDER BY created_at DESC LIMIT 1', ['Anna']))[0].away).toBe(true);
  await boardInView(bara);
  await clickMove(bara, 'b8', 'c6');
  await expect(moves(bara)).toHaveCount(4);
  await expect.poll(async () => (await sentPushes(anna, push)).map((p) => p.payload.gameId)).toContain(id);
});

test('pozvánka kamaráda: odkaz spojí dva hráče bez účtu – vidí se v seznamu a mohou se vyzvat', async ({ page: anna, newDevice }) => {
  await seed(anna);
  await enter(anna, 'Anna');
  await expect(anna.locator('main')).toContainText('Hraješ jako');
  const annaId = await playerId(anna);
  // Anna sdílí odkaz (v testu není systémové sdílení – odkaz jde do schránky nebo se ukáže)
  await expect(anna.getByTestId('invite-share')).toBeVisible();

  // Bára aplikaci ještě nikdy neotevřela: odkaz ji přivítá jménem toho, kdo zve
  const bara = await newDevice();
  await open(bara, `online/p/${annaId}`);
  await expect(bara.getByTestId('invite-intro')).toContainText('Anna tě zve na partii');
  await bara.getByLabel('Tvoje přezdívka').fill('Bára');
  await bara.getByRole('button', { name: 'Pokračovat' }).click();
  const card = bara.getByTestId('invite-card');
  await expect(card).toContainText('Anna tě zve na partii');
  // před přijetím Annu vyzvat nejde (nemá účet a nehrály spolu)
  const baraId = await playerId(bara);
  expect((await apiCall(bara, 'games', { color: 'w', opponent: annaId })).status).toBe(400);
  await card.getByRole('button', { name: 'Přijmout pozvánku' }).click();
  await expect(card).toContainText('Jste spojení: Anna');
  // obě se vidí v seznamu hráčů, i když ani jedna nemá účet
  await expect(bara.getByTestId('all-players').locator(`li[data-id="${annaId}"]`)).toContainText('Anna');
  await anna.reload();
  await expect(anna.getByTestId('all-players').locator(`li[data-id="${baraId}"]`)).toContainText('Bára');
  // a výzva projde oběma směry
  await card.getByRole('button', { name: /Vyzvat na partii/ }).click();
  await expect(bara.locator('#nova-partie')).toContainText('Výzva pro Anna');
  expect((await apiCall(anna, 'games', { color: 'w', opponent: baraId })).status).toBe(201);
  // vlastní odkaz pozvánku nepřijme
  await open(anna, `online/p/${annaId}`);
  await expect(anna.getByTestId('invite-card')).toContainText('To je tvoje vlastní pozvánka');
  expect((await apiCall(anna, `invite/${annaId}/accept`, {})).status).toBe(400);
});

test('vrácení tahu: soupeř musí souhlasit; když nepovolí, partie pokračuje', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  await play(anna, bara, 'e2', 'e4', 'e4');
  await play(bara, anna, 'e7', 'e5', 'e5');
  await play(anna, bara, 'g1', 'f3', 'Jf3');

  // Anna se spletla a žádá o vrácení; na tahu je Bára → vrací se jen Annin tah
  await anna.getByTestId('takeback-btn').click();
  await expect(anna.getByTestId('takeback-wait')).toContainText('Čekám, jestli ti Bára povolí vrátit tah');
  await expect(bara.getByTestId('takeback-ask')).toContainText('Anna se spletl(a) a žádá o vrácení svého posledního tahu');
  // Bára nepovolí → partie pokračuje beze změny
  await bara.getByTestId('takeback-ask').getByRole('button', { name: 'Nepovolit' }).click();
  await expect(anna.getByTestId('takeback-note')).toContainText('nepovolil');
  await expect(moves(anna)).toHaveCount(3);
  await expect(moves(bara)).toHaveCount(3);

  // druhá žádost: Bára povolí → tah je pryč a na tahu je znovu Anna
  await anna.getByTestId('takeback-btn').click();
  await bara.getByTestId('takeback-ask').getByRole('button', { name: 'Povolit', exact: true }).click();
  for (const page of [anna, bara]) await expect(moves(page)).toHaveCount(2);
  await expect(status(anna)).toContainText('Jsi na tahu');
  await expect(anna.getByTestId('takeback-note')).toContainText('povolil vrátit tah');
  expect((await serverSql(anna, 'SELECT moves, fen, takeback_by, takeback_n_w FROM games WHERE id = $1', [id]))[0]).toMatchObject({
    moves: 'e2e4 e7e5',
    takeback_by: null,
    takeback_n_w: 2,
  });
  // Anna zahraje jiný tah a partie běží dál
  await play(anna, bara, 'b1', 'c3', 'Jc3');
  await play(bara, anna, 'g8', 'f6', 'Jf6');

  // když už soupeř odpověděl a jsem na tahu, vrací se můj tah i jeho odpověď
  await anna.getByTestId('takeback-btn').click();
  await expect(bara.getByTestId('takeback-ask')).toContainText('i s tvou odpovědí');
  await bara.getByTestId('takeback-ask').getByRole('button', { name: 'Povolit', exact: true }).click();
  for (const page of [anna, bara]) await expect(moves(page)).toHaveCount(2);
  // strop: třetí žádost byla poslední
  await expect(anna.getByTestId('takeback-btn')).toHaveCount(0);
  const again = await apiCall(anna, `games/${id}/takeback`, { action: 'ask' });
  expect(again.status).toBe(429);
  // soupeř nemůže povolit žádost, která neexistuje
  expect((await apiCall(bara, `games/${id}/takeback`, { action: 'accept' })).status).toBe(409);
});

test('chat v partii: zprávy vidí oba hráči, divák ne; chat jde skrýt', async ({ page: anna, newDevice }) => {
  const { bara } = await two(anna, newDevice);
  const id = await createGame(anna, 'Bílé');
  await joinByCode(bara, id);
  await expect(status(anna)).toContainText('Jsi na tahu');
  const chatA = anna.getByTestId('chat');
  const chatB = bara.getByTestId('chat');
  await expect(chatA).toContainText('Zatím žádné zprávy');
  await chatA.getByLabel('Zpráva soupeři').fill('Ahoj, hodně štěstí!');
  await chatA.getByRole('button', { name: 'Odeslat zprávu' }).click();
  await expect(chatA.locator('.chat-list li.mine')).toContainText('Ahoj, hodně štěstí!');
  await expect(chatB.locator('.chat-list li:not(.mine)')).toContainText('Ahoj, hodně štěstí!');
  await chatB.getByLabel('Zpráva soupeři').fill('Díky, tobě taky <b>:)</b>');
  await chatB.getByLabel('Zpráva soupeři').press('Enter');
  // text se vypisuje jako prostý text, ne jako HTML
  await expect(chatA.locator('.chat-list li:not(.mine)')).toContainText('Díky, tobě taky <b>:)</b>');
  await expect(chatA.locator('.chat-list b')).toHaveCount(0);
  // partie se chatem nemění
  await expect(status(anna)).toContainText('Jsi na tahu');
  await play(anna, bara, 'e2', 'e4', 'e4');
  await expect(chatB.locator('.chat-list li')).toHaveCount(2);

  // divák zprávy nedostane a psát nemůže
  const cyril = await newDevice();
  await enter(cyril, 'Cyril');
  await expect(cyril.locator('main')).toContainText('Hraješ jako');
  const seen = await apiCall(cyril, `games/${id}`);
  expect(seen.data.chat).toBeUndefined();
  expect((await apiCall(cyril, `games/${id}/chat`, { text: 'ahoj' })).status).toBe(403);
  // prázdná a příliš rychlá zpráva
  expect((await apiCall(anna, `games/${id}/chat`, { text: '   ' })).status).toBe(400);

  // Bára si chat skryje – zprávy zmizí z očí, zůstane jen počet
  await chatB.getByRole('button', { name: 'skrýt' }).click();
  await expect(chatB).toContainText('Chat je skrytý (2 zpráv)');
  await expect(chatB.locator('.chat-list')).toHaveCount(0);
});
