// Zobrazení na telefonu (402 × 874, iPhone 17) ve stavech, které přehled záložek nepokrývá: rozehraná partie,
// okno nové partie, online partie dvou hráčů, archiv. Při běžném i zvětšeném písmu se nic nesmí dostat mimo displej.
import { test, expect, seed, open, boardReady, START_FEN } from './helpers';
import { enter, createGame, joinByCode } from './online-helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

/** Co je na obrazovce špatně: stránka širší než displej, ovládací prvek mimo displej, štítek zalomený na víc řádků. */
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    const name = (el: Element) => `${el.tagName.toLowerCase()} „${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)}“`;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`stránka je široká ${document.documentElement.scrollWidth} px`);
    const scrolled = (el: Element) => {
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(n).overflowX)) return true;
      return false;
    };
    for (const el of document.querySelectorAll('main button, main a, main select, main input, main fieldset, main .tag, [role="dialog"] button, [role="dialog"] select, nav.bottom a')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!r.width || s.visibility === 'hidden' || el.closest('cg-board, svg')) continue;
      if ((r.right > vw + 1 || r.left < -1) && !scrolled(el)) out.push(`mimo displej: ${name(el)}`);
      if (el.classList.contains('tag') && el.getClientRects().length > 1) out.push(`zalomený štítek: ${name(el)}`);
    }
    return [...new Set(out)];
  });
}

async function check(page: Page, what: string) {
  for (const scale of [100, 135]) {
    const zoom = await page.addStyleTag({ content: `html{font-size:${scale}% !important}` });
    expect(await problems(page), `${what} při písmu ${scale} %`).toEqual([]);
    await zoom.evaluate((el) => el.remove());
  }
}

const PHONE = { width: 402, height: 874 };
const MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'd7d6'];
const game = (extra: Record<string, unknown> = {}) => ({ startFen: START_FEN, moves: MOVES, myColor: 'w', level: 2, reviews: MOVES.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine', ...extra });

test('partie s počítačem a okno nové partie se na telefon vejdou', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, { 'sachmat.settings': { onboarded: true, color: 'w', coachPopup: false, threatPrompt: false, reflect: false, tiltGate: false }, 'sachmat.game': game() });
  await open(page, 'hra');
  await boardReady(page);
  await check(page, 'rozehraná partie');
  // šachovnice je celá na šířku displeje a čtvercová
  const b = (await page.locator('cg-board').boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(PHONE.width + 1);
  expect(Math.abs(b.width - b.height)).toBeLessThan(2);

  await page.getByRole('button', { name: 'Nová partie' }).click();
  await expect(page.getByTestId('new-summary')).toBeVisible();
  await check(page, 'okno nové partie');
  await page.getByRole('button', { name: /Upravit volby/ }).click();
  await check(page, 'okno nové partie s volbami');
});

test('online: nová partie s tematickou pozicí, pozvánka a rozehraná partie se na telefon vejdou', async ({ page: anna, newDevice }) => {
  test.slow();
  await anna.setViewportSize(PHONE);
  await seed(anna);
  const bara = await newDevice();
  await bara.setViewportSize(PHONE);
  await enter(anna, 'Anna');
  // tematická pozice: obálka vedle popisu, dlouhý výběr se vejde
  await anna.getByTestId('theme-select').selectOption('kralovska-indicka');
  await expect(anna.getByTestId('theme-note').locator('img')).toHaveAttribute('src', /tema-kralovska-indicka/);
  await check(anna, 'online – nová partie s tematickou pozicí');
  await anna.getByTestId('theme-select').selectOption('');
  await anna.getByTestId('avatar-open').click();
  await check(anna, 'online – výběr avataru');
  await anna.getByTestId('avatar-open').click();

  const id = await createGame(anna, 'Bílé', { clock: true });
  await check(anna, 'online – pozvánka čeká');
  await enter(bara, 'Bára');
  await joinByCode(bara, id);
  await expect(anna.locator('.player.top .pname')).toContainText('Bára');
  await check(anna, 'online – rozehraná partie (bílý)');
  await check(bara, 'online – rozehraná partie (černý)');
  await open(bara, 'online');
  await expect(bara.locator('.friends li')).toHaveCount(1);
  await check(bara, 'online – přehled s přítelem');
});

test('archiv partií: řádek s tváří soupeře se na telefon vejde', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const iso = new Date().toISOString().slice(0, 10);
  const row = (i: number, opponent: string) => ({ id: `g${i}`, source: 'hra', date: iso, startFen: START_FEN, moves: MOVES, myColor: 'w', result: '1-0', outcome: 'win', opponent, reviews: MOVES.map(() => null), evals: [], accuracy: 81, blunders: 2, mistakes: 3, opening: 'Italská hra: klidná varianta s dlouhým názvem' });
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.archive': [row(1, 'Maia · Úroveň 4'), row(2, 'Počítač · Úroveň 8'), row(3, 'VelmiDlouhaPrezdivkaSoupere')] });
  await open(page, 'partie');
  const rows = page.locator('.list .item');
  await expect(rows).toHaveCount(3);
  // tvář má jen soupeř z aplikace; partie s člověkem ne
  await expect(rows.filter({ hasText: 'Maia' }).locator('img')).toHaveAttribute('src', /souper-maia-4/);
  await expect(rows.filter({ hasText: 'VelmiDlouha' }).locator('img')).toHaveCount(0);
  await check(page, 'archiv partií');
});

test('počítač (1440 × 900): partie se vejde na výšku, rady trenéra jsou ve sloupci vedle šachovnice, přehledy mají sloupce', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, { 'sachmat.settings': { onboarded: true, color: 'w', threatPrompt: false, reflect: false, tiltGate: false }, 'sachmat.game': game() });
  await open(page, 'hra');
  await boardReady(page);
  // šachovnice, stavový řádek i tlačítka pod ní jsou vidět bez posouvání
  const toolbar = (await page.locator('.toolbar').first().boundingBox())!;
  expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(900);
  const board = (await page.locator('cg-board').boundingBox())!;
  expect(board.width).toBeGreaterThan(560);

  // „Naveď mě“ se otevře ve sloupci vedle šachovnice a nic nepřekrývá
  await page.getByRole('button', { name: /Nápověda/ }).click();
  const sheet = page.locator('.coach-sheet, .coach-pop').first();
  if (await sheet.count()) {
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((el) => getComputedStyle(el).position)).toBe('static');
    expect(await sheet.evaluate((el) => !!el.closest('[data-coach-slot]'))).toBe(true);
    const s = (await sheet.boundingBox())!;
    expect(s.x).toBeGreaterThanOrEqual(board.x + board.width);
  }

  // přehledové obrazovky: karty vedle sebe, ne jeden úzký sloupec uprostřed
  for (const route of ['trenink', 'cesta', 'profil', 'nastaveni']) {
    await open(page, route);
    const cards = page.locator('main .cols > .card, main .cols > details');
    await expect(cards.nth(1)).toBeVisible();
    const xs = await cards.evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    expect(xs.length, `sloupce na /${route}`).toBeGreaterThanOrEqual(2);
    expect(await problems(page), `/${route}`).toEqual([]);
  }
});

test('telefon: dlouhé karty jsou sbalené – Nastavení se vejde skoro na jednu obrazovku, dovednosti na jeden řádek', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const iso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const history = Array.from({ length: 12 }, (_, i) => ({ date: iso(14 - i), accuracy: 65, blunders: 2, mistakes: 1, inaccuracies: 1, moves: 30, source: 'hra', mode: 'real', outcome: 'loss' }));
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': history, 'sachmat.stats': { puzzleRating: 1020, puzzlesSolved: 30 } });
  // (ne přes pomocníka open – ten oddíly Nastavení rozbaluje; tady se měří sbalený stav)
  await page.goto('/#/nastaveni');
  await page.locator('details[data-section]').first().waitFor();
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  expect(await height()).toBeLessThan(PHONE.height * 1.5);
  // oddíl se rozbalí ťuknutím a jeho volby fungují
  const look = page.locator('details[data-section="Vzhled"]');
  await expect(look.getByLabel('Barvy aplikace')).toBeHidden();
  await look.locator('summary').click();
  await expect(look.getByLabel('Barvy aplikace')).toBeVisible();
  await check(page, 'nastavení s rozbaleným Vzhledem');

  await open(page, 'trenink');
  const skills = page.getByTestId('skill-rows');
  await expect(page.getByTestId('skill-brief')).toContainText('Pozornost');
  await expect(skills.locator('a[data-skill]').first()).toBeHidden();
  await skills.locator('summary').click();
  await expect(skills.locator('a[data-skill]')).toHaveCount(6);
});

