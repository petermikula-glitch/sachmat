// Pět záložek: Domů, Hrát, Trénink, Knížka, Já. Online je část Hrát; profil, pokrok a nastavení část Já.
import { test, expect, seed, open, hash } from './helpers';

test('dolní lišta má pět záložek; Hrát a Já mají přepínač částí', async ({ page }) => {
  await seed(page);
  await open(page);
  const tabs = page.getByRole('navigation', { name: 'Navigace' }).getByRole('link');
  await expect(tabs).toHaveText(['Domů', 'Hrát', 'Trénink', 'Knížka', 'Já']);

  // Já: přehled (profil) → podrobnosti (pokrok) → nastavení; záložka zůstává zvýrazněná
  await tabs.filter({ hasText: 'Já' }).click();
  await expect.poll(() => hash(page)).toBe('/profil');
  const me = page.getByRole('navigation', { name: 'Já' });
  await expect(me.getByRole('link')).toHaveText(['Přehled', 'Podrobnosti', 'Nastavení']);
  await expect(me.locator('a[aria-current="page"]')).toHaveText('Přehled');
  await me.getByRole('link', { name: 'Podrobnosti' }).click();
  await expect(page.locator('main h1')).toHaveText('Můj pokrok');
  await me.getByRole('link', { name: 'Nastavení' }).click();
  await expect(page.locator('main h1')).toHaveText('Nastavení');
  await expect(tabs.filter({ hasText: 'Já' })).toHaveAttribute('aria-current', 'page');

  // Hrát: s počítačem / s kamarádem
  await open(page, 'online');
  const play = page.getByRole('navigation', { name: 'Hrát' });
  await expect(play.locator('a[aria-current="page"]')).toHaveText('S kamarádem');
  await expect(tabs.filter({ hasText: 'Hrát' })).toHaveAttribute('aria-current', 'page');
  // Moje partie patří pod Hrát
  await expect(play.getByRole('link')).toHaveText(['S počítačem', 'S kamarádem', 'Moje partie']);
  await play.getByRole('link', { name: 'Moje partie' }).click();
  await expect.poll(() => hash(page)).toBe('/partie');
  await expect(tabs.filter({ hasText: 'Hrát' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('navigation', { name: 'Hrát' }).getByRole('link', { name: 'S počítačem' }).click();
  await expect.poll(() => hash(page)).toBe('/hra');

  // na vnořených obrazovkách přepínač není (měsíční zpráva, výpočet úrovně)
  await open(page, 'profil/vypocet');
  await expect(page.locator('main h1')).toHaveText('Jak se počítá odhad síly');
  await expect(page.getByRole('navigation', { name: 'Já' })).toHaveCount(0);
  await expect(tabs.filter({ hasText: 'Já' })).toHaveAttribute('aria-current', 'page');
});
