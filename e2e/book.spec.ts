// Knížka: kvíz kapitoly (obnovení odpovědí, uložení výsledku) a „Hádej tah“ (pokračování v rozehraném).
import { test, expect, seed, open, ls, boardReady, clickMove } from './helpers';
import type { Page } from '@playwright/test';

const QUIZ = '.quiz-h ~ .quiz';

/** Odpoví na všechny zbývající otázky kvízu (první možnost, u úloh na šachovnici „Ukázat řešení“). */
async function answerRest(page: Page) {
  const quizzes = page.locator(QUIZ);
  const n = await quizzes.count();
  for (let i = 0; i < n; i++) {
    const q = quizzes.nth(i);
    const opt = q.locator('.opt:not([disabled])').first();
    const show = q.locator('button.link', { hasText: 'Ukázat řešení' });
    if (await opt.count()) await opt.click();
    else if (await show.count()) await show.click();
  }
}

test('kvíz kapitoly: odpovědi zůstanou po návratu, hotový kvíz se uloží a jde zopakovat', async ({ page }) => {
  await seed(page);
  await open(page, 'knizka/jak-trenovat');
  const quizzes = page.locator(QUIZ);
  await expect(quizzes.first()).toBeAttached();
  const total = await quizzes.count();
  expect(total).toBeGreaterThanOrEqual(3);

  // dvě odpovědi, odchod na obsah a návrat
  await quizzes.nth(0).locator('.opt:not([disabled])').first().click();
  await quizzes.nth(1).locator('.opt:not([disabled])').first().click();
  await expect(page.locator('.quiz-h + p')).toContainText(/Zatím správně \d z 2/);
  const header = await page.locator('.quiz-h + p').innerText();
  await open(page, 'knizka');
  await expect(page.locator('a[href="#/knizka/jak-trenovat"]')).toContainText('kvíz rozdělaný');
  await open(page, 'knizka/jak-trenovat');
  await expect(quizzes.first()).toBeAttached();
  for (const i of [0, 1]) {
    await expect(quizzes.nth(i).locator('.opt:not([disabled])')).toHaveCount(0);
    await expect(quizzes.nth(i).locator('.good, .bad').first()).toBeVisible();
  }
  await expect(quizzes.nth(2).locator('.opt[disabled]')).toHaveCount(0);
  await expect(page.locator('.quiz-h + p')).toHaveText(header);

  // dokončení → výsledek ve statistikách i v obsahu knížky
  await answerRest(page);
  await expect(page.locator('main')).toContainText(new RegExp(`Kvíz hotový: \\d+ / ${total} správně`));
  const stats = await ls(page, 'sachmat.stats');
  expect(stats.quizzesDone).toContain('jak-trenovat');
  expect(stats.quizBest['jak-trenovat']).toBeGreaterThanOrEqual(0);
  expect(stats.quizBest['jak-trenovat']).toBeLessThanOrEqual(total);

  // „Zkusit kvíz znovu“ odpovědi vymaže – i po návratu
  await page.getByRole('button', { name: 'Zkusit kvíz znovu' }).click();
  await expect(page.locator(`${QUIZ} .opt[disabled]`)).toHaveCount(0);
  await open(page, 'knizka');
  await expect(page.locator('a[href="#/knizka/jak-trenovat"]')).toContainText(`✓ kvíz ${stats.quizBest['jak-trenovat']}/${total}`);
  await open(page, 'knizka/jak-trenovat');
  await expect(quizzes.first()).toBeAttached();
  await expect(page.locator(`${QUIZ} .opt[disabled]`)).toHaveCount(0);
  expect((await ls(page, 'sachmat.stats')).quizBest['jak-trenovat']).toBe(stats.quizBest['jak-trenovat']);
});

test('kvíz s úlohami na šachovnici (kapitola Taktika) se dá dokončit a uloží se', async ({ page }) => {
  await seed(page);
  await open(page, 'knizka/taktika');
  await expect(page.locator(QUIZ).first()).toBeAttached();
  const total = await page.locator(QUIZ).count();
  await answerRest(page);
  await expect(page.locator('main')).toContainText(new RegExp(`Kvíz hotový: \\d+ / ${total} správně`));
  const stats = await ls(page, 'sachmat.stats');
  expect(stats.quizzesDone).toEqual(['taktika']);
  expect(stats.quizBest).toHaveProperty('taktika');
});

test('Hádej tah: rozehrané hádání se po návratu nabídne k pokračování', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink/hadej/morphy-opera');
  await page.getByRole('button', { name: /doporučeno/ }).click();
  await boardReady(page);
  const card = page.locator('.side .card').first();
  // prvních 5 tahů zahájení se přeskakuje; Morphy zahrál 6. Sc4
  await expect(card).toContainText('6. Co zahraješ?');
  await clickMove(page, 'f1', 'c4');
  await expect(card).toContainText('Přesně! Mistr zahrál Sc4');
  await page.getByRole('button', { name: /Pokračovat/ }).click();
  await expect(card).toContainText('7. Co zahraješ?');
  const saved = (await ls(page, 'sachmat.resume'))?.['guess:morphy-opera'];
  expect(saved).toMatchObject({ side: 'w', ply: 12, points: 3, exact: 1, counted: 1 });

  await open(page, 'trenink');
  await expect(page.locator('main h1').first()).toBeVisible();
  await open(page, 'trenink/hadej/morphy-opera');
  const offer = page.locator('.card', { hasText: 'Máš rozehrané hádání' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Pokračovat' }).click();
  await boardReady(page);
  await expect(page.locator('.side .card').first()).toContainText('7. Co zahraješ?');
});
