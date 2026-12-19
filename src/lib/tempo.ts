// Čas na tah: kolik chyb vzniklo ze spěchu. Nepozornost se tak dá měřit, ne jen tušit.

/** tah zahraný rychleji než za tuto dobu bereme jako „bez rozmyslu“ */
export const FAST_MS = 5000;
/** delší pauza není přemýšlení, ale odchod od šachovnice */
export const MAX_MOVE_MS = 10 * 60_000;

export interface TempoStats {
  /** vlastní tahy se změřeným časem */
  timed: number;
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
  let errSum = 0;
  for (let i = 0; i < reviews.length; i++) {
    const r = reviews[i];
    const t = times[i];
    if (!r || typeof t !== 'number' || !(t >= 0)) continue;
    const ms = Math.min(t, MAX_MOVE_MS);
    timed++;
    sum += ms;
    if (r.cls === 'blunder' || r.cls === 'mistake') {
      errors++;
      errSum += ms;
      if (ms < FAST_MS) fastErrors++;
    }
  }
  if (timed < 5) return null;
  return { timed, errors, fastErrors, avgMs: Math.round(sum / timed), avgErrMs: errors ? Math.round(errSum / errors) : null };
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
  return n === 1 ? 'chybu' : n < 5 ? 'chyby' : 'chyb';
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
