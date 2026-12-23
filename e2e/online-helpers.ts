// Společné kroky testů online partií (online.spec.ts, online-fair.spec.ts): dva hráči proti skutečnému API.
import { expect, open, hash, boardInView, clickMove, apiCall } from './helpers';
import type { Page } from '@playwright/test';

export const status = (page: Page) => page.locator('.card.status');
export const moves = (page: Page) => page.locator('.moves .mv');

/** Otevře Online a zvolí přezdívku (první návštěva: zařízení si založí hráče). */
export async function enter(page: Page, name: string, route = 'online') {
  await open(page, route);
  await page.getByPlaceholder('např. Petr').fill(name);
  await page.getByRole('button', { name: 'Pokračovat' }).click();
}

/** Založí partii (barva: „Bílé“ / „Černé“) a vrátí její kód z pozvánky. */
export async function createGame(page: Page, color: 'Bílé' | 'Černé', opts: { clock?: boolean } = {}): Promise<string> {
  await expect(page.locator('main')).toContainText('Hraješ jako');
  // formulář nové partie je na telefonu sbalený, když už hráč má přátele nebo partie
  const form = page.getByTestId('new-online');
  if (!(await form.evaluate((d: HTMLDetailsElement) => d.open))) await form.locator('> summary').click();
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
export async function joinByCode(page: Page, id: string) {
  await page.getByLabel('Kód partie').fill(id.toLowerCase()); // na velikosti písmen nezáleží
  await page.getByRole('button', { name: 'Připojit se' }).click();
  await page.getByRole('button', { name: 'Přijmout a hrát' }).click();
}

/** Zahraje tah (hráč musí být na tahu) a ověří, že ho bez obnovení stránky vidí obě strany. */
export async function play(mover: Page, other: Page, from: string, to: string, san: string) {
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

/** Kód rozehrané nebo dohrané partie, na které hráč právě je. */
export const gameId = async (page: Page) => (await hash(page)).split('/')[2];

/** Id hráče na stránce (z uložené identity). */
export const playerId = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.online')!).id as string);

/**
 * Odehraje partii přímo přes API (bez šachovnice): bílý ji založí, černý se připojí a zahrají se dané tahy.
 * Na to, co by přes rozhraní trvalo dlouho (víc partií za sebou). Vrací poslední stav partie.
 */
export async function quickGame(white: Page, black: Page, ucis: string[]) {
  const created = await apiCall(white, 'games', { color: 'w' });
  expect(created.status).toBe(201);
  const id: string = created.data.id;
  expect((await apiCall(black, `games/${id}/join`, {})).status).toBe(200);
  let last = created.data;
  for (const [i, uci] of ucis.entries()) {
    const res = await apiCall(i % 2 === 0 ? white : black, `games/${id}/move`, { uci, version: -1, ply: i });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    last = res.data;
  }
  return last;
}

/** nejkratší mat: vyhraje černý */
export const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
