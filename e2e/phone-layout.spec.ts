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
