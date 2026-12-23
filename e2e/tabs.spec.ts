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

test('přepínač částí se nezalomí ani při zvětšeném písmu telefonu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await seed(page, { 'sachmat.settings': { onboarded: true } });
  for (const scale of [100, 135, 170]) {
    for (const route of ['partie', 'pokrok']) {
      await open(page, route);
      await page.addStyleTag({ content: `html{font-size:${scale}% !important}` });
      const nav = page.locator('.segnav');
      await expect(nav.locator('a')).toHaveCount(3);
      // jednou s písmem aplikace, jednou s širším náhradním (než se písmo načte, nebo když se nenačte vůbec)
      await page.evaluate(() => document.fonts.ready);
      const m = await nav.evaluate((n) => {
        const as = [...n.querySelectorAll('a')];
        return { height: n.getBoundingClientRect().height, fits: n.scrollWidth <= n.clientWidth + 1, clipped: as.some((a) => a.scrollWidth > a.clientWidth + 1), font: parseFloat(getComputedStyle(as[0]).fontSize) };
      });
      // jeden řádek: lišta není vyšší než 60 bodů, nic nepřetéká a písmo zůstává čitelné
      expect(m.height, `${route} ${scale} %`).toBeLessThan(60);
      expect(m.fits && !m.clipped, `${route} ${scale} %`).toBe(true);
      expect(m.font).toBeGreaterThanOrEqual(12);
      const wideFont = await page.addStyleTag({ content: '.segnav a{font-family:Verdana,"DejaVu Sans",sans-serif !important}' });
      const wide = await nav.evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().height < 60 && ![...n.querySelectorAll('a')].some((a) => a.scrollWidth > a.clientWidth + 1));
      expect(wide, `${route} ${scale} % s širším písmem`).toBe(true);
      await wideFont.evaluate((el) => el.remove());
    }
  }
});

test('dovednosti v Tréninku: štítek „slabší místo“ se nezalomí a nic nepřetéká ani při zvětšeném písmu', async ({ page }) => {
  const iso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const history = Array.from({ length: 12 }, (_, i) => ({ date: iso(14 - i), accuracy: 65, blunders: 2, mistakes: 1, inaccuracies: 1, moves: 30, source: 'hra', mode: 'real', outcome: 'loss' }));
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': history, 'sachmat.stats': { puzzleRating: 1020, puzzlesSolved: 30 } });
  for (const [width, scale] of [[390, 100], [390, 135], [320, 135]]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, 'trenink');
    const zoom = await page.addStyleTag({ content: `html{font-size:${scale}% !important}` });
    const card = page.getByTestId('skill-rows');
    // na telefonu je karta sbalená na jeden řádek se shrnutím; rozbalí se ťuknutím
    await expect(page.getByTestId('skill-brief')).toContainText('slabší místo: Pozornost');
    if (!(await card.evaluate((el: HTMLDetailsElement) => el.open))) await card.locator('summary').click();
    await expect(card.locator('.tag')).toHaveText('slabší místo');
    const m = await card.evaluate((n) => ({
      fits: n.scrollWidth <= n.clientWidth + 1,
      tagLines: n.querySelector('.tag')!.getClientRects().length,
      // název a hodnota se v žádném řádku nepřekrývají
      overlap: [...n.querySelectorAll('a[data-skill]')].some((a) => a.querySelector('.name')!.getBoundingClientRect().right > a.querySelector('.val')!.getBoundingClientRect().left + 1),
    }));
    expect(m, `${width} px, ${scale} %`).toEqual({ fits: true, tagLines: 1, overlap: false });
    await zoom.evaluate((el) => el.remove());
  }
});

test('telefon (402 × 874): žádná obrazovka se neroztáhne do strany, ani se zvětšeným písmem', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 402, height: 874 });
  await seed(page, { 'sachmat.settings': { onboarded: true } });
  // obrazovky, které dřív přetékaly (dlouhý výběr, pole v mřížce), a hlavní záložky
  const routes = ['', 'hra', 'trenink', 'trenink/import', 'trenink/najdi-plan', 'cesta', 'online', 'nastaveni', 'profil', 'pokrok', 'knizka', 'prvni-kroky'];
  for (const scale of [100, 135]) {
    for (const route of routes) {
      await open(page, route);
      await page.keyboard.press('Escape');
      const zoom = await page.addStyleTag({ content: `html{font-size:${scale}% !important}` });
      const wide = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const off = [...document.querySelectorAll('main select, main input, main button, main fieldset, nav.bottom a')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.right > vw + 1;
        });
        return { page: document.documentElement.scrollWidth - vw, off: off.map((el) => (el.textContent ?? '').trim().slice(0, 30)) };
      });
      expect(wide.page, `/${route} při ${scale} %`).toBeLessThanOrEqual(1);
      expect(wide.off, `/${route} při ${scale} %`).toEqual([]);
      await zoom.evaluate((el) => el.remove());
    }
  }
});

