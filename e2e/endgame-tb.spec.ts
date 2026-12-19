// Trenažér koncovek: výsledek tahu posuzuje databáze koncovek (Lichess tablebase). V testu je napodobená.
import { test, expect, seed, open, boardReady, clickMove } from './helpers';

test('koncovky: databáze koncovek pozná, že výhra utekla, a bez ní rozhoduje motor', async ({ page }) => {
  test.slow();
  let verdict: 'draw' | 'loss' | null = 'draw';
  let asked = 0;
  await page.route('https://tablebase.lichess.ovh/**', async (route) => {
    asked++;
    if (verdict === null) return route.abort();
    // databáze odpovídá z pohledu strany na tahu (po mém tahu je to soupeř)
    await route.fulfill({ json: { category: verdict, dtz: 0, dtm: null, moves: [] }, headers: { 'access-control-allow-origin': '*' } });
  });
  await seed(page);
  await open(page, 'trenink/koncovky/mat-damou');
  await boardReady(page);

  // databáze tvrdí „remíza“ → přesné varování
  await clickMove(page, 'h1', 'h4');
  await expect(page.locator('.warn')).toContainText('podle databáze koncovek', { timeout: 30_000 });
  await expect(page.locator('.side')).toContainText('ověřeno databází koncovek');
  expect(asked).toBeGreaterThan(0);

  // soupeř na tahu prohrává = výhra trvá → žádné varování
  verdict = 'loss';
  await page.getByRole('button', { name: /Zpět/ }).click();
  await clickMove(page, 'h1', 'h5');
  await expect(page.locator('.side')).toContainText('tvoje tahy: 1', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Nápověda/ })).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('.warn')).toHaveCount(0);

  // bez databáze (bez připojení k ní) cvičení běží dál s motorem
  verdict = null;
  await page.getByRole('button', { name: /Začít znovu/ }).click();
  // jiný tah než výše – výsledek pro už ověřenou pozici si aplikace pamatuje
  await clickMove(page, 'h1', 'h3');
  await expect(page.getByRole('button', { name: /Nápověda/ })).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('.side')).not.toContainText('ověřeno databází koncovek');
});
