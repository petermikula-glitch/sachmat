// Přihlášená zařízení (seznam, odhlášení jednoho zařízení → upozornění „Toto zařízení bylo odhlášeno“ při dalším
// spuštění), smazání účtu a správa hráčů (#/sprava: dočasné heslo → přihlášení → vlastní heslo) – přes skutečné API.
// Snímky obrazovky (světlý i tmavý vzhled) pro kontrolu rozvržení: SHOT_DIR=/cesta npx playwright test account-admin
import { test, expect, seed, open, state, serverSql, ADMIN_KEY } from './helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

const PASSWORD = 'moje-tajne-heslo';
const uniqueLogin = (base: string) => `${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${theme}.png` });
  }
}

type Marked = { __e2eOld?: boolean };
const mark = (page: Page) => page.evaluate(() => void ((window as Marked).__e2eOld = true));
async function reloaded(page: Page) {
  await page.waitForFunction(() => !(window as Marked).__e2eOld, null, { timeout: 30_000 });
  await expect(page.locator('main h1').first()).toBeVisible();
}

async function accountCard(page: Page) {
  await open(page, 'nastaveni');
  const card = page.locator('.card.account');
  await expect(card).toBeVisible();
  return card;
}

/** Založí účet v Nastavení (záchranný kód se jen odklepne). */
async function createAccount(page: Page, login: string) {
  const card = await accountCard(page);
  await card.getByRole('button', { name: 'Založit účet' }).click();
  const form = card.getByRole('form', { name: 'Založit účet' });
  await form.getByLabel('Jméno').fill(login);
  await form.getByLabel('Heslo (aspoň 8 znaků)').fill(PASSWORD);
  await form.getByLabel('Heslo znovu').fill(PASSWORD);
  await form.getByRole('button', { name: 'Založit účet' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tvůj záchranný kód' });
  await dialog.getByRole('button', { name: 'Mám ho uložený' }).click();
  await expect(card).toContainText(`Jsi přihlášený jako ${login.toLowerCase()}`);
}

/** Přihlásí se z karty Účet a počká na načtení dat účtu. */
async function login(page: Page, name: string, password = PASSWORD) {
  const card = await accountCard(page);
  await card.getByRole('button', { name: 'Přihlásit se' }).click();
  const form = card.getByRole('form', { name: 'Přihlásit se' });
  await form.getByLabel('Jméno účtu').fill(name);
  await form.getByLabel('Heslo', { exact: true }).fill(password);
  await mark(page);
  await form.getByRole('button', { name: 'Přihlásit se' }).click();
  await reloaded(page);
}

test('přihlášená zařízení: seznam na obou zařízeních, odhlášení jednoho → při dalším spuštění upozornění na úvodu', async ({ page: phone, newDevice }) => {
  test.slow();
  const name = uniqueLogin('Zarizeni');
  await seed(phone, { 'sachmat.settings': { onboarded: true, playerName: 'Eva' }, 'sachmat.stats': { games: 2, wins: 1 } });
  await createAccount(phone, name);
  const pc = await newDevice();
  await login(pc, name);

  // telefon (znovu spuštěný): obě zařízení, toto první a označené
  await phone.reload();
  const card = await accountCard(phone);
  const list = card.getByRole('list', { name: 'Přihlášená zařízení' });
  await expect(list.locator('li')).toHaveCount(2);
  await expect(list.locator('li').first()).toContainText('Toto zařízení');
  await expect(list.locator('li').first()).toContainText('používáš ho teď');
  await expect(list.locator('li').nth(1)).toContainText(/Chrome/);
  await expect(list.locator('li').nth(1)).toContainText('aktivní teď');
  await expect(list.locator('li').first().getByRole('button', { name: 'Odhlásit', exact: true })).toHaveCount(0);
  await card.scrollIntoViewIfNeeded();
  await list.scrollIntoViewIfNeeded();
  await shot(phone, 'zarizeni-seznam');

  // počítač vidí totéž ze své strany
  const pcList = (await accountCard(pc)).getByRole('list', { name: 'Přihlášená zařízení' });
  await expect(pcList.locator('li')).toHaveCount(2);
  await expect(pcList.locator('li').first()).toContainText('Toto zařízení');

  // telefon odhlásí počítač (s heslem; špatné heslo nejde)
  const other = list.locator('li').nth(1);
  await other.getByRole('button', { name: 'Odhlásit', exact: true }).click();
  const form = other.getByRole('form');
  await form.getByLabel('Heslo', { exact: true }).fill('spatne-heslo');
  await form.getByRole('button', { name: 'Odhlásit zařízení' }).click();
  await expect(form.getByRole('alert')).toHaveText('Heslo nesouhlasí.');
  await shot(phone, 'zarizeni-odhlasit');
  await form.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await form.getByRole('button', { name: 'Odhlásit zařízení' }).click();
  await expect(card.getByRole('status')).toContainText('je odhlášené');
  await expect(list.locator('li')).toHaveCount(1);

  // počítač při dalším spuštění: upozornění na úvodu a žádné další pokusy o synchronizaci
  const syncCalls: string[] = [];
  pc.on('request', (r) => {
    if (/\/api\/sync/.test(r.url())) syncCalls.push(r.url());
  });
  await pc.evaluate(() => (location.hash = '#/'));
  await pc.reload();
  const notice = pc.locator('.account-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Toto zařízení bylo odhlášeno.');
  await expect(notice).toContainText('Přihlas se znovu, nebo smaž data z tohoto zařízení.');
  await shot(pc, 'zarizeni-odhlaseno');
  // aplikace se nevrací ke zkoušení (změna dat by se jinak odesílala)
  await pc.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await pc.waitForTimeout(800);
  expect(syncCalls).toHaveLength(1);
  // data na počítači zůstala
  expect((await state.stats(pc)).games).toBe(2);
  // „Přihlásit se“ vede na kartu Účet s přihlášením
  await notice.getByRole('link', { name: 'Přihlásit se' }).click();
  const pcCard = pc.locator('.card.account');
  await expect(pcCard).toContainText('Toto zařízení je odhlášené z účtu');
  await expect(pcCard.getByRole('form', { name: 'Přihlásit se' })).toBeVisible();
  // nebo smazat data
  await open(pc);
  await mark(pc);
  await pc.locator('.account-notice').getByRole('button', { name: 'Smazat data' }).click();
  await reloaded(pc);
  expect(await state.identity(pc)).toBeNull();
  await expect(pc.locator('.account-notice')).toHaveCount(0);

  // hráč bez účtu (ani bez připojení) upozornění nikdy nevidí
  const anon = await newDevice({ 'sachmat.settings': { onboarded: true }, 'sachmat.online': { id: '00000000-0000-4000-8000-000000000000', name: 'X', token: 'ab'.repeat(32) }, 'sachmat.sync': { enabled: true } });
  await open(anon);
  await expect(anon.locator('.plan')).toBeVisible();
  await anon.waitForTimeout(1000);
  await expect(anon.locator('.account-notice')).toHaveCount(0);
});

test('smazání účtu: potvrzení jménem a heslem, data na serveru i v zařízení zmizí', async ({ page }) => {
  test.slow();
  const name = uniqueLogin('Smazat');
  await seed(page, { 'sachmat.settings': { onboarded: true, playerName: 'Petr' }, 'sachmat.stats': { games: 4, wins: 2 } });
  await createAccount(page, name);
  const me = (await state.identity(page))!;
  await expect.poll(async () => (await serverSql(page, 'SELECT key FROM player_data WHERE player_id = $1', [me.id])).length).toBeGreaterThan(0);

  const card = await accountCard(page);
  await card.getByRole('button', { name: 'Smazat účet…' }).click();
  const form = card.getByRole('form', { name: 'Smazat účet' });
  await expect(form).toContainText('Smaže účet i všechna data na serveru. Nejde to vrátit.');
  const go = form.getByRole('button', { name: 'Smazat účet natrvalo' });
  await expect(go).toBeDisabled();
  await form.getByLabel(/Pro potvrzení napiš jméno účtu/).fill('jine-jmeno');
  await form.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await expect(go).toBeDisabled();
  await form.getByLabel(/Pro potvrzení napiš jméno účtu/).fill(name.toUpperCase());
  await expect(go).toBeEnabled();
  await form.scrollIntoViewIfNeeded();
  await shot(page, 'smazat-ucet');
  // špatné heslo
  await form.getByLabel('Heslo', { exact: true }).fill('spatne-heslo');
  await go.click();
  await expect(form.getByRole('alert')).toHaveText('Heslo nesouhlasí.');
  await form.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await mark(page);
  await go.click();
  await page.waitForFunction(() => !(window as Marked).__e2eOld, null, { timeout: 30_000 });

  // zařízení je čisté (úvodní průvodce), na serveru nic
  await expect(page.getByRole('dialog', { name: 'Vítej v Šachmatu!' })).toBeVisible();
  expect(await state.identity(page)).toBeNull();
  expect(await serverSql(page, 'SELECT id FROM players WHERE id = $1', [me.id])).toHaveLength(0);
  expect(await serverSql(page, 'SELECT key FROM player_data WHERE player_id = $1', [me.id])).toHaveLength(0);
  expect(await serverSql(page, 'SELECT 1 FROM player_tokens WHERE player_id = $1', [me.id])).toHaveLength(0);
  const status = await page.evaluate(
    async ([l, p]) => (await fetch('/api/account/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: l, password: p }) })).status,
    [name, PASSWORD],
  );
  expect(status).toBe(401);
});

test('správa hráčů: klíč, přehled, obnova hesla → přihlášení dočasným heslem a vlastní heslo', async ({ page: phone, newDevice }) => {
  test.slow();
  const name = uniqueLogin('Zapomnel');
  await seed(phone, { 'sachmat.settings': { onboarded: true, playerName: 'Jana' }, 'sachmat.stats': { games: 1 } });
  await createAccount(phone, name);

  // správce: stránka bez odkazu z aplikace, nejdřív klíč (špatný → chyba)
  const adm = await newDevice();
  await open(adm, 'sprava');
  await expect(adm.locator('main h1')).toHaveText('Správa hráčů');
  const keyForm = adm.getByRole('form', { name: 'Klíč správce' });
  await keyForm.getByLabel('Klíč správce', { exact: true }).fill('spatny-klic-spravce-xx');
  await keyForm.getByRole('button', { name: 'Pokračovat' }).click();
  await expect(keyForm.getByRole('alert')).toHaveText('Špatný klíč správce.');
  await keyForm.getByLabel('Klíč správce', { exact: true }).fill(ADMIN_KEY);
  await keyForm.getByRole('button', { name: 'Pokračovat' }).click();
  await expect(adm.getByLabel('Přehled')).toContainText('s účtem');
  // nic nepřetéká do šířky telefonu
  expect(await adm.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(402);
  // klíč jen v sessionStorage, nikde jinde
  expect(await adm.evaluate(() => sessionStorage.getItem('sachmat.adminKey'))).toBe(ADMIN_KEY);
  expect(await adm.evaluate(() => JSON.stringify(localStorage))).not.toContain(ADMIN_KEY);

  await adm.getByLabel('Hledat jméno účtu nebo přezdívku').fill(name);
  await adm.getByRole('button', { name: 'Hledat' }).click();
  const row = adm.locator('.accounts li', { hasText: name.toLowerCase() });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('zařízení: 1');
  await expect(row).toContainText('přezdívka „Hráč“');
  await shot(adm, 'sprava-seznam');
  await row.getByRole('button', { name: 'Obnovit heslo' }).click();
  await row.getByRole('button', { name: 'Vytvořit dočasné heslo' }).click();
  const info = adm.getByRole('dialog', { name: 'Nové údaje k účtu' });
  await expect(info).toContainText('Ukazují se jen teď');
  const [temp, code] = (await info.locator('code.secret').allInnerTexts()).map((s) => s.trim());
  expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  expect(code).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
  await info.scrollIntoViewIfNeeded();
  await shot(adm, 'sprava-heslo');
  await info.getByRole('button', { name: /Hotovo/ }).click();
  await expect(info).toHaveCount(0);
  await expect(adm.locator('.accounts li', { hasText: name.toLowerCase() })).toContainText('čeká na vlastní heslo');
  await expect(adm.locator('.log')).toContainText('obnova hesla');

  // telefon byl odhlášen → při dalším spuštění upozornění
  await phone.reload();
  await open(phone);
  await expect(phone.locator('.account-notice')).toContainText('Toto zařízení bylo odhlášeno.');

  // hráč se na novém zařízení přihlásí dočasným heslem a musí si zvolit vlastní
  const pc = await newDevice();
  await login(pc, name, temp);
  await open(pc);
  const ask = pc.locator('.account-notice');
  await expect(ask).toContainText('Zvol si vlastní heslo');
  await shot(pc, 'docasne-heslo-uvod');
  await ask.click();
  const card = pc.locator('.card.account');
  await expect(card).toContainText('Přihlásil ses dočasným heslem od správce');
  const pwForm = card.getByRole('form', { name: 'Změnit heslo' });
  await expect(pwForm).toBeVisible();
  await pwForm.getByLabel('Dočasné heslo od správce').fill(temp);
  await pwForm.getByLabel('Nové heslo', { exact: true }).fill('uplne-nove-heslo-7');
  await pwForm.getByLabel('Nové heslo znovu').fill('uplne-nove-heslo-7');
  await pwForm.scrollIntoViewIfNeeded();
  await shot(pc, 'docasne-heslo-zmena');
  await pwForm.getByRole('button', { name: 'Uložit nové heslo' }).click();
  // záchranný kód od správce se vyměnil za nový – ukáže se jako při založení účtu
  const rc = pc.getByRole('dialog', { name: 'Tvůj záchranný kód' });
  await expect(rc).toBeVisible();
  const newCode = (await rc.getByLabel('Záchranný kód').textContent())?.trim() ?? '';
  expect(newCode).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
  await rc.getByRole('button', { name: 'Mám ho uložený' }).click();
  await expect(rc).toHaveCount(0);
  await expect(card.getByRole('status')).toContainText('Heslo je změněné');
  await expect(card.getByRole('status')).toContainText('Záchranný kód je nový');
  await expect(card).not.toContainText('Přihlásil ses dočasným heslem');
  expect((await state.identity(pc)) as Record<string, unknown>).not.toHaveProperty('mustChangePassword');
  await open(pc);
  await expect(pc.locator('.account-notice')).toHaveCount(0);

  // dočasné heslo už neplatí, nové ano
  const tryLogin = (password: string) =>
    pc.evaluate(
      async ([l, p]) => (await fetch('/api/account/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: l, password: p }) })).status,
      [name, password],
    );
  expect(await tryLogin(temp)).toBe(401);
  expect(await tryLogin('uplne-nove-heslo-7')).toBe(200);
  // telefon se přihlásí novým heslem (stejný účet → data zůstanou)
  await login(phone, name, 'uplne-nove-heslo-7');
  expect((await state.stats(phone)).games).toBe(1);
  await expect(phone.locator('.account-notice')).toHaveCount(0);
});
