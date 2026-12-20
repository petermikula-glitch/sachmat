// Velký archiv partií a synchronizace (se serverem): celý archiv zůstává v zařízení, na druhé zařízení
// putuje jen nejnovější část, která se vejde do limitu jedné položky; odstraněná partie se nevrací.
import { readFileSync } from 'node:fs';
import { test, expect, seed, open, ls, state, serverSql } from './helpers';
import type { Page } from '@playwright/test';
import { syncedJsons } from '../src/lib/archivesync';

test.use({ api: true });

/** skutečná partie z archivu s rozborem (asi 17 kB) */
const REAL = JSON.parse(readFileSync('tests/fixtures/archived-game.json', 'utf8'));
/** 100 partií od nejnovější (big99) po nejstarší (big0) – dohromady přes limit jedné položky synchronizace */
const GAMES = Array.from({ length: 100 }, (_, k) => {
  const i = 99 - k;
  return { ...REAL, id: `big${i}`, at: 1_700_000_000_000 + i * 60_000, date: `2026-${String(1 + Math.floor(i / 10)).padStart(2, '0')}-${String(1 + (i % 10)).padStart(2, '0')}`, opponent: `Soupeř ${i}` };
});
const SYNC_LIMIT = 1_500_000;

// pomůcky jako v sync.spec.ts
async function syncCard(page: Page) {
  await open(page, 'nastaveni');
  const group = page.locator('details.group', { hasText: 'Data a zařízení' });
  if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
  return page.locator('.card.sync');
}
type Marked = { __e2eOld?: boolean };
const mark = (page: Page) => page.evaluate(() => void ((window as Marked).__e2eOld = true));
async function reloaded(page: Page) {
  await page.waitForFunction(() => !(window as Marked).__e2eOld);
  await expect(page.locator('main h1').first()).toBeVisible();
}
/** „Synchronizovat teď“ tolikrát, až je hotovo. Vrací, jestli přišla data z jiného zařízení. */
async function sync(page: Page): Promise<boolean> {
  let pulled = false;
  for (let round = 0; round < 4; round++) {
    const card = await syncCard(page);
    await mark(page);
    await card.getByRole('button', { name: 'Synchronizovat teď' }).click();
    const result = await page.waitForFunction(() => {
      if (!(window as Marked).__e2eOld) return 'reloaded';
      const card = document.querySelector('.card.sync');
      const error = card?.querySelector('p[role=alert]')?.textContent;
      if (error) return `error: ${error}`;
      return card?.querySelector('p[role=status]')?.textContent?.includes('Vše je synchronizované') ? 'done' : null;
    });
    const outcome = await result.jsonValue();
    if (outcome === 'done') return pulled;
    expect(outcome, 'synchronizace má projít bez chyby').toBe('reloaded');
    await expect(page.locator('main h1').first()).toBeVisible();
    pulled = true;
  }
  throw new Error('synchronizace se neustálila');
}
async function link(first: Page, second: Page) {
  const a = await syncCard(first);
  await a.getByRole('button', { name: /Propojit s jiným zařízením/ }).click();
  const code = (await a.locator('.code').innerText()).trim();
  await expect(a).toContainText('Synchronizace je zapnutá');
  const b = await syncCard(second);
  await b.getByRole('button', { name: 'Mám kód z jiného zařízení' }).click();
  await b.getByLabel('Kód z jiného zařízení').fill(code);
  await mark(second);
  await b.getByRole('button', { name: 'Propojit', exact: true }).click();
  await reloaded(second);
  await sync(second);
}
/** délka hodnoty klíče na serveru (znaků), nebo null když tam není */
async function serverSize(page: Page, key: string): Promise<number | null> {
  const me = (await state.identity(page))!;
  const rows = await serverSql(page, 'SELECT length(value) AS n FROM player_data WHERE player_id = $1 AND key = $2', [me.id, key]);
  return rows.length ? Number(rows[0].n) : null;
}
const ids = (list: { id: string }[]) => list.map((g) => g.id);
const allGames = async (page: Page): Promise<{ id: string }[]> => (await ls(page, 'sachmat.archiveAll')) ?? [];

test('archiv větší než limit synchronizace: druhé zařízení dostane nejnovější část, první si nechá všechno', async ({ page: phone, newDevice }) => {
  test.slow();
  expect(JSON.stringify(GAMES).length, 'celý archiv se do jedné položky nevejde').toBeGreaterThan(SYNC_LIMIT);
  // kolik nejnovějších partií se do synchronizace vejde (stejný výpočet jako v aplikaci)
  const N = syncedJsons(GAMES).length;
  expect(N).toBeGreaterThan(40);
  expect(N).toBeLessThan(100);

  await seed(phone, { 'sachmat.settings': { onboarded: true }, 'sachmat.archive': GAMES });
  const tablet = await newDevice();
  await link(phone, tablet);

  // server položku přijal (dřív by se příliš velký archiv celý přeskočil) a je pod limitem
  const size = await serverSize(phone, 'sachmat.archive');
  expect(size).not.toBeNull();
  expect(size!).toBeLessThan(SYNC_LIMIT);
  expect(await serverSize(phone, 'sachmat.archiveAll'), 'celý archiv se na server neposílá').toBeNull();
  expect((await state.sync(phone)).skipped).toEqual([]);

  // telefon má dál všech 100 partií a ví, kolik se jich přenáší
  expect(ids(await allGames(phone))).toEqual(ids(GAMES));
  expect(ids(await state.archive(phone))).toEqual(ids(GAMES.slice(0, N)));
  await open(phone, 'partie');
  await expect(phone.locator('.count')).toContainText('V archivu je 100 partií');
  await expect(phone.locator('main')).toContainText(`Mezi zařízeními se přenáší ${N} nejnovějších partií`);

  // tablet má nejnovějších N partií (žádné starší nezná, proto bez poznámky)
  expect(ids(await state.archive(tablet))).toEqual(ids(GAMES.slice(0, N)));
  await open(tablet, 'partie');
  await expect(tablet.locator('.count')).toContainText(`V archivu je ${N} partií`);
  await expect(tablet.locator('main')).not.toContainText('Mezi zařízeními se přenáší');

  // tablet nejnovější partii odstraní → na telefonu zmizí taky a nevrátí se
  await tablet.locator('.list .item', { hasText: 'Soupeř 99' }).click();
  await tablet.getByRole('button', { name: 'Odstranit z archivu' }).click();
  await expect(tablet.locator('.count')).toContainText(`V archivu je ${N - 1} partií`);
  await sync(tablet);
  expect(await sync(phone)).toBe(true);
  const rest = GAMES.slice(1);
  expect(ids(await allGames(phone))).toEqual(ids(rest));
  await open(phone, 'partie');
  await expect(phone.locator('.count')).toContainText('V archivu je 99 partií');
  await expect(phone.locator('.list .item', { hasText: 'Soupeř 99' })).toHaveCount(0);
  // na uvolněné místo v synchronizaci telefon doplní další starší partii a tablet ji dostane
  const N2 = syncedJsons(rest).length;
  expect(ids(await state.archive(phone))).toEqual(ids(rest.slice(0, N2)));
  expect(await sync(tablet)).toBe(true);
  expect(ids(await state.archive(tablet))).toEqual(ids(rest.slice(0, N2)));
  expect(ids(await allGames(tablet))).toEqual(ids(rest.slice(0, N2)));
  expect(await serverSize(phone, 'sachmat.archive')).toBeLessThan(SYNC_LIMIT);
  // a tím je hotovo: žádné další přelévání mezi zařízeními
  expect(await sync(phone)).toBe(false);
  expect(await sync(tablet)).toBe(false);
  expect(ids(await allGames(phone))).toEqual(ids(rest));
});
