// Souboj v úlohách: dva hráči, stejných deset úloh, výsledek proti skutečnému API – viz e2e/README.md.
import { test, expect, seed, open, hash, boardReady, revealAndWait, apiCall, ls } from './helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

async function enter(page: Page, name: string) {
  await open(page, 'online');
  await page.getByPlaceholder('např. Petr').fill(name);
  await page.getByRole('button', { name: 'Pokračovat' }).click();
  await expect(page.locator('main')).toContainText('Hraješ jako');
}

test('souboj: pozvání odkazem, řešení s přerušením, výsledek soupeře až po odevzdání, vítěz u obou', async ({ page: anna, newDevice }) => {
  test.slow();
  await seed(anna);
  const bara = await newDevice();
  await enter(anna, 'Anna');
  await enter(bara, 'Bára');

  // Anna založí souboj
  await anna.locator('a.duel-link').click();
  await anna.getByRole('button', { name: 'Nový souboj' }).click();
  await expect.poll(() => hash(anna)).toMatch(/^\/online\/s\/[A-Z0-9]{6}$/);
  const id = (await hash(anna)).split('/').pop()!;
  await expect(anna.locator('main')).toContainText('zatím nikdo');

  // Bára přijde odkazem, přijme a odevzdá 6 z 10 (výsledek pošleme přímo, řešení v rozhraní zkouší Anna)
  await open(bara, `online/s/${id.toLowerCase()}`);
  await bara.getByRole('button', { name: 'Přijmout souboj' }).click();
  await expect(bara.getByRole('button', { name: 'Začít řešit' })).toBeVisible();
  const sent = await apiCall(bara, `duels/${id}/result`, { answers: [true, true, true, true, true, true, false, false, false, false], ms: 95_000 });
  expect(sent.status).toBe(200);
  // Annin výsledek ještě není; Bára svůj vidí a čeká
  await bara.reload();
  await expect(bara.locator('.res')).toContainText('6 / 10');
  await expect(bara.locator('main')).toContainText('Čeká se na hráče Anna');

  // Anna: soupeř už má hotovo, ale kolik, to se nedozví
  await anna.reload();
  await expect(anna.locator('main')).toContainText('Bára už má hotovo');
  await expect(anna.locator('main')).not.toContainText('6 / 10');
  await anna.getByRole('button', { name: 'Začít řešit' }).click();
  const next = anna.locator('.side button.primary', { hasText: /Další úloha|Odevzdat výsledek/ });
  for (let i = 0; i < 10; i++) {
    await expect(anna.locator('.duel-head')).toContainText(`úloha ${i + 1} z 10`);
    await boardReady(anna);
    await revealAndWait(anna, next);
    if (i === 2) {
      // odchod uprostřed: rozdělaný souboj se uloží a jde dokončit
      expect((await ls(anna, 'sachmat.duelRun'))?.answers).toHaveLength(3);
      await open(anna, 'online');
      await open(anna, `online/s/${id}`);
      await anna.getByRole('button', { name: 'Pokračovat (úloha 4)' }).click();
      continue;
    }
    await next.click();
  }

  // po odevzdání vidí oba výsledky a verdikt
  await expect(anna.locator('.res')).toContainText('0 / 10', { timeout: 20_000 });
  await expect(anna.locator('.res')).toContainText('6 / 10');
  await expect(anna.locator('main')).toContainText('Bára vyhrává 6 : 0.');
  expect(await ls(anna, 'sachmat.duelRun')).toBeNull();
  await bara.getByRole('button', { name: 'Obnovit' }).click();
  await expect(bara.locator('main')).toContainText('Vyhrál jsi 6 : 0!');

  // seznam soubojů a druhé odevzdání
  await open(anna, 'online/s');
  await expect(anna.locator('.list')).toContainText('Bára');
  await expect(anna.locator('.list')).toContainText('prohra 0:6');
  expect((await apiCall(anna, `duels/${id}/result`, { answers: Array(10).fill(true), ms: 1 })).status).toBe(409);
});

test('hlášení problému dorazí na server a přečte ho jen správce s klíčem', async ({ page }) => {
  await seed(page);
  await open(page, 'problem');
  await page.locator('#report-text').fill('Zkouška hlášení z prohlížeče.');
  await page.getByRole('button', { name: 'Odeslat hlášení' }).click();
  await expect(page.locator('main')).toContainText('hlášení dorazilo');
  const denied = await page.request.get('/api/reports', { headers: { 'x-admin-key': 'spatny-klic-0123456789' } });
  expect(denied.status()).toBe(404);
});
