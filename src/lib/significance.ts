// Jedno pravidlo „je ta změna skutečná?“ (0.30) pro všechny šipky, trendy a tvrzení „tohle je tvoje slabina“.
// Hráč se stálou silou má jeden týden lepší výsledky a druhý horší; bez tohoto pravidla šipky svítily
// i v 76–88 % případů, kdy se nic nezměnilo (docs/audit-2026-12/algorithms.md, F1.3). Tvrdíme jen rozdíl
// aspoň dvakrát větší než běžné kolísání (2 směrodatné chyby), a jen když je za ním dost dat.

/** kolikrát musí rozdíl převýšit běžné kolísání */
export const Z = 2;
/** kolik partií v každém období je potřeba na srovnání četnosti chyb nebo přesnosti */
export const MIN_GAMES = 8;
/** přesnost: nejmenší rozdíl v procentních bodech, který má smysl hlásit */
export const MIN_ACCURACY_DIFF = 4;
/** rating: nejmenší rozdíl v bodech a nejmenší počet hodnocených výkonů mezi srovnávanými stavy */
export const MIN_RATING_DIFF = 60;
export const MIN_RATED_PUZZLES = 20;
export const MIN_RATED_GAMES = 8;
/** dovednost 0–100: nejmenší rozdíl, který má smysl hlásit */
export const MIN_SKILL_DIFF = 8;
/** slabé téma: kolik pokusů je potřeba */
export const MIN_THEME_TRIES = 12;

/** co říct, když se nic poznat nedá */
export const NO_REAL_CHANGE = 'Beze změny, kterou by šlo odlišit od náhody.';

export type Direction = 1 | 0 | -1;

/**
 * Změna četnosti (např. hrubých chyb na partii) mezi dvěma obdobími: počet událostí je Poissonův, rozptyl
 * průměru = průměr / počet partií. Vrací 1 = četnost vzrostla, −1 = klesla, 0 = nelze odlišit od náhody
 * (nebo málo partií).
 */
export function rateChange(before: { events: number; n: number }, now: { events: number; n: number }, minN = MIN_GAMES): Direction {
  if (before.n < minN || now.n < minN) return 0;
  const a = before.events / before.n;
  const b = now.events / now.n;
  const se = Math.sqrt(a / before.n + b / now.n);
  if (se === 0) return 0;
  return Math.abs(b - a) >= Z * se ? (b > a ? 1 : -1) : 0;
}

/** Směrodatná odchylka výběru (0 pro méně než dvě hodnoty). */
export function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

/**
 * Změna průměru (např. přesnosti partií) mezi dvěma obdobími: aspoň `minDiff` a aspoň 2 směrodatné chyby
 * rozdílu průměrů. 1 = průměr vzrostl, −1 = klesl, 0 = nelze odlišit od náhody (nebo málo hodnot).
 */
export function meanChange(before: number[], now: number[], minDiff = MIN_ACCURACY_DIFF, minN = MIN_GAMES): Direction {
  if (before.length < minN || now.length < minN) return 0;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const d = mean(now) - mean(before);
  const se = Math.sqrt(sd(before) ** 2 / before.length + sd(now) ** 2 / now.length);
  return Math.abs(d) >= minDiff && Math.abs(d) >= Z * se ? (d > 0 ? 1 : -1) : 0;
}

/** Změna ratingu: aspoň 60 bodů a mezi oběma stavy dost hodnocených výkonů. */
export function ratingChange(delta: number, results: number, minResults: number, noiseSd = 0): Direction {
  // Rating hráče se stálou silou sám kolísá (směrodatná odchylka `noiseSd`); rozdíl dvou stavů kolísá √2× tolik.
  // Bez toho dostal „zlepšuješ se“ zhruba každý čtvrtý hráč, který se nezměnil (druhá hloubková kontrola, V2).
  const need = Math.max(MIN_RATING_DIFF, Z * Math.SQRT2 * noiseSd);
  return Math.abs(delta) >= need && results >= minResults ? (delta > 0 ? 1 : -1) : 0;
}

/** jak moc kolísá rating úloh (K = 20) a partií (K = 30) hráče, jehož síla se nemění – ze simulace */
export const PUZZLE_RATING_NOISE = 45;
export const GAME_RATING_NOISE = 55;

/** Změna skóre dovednosti (0–100). */
export function skillChange(delta: number): Direction {
  return Math.abs(delta) >= MIN_SKILL_DIFF ? (delta > 0 ? 1 : -1) : 0;
}

/**
 * Je úspěšnost v jedné skupině (téma) prokazatelně nižší než ve zbytku? Test dvou podílů, 2 směrodatné chyby.
 * `rest` = všechno ostatní dohromady (bez této skupiny).
 */
export function clearlyWorse(group: { ok: number; n: number }, rest: { ok: number; n: number }, minN = MIN_THEME_TRIES): boolean {
  if (group.n < minN || rest.n < minN) return false;
  const p1 = group.ok / group.n;
  const p2 = rest.ok / rest.n;
  const p = (group.ok + rest.ok) / (group.n + rest.n);
  const se = Math.sqrt(p * (1 - p) * (1 / group.n + 1 / rest.n));
  return se > 0 && p2 - p1 >= Z * se;
}

/**
 * O kolik bodů musí být kontrolní test lepší, aby se to počítalo jako zlepšení (medaile). Jeden test má
 * nejistotu kolem ± 120 bodů (algorithms.md F2.3), rozdíl dvou testů by podle pravidla dvou směrodatných chyb
 * potřeboval asi 200 bodů – to je u testu s rozsahem 850–1750 skoro nedosažitelné. Práh 100 bodů je proto
 * mírnější než ostatní pravidla tady: odfiltruje pár bodů náhody, ale jistotu nedává. Zpřísnit, až test
 * (etapa 2, část 6) bude vracet vlastní nejistotu.
 */
export const TEST_MIN_GAIN = 100;
/**
 * Dva přizpůsobivé testy (mají vlastní nejistotu): zlepšení, když dolní mez nového rozsahu leží nad minulým
 * odhadem. Starší test s novým se nesrovnává (jiná stupnice); dva starší podle prahu výše.
 */
export function testImproved(before: { rating: number; se?: number }, now: { rating: number; se?: number; lo?: number }): boolean {
  const a = before.se !== undefined;
  const b = now.se !== undefined;
  if (a !== b) return false;
  // nejistota obou testů (jednostranně 95 %): dřív se počítalo jen s tou novou a „zlepšení“ dostalo 12 % nezměněných hráčů
  if (b) return now.rating - before.rating >= 1.64 * Math.hypot(before.se!, now.se!);
  return now.rating - before.rating >= TEST_MIN_GAIN;
}

/** Směr mezi dvěma přizpůsobivými testy s nejistotou obou: 1 lepší, −1 horší, 0 v rámci nejistoty. */
export function testChange(before: { rating: number; se?: number }, now: { rating: number; se?: number }): Direction {
  if (before.se === undefined || now.se === undefined) return 0;
  const d = now.rating - before.rating;
  return Math.abs(d) >= 1.64 * Math.hypot(before.se, now.se) ? (d > 0 ? 1 : -1) : 0;
}

