// Čas na tah: kolik chyb vzniklo ze spěchu. Nepozornost se tak dá měřit, ne jen tušit.

import { plural } from './plural';

/** tah zahraný rychleji než za tuto dobu bereme jako „bez rozmyslu“ */
export const FAST_MS = 5000;
/** delší pauza není přemýšlení, ale odchod od šachovnice */
export const MAX_MOVE_MS = 10 * 60_000;

export interface TempoStats {
  /** vlastní tahy se změřeným časem */
  timed: number;
  /** z nich zahrané do FAST_MS (všechny, ne jen chybné) */
  fast: number;
  /** chyby a hrubé chyby se změřeným časem */
  errors: number;
  /** z nich zahrané do FAST_MS */
  fastErrors: number;
  /** průměrný čas na tah (ms) */
  avgMs: number;
  /** průměrný čas nad chybným tahem (ms) */
  avgErrMs: number | null;
}

interface ReviewLike {
  cls: string;
}

/**
 * Statistika tempa jedné partie. `times[i]` je čas (ms) nad tahem na půltahu i (soupeřovy tahy a neměřené = null).
 * Vrací null, když je změřených tahů málo.
 */
export function tempoStats(reviews: (ReviewLike | null | undefined)[], times: (number | null | undefined)[] | undefined): TempoStats | null {
  if (!times?.length) return null;
  let timed = 0;
  let sum = 0;
  let errors = 0;
  let fastErrors = 0;
  let fast = 0;
  let errSum = 0;
  for (let i = 0; i < reviews.length; i++) {
    const r = reviews[i];
    const t = times[i];
    if (!r || typeof t !== 'number' || !(t >= 0)) continue;
    const ms = Math.min(t, MAX_MOVE_MS);
    timed++;
    if (ms < FAST_MS) fast++;
    sum += ms;
    if (r.cls === 'blunder' || r.cls === 'mistake') {
      errors++;
      errSum += ms;
      if (ms < FAST_MS) fastErrors++;
    }
  }
  if (timed < 5) return null;
  return { timed, fast, errors, fastErrors, avgMs: Math.round(sum / timed), avgErrMs: errors ? Math.round(errSum / errors) : null };
}

/** „3,4 s“, „12 s“, „1:05 min“ */
export function secText(ms: number): string {
  const s = ms / 1000;
  if (s < 10) return `${s.toFixed(1).replace('.', ',')} s`;
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s - m * 60)).padStart(2, '0')} min`;
}

function errWord(n: number): string {
  return plural(n, 'chybu', 'chyby', 'chyb');
}

/** Jedna věta pro hráče po partii; null, když není co říct. */
export function tempoSentence(s: TempoStats | null): string | null {
  if (!s || !s.errors) return null;
  const limit = FAST_MS / 1000;
  if (s.errors === 1) {
    return s.fastErrors === 1
      ? `Jedinou chybu jsi zahrál do ${limit} vteřin. Než sáhneš na figuru: šachy, braní, hrozby.`
      : `Nad chybným tahem jsi přemýšlel ${secText(s.avgErrMs ?? 0)} – nešlo o spěch, spíš o propočet.`;
  }
  if (s.fastErrors * 2 >= s.errors) {
    return `${s.fastErrors} z ${s.errors} chyb jsi zahrál do ${limit} vteřin. To je spěch, ne neznalost: než sáhneš na figuru, zkontroluj šachy, braní a hrozby.`;
  }
  if (s.fastErrors === 0) {
    return `Žádnou z ${s.errors} chyb jsi neuspěchal (průměrně ${secText(s.avgErrMs ?? 0)} na tah). Tady pomůže trénink propočtu, ne zpomalení.`;
  }
  return `Ze spěchu (do ${limit} vteřin) jsi udělal ${s.fastErrors} ${errWord(s.fastErrors)} z ${s.errors}.`;
}

/** Souhrn přes víc partií (profil): podíl uspěchaných chyb v procentech, nebo null při málo datech. */
export function fastShare(recs: { fastErr?: number; timedErr?: number }[]): { pct: number; fast: number; errors: number; games: number } | null {
  let fast = 0;
  let errors = 0;
  let games = 0;
  for (const r of recs) {
    if (typeof r.timedErr !== 'number') continue;
    games++;
    fast += r.fastErr ?? 0;
    errors += r.timedErr;
  }
  if (games < 3 || errors < 4) return null;
  return { pct: Math.round((fast / errors) * 100), fast, errors, games };
}

/** kolik chyb je potřeba, aby se dalo říct, jestli spěch chyby opravdu přidává */
export const HASTE_MIN_ERRORS = 15;

export interface HasteRisk {
  /** podíl chybných tahů mezi rychlými a mezi pomalými tahy (0–1) */
  fast: number;
  slow: number;
  /** kolikrát je chyba po rychlém tahu častější než po pomalém (null, když pomalé tahy byly bez chyby) */
  ratio: number | null;
  /** 1 = spěch chyby prokazatelně přidává, −1 = rychlé tahy jsou naopak bezpečnější, 0 = rozdíl se nedá odlišit od náhody */
  verdict: 1 | 0 | -1;
  fastMoves: number;
  slowMoves: number;
  errors: number;
}

/**
 * Dělá hráč víc chyb, když hraje rychle? Podíl uspěchaných chyb sám nic neříká: v partii na 5 minut je do
 * 5 vteřin většina tahů, takže i většina chyb. Porovnává se proto, jak často je chybný rychlý tah a jak
 * často pomalý (test dvou podílů, 2 směrodatné chyby). null = málo dat nebo partie bez počtu rychlých tahů
 * (starší záznamy).
 */
export function hasteRisk(recs: { fastErr?: number; timedErr?: number; timedMoves?: number; fastMoves?: number }[]): HasteRisk | null {
  let fastMoves = 0;
  let moves = 0;
  let fastErr = 0;
  let errors = 0;
  for (const r of recs) {
    if (typeof r.timedMoves !== 'number' || typeof r.fastMoves !== 'number' || typeof r.timedErr !== 'number') continue;
    moves += r.timedMoves;
    fastMoves += r.fastMoves;
    errors += r.timedErr;
    fastErr += r.fastErr ?? 0;
  }
  const slowMoves = moves - fastMoves;
  if (errors < HASTE_MIN_ERRORS || fastMoves < 20 || slowMoves < 20) return null;
  const fast = fastErr / fastMoves;
  const slow = (errors - fastErr) / slowMoves;
  const p = errors / moves;
  const se = Math.sqrt(p * (1 - p) * (1 / fastMoves + 1 / slowMoves));
  const verdict = se > 0 && Math.abs(fast - slow) >= 2 * se ? (fast > slow ? 1 : -1) : 0;
  return { fast, slow, ratio: slow > 0 ? fast / slow : null, verdict, fastMoves, slowMoves, errors };
}

/** Věta k porovnání rychlých a pomalých tahů. */
export function hasteRiskText(h: HasteRisk): string {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const nums = `Rychlé tahy (do ${FAST_MS / 1000} s): chyba v ${pct(h.fast)} případů, pomalé: ${pct(h.slow)}`;
  if (h.verdict === 1) return `${nums}. Spěch ti chyby ${h.ratio !== null && h.ratio >= 1.8 ? 'zhruba zdvojnásobuje' : 'přidává'} – před tahem šachy, braní, hrozby.`;
  if (h.verdict === -1) return `${nums}. Rychlé tahy ti chyby nepřidávají – chybuješ spíš tam, kde dlouho počítáš.`;
  return `${nums}. Rozdíl se nedá odlišit od náhody – spěch jako příčina chyb prokázaný není.`;
}

/** nejvýš tolikrát za partii trenér řekne „zpomal“ */
export const HASTY_MAX = 3;
/** tah zahraný rychleji než za tuto dobu je „bez rozmyslu“ (přísnější než FAST_MS – jde o upozornění během hry) */
export const HASTY_MS = 3000;

/**
 * Upozornění během partie s trenérem: slabší tah (nepřesnost, chyba, hrubá chyba) zahraný do tří vteřin.
 * V zahájení (prvních 6 tahů) se neozývá – tam se hraje zpaměti. Vrací text, nebo null.
 */
export function hastyNudge(cls: string, ms: number | null | undefined, moveNo: number, already: number): string | null {
  if (typeof ms !== 'number' || ms >= HASTY_MS || moveNo <= 6 || already >= HASTY_MAX) return null;
  if (cls !== 'inaccuracy' && cls !== 'mistake' && cls !== 'blunder') return null;
  const t = secText(Math.max(ms, 100));
  return already === 0
    ? `Tenhle tah jsi zahrál za ${t}. Než příště sáhneš na figuru, projdi si tři věci: šachy, braní, hrozby – soupeřovy i svoje.`
    : `Zase rychlý tah (${t}) a zase to něco stálo. Dej si aspoň pět vteřin: co soupeř chce a co se mým tahem změní?`;
}
