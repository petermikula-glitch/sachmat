// AI trenér: přístupový kód v Nastavení a otázka k pozici. Testovací server AI nevolá – odpovídá pevným textem
// (tests/support/anthropic.ts), takže se zkouší cesta aplikace → API → průběžně vypisovaná odpověď.
import { test, expect, seed, open, state, boardReady, AI_CODE } from './helpers';

test.use({ api: true });

test('AI trenér: špatný kód neprojde, se správným trenér odpoví na otázku k pozici', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true, coachPopup: false, color: 'w' } });

  // bez kódu se AI trenér v partii vůbec neukazuje
  await open(page, 'hra');
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  await expect(page.locator('details.ai')).toHaveCount(0);

  // Nastavení: špatný kód server odmítne, správný uloží
  await open(page, 'nastaveni');
  await page.locator('details.more > summary', { hasText: 'Trenér v partii' }).click();
  const code = page.locator('#aicode');
  const save = page.getByRole('button', { name: 'Uložit a ověřit' });
  const msg = page.locator('.aicode [role=status]');
  await code.fill('spatny-kod-123');
  await save.click();
  await expect(msg).toHaveText('Přístupový kód k AI trenérovi neplatí.');
  expect((await state.settings(page)).aiCode ?? '').toBe('');
  await code.fill(AI_CODE);
  await save.click();
  await expect(msg).toContainText('Kód platí');
  expect((await state.settings(page)).aiCode).toBe(AI_CODE);

  // otázka k pozici v rozehrané partii
  await open(page, 'hra');
  await boardReady(page);
  const ai = page.locator('details.ai');
  await ai.locator('summary').click();
  await ai.getByRole('button', { name: 'Co hrozí?' }).click();
  await expect(ai.locator('.m.user')).toHaveText('Co hrozí?');
  await expect(ai.locator('.m.assistant')).toHaveText('Testovací trenér: zkontroluj šachy, braní a hrozby.');
  await expect(ai).toContainText('Dnes ještě 29 otázek.');

  // trenér dostal otázku i s pozicí z aplikace
  const { requests } = await (await page.request.get('/__e2e/ai')).json();
  const mine = requests.map((r: { messages: { content: string }[] }) => r.messages.at(-1)!.content).filter((c: string) => c.includes('Otázka hráče (Hráč): Co hrozí?'));
  expect(mine.length).toBeGreaterThan(0);
  expect(mine.at(-1)).toContain('Kontext z aplikace');
});
