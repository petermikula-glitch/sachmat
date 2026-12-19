// Kurz: test lekce, vstupní test s návratem k rozdělané práci a cvičení „Co se změnilo?“.
import { test, expect, seed, open, ls, text, boardReady, revealAndWait } from './helpers';

test('test lekce dokončený přes „Ukaž řešení“ se vyhodnotí a ukáže v seznamu lekcí', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'kurz/myslenkovy-postup');
  await page.getByRole('button', { name: /^📝/ }).click();

  const next = page.locator('.side button.primary', { hasText: /Další|Vyhodnotit/ });
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.side')).toContainText(`Test · ${i + 1} / 6`);
    await boardReady(page);
    await revealAndWait(page, next);
    if (i === 2) {
      // rozdělaný test je uložený pro případ odchodu
      const resume = await ls(page, 'sachmat.resume');
      expect(resume?.['lesson:myslenkovy-postup']).toMatchObject({ phase: 'test', k: 3 });
    }
    await next.click();
  }

  // ukázané řešení se nepočítá jako správná odpověď
  await expect(page.locator('.result')).toContainText('Správně 0 z 6');
  await expect(page.locator('.result')).toContainText('Test zatím nesplněn');
  // rozdělaná práce je uzavřená (zůstává jen značka „hotovo“ kvůli synchronizaci)
  const resume = await ls(page, 'sachmat.resume');
  expect(resume?.['lesson:myslenkovy-postup']?.done).toBe(true);
  expect(resume?.['lesson:myslenkovy-postup']?.phase).toBeUndefined();

  await open(page, 'kurz');
  const item = page.locator('a.item[href="#/kurz/myslenkovy-postup"]');
  await expect(item).toContainText('test 0/6');
  await expect(item).not.toContainText('rozdělaný');
});

test('vstupní test: po odchodu nabídne pokračování od rozdělané otázky', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'kurz/test');
  await page.getByRole('button', { name: /Začít test/ }).click();

  const next = page.locator('.side button.primary', { hasText: 'Další' });
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('.side')).toContainText(new RegExp(`Vstupní test · ${i + 1} / \\d+`));
    await boardReady(page);
    await revealAndWait(page, next);
    await next.click();
  }
  await expect(page.locator('.side')).toContainText(/Vstupní test · 3 \/ \d+/);

  // odchod a návrat
  await open(page);
  await expect(page.locator('main h1').first()).toBeVisible();
  await open(page, 'kurz/test');
  await expect(page.locator('main')).toContainText('Máš rozdělaný test');
  await expect(page.locator('main')).toContainText(/Otázka 3 z \d+/);
  await page.getByRole('button', { name: 'Pokračovat v testu' }).click();
  await expect(page.locator('.side')).toContainText(/Vstupní test · 3 \/ \d+/);
  await boardReady(page);
});

test('„Co se změnilo?“: celé kolo skončí souhrnem a uloží výsledek', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'trenink/zmena');
  const card = page.locator('.side .card').first();
  const nextBtn = page.locator('button.primary.wide');
  for (let r = 0; r < 8; r++) {
    await expect(card).toContainText(`Kolo ${r + 1}/8`, { timeout: 20_000 });
    await page.getByRole('button', { name: 'Nic nového' }).click();
    await expect(card).toContainText(`Správně`);
    await expect(nextBtn).toHaveText('Další');
    await nextBtn.click();
    await page.getByRole('button', { name: 'Nic', exact: true }).click();
    await expect(nextBtn).toHaveText(r === 7 ? 'Výsledek' : 'Další');
    await nextBtn.click();
  }
  await expect(card.locator('h2')).toHaveText(/Správně \d+ z 16 otázek/);
  const saved = await ls(page, 'sachmat.changed');
  expect(saved).toMatchObject({ sessions: 1, total: 16 });
  expect(await text(page, '.side .card')).toContain('Dokončené série: 1');
});
