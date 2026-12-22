// Rating z Lichess nebo Chess.com jako zdroj odhadu síly (0.58, etapa 6). Odhad síly je na stupnici Lichess
// rapid – a kdo na Lichess rapid hraje, má na té stupnici skutečné číslo ze skutečných partií proti lidem.
// To je lepší kotva než partie proti soupeřům v aplikaci (ti proti lidem změření nejsou). Čistá logika.

export type OutsidePlatform = 'lichess' | 'chesscom';
export type OutsidePerf = 'rapid' | 'classical' | 'blitz';

export interface OutsideRating {
  platform: OutsidePlatform;
  perf: OutsidePerf;
  rating: number;
  /** nejistota ratingu podle platformy (rating deviation) */
  rd: number;
  /** počet partií v tom tempu */
  games: number;
  /** kdy se údaj načetl (ms) */
  at: number;
}

/** nejmíň partií, aby se rating bral vážně */
export const OUTSIDE_MIN_GAMES = 10;
/** starší údaj než tolik dní se nepoužije (hráč mohl přestat hrát, nebo se nedaří načíst) */
export const OUTSIDE_MAX_AGE_DAYS = 60;

/**
 * Převod na stupnici Lichess rapid: posun a jeho nejistota. Lichess rapid je stupnice sama; klasické tempo
 * bývá blízko, blesk o něco níž. Chess.com má ratingy nižší – rozdíl se mezi hráči liší, proto velká nejistota.
 * Čísla jsou hrubá a jsou to nejslabší místo tohoto zdroje; proto má převedený rating vždy širší rozsah.
 */
export const OUTSIDE_SHIFT: Record<OutsidePlatform, Record<OutsidePerf, { add: number; sd: number }>> = {
  lichess: { rapid: { add: 0, sd: 0 }, classical: { add: 0, sd: 80 }, blitz: { add: 50, sd: 100 } },
  chesscom: { rapid: { add: 250, sd: 130 }, classical: { add: 250, sd: 150 }, blitz: { add: 300, sd: 150 } },
};

const PERF_LABEL: Record<OutsidePerf, string> = { rapid: 'rapid', classical: 'klasické tempo', blitz: 'blesk' };
export const outsideLabel = (o: Pick<OutsideRating, 'platform' | 'perf'>) => `${o.platform === 'lichess' ? 'Lichess' : 'Chess.com'} ${PERF_LABEL[o.perf]}`;

/** Odhad na stupnici Lichess rapid, nebo null, když údaj nestačí (málo partií, starý). */
export function outsideEstimate(o: OutsideRating | null | undefined, now: number): { mid: number; sd: number; sdStat: number } | null {
  if (!o || o.games < OUTSIDE_MIN_GAMES || !(o.rating > 0)) return null;
  if (now - o.at > OUTSIDE_MAX_AGE_DAYS * 86_400_000) return null;
  const shift = OUTSIDE_SHIFT[o.platform]?.[o.perf];
  if (!shift) return null;
  // rd pod 45 Lichess neukazuje; zdola omezíme, ať jeden zdroj nepřeváží všechno ostatní
  const sdStat = Math.max(45, Math.min(350, o.rd || 100));
  return { mid: o.rating + shift.add, sd: Math.hypot(sdStat, shift.sd), sdStat };
}

type Perf = { games?: number; rating?: number; rd?: number; prov?: boolean };

/** Vybere nejlepší tempo z odpovědi Lichess `/api/user/{jméno}`: rapid, pak klasické, pak blesk. */
export function fromLichess(json: unknown, at: number): OutsideRating | null {
  const perfs = (json as { perfs?: Record<string, Perf> } | null)?.perfs;
  if (!perfs) return null;
  for (const perf of ['rapid', 'classical', 'blitz'] as const) {
    const p = perfs[perf];
    if (p && (p.games ?? 0) >= OUTSIDE_MIN_GAMES && typeof p.rating === 'number') return { platform: 'lichess', perf, rating: p.rating, rd: p.rd ?? 100, games: p.games ?? 0, at };
  }
  return null;
}

type CcStat = { last?: { rating?: number; rd?: number }; record?: { win?: number; loss?: number; draw?: number } };

/** Totéž z Chess.com `/pub/player/{jméno}/stats`: rapid, pak blesk (klasické tempo tam samostatné není). */
export function fromChesscom(json: unknown, at: number): OutsideRating | null {
  const s = json as Record<string, CcStat> | null;
  if (!s) return null;
  for (const [key, perf] of [['chess_rapid', 'rapid'], ['chess_blitz', 'blitz']] as const) {
    const p = s[key];
    const games = (p?.record?.win ?? 0) + (p?.record?.loss ?? 0) + (p?.record?.draw ?? 0);
    if (p?.last && typeof p.last.rating === 'number' && games >= OUTSIDE_MIN_GAMES) return { platform: 'chesscom', perf, rating: p.last.rating, rd: p.last.rd ?? 100, games, at };
  }
  return null;
}
