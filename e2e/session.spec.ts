// První spuštění (úvodní průvodce) a řízený „dnešní trénink“: lišta musí vést krok za krokem.
import { test, expect, seed, open, hash, ls, text, boardReady, solveByReveal } from './helpers';

test('úvodní průvodce nastaví úroveň a zmizí', async ({ page }) => {
  await seed(page, {});
  await open(page);
  const overlay = page.locator('.overlay.ob');
  await expect(overlay).toBeVisible();
  await page.locator('.levels button', { hasText: 'Hraju občas' }).click();
  await page.getByRole('button', { name: 'Pokračovat' }).click();
  const dal = page.getByRole('button', { name: 'Dál', exact: true });
  const explore = page.getByRole('button', { name: 'Rozhlédnu se sám' });
  for (let i = 0; i < 8 && !(await explore.isVisible()); i++) await dal.click();
  await explore.click();
  await expect(overlay).toHaveCount(0);
  const settings = await ls(page, 'sachmat.settings');
  expect(settings.onboarded).toBe(true);
  expect(settings.level).toBe(2);
  // úroveň nastaví i obtížnost úloh (nový hráč nemá žádnou vyřešenou)
  expect((await ls(page, 'sachmat.stats')).puzzleRating).toBe(1000);
  // po obnovení stránky se průvodce znovu neukáže
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(overlay).toHaveCount(0);
});

test('dnešní trénink: přeskočení vede na následující krok, splněný krok nabídne „Další krok“', async ({ page }) => {
  test.slow();
  await seed(page);
  await open(page);
  const bar = page.locator('.sbar');
  await page.getByRole('button', { name: /Spustit dnešní trénink/ }).click();

  // 1. krok: vstupní test kurzu
  await expect.poll(() => hash(page)).toMatch(/^\/kurz\/test/);
  await expect(bar).toContainText('1/');
  await expect(bar).toContainText('Vstupní test kurzu');
  // test zabere čtvrt hodiny, takže se k němu do dvacetiminutového plánu vejde jen pět úloh a jedno krátké cvičení
  await expect(bar).toContainText('1/3');

  // přeskočit → hned následující krok (úlohy), ne o krok dál
  await bar.getByRole('button', { name: 'Přeskočit' }).click();
  await expect.poll(() => hash(page)).toMatch(/^\/ulohy\?filtr=/);
  await expect(bar).toContainText('2/');
  // nový hráč ještě nemá žádnou hodnocenou úlohu → plán začíná mixem naslepo, ze kterého se počítá úroveň
  await expect(bar).toContainText('5 hodnocených úloh');
  await expect(bar).toContainText('0/5');

  // samotné „Ukaž řešení“ se do kroku plánu nepočítá – úloha se počítá, až v ní hráč zahraje tah
  const reveal = page.locator('.side button', { hasText: /Ukaž řešení|Opravdu/ });
  const solved = async () => {
    const s = await ls(page, 'sachmat.stats');
    return (s?.puzzlesSolved ?? 0) + (s?.puzzlesFailed ?? 0);
  };
  for (let i = 0; i < 5; i++) {
    await boardReady(page);
    await expect(reveal).toBeEnabled();
    // první ťuknutí se jen zeptá „Opravdu?“, další řešení ukáže (dotaz po 5 s sám zmizí – proto opakovaně)
    await expect(async () => {
      await reveal.click();
      expect(await solved(), `úloha ${i + 1} se má zapsat jako nevyřešená`).toBe(i + 1);
    }).toPass({ timeout: 15_000, intervals: [100, 200, 400] });
    await expect(bar).toContainText(`${i}/5`);
    // dohrát podle ukázaného řešení
    expect(await solveByReveal(page, { reveal, done: page.locator('.side h2', { hasText: /Hotovo|Vyřešeno/ }) })).toBe(true);
    if (i < 4) {
      await expect(bar).toContainText(`${i + 1}/5`);
      await page.locator('.side button', { hasText: 'Další úloha' }).click();
    }
  }

  // krok splněn → „Další krok“ v liště (plnohodnotný cíl pro prst)…
  await expect(bar).toContainText('✓');
  const nextStep = bar.getByRole('button', { name: /Další krok/ });
  await expect(nextStep).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Přeskočit' })).toHaveCount(0);
  expect((await nextStep.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await bar.locator('.x').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // …a hlavní tlačítko pod úlohou vede taky na další krok (krátké cvičení propočtu); další úloha je vedlejší volba
  const bottomNext = page.locator('.side .row button', { hasText: 'Další krok' });
  await expect(bottomNext).toHaveClass(/primary/);
  await expect(page.locator('.side .row button', { hasText: 'Další úloha' })).not.toHaveClass(/primary/);
  await bottomNext.click();
  // třetí krok je krátké cvičení; které, záleží i na tom, kolik času úlohy zabraly (rozpočet plánu)
  await expect.poll(() => hash(page)).toMatch(/^\/trenink\//);
  await expect(bar).toContainText('3/3');
  const step3 = await hash(page);

  // mimo krok lišta nabízí návrat
  await page.evaluate(() => (location.hash = '#/knizka'));
  await expect(bar.getByRole('link', { name: 'Zpět ke kroku' })).toHaveAttribute('href', `#${step3}`);

  // křížek trénink ukončí
  await bar.locator('.x').click();
  await expect(bar).toHaveCount(0);
  expect(await text(page)).not.toBe('');
});

test('plán dne: krok s úlohami nevyplní Bouřka ani úlohy odjinud a plán se přes den nepřepíše', async ({ page }) => {
  const day = new Date();
  const t = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  // hráč dnes odehrál Bouřku úloh (15 vyřešených) a devět úloh Woodpeckeru – nic z kroku „hodnocené úlohy“
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 24, puzzlesFailed: 0, days: { [t]: { puzzles: 24, games: 0, drills: 1 } } },
    'sachmat.usage': { [t]: { bourka: 1, datel: 9 } },
  });
  await open(page);
  const step = page.locator('.steps li', { hasText: 'hodnocených úloh' });
  await expect(step).toBeVisible();
  // dřív by byl krok rovnou splněný (počítal každou úlohu dne)
  await expect(step).toContainText('0/5');
  await expect(step).not.toHaveClass(/done/);
  // plán je uložený na celý den: po novém načtení jsou kroky stejné, i když se mezitím změnil stav
  const labels = await page.locator('.steps li strong').allTextContents();
  const stored = await ls(page, 'sachmat.planDay');
  expect(stored.day).toBe(t);
  expect(stored.plan.steps.map((s: { label: string }) => s.label)).toEqual(labels);
  // jmenovitý počet z výběru „mix“ krok plní
  await page.evaluate(
    ([k, d]) => {
      const pd = JSON.parse(localStorage.getItem(k)!);
      pd.counts = { 'ulohy:vse': 2, 'ulohy:vidlicka': 9 };
      localStorage.setItem(k, JSON.stringify(pd));
      // stav, který by dřív plán přepsal: hodnocená úloha vyřešená dnes
      localStorage.setItem('sachmat.ratedLog', JSON.stringify({ v: 1, gb: { r: 1000, n: 0, at: -1 }, pb: { r: 1200, n: 0, at: 0 }, games: [], puzzles: [{ at: Date.now(), id: 'x', r: 1200, w: 1, t: [] }] }));
      void d;
    },
    ['sachmat.planDay', t],
  );
  await page.reload();
  await expect(page.locator('.steps li strong')).toHaveText(labels);
  await expect(step).toContainText('2/5');
});
