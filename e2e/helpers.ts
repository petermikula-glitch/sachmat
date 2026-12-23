// Společné pomůcky prohlížečových testů.
import { test as base, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

export { expect };
export { AI_CODE, ADMIN_KEY } from './api/constants';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Nastavení, se kterým se nezobrazí úvodní průvodce. */
export const ONBOARDED = { 'sachmat.settings': { onboarded: true } };

/** Chyby v konzoli, které s aplikací nesouvisí (vibrace bez gesta, ikona, odmítnutý požadavek na /api/*). */
const IGNORED_CONSOLE = /vibrate|favicon|\/api\/|Failed to load resource|net::ERR_/i;

export interface Problems {
  /** neodchycené výjimky na stránce */
  page: string[];
  /** chyby vypsané do konzole + varování Svelte */
  console: string[];
}

/** Sbírá chyby stránky a potvrzuje její dialogy (confirm/alert). */
function watch(page: Page, problems: Problems) {
  page.on('pageerror', (e) => problems.page.push(e.message));
  page.on('console', (m) => {
    const t = m.text();
    if ((m.type() === 'error' || /\[svelte\]/.test(t)) && !IGNORED_CONSOLE.test(t) && !IGNORED_CONSOLE.test(m.location().url)) {
      problems.console.push(t.slice(0, 300));
    }
  });
  page.on('dialog', (d) => void d.accept().catch(() => {}));
}

/** Bez serveru: volání /api/* hned selže jako „bez připojení“ – aplikace to umí a do chyb se to nepočítá. */
const blockApi = (context: BrowserContext) => context.route('**/api/**', (r) => r.abort('connectionrefused'));

let apiChecked: Promise<void> | null = null;
/** Ověří (jednou za proces), že za /api/* opravdu stojí testovací server – jinak by testy padaly nesrozumitelně. */
function apiReady(baseURL: string | undefined): Promise<void> {
  apiChecked ??= (async () => {
    const res = await fetch(new URL('/__e2e/health', baseURL)).catch(() => null);
    const health = res?.ok ? await res.json().catch(() => null) : null;
    if (health?.ok !== true) {
      throw new Error(
        `Testovací API na ${baseURL} neodpovídá. Běží na tom portu náhled spuštěný bez proměnné E2E_API? ` +
          'Vypni ho (Playwright si spustí vlastní), nebo ho spusť podle e2e/README.md.',
      );
    }
  })();
  return apiChecked;
}

interface Fixtures {
  problems: Problems;
  /**
   * Má test k dispozici server (/api/*)? Výchozí „ne“: volání selžou jako bez připojení.
   * Testy online partií a synchronizace si ho zapnou: `test.use({ api: true })`.
   */
  api: boolean;
  /**
   * Další zařízení (druhý hráč, tablet…): samostatný prohlížeč s vlastním úložištěm, naplněným jako `seed`.
   * Vrací jeho stránku; po testu se zavře samo. První zařízení je obvyklá `page`.
   */
  newDevice: (data?: Record<string, unknown>) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  api: [false, { option: true }],

  // Každý test sbírá chyby stránky a potvrzuje dialogy (confirm/alert). Neodchycená výjimka = test neprošel.
  problems: [
    async ({ page, context, api, baseURL }, use) => {
      const problems: Problems = { page: [], console: [] };
      if (api) await apiReady(baseURL);
      else await blockApi(context);
      watch(page, problems);
      await use(problems);
      expect(problems.page, 'neodchycené chyby na stránce').toEqual([]);
    },
    { auto: true },
  ],

  newDevice: async ({ browser, problems, api }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (data = ONBOARDED) => {
      // nastavení projektu (rozměr telefonu, dotyk, čeština, blokovaný service worker) platí i pro tento kontext
      const context = await browser.newContext();
      contexts.push(context);
      if (!api) await blockApi(context);
      const page = await context.newPage();
      watch(page, problems);
      await seed(page, data);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

/**
 * Před prvním načtením stránky vymaže localStorage a naplní ho zadanými klíči (hodnoty se uloží jako JSON).
 * Při dalším načtení ve stejné záložce (reload, goto) už na úložiště nesahá – aplikace si drží svůj stav.
 */
export async function seed(page: Page, data: Record<string, unknown> = ONBOARDED) {
  await page.addInitScript((data) => {
    try {
      if (sessionStorage.getItem('__e2e_seeded')) return;
      sessionStorage.setItem('__e2e_seeded', '1');
      localStorage.clear();
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* stránka bez úložiště (about:blank) */
    }
  }, data);
}

/**
 * Uložená hodnota aplikace (JSON), nebo null. Velké seznamy (archiv, historie, moje chyby, deník zahájení)
 * aplikace při startu stěhuje z localStorage do IndexedDB – čte se proto z obou míst.
 */
export function ls<T = any>(page: Page, key: string): Promise<T | null> {
  return page.evaluate(async (key) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw);
      const dbs = (await indexedDB.databases?.()) ?? [];
      if (!dbs.some((d) => d.name === 'sachmat')) return null;
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('sachmat');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      try {
        if (!db.objectStoreNames.contains('kv')) return null;
        const v = await new Promise<unknown>((res, rej) => {
          const r = db.transaction('kv', 'readonly').objectStore('kv').get(key);
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        return typeof v === 'string' ? JSON.parse(v) : null;
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  }, key);
}

/**
 * Uložený stav aplikace – jedna funkce na položku. Testy se neptají úložiště přímo: až se položka
 * přestěhuje jinam (např. z localStorage do IndexedDB), upraví se jen tady.
 */
export const state = {
  settings: (page: Page): Promise<any> => ls(page, 'sachmat.settings'),
  stats: (page: Page): Promise<any> => ls(page, 'sachmat.stats'),
  /** Moje chyby (od nejnovějších) */
  mistakes: async (page: Page): Promise<any[]> => (await ls(page, 'sachmat.mistakes')) ?? [],
  /** pozice odstraněné z Mých chyb: pozice → den */
  mistakesRemoved: async (page: Page): Promise<Record<string, string>> => (await ls(page, 'sachmat.mistakesRemoved')) ?? {},
  /** odehrané partie (historie pro profil a pokrok) */
  history: async (page: Page): Promise<any[]> => (await ls(page, 'sachmat.history')) ?? [],
  /** archiv partií s rozborem */
  archive: async (page: Page): Promise<any[]> => (await ls(page, 'sachmat.archive')) ?? [],
  /** deník „Co jsem se dnes naučil?“ */
  journal: async (page: Page): Promise<any[]> => (await ls(page, 'sachmat.journal')) ?? [],
  /** online identita zařízení: { id, name, token } */
  identity: (page: Page): Promise<{ id: string; name: string; token: string } | null> => ls(page, 'sachmat.online'),
  /** stav synchronizace na tomto zařízení (zapnuto, čas poslední synchronizace…) */
  sync: (page: Page): Promise<any> => ls(page, 'sachmat.sync'),
};

/** Přejde na obrazovku aplikace (hash routing), např. open(page, 'trenink/strazce'). */
export async function open(page: Page, route = '') {
  await page.goto('/#/' + route);
  // Nastavení má na telefonu oddíly sbalené (0.77); testy pracují s jejich volbami, proto se rozbalí jako po ťuknutí.
  if (route === 'nastaveni') await expandSettings(page);
}

/** Rozbalí oddíly Nastavení (Vzhled, Hra, Aplikace), které jsou na úzkém displeji sbalené. */
export async function expandSettings(page: Page) {
  const sections = page.locator('details[data-section]');
  await sections.first().waitFor();
  for (const el of await sections.all()) if (!(await el.evaluate((d: HTMLDetailsElement) => d.open))) await el.locator('> summary').click();
}

/** Aktuální cesta v aplikaci (bez „#“). */
export function hash(page: Page): Promise<string> {
  return page.evaluate(() => location.hash.slice(1));
}

/** Text prvku s normalizovanými mezerami ('' když prvek není). */
export async function text(page: Page, selector = 'main'): Promise<string> {
  const loc = page.locator(selector).first();
  if (!(await loc.count())) return '';
  return (await loc.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** Počká, až je na stránce vykreslená šachovnice (chessground) i s figurami. */
export async function boardReady(page: Page, timeout = 20_000) {
  await page.locator('cg-board piece').first().waitFor({ state: 'attached', timeout });
}

/**
 * Posune stránku tak, aby byla šachovnice celá vidět (po kliknutí na tlačítko pod ní bývá odrolovaná) –
 * `clickMove` kliká na souřadnice v okně. Počká, až se o posunu dozví i šachovnice (polohu si pamatuje).
 */
export async function boardInView(page: Page) {
  await page.locator('cg-board').scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Střed pole (např. 'e4') v souřadnicích okna; počítá s otočenou šachovnicí. */
export function squareCenter(page: Page, square: string): Promise<[number, number]> {
  return page.evaluate((k) => {
    const board = document.querySelector('cg-board')!.getBoundingClientRect();
    const size = board.width / 8;
    const flipped = document.querySelector('.cg-wrap')!.classList.contains('orientation-black');
    let f = k.charCodeAt(0) - 97;
    let r = +k[1] - 1;
    if (flipped) {
      f = 7 - f;
      r = 7 - r;
    }
    return [board.left + size * (f + 0.5), board.top + size * (7 - r + 0.5)] as [number, number];
  }, square);
}

/** Figura na poli jako "barva druh" (např. "white knight"); '' když je pole prázdné. */
export async function pieceAt(page: Page, square: string): Promise<string> {
  const [x, y] = await squareCenter(page, square);
  return page.evaluate(
    ([x, y]) => {
      // figury v chessgroundu nereagují na ukazatel, proto je hledáme podle polohy
      for (const p of document.querySelectorAll('cg-board piece:not(.ghost):not(.fading)')) {
        const r = p.getBoundingClientRect();
        if (x > r.left && x < r.right && y > r.top && y < r.bottom) return p.className;
      }
      return '';
    },
    [x, y],
  );
}

/** Zahraje tah dvěma ťuknutími (odkud, kam). Případnou proměnu pěšce potvrdí první nabídkou (dáma). */
export async function clickMove(page: Page, from: string, to: string) {
  const a = await squareCenter(page, from);
  await page.mouse.click(a[0], a[1]);
  await page.waitForTimeout(120);
  const b = await squareCenter(page, to);
  await page.mouse.click(b[0], b[1]);
  const promo = page.locator('.promo-btn').first();
  // Proměna pěšce: okno s výběrem figury se vykreslí až po tahu – na pomalém stroji o chvilku později.
  // U tahu na poslední řadu na něj proto krátce počkáme (jinak by tah zůstal nedokončený).
  const lastRank = /[18]$/.test(to);
  const shown = lastRank
    ? await promo.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false)
    : await promo.isVisible().catch(() => false);
  if (shown) await promo.click();
}

export interface Shape {
  orig: string;
  /** cíl šipky; kroužek ho nemá */
  dest?: string;
  /** barva: green, red, blue, yellow… */
  brush: string;
}

/** Šipky a kroužky nakreslené na šachovnici (chessground). */
export function shapes(page: Page): Promise<Shape[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('svg.cg-shapes g')]
      .map((g) => g.getAttribute('cgHash'))
      .filter((h): h is string => !!h)
      .map((h) => {
        // cgHash = "šířka,výška,[1,]odkud,[kam,]barva,…"
        const parts = h.split(',');
        const squares = parts.filter((x) => /^[a-h][1-8]$/.test(x));
        const brush = parts.find((x) => /^[a-zA-Z]{3,}$/.test(x)) ?? '';
        return { orig: squares[0], dest: squares[1], brush };
      })
      .filter((s) => !!s.orig),
  );
}

/** Šipky dané barvy (např. 'blue'). */
export async function arrows(page: Page, brush?: string): Promise<Shape[]> {
  return (await shapes(page)).filter((s) => s.dest && (!brush || s.brush === brush));
}

/** Je šachovnice otočená (dole černý)? */
export function flipped(page: Page): Promise<boolean> {
  return page.evaluate(() => !!document.querySelector('.cg-wrap')?.classList.contains('orientation-black'));
}

/** Rozehraná partie s počítačem tak, jak ji aplikace ukládá (sachmat.game). */
export function game(page: Page): Promise<any> {
  return ls(page, 'sachmat.game');
}

/** Počká, až má uložená partie aspoň `count` půltahů (typicky: odpověď enginu). Vrací uloženou partii. */
export async function waitForMoves(page: Page, count: number, timeout = 45_000): Promise<any> {
  await expect
    .poll(async () => (await game(page))?.moves?.length ?? 0, { timeout, message: `partie má mít aspoň ${count} půltahů` })
    .toBeGreaterThanOrEqual(count);
  return game(page);
}

/** Zahraje tah v partii s počítačem a počká na odpověď enginu. */
export async function playAndWaitReply(page: Page, from: string, to: string, timeout = 45_000) {
  const before = (await game(page))?.moves?.length ?? 0;
  await clickMove(page, from, to);
  await waitForMoves(page, before + 2, timeout);
}

/** Počká, až uložená partie skončí; vrací text výsledku. */
export async function waitForResult(page: Page, timeout = 45_000): Promise<string> {
  let result: string | null = null;
  await expect
    .poll(async () => (result = (await game(page))?.result ?? null), { timeout, message: 'partie má skončit' })
    .not.toBeNull();
  return result!;
}

/** Zpoždění soupeřovy odpovědi v úlohách (v aplikaci 400–450 ms) s rezervou. */
const REPLY_DELAY = 650;

/**
 * Test lekce / vstupní test (PuzzleRunner): „Ukaž řešení“ přehraje zbytek řešení samo a pak se objeví
 * tlačítko `done` („Další“, „Vyhodnotit test“). Stačí tedy kliknout a počkat.
 */
export async function revealAndWait(page: Page, done: Locator, timeout = 30_000) {
  const reveal = page.locator('.side button.link', { hasText: /ukaž řešení/i });
  await expect(reveal).toBeEnabled({ timeout: 10_000 }); // během úvodního tahu soupeře je tlačítko vypnuté
  await reveal.click();
  await expect(done.first()).toBeVisible({ timeout });
}

/**
 * Obrazovka Úlohy: dořeší úlohu přes „Ukaž řešení“ – aplikace ukáže tah zelenou šipkou a test ho zahraje,
 * dokud se neobjeví tlačítko `done` (např. „Další úloha“). Vrací false, když se úlohu dořešit nepodařilo.
 *  - reveal: tlačítko, které ukáže řešení (nejdřív se zeptá „Opravdu?“ – proto se kliká opakovaně)
 */
export async function solveByReveal(page: Page, opts: { reveal: Locator; done: Locator; maxMoves?: number }): Promise<boolean> {
  const { reveal, done, maxMoves = 10 } = opts;
  const visible = (l: Locator) => l.first().isVisible().catch(() => false);
  const greenArrow = async () => (await arrows(page, 'green')).pop();
  const deadline = Date.now() + maxMoves * 5000;
  while (Date.now() < deadline) {
    if (await visible(done)) return true;
    if (!(await visible(reveal)) || !(await reveal.first().isEnabled().catch(() => false))) {
      // úloha se teprve chystá (soupeřův úvodní tah)
      await page.waitForTimeout(150);
      continue;
    }
    await reveal.first().click({ timeout: 3000 }).catch(() => {});
    let arrow: Shape | undefined;
    for (let w = 0; w < 6 && !arrow; w++) {
      await page.waitForTimeout(80);
      arrow = await greenArrow();
    }
    if (!arrow) continue; // první ťuknutí se jen zeptalo „Opravdu?“
    // ťuknutí na tlačítko pod šachovnicí mohlo stránku posunout tak, že horní řady šachovnice nejsou vidět
    // (nebo je kryje přilepená lišta dnešního tréninku) – šachovnici posuneme pod lištu
    await page.evaluate(() => {
      const top = document.querySelector('cg-board')!.getBoundingClientRect().top;
      if (top < 90) window.scrollBy(0, top - 90);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await clickMove(page, arrow.orig, arrow.dest!);
    // po správném tahu šipka zmizí…
    await expect.poll(async () => !(await greenArrow()), { timeout: 3000 }).toBe(true).catch(() => {});
    if (await visible(done)) return true;
    // …a soupeř odpoví s krátkým zpožděním (400–450 ms). Řešení ukázané dřív by patřilo jeho tahu.
    await page.waitForTimeout(REPLY_DELAY);
  }
  return visible(done);
}

// ---------- server (/api/*) – jen v testech s `test.use({ api: true })` ----------

/**
 * Zavolá API jménem hráče přihlášeného na stránce (stejně jako aplikace, jen bez jejího rozhraní).
 * Na věci, které rozhraní nedovolí: tah mimo pořadí, nepovolený tah…
 */
export function apiCall(page: Page, path: string, body?: unknown): Promise<{ status: number; data: any }> {
  return page.evaluate(
    async ([path, body]) => {
      const me = JSON.parse(localStorage.getItem('sachmat.online') ?? 'null');
      const res = await fetch(`/api/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', ...(me ? { authorization: `Bearer ${me.token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => null) };
    },
    [path, body] as const,
  );
}

/** Dotaz přímo do databáze testovacího serveru (parametry $1, $2…). Vrací řádky. */
export async function serverSql<T = any>(page: Page, text: string, params: unknown[] = []): Promise<T[]> {
  const res = await page.request.post('/__e2e/sql', { data: { text, params } });
  const data = await res.json();
  if (!res.ok()) throw new Error(`SQL: ${data.error}`);
  return data.rows;
}

export interface SentPush {
  endpoint: string;
  payload: { title: string; body: string; gameId: string; url: string; badge: number };
}

/** Upozornění, která by server odeslal na daný odběr (testovací server nic neodesílá, jen zapisuje). */
export async function sentPushes(page: Page, endpoint: string): Promise<SentPush[]> {
  const res = await page.request.get('/__e2e/push', { params: { endpoint } });
  return (await res.json()).sent;
}

/** Okno nové partie: rozbalí podrobné volby (barva, soupeř, hodiny…), pokud jsou sbalené za shrnutím. */
export async function editOptions(page: Page) {
  const edit = page.getByRole('dialog', { name: 'Nová partie' }).getByRole('button', { name: 'Upravit volby' });
  await edit.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  if (await edit.isVisible().catch(() => false)) await edit.click();
}
