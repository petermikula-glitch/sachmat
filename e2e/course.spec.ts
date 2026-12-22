// Kurz: test lekce, vstupní test s návratem k rozdělané práci a cvičení „Co se změnilo?“.
import { Chess } from 'chess.js';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, ls, text, boardReady, revealAndWait, clickMove } from './helpers';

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

/** id položek rozdělaného testu (úlohy podle id, pozice podle indexu) – tak, jak jdou za sebou */
async function testItems(page: Page): Promise<string[]> {
  const r = await ls(page, 'sachmat.resume');
  return (r?.diagnostic?.items ?? []).map((it: any) => (it.kind === 'puzzle' ? it.puzzle.id : `e${it.index}`));
}

test('vstupní test: po chybě jde hráč rovnou dál; po odchodu nabídne pokračování se stejnou sadou', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page, 'kurz/test');
  // délka testu je všude stejná (plán na Domů počítá se stejným číslem)
  await expect(page.locator('main')).toContainText('Test na asi 15 minut');
  await page.getByRole('button', { name: /Začít test/ }).click();

  const side = page.locator('.side');
  const skip = side.locator('button.link', { hasText: 'Nevím – přeskočit' });
  const go = side.locator('button.primary', { hasText: 'Pokračovat' });

  // 1. úloha: „Nevím“ – počítá se jako nevyřešená a jde se hned dál, bez přehrávání řešení
  await expect(side).toContainText(/Vstupní test · 1 \/ \d+/);
  await boardReady(page);
  await expect(skip).toBeEnabled({ timeout: 10_000 });
  await skip.click();
  await expect(side).toContainText('Přeskočeno');
  await expect(side).toContainText('Úloha se počítá jako nevyřešená');
  await expect(side.locator('button.link', { hasText: 'Ukázat řešení' })).toBeVisible();
  await go.click();

  // 2. úloha: špatný tah – jeden pokus je pryč, šachovnice se zamkne a nabídne se pokračování
  await expect(side).toContainText(/Vstupní test · 2 \/ \d+/);
  await boardReady(page);
  await expect(skip).toBeEnabled({ timeout: 10_000 });
  const second = (await ls(page, 'sachmat.resume')).diagnostic.items[1].puzzle as { fen: string; pre: string; moves: string[] };
  const c = new Chess(second.fen);
  c.move({ from: second.pre.slice(0, 2), to: second.pre.slice(2, 4), promotion: second.pre[4] });
  const wrong = c.moves({ verbose: true }).find((m) => m.lan !== second.moves[0] && !m.san.includes('#') && !m.promotion)!;
  await clickMove(page, wrong.from, wrong.to);
  await expect(side).toContainText('To není ono');
  await expect(side).toContainText('Můžeš jít rovnou dál');
  await expect(skip).toHaveCount(0);
  // volitelně si řešení nechá ukázat – a pak pokračuje
  await side.locator('button.link', { hasText: 'Ukázat řešení' }).click();
  const next = side.locator('button.primary', { hasText: 'Další' });
  await expect(next).toBeVisible({ timeout: 30_000 });
  await next.click();
  await expect(side).toContainText(/Vstupní test · 3 \/ \d+/);

  const items = await testItems(page);
  expect(items.length).toBeGreaterThanOrEqual(18);
  // co hráč viděl (dvě zodpovězené a třetí zobrazená), je zapsané v kurzu – další test to nepoužije
  const used = (await ls(page, 'sachmat.course')).diagUsed;
  expect(used.puzzles).toEqual(items.slice(0, 3));

  // odchod a návrat
  await open(page);
  await expect(page.locator('main h1').first()).toBeVisible();
  await open(page, 'kurz/test');
  await expect(page.locator('main')).toContainText('Máš rozdělaný test');
  await expect(page.locator('main')).toContainText(/Otázka 3 z \d+/);
  await page.getByRole('button', { name: 'Pokračovat v testu' }).click();
  await expect(side).toContainText(/Vstupní test · 3 \/ \d+/);
  await boardReady(page);
  // stejná sada jako před odchodem
  expect(await testItems(page)).toEqual(items);

  // „Začít znovu“: nová sada nepoužije nic z toho, co už hráč viděl
  await open(page);
  await open(page, 'kurz/test');
  await page.getByRole('button', { name: 'Začít znovu' }).click();
  await expect(side).toContainText(/Vstupní test · 1 \/ \d+/);
  const again = await testItems(page);
  expect(again.filter((id) => items.slice(0, 3).includes(id))).toEqual([]);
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
