// Moje chyby: odstraněná pozice se nevrací (ani když ji synchronizace znovu zapíše do úložiště);
// staré anglické názvy zahájení v paměti chyb se převedou na české.
import { test, expect, seed, open, ls, boardReady } from './helpers';

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const mistake = (id: string, fen: string, added: string) => ({
  id, fen, played: 'g8e7', playedSan: 'Je7', best: 'g8f6', bestSan: 'Jf6', bestLine: ['Jf6'], cls: 'mistake', title: 'Chyba', lines: ['x'],
  source: 'hra', from: 'partie', added, box: 0, due: day(0), ok: 0, fail: 0,
});
const F1 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
const F2 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const MISTAKES = [mistake('a1', F1, day(3)), mistake('a2', F2, day(2))];

test('odstraněná chyba se po návratu do úložiště znovu neobjeví', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.mistakes': MISTAKES });
  await open(page, 'trenink/chyby');
  await expect(page.locator('main')).toContainText('Na řadě je 2');
  await page.getByRole('button', { name: 'Začít opakování' }).click();
  await boardReady(page);
  await page.getByRole('button', { name: /Nevím/ }).click();
  await page.locator('button.link', { hasText: 'Odstranit' }).click(); // potvrzovací dialog se přijme sám

  await expect.poll(async () => ((await ls(page, 'sachmat.mistakes')) ?? []).length).toBe(1);
  const left = (await ls(page, 'sachmat.mistakes'))[0].id;
  const gone = MISTAKES.find((m) => m.id !== left)!;
  const removed = await ls(page, 'sachmat.mistakesRemoved');
  expect(Object.keys(removed ?? {})).toHaveLength(1);

  // „synchronizace“ vrátí smazanou pozici z druhého zařízení
  await page.evaluate((m) => localStorage.setItem('sachmat.mistakes', JSON.stringify(m)), MISTAKES);
  await page.reload();
  await expect(page.locator('main')).toContainText(/Na řadě je 1|Uložena 1 pozice/);
  const after = await ls(page, 'sachmat.mistakes');
  expect(after.map((m: { id: string }) => m.id)).toEqual([left]);
  expect(after.map((m: { id: string }) => m.id)).not.toContain(gone.id);
});

test('staré anglické názvy zahájení v paměti chyb se převedou na české', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.openingMemory': {
      "King's Knight Opening: Normal Variation": [{ moveNo: 3, san: 'Sa6', kind: 'visici', date: day(4) }],
      'Italská hra': [{ moveNo: 5, san: 'Jg5', kind: 'vidlicka', date: day(1) }],
    },
  });
  await open(page, 'hra');
  await expect(page.getByRole('button', { name: 'Začít' })).toBeVisible();
  await expect.poll(async () => Object.keys((await ls(page, 'sachmat.openingMemory')) ?? {}).some((k) => /King's Knight/.test(k)), { message: 'anglický název má zmizet' }).toBe(false);
  const memory = await ls(page, 'sachmat.openingMemory');
  const keys = Object.keys(memory);
  expect(keys).toHaveLength(2);
  expect(keys).toContain('Italská hra');
  const migrated = keys.find((k) => k !== 'Italská hra')!;
  expect(migrated).toMatch(/Hra královského jezdce/);
  // záznamy se při převodu neztratí
  expect(memory[migrated]).toHaveLength(1);
  expect(memory[migrated][0]).toMatchObject({ moveNo: 3, san: 'Sa6' });
  expect(memory['Italská hra'][0]).toMatchObject({ moveNo: 5, san: 'Jg5' });
});
