// Kurz: test lekce, vstupní test s návratem k rozdělané práci a cvičení „Co se změnilo?“.
import { puzzleOffset } from '../src/lib/level';
import { Chess } from 'chess.js';
import { DEFEND_TASKS } from '../src/content/defendTest';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, ls, text, boardReady, boardInView, revealAndWait, clickMove } from './helpers';

test('test lekce dokončený přes „Ukaž řešení“ se vyhodnotí a ukáže v seznamu lekcí', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'kurz/myslenkovy-postup');
  await page.getByRole('button', { name: /^Test/ }).click();

  const next = page.locator('.side button.primary', { hasText: /Další|Vyhodnotit/ });
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.side')).toContainText(`Test · ${i + 1} / 6`);
    await boardReady(page);
    await revealAndWait(page, next);
    if (i === 2) {
      // rozdělaný test je uložený pro případ odchodu
      const resume = await ls(page, 'sachmat.resume');
      expect(resume?.['lesson:myslenkovy-postup']).toMatchObject({ phase: 'test', k: 3 });
    }
    await next.click();
  }

  // ukázané řešení se nepočítá jako správná odpověď
  await expect(page.locator('.result')).toContainText('Správně 0 z 6');
  await expect(page.locator('.result')).toContainText('Test zatím nesplněn');
  // rozdělaná práce je uzavřená (zůstává jen značka „hotovo“ kvůli synchronizaci)
  const resume = await ls(page, 'sachmat.resume');
  expect(resume?.['lesson:myslenkovy-postup']?.done).toBe(true);
  expect(resume?.['lesson:myslenkovy-postup']?.phase).toBeUndefined();

  await open(page, 'kurz');
  const item = page.locator('a.item[href="#/kurz/myslenkovy-postup"]');
  await expect(item).toContainText('test 0/6');
  await expect(item).not.toContainText('rozdělaný');
});

/** id položek rozdělaného testu (úlohy podle id, pozice podle indexu) – tak, jak jdou za sebou */
async function testItems(page: Page): Promise<string[]> {
  const r = await ls(page, 'sachmat.resume');
  return (r?.diagnostic?.items ?? []).map((it: any) => (it.kind === 'puzzle' ? it.puzzle.id : `e${it.index}`));
}

test('vstupní test: po chybě jde hráč rovnou dál k lehčí úloze; po odchodu nabídne pokračování se stejnými úlohami', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'kurz/test');
  // délka testu je všude stejná (plán na Domů počítá se stejným číslem)
  await expect(page.locator('main')).toContainText('Test na asi 15 minut');
  await page.getByRole('button', { name: /Začít test/ }).click();

  const side = page.locator('.side');
  const skip = side.locator('button.link', { hasText: 'Nevím – přeskočit' });
  const go = side.locator('button.primary', { hasText: 'Pokračovat' });

  // 1. úloha: „Nevím“ – počítá se jako nevyřešená a jde se hned dál, bez přehrávání řešení
  await expect(side).toContainText(/Vstupní test · úloha 1 \(nejvýš 18\)/);
  await boardReady(page);
  await expect(skip).toBeEnabled({ timeout: 10_000 });
  await skip.click();
  await expect(side).toContainText('Přeskočeno');
  await expect(side).toContainText('Úloha se počítá jako nevyřešená');
  await expect(side.locator('button.link', { hasText: 'Ukázat řešení' })).toBeVisible();
  await go.click();

  // 2. úloha: špatný tah – jeden pokus je pryč, šachovnice se zamkne a nabídne se pokračování
  await expect(side).toContainText(/Vstupní test · úloha 2 \(nejvýš 18\)/);
  await boardReady(page);
  await expect(skip).toBeEnabled({ timeout: 10_000 });
  const second = (await ls(page, 'sachmat.resume')).diagnostic.items[1].puzzle as { fen: string; pre: string; moves: string[] };
  const c = new Chess(second.fen);
  c.move({ from: second.pre.slice(0, 2), to: second.pre.slice(2, 4), promotion: second.pre[4] });
  const wrong = c.moves({ verbose: true }).find((m) => m.lan !== second.moves[0] && !m.san.includes('#') && !m.promotion)!;
  await clickMove(page, wrong.from, wrong.to);
  await expect(side).toContainText('To není ono');
  await expect(side).toContainText('Můžeš jít rovnou dál');
  await expect(skip).toHaveCount(0);
  // volitelně si řešení nechá ukázat – a pak pokračuje
  await side.locator('button.link', { hasText: 'Ukázat řešení' }).click();
  const next = side.locator('button.primary', { hasText: 'Další' });
  await expect(next).toBeVisible({ timeout: 30_000 });
  await next.click();
  await expect(side).toContainText(/Vstupní test · úloha 3 \(nejvýš 18\)/);

  // test se přizpůsobuje: úlohy přibývají po jedné a po dvou nevyřešených je třetí lehčí než první
  const items = await testItems(page);
  expect(items).toHaveLength(3);
  const ratings = (await ls(page, 'sachmat.resume')).diagnostic.items.map((it: any) => it.puzzle.rating as number);
  expect(ratings[1]).toBeLessThan(ratings[0]);
  expect(ratings[2]).toBeLessThan(ratings[1]);
  // co hráč viděl (dvě zodpovězené a třetí zobrazená), je zapsané v kurzu – další test to nepoužije
  const used = (await ls(page, 'sachmat.course')).diagUsed;
  expect(used.puzzles).toEqual(items.slice(0, 3));

  // odchod a návrat
  await open(page);
  await expect(page.locator('main h1').first()).toBeVisible();
  await open(page, 'kurz/test');
  await expect(page.locator('main')).toContainText('Máš rozdělaný test');
  await expect(page.locator('main')).toContainText('Otázka 3 ·');
  await page.getByRole('button', { name: 'Pokračovat v testu' }).click();
  await expect(side).toContainText(/Vstupní test · úloha 3 \(nejvýš 18\)/);
  await boardReady(page);
  // stejná sada jako před odchodem
  expect(await testItems(page)).toEqual(items);

  // „Začít znovu“: nová sada nepoužije nic z toho, co už hráč viděl
  await open(page);
  // počkat na úvodní obrazovku: dvě změny adresy hned po sobě by test nechaly otevřený
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.locator('.side')).toHaveCount(0);
  await open(page, 'kurz/test');
  await page.getByRole('button', { name: 'Začít znovu' }).click();
  await expect(side).toContainText(/Vstupní test · úloha 1 \(nejvýš 18\)/);
  const again = await testItems(page);
  expect(again.filter((id) => items.slice(0, 3).includes(id))).toEqual([]);
});

test('vstupní test: výsledek je rozsah na stupnici úloh a propíše se do profilu', async ({ page }) => {
  // rozdělaný test těsně před vyhodnocením: 18 zodpovězených úloh kolem 1500 (střídavě vyřešená a nevyřešená)
  const results = Array.from({ length: 18 }, (_, k) => ({ area: ['pozornost', 'dvojity', 'mat', 'kombinace', 'propocet', 'koncovka'][k % 6], rating: 1450 + (k % 3) * 50, ok: k % 2 === 0 }));
  const last = { kind: 'puzzle', area: 'koncovka', puzzle: { id: 'x1', fen: '8/8/8/8/8/5k2/8/5K1R w - - 0 1', moves: ['h1h3'], rating: 1500, tags: ['endgame'], source: 'lichess' } };
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.resume': { diagnostic: { t: Date.now(), items: [last], i: 1, results, evalOk: 0, evalN: 0, start: 1200, seed: 1, evals: [] } },
  });
  await open(page, 'kurz/test');
  await page.getByRole('button', { name: 'Pokračovat v testu' }).click();
  const main = page.locator('main');
  // odhad kolem 1500 s rozsahem; ne jedno číslo
  const range = main.getByTestId('test-range');
  await expect(range).toHaveText(/^Odhad: 1[23]\d0–1[67]\d0$/);
  await expect(main).toContainText('Na stupnici ratingu úloh');
  const d = (await ls(page, 'sachmat.course')).diagnosis;
  expect(d.rating).toBeGreaterThan(1400);
  expect(d.rating).toBeLessThan(1600);
  expect(d.se).toBeGreaterThan(50);
  expect(d.lo).toBeLessThan(d.rating);
  expect(d.level).toBe(2);
  // nováček bez úloh: rating úloh se nastaví podle testu
  expect((await ls(page, 'sachmat.stats')).puzzleRating).toBe(d.rating);
  // profil: test je zdroj odhadu síly, převedený ze stupnice úloh na partie
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card.getByTestId('strength-range')).toBeVisible();
  // test měří na stupnici úloh; na sílu v partii se převádí změřeným rozdílem (lib/level puzzleOffset)
  await expect(card).toContainText(`nejspíš kolem ${Math.round((d.rating - puzzleOffset(d.rating)) / 10) * 10}`);
});

test('kurz: lekce s jedním úspěšným testem čeká na potvrzení jindy a další lekce je otevřená', async ({ page }) => {
  const day = (back: number) => {
    const d = new Date(Date.now() - back * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const diagnosis = { date: day(3), rating: 1000, level: 1, areas: {}, eval: { ok: 0, n: 0 } };
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.course': { lessons: { 'myslenkovy-postup': { status: 'started', practice: 4, tries: 1, best: 6, firstOk: day(1) } }, diagnosis },
  });
  await open(page, 'kurz');
  const main = page.locator('main');
  // včerejší první úspěch jde dnes potvrdit
  await expect(main.getByTestId('confirm-cta')).toContainText('Potvrď lekci');
  await expect(main.locator('a.item[href="#/kurz/myslenkovy-postup"]')).toContainText('potvrď test (2. úspěch)');
  // další lekce je otevřená a je na řadě; první lekce ještě splněná není
  await expect(main.locator('a.item.current')).toHaveAttribute('href', '#/kurz/visici-figury');
  await expect(main).toContainText('Splněno 0 /');
});

test('test strategické lekce: šest úloh „vyber plán“ na téma lekce, výsledek se zapíše', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    // vstupní test zařadil hráče na stupeň 3 → jeho první lekce (pěšcová struktura) je otevřená
    'sachmat.course': { lessons: {}, diagnosis: { date: '2026-12-01', rating: 1700, level: 3, areas: {}, eval: { ok: 0, n: 0 } } },
  });
  await open(page, 'kurz/pescova-struktura');
  await page.getByRole('button', { name: /Test \(6 plánů, splnit 4\)/ }).click();
  const caption = page.getByTestId('plan-test');
  for (let k = 1; k <= 6; k++) {
    await expect(caption).toContainText(`Test · ${k} / 6`);
    const opts = page.locator('.planquiz .opt');
    await expect(opts).toHaveCount(3);
    await opts.first().click();
    // po odpovědi je vidět zdůvodnění a poučení
    await expect(page.locator('.planquiz .idea')).toBeVisible();
    await page.locator('.planquiz button.primary').click();
  }
  const result = page.locator('.result');
  await expect(result).toContainText(/Správně \d z 6 \(potřeba 4\)/);
  const st = (await ls(page, 'sachmat.course')).lessons['pescova-struktura'];
  expect(st.tries).toBe(1);
  expect(st.best).toBeGreaterThanOrEqual(0);
});

test('test lekce Obrana horší pozice: hledá se tah, který pozici drží; past se pozná', async ({ page }) => {
  const before = ['pescova-struktura', 'utok-na-krale', 'plan-ve-stredni-hre', 'realizace-vyhody'];
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.course': {
      lessons: Object.fromEntries(before.map((id) => [id, { status: 'passed', best: 6, tries: 2, firstOk: '2026-12-01' }])),
      diagnosis: { date: '2026-12-01', rating: 1700, level: 3, areas: {}, eval: { ok: 0, n: 0 } },
    },
  });
  await open(page, 'kurz/obrana-horsi-pozice');
  await page.getByRole('button', { name: /Test \(6 pozic, splnit 4\)/ }).click();
  const caption = page.getByTestId('defend-test');
  for (let k = 1; k <= 6; k++) {
    await expect(caption).toContainText(`Test · ${k} / 6`);
    const id = await page.locator('.defquiz').getAttribute('data-task');
    const t = DEFEND_TASKS.find((x) => x.id === id)!;
    await page.locator('.defquiz cg-board').waitFor();
    // první pozici pokazíme pastí, ostatní udržíme nejlepší obranou
    const uci = k === 1 ? t.trap : t.best;
    await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
    await expect(page.getByTestId(k === 1 ? 'defend-bad' : 'defend-ok')).toBeVisible();
    await page.locator('.defquiz button.primary').click();
  }
  await expect(page.locator('.result')).toContainText('Správně 5 z 6 (potřeba 4)');
  expect((await ls(page, 'sachmat.course')).lessons['obrana-horsi-pozice'].best).toBe(5);
});

test('„Co se změnilo?“: celé kolo skončí souhrnem a uloží výsledek', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'trenink/zmena');
  const card = page.locator('.side .card').first();
  const nextBtn = page.locator('button.primary.wide');
  for (let r = 0; r < 8; r++) {
    await expect(card).toContainText(`Kolo ${r + 1}/8`, { timeout: 20_000 });
    await page.getByRole('button', { name: 'Nic nového' }).click();
    await expect(card).toContainText(`Správně`);
    await expect(nextBtn).toHaveText('Další');
    await nextBtn.click();
    await page.getByRole('button', { name: 'Nic', exact: true }).click();
    await expect(nextBtn).toHaveText(r === 7 ? 'Výsledek' : 'Další');
    await nextBtn.click();
  }
  await expect(card.locator('h2')).toHaveText(/Správně \d+ z 16 otázek/);
  const saved = await ls(page, 'sachmat.changed');
  expect(saved).toMatchObject({ sessions: 1, total: 16 });
  expect(await text(page, '.side .card')).toContain('Dokončené série: 1');
});

test('část 4: strategická lekce se zkouší na pozicích z velmistrovských partií', async ({ page }) => {
  // část 4 je otevřená komukoli – i bez vstupního testu a bez splněných lekcí
  await seed(page);
  await open(page, 'kurz/plan-podle-struktury');
  await expect(page.locator('main h1')).toHaveText('Plán podle pěšcové struktury');
  await page.getByRole('button', { name: /Test \(5 plánů, splnit 4\)/ }).click();
  const caption = page.getByTestId('plan-test');
  const seen = new Set<string>();
  for (let k = 1; k <= 5; k++) {
    await expect(caption).toContainText(`Test · ${k} / 5`);
    const opts = page.locator('.planquiz .opt');
    await expect(opts).toHaveCount(3);
    seen.add(await page.locator('.planquiz h2').first().innerText());
    await opts.nth(k % 3).click();
    // po odpovědi zdůvodnění všech tří plánů a poučení z partie
    await expect(page.locator('.planquiz .opt .why')).toHaveCount(3);
    await expect(page.locator('.planquiz .idea')).toBeVisible();
    await page.locator('.planquiz button.primary').click();
  }
  // pět různých pozic
  expect(seen.size).toBe(5);
  await expect(page.locator('.result')).toContainText(/Správně \d z 5 \(potřeba 4\)/);
});

test('plán: úspěšné opakování lekce krok odškrtne – i když lekce podle data ještě (nebo už) na řadě není', async ({ page }) => {
  test.slow();
  const { readFileSync } = await import('node:fs');
  const { OWN_PUZZLES } = await import('../src/content/puzzles');
  const { selectPuzzles } = await import('../src/lib/courseutil');
  const { LESSONS } = await import('../src/content/curriculum');
  type Raw = [string, string, string, number, string];
  const all = [
    ...OWN_PUZZLES,
    ...(JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[]).map(([id, fen, moves, rating, tags]) => {
      const m = moves.split(' ');
      return { id, fen, pre: m[0], moves: m.slice(1), rating, tags: tags.split(' '), source: 'lichess' as const };
    }),
  ];
  const lesson = LESSONS[0];
  const themes = lesson.test.kind === 'puzzles' ? lesson.test.themes : [];
  const iso = (ago: number) => {
    const d = new Date(Date.now() - ago * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // lekce splněná před pěti dny → dnes je na řadě první opakování
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.course': { lessons: { [lesson.id]: { status: 'passed', practice: 8, tries: 1, passedAt: iso(5) } } } });
  await open(page);
  const step = page.locator('.steps li', { hasText: 'Zopakuj lekci' });
  await expect(step).toBeVisible();
  await expect(step).not.toHaveClass(/done/);

  /** zahraje tři úlohy opakování správně (stejný výběr jako aplikace: semínko podle počtu dosavadních opakování) */
  const solve = async (reviewsDone: number) => {
    const picked = selectPuzzles(all, themes, lesson.rating, 3, 9000 + reviewsDone * 17);
    for (const [i, p] of picked.entries()) {
      await expect(page.locator('main h2').first()).toContainText('Najdi nejlepší tah', { timeout: 20_000 });
      // soupeřův úvodní tah se nejdřív přehraje – do té doby šachovnice tahy nebere
      await expect(page.getByRole('button', { name: /Nevím – ukaž řešení/ })).toBeEnabled({ timeout: 10_000 });
      for (let k = 0; k < p.moves.length; k += 2) {
        await boardInView(page);
        await clickMove(page, p.moves[k].slice(0, 2), p.moves[k].slice(2, 4));
        await page.waitForTimeout(700);
      }
      await expect(page.locator('main h2.good-text')).toContainText('Vyřešeno', { timeout: 10_000 });
      await page.getByRole('button', { name: i < 2 ? 'Další →' : 'Vyhodnotit' }).click();
    }
    await expect(page.locator('.result')).toContainText('Pořád to umíš');
  };

  // Druhé zařízení (nebo dřívější den) už opakování zapsalo, ale plán dne krok pořád má: lekce podle data „na řadě
  // není“. Dřív odkaz z plánu jen otevřel výklad, hráč dělal procvičování a krok se nikdy neodškrtl.
  await page.evaluate(
    ([id, d]) => {
      const c = JSON.parse(localStorage.getItem('sachmat.course')!);
      c.lessons[id].reviews = [d];
      localStorage.setItem('sachmat.course', JSON.stringify(c));
    },
    [lesson.id, iso(1)],
  );
  await page.reload();
  await expect(step).not.toHaveClass(/done/);
  await step.locator('a').first().click();
  // opakování se spustí rovnou, i když podle data na řadě není
  await solve(1);
  expect((await ls(page, 'sachmat.course')).lessons[lesson.id].reviews).toContain(iso(0));
  await open(page);
  await expect(step).toHaveClass(/done/);
});
