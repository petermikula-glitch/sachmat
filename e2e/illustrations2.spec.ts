// Druhá sada ilustrací: obálky úrovní Kurzu a oddílů Knížky, prázdné stavy (Moje partie, přátelé a turnaje v Online),
// náhled pro sdílení a ikona. Snímky obrazovky (světlý i tmavý vzhled): SHOT_DIR=/cesta npx playwright test illustrations2
import { test, expect, seed, open, hash } from './helpers';
import type { Page } from '@playwright/test';

async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  // obrázky se načítají líně – na snímku celé stránky mají být všechny
  await page.evaluate(() => document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
}

for (const theme of ['light', 'dark'] as const) {
  test(`obálky Kurzu a Knížky, prázdné Moje partie (${theme === 'light' ? 'světlý' : 'tmavý'} vzhled)`, async ({ page }) => {
    if (theme === 'dark' && !process.env.SHOT_DIR) test.skip();
    await seed(page, { 'sachmat.settings': { onboarded: true, appTheme: theme } });

    await open(page, 'kurz');
    const levels = page.locator('details.level summary');
    // čtyři části; čtvrtá (pro pokročilé) zatím sdílí obálku se třetí
    await expect(levels).toHaveCount(4);
    for (const n of [1, 2, 3]) await expect(levels.nth(n - 1).locator('img')).toHaveAttribute('src', new RegExp(`kurz-${n}-320\\.webp$`));
    await expect(levels.first().locator('img')).toHaveAttribute('aria-hidden', 'true');
    await shot(page, `course-${theme}`);

    await open(page, 'knizka');
    const parts = page.locator('.part-head');
    await expect(parts).toHaveCount(5);
    await expect(parts.first()).toContainText('Základy tréninku');
    await expect(parts.first().locator('img')).toHaveAttribute('src', /kniha-zaklady-320\.webp$/);
    await expect(parts.last().locator('img')).toHaveAttribute('src', /kniha-koncovky-320\.webp$/);
    await shot(page, `book-${theme}`);

    await open(page, 'partie');
    const empty = page.locator('.card.empty');
    await expect(empty).toContainText('Zatím tu nic není');
    await expect(empty.locator('img')).toHaveAttribute('alt', /zápisník/);
    await shot(page, `archive-empty-${theme}`);
  });
}

test.describe('Online: prázdné stavy', () => {
  test.use({ api: true });

  test('nový hráč vidí prázdné přátele; s kamarádem prázdné zápasy a turnaje', async ({ page, newDevice }) => {
    await seed(page, { 'sachmat.settings': { onboarded: true } });
    await open(page, 'online');
    await page.getByPlaceholder('např. Petr').fill('Ilustrátor');
    await page.getByRole('button', { name: 'Pokračovat' }).click();
    const friends = page.locator('.friends-empty');
    await expect(friends).toContainText('Zatím tu nikoho nemáš');
    await expect(friends.locator('img')).toHaveAttribute('src', /prazdne-pratele-240\.webp$/);
    await expect(page.locator('.events-empty')).toHaveCount(0);
    await shot(page, 'online-empty-friends');

    // kamarád se připojí do partie → je mezi přáteli, prázdný je teď jen seznam zápasů a turnajů
    await page.getByRole('button', { name: 'Vytvořit partii a pozvat kamaráda' }).click();
    const code = page.getByLabel('Kód partie');
    await expect(code).toHaveText(/^[A-Z0-9]{6}$/);
    const id = await code.innerText();
    expect(await hash(page)).toBe(`/online/${id}`);
    const friend = await newDevice({ 'sachmat.settings': { onboarded: true } });
    await open(friend, 'online');
    await friend.getByPlaceholder('např. Petr').fill('Kamarád');
    await friend.getByRole('button', { name: 'Pokračovat' }).click();
    await friend.getByLabel('Kód partie').fill(id);
    await friend.getByRole('button', { name: 'Připojit se' }).click();
    await friend.getByRole('button', { name: 'Přijmout a hrát' }).click();
    await expect(friend.locator('.card.status')).toBeVisible();

    await open(page, 'online');
    await expect(page.locator('.friends')).toContainText('Kamarád');
    await expect(page.locator('.friends-empty')).toHaveCount(0);
    const events = page.locator('.events-empty');
    await expect(events).toContainText('Zatím žádný zápas ani turnaj');
    await expect(events.locator('img')).toHaveAttribute('src', /prazdne-turnaj-240\.webp$/);
    await shot(page, 'online-empty-events');
  });
});
