// Strategie: „Plány mistrů“ (pozice z mistrovských partií, výběr plánu, přehrání pokračování, uložený postup)
// a „Moje typické pozice“ (pěšcové struktury z partií v archivu, karta v profilu, prázdný stav).
import { Chess } from 'chess.js';
import { test, expect, seed, open, hash, ls, pieceAt, boardInView, ONBOARDED, START_FEN } from './helpers';
import { FAMOUS_GAMES } from '../src/content/games';
import { MASTER_PLANS } from '../src/content/masterPlans';

const TOTAL = MASTER_PLANS.length;

test('Plány mistrů: špatný a pak správný plán, vysvětlení, pokračování partie a uložený postup', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/najdi-plan');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Plány mistrů' })).toBeVisible();
  await expect(main).toContainText(`Vyřešeno 0 z ${TOTAL}`);
  // první je nejlehčí úloha: Tajmanov – Najdorf, černý na tahu
  await expect(main.getByRole('heading', { name: 'Kam míří řetěz' })).toBeVisible();
  await expect(main).toContainText('Tajmanov');
  await expect(main).toContainText('hraješ za černého');
  await expect(main).toContainText('Uzavřený střed d5/e4 proti d6/e5');

  // špatně: hra na dámském křídle → vysvětlení, proč ne, a možnost zkusit znovu
  const wrong = main.locator('button.opt', { hasText: 'Na dámském křídle' });
  await wrong.click();
  await expect(wrong).toHaveClass(/wrong/);
  await expect(wrong).toBeDisabled();
  await expect(wrong).toContainText('Bílý řetěz míří na dámské křídlo');
  await expect(main).toContainText('Tenhle plán v partii nepřišel');
  await expect(main.getByRole('heading', { name: 'Jak partie pokračovala' })).toHaveCount(0);
  // pokračování zatím není vidět: na desce je pořád výchozí pozice
  await boardInView(page);
  expect(await pieceAt(page, 'f7')).toBe('black pawn');

  // správně: útok pěšci na královském křídle
  const right = main.locator('button.opt', { hasText: 'Na královském křídle' });
  await right.click();
  await expect(right).toHaveClass(/right/);
  await expect(main).toContainText('✓ Teď ano.');
  await expect(main.locator('aside.idea')).toContainText('Se zavřeným středem se hraje tam, kam míří tvůj pěšcový řetěz');
  await expect(main).toContainText(`Vyřešeno 1 z ${TOTAL}`);
  expect((await ls(page, 'sachmat.masterPlans'))['tajmanov-najdorf-utok-pesci']).toEqual({ tries: 1, first: false, done: true });

  // přehrání pokračování: 10…f5 11.f3 f4 …
  await expect(main.getByRole('heading', { name: 'Jak partie pokračovala' })).toBeVisible();
  const pos = main.locator('.nav .pos');
  await expect(pos).toHaveText('Pozice z úlohy');
  await main.getByRole('button', { name: 'Další tah' }).click();
  await expect(pos).toHaveText('10… f5');
  await boardInView(page);
  await expect.poll(() => pieceAt(page, 'f5')).toBe('black pawn');
  expect(await pieceAt(page, 'f7')).toBe('');
  await main.getByRole('button', { name: 'Další tah' }).click();
  await main.getByRole('button', { name: 'Další tah' }).click();
  await expect(pos).toHaveText('11… f4');
  await main.getByRole('button', { name: 'Předchozí tah' }).click();
  await expect(pos).toHaveText('11. f3');
  // klepnutím na tah v zápisu
  await main.locator('.moves button.mv', { hasText: 'g5' }).click();
  await expect(pos).toHaveText('12… g5');
  await main.getByRole('button', { name: 'Na konec' }).click();
  await expect(pos).toHaveText('15. Vc1');
  await expect(main).toContainText('Tady ukázka končí');
  await expect(main.getByRole('link', { name: 'Pěšcový řetěz a útok na krále' })).toHaveAttribute('href', '#/knizka/partie/tajmanov-najdorf');

  // další úloha je jiná; postup přežije obnovení stránky
  await main.getByRole('button', { name: 'Další úloha →' }).click();
  await expect(main.getByRole('heading', { name: 'Kam míří řetěz' })).toHaveCount(0);
  await expect(main.getByRole('heading', { name: 'Jak partie pokračovala' })).toHaveCount(0);
  await page.reload();
  await expect(main).toContainText(`Vyřešeno 1 z ${TOTAL}`);
  // vyřešená úloha se nenabízí znovu, dokud jsou nevyřešené
  await expect(main.getByRole('heading', { name: 'Kam míří řetěz' })).toHaveCount(0);
});

test('Plány mistrů: filtr podle struktury a správný plán napoprvé', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/najdi-plan/iqp');
  const main = page.locator('main');
  const n = MASTER_PLANS.filter((p) => p.structure === 'iqp').length;
  await expect(main).toContainText(`Vyřešeno 0 z ${n}`);
  await expect(main.getByLabel('Struktura')).toHaveValue('iqp');
  await expect(main.getByRole('heading', { name: 'Izolovaný pěšec útočí' })).toBeVisible();
  await main.locator('button.opt', { hasText: 'Útok na krále' }).click();
  await expect(main).toContainText('✓ Přesně tak');
  // všechny možnosti mají vysvětlení
  await expect(main.locator('button.opt .why')).toHaveCount(3);
  expect((await ls(page, 'sachmat.masterPlans'))['botvinnik-vidmar-utok']).toEqual({ tries: 1, first: true, done: true });
  // přepnutí na všechny úlohy
  await main.getByLabel('Struktura').selectOption('');
  await expect(main).toContainText(`Vyřešeno 1 z ${TOTAL}`);
  expect(await hash(page)).toBe('/trenink/najdi-plan');
});

test('Plány mistrů: úloha z partie mimo knížku (Stonewall) – zdroj zápisu místo odkazu do knížky', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/najdi-plan/stonewall');
  const main = page.locator('main');
  await expect(main).toContainText(`Vyřešeno 0 z ${MASTER_PLANS.filter((p) => p.structure === 'stonewall').length}`);
  await expect(main.getByRole('heading', { name: 'Dobrý střelec černého' })).toBeVisible();
  await expect(main).toContainText('Jan Timman – Nigel Short · Brusel, 1987 · hraješ za bílého');
  await expect(main).toContainText('Struktura: Stonewall');
  await main.locator('button.opt', { hasText: 'vyměnit černopolné střelce' }).click();
  await expect(main).toContainText('✓ Přesně tak');
  await expect(main.locator('aside.idea')).toContainText('Timman zahrál Dc1 a Sa3');
  expect((await ls(page, 'sachmat.masterPlans'))['timman-short-vymena-strelcu']).toEqual({ tries: 1, first: true, done: true });
  // pokračování 10. Dc1 … 15… Vfe8 bez komentáře z knížky
  const pos = main.locator('.nav .pos');
  await main.getByRole('button', { name: 'Další tah' }).click();
  await expect(pos).toHaveText('10. Dc1');
  await expect(main.locator('.note')).toHaveCount(0);
  await main.getByRole('button', { name: 'Na konec' }).click();
  await expect(pos).toHaveText('15… Vfe8');
  await expect(main).toContainText('Zápis partie pochází z databáze mistrovských partií Lichess');
  await expect(main.locator('a[href^="#/knizka/partie/"]')).toHaveCount(0);
});

// ---------------------------------------------------------------- Moje typické pozice

const uci = (moves: string[]) => {
  const c = new Chess();
  return moves.map((m) => {
    const x = c.move(m);
    return x.from + x.to + (x.promotion ?? '');
  });
};

/** Partie do archivu: tahy vzorové partie z knížky (struktura je tak předem známá). */
function archived(id: string, src: string, myColor: 'w' | 'b', outcome: 'win' | 'draw' | 'loss', day: number) {
  return {
    id,
    date: `2026-12-${String(day).padStart(2, '0')}`,
    at: Date.UTC(2026, 11, day, 18),
    source: 'import',
    site: 'Lichess',
    startFen: START_FEN,
    moves: uci(FAMOUS_GAMES.find((g) => g.id === src)!.moves),
    myColor,
    result: outcome === 'win' ? 'Výhra' : outcome === 'draw' ? 'Remíza' : 'Prohra',
    outcome,
    opponent: `Soupeř ${id}`,
    accuracy: null,
    blunders: 0,
    mistakes: 0,
    reviews: [],
  };
}

test('Moje typické pozice: karta v profilu, plány, vlastní partie a související úlohy', async ({ page }) => {
  await seed(page, {
    ...ONBOARDED,
    'sachmat.archive': [
      archived('gk1', 'smyslov-keres', 'w', 'win', 10),
      archived('gk2', 'smyslov-keres', 'w', 'loss', 12),
      archived('gk3', 'smyslov-keres', 'b', 'win', 14),
      archived('gi1', 'botvinnik-vidmar', 'w', 'draw', 11),
      archived('gt1', 'tajmanov-najdorf', 'b', 'win', 13),
      // krátká partie se do přehledu nepočítá
      archived('gr1', 'reti-tartakower', 'w', 'win', 15),
    ],
  });
  await open(page, 'pokrok');
  const card = page.locator('.card.structs');
  await expect(card.getByRole('heading', { name: 'Moje typické pozice' })).toBeVisible();
  await expect(card).toContainText('Nejčastěji hraješ pozice typu Karlovarská struktura (3 partie, výsledky +2 =0 −1)');
  await expect(card).toContainText('Izolovaný dámský pěšec: 1 partie, +0 =1 −0');
  await card.getByRole('link', { name: 'Plány a tvoje partie →' }).click();
  expect(await hash(page)).toBe('/trenink/struktury');

  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Moje typické pozice', level: 1 })).toBeVisible();
  await expect(main).toContainText('Posoudil jsem 5 partií, typickou strukturu má 5.');
  const carlsbad = main.locator('article[data-structure="carlsbad"]');
  await expect(carlsbad.getByRole('heading', { name: /Karlovarská struktura/ })).toBeVisible();
  // hráč byl dvakrát strana s minoritním útokem (bílý), jednou proti ní → jeho plány jsou první
  await expect(carlsbad.locator('.plans h3').first()).toContainText('Strana bez pěšce c (minoritní útok) · tvoje strana v 2 partiích');
  await expect(carlsbad.locator('.plans').first()).toContainText('Minoritní útok');
  await expect(carlsbad.locator('.plans h3').nth(1)).toContainText('tvoje strana v 1 partii');
  // vlastní partie od nejnovější
  const games = carlsbad.locator('ul.games li');
  await expect(games).toHaveCount(3);
  await expect(games.first()).toContainText('14. 12. 2026 · černými proti Soupeř gk3');
  await expect(games.first()).toContainText('výhra');
  // tři struktury v pořadí podle počtu
  await expect(main.locator('article.struct')).toHaveCount(3);
  await expect(main.locator('article.struct h2').first()).toContainText('Karlovarská struktura');

  // související úlohy Plány mistrů k téže struktuře
  const plans = MASTER_PLANS.filter((p) => p.structure === 'carlsbad').length;
  await expect(carlsbad.locator('ul.links')).toContainText(`Plány mistrů – úlohy z mistrovských partií (${plans} úlohy)`);
  await carlsbad.getByRole('link', { name: 'Plány mistrů – úlohy z mistrovských partií' }).click();
  expect(await hash(page)).toBe('/trenink/najdi-plan/carlsbad');
  await expect(main).toContainText('Struktura: Karlovarská struktura');
  await page.goBack();

  // odkaz na partii v archivu
  await main.locator('article[data-structure="iqp"] ul.games a').first().click();
  expect(await hash(page)).toBe('/partie/gi1');
  await expect(main).toContainText('Soupeř gi1');
});

test('Moje typické pozice: málo partií – poctivý prázdný stav s odkazem na import', async ({ page }) => {
  await seed(page, {
    ...ONBOARDED,
    'sachmat.archive': [archived('gk1', 'smyslov-keres', 'w', 'win', 10), archived('gr1', 'reti-tartakower', 'w', 'win', 15)],
  });
  await open(page, 'pokrok');
  const card = page.locator('.card.structs');
  await expect(card).toContainText('aspoň 5 partií delších než 12 tahů');
  await expect(card).toContainText('Zatím jich tam je 1.');
  await expect(card).not.toContainText('Nejčastěji hraješ');
  await open(page, 'trenink/struktury');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Zatím málo partií' })).toBeVisible();
  await expect(main).toContainText('V Mých partiích jich teď je 1.');
  await main.getByRole('link', { name: 'Import z Lichess nebo Chess.com' }).click();
  expect(await hash(page)).toBe('/trenink/import');
});
