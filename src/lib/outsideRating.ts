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
 * Převod na stupnici Lichess rapid: o kolik se k ratingu přičte (podle jeho výše) a jak nejistý ten převod je.
 * Změřeno 23. 12. 2026 na vzorku hráčů s ustálenými ratingy ve více tempech (docs/kalibrace/prevod-ratingu.md,
 * skript scripts/outside-sample.mjs): rozdíl není jedno číslo, s výší ratingu se zmenšuje. `points` = [rating
 * ve zdrojovém tempu, kolik přičíst]; mezi body se počítá lineárně, za krajními platí krajní hodnota. `sd` je
 * rozptyl rozdílu mezi hráči – ten se s dalšími partiemi nezmenší, proto má převedený rating širší rozsah.
 */
export const OUTSIDE_CURVE: Record<OutsidePlatform, Record<OutsidePerf, { points: [number, number][]; sd: number }>> = {
  lichess: {
    rapid: { points: [[1500, 0]], sd: 0 },
    // blesk bývá pod rapidem: o ~145 bodů do 1500, nad 2100 už skoro stejný (1917 hráčů)
    blitz: { points: [[750, 140], [1050, 150], [1350, 145], [1650, 105], [1950, 45], [2250, 0]], sd: 170 },
    // klasické tempo bývá nad rapidem: o ~180 bodů do 1500, výš rozdíl mizí (293 hráčů)
    classical: { points: [[1050, -185], [1350, -180], [1650, -90], [1950, -60], [2250, -20]], sd: 170 },
  },
  // Chess.com má ratingy níž, a čím níž, tím víc: kolem 600 je to přes 600 bodů, kolem 2100 už nic.
  // Jen 14 (rapid) a 12 (blesk) hráčů s účtem na obou platformách – přímka proložená daty, proto velká nejistota.
  chesscom: {
    rapid: { points: [[600, 655], [900, 520], [1200, 385], [1500, 250], [1800, 115], [2100, 0]], sd: 200 },
    classical: { points: [[600, 655], [900, 520], [1200, 385], [1500, 250], [1800, 115], [2100, 0]], sd: 220 },
    blitz: { points: [[600, 820], [900, 675], [1200, 525], [1500, 380], [1800, 235], [2100, 85]], sd: 200 },
  },
};

/** O kolik přičíst k ratingu `rating` v daném tempu, aby byl na stupnici Lichess rapid. */
export function outsideShift(platform: OutsidePlatform, perf: OutsidePerf, rating: number): { add: number; sd: number } | null {
  const c = OUTSIDE_CURVE[platform]?.[perf];
  if (!c) return null;
  const pts = c.points;
  if (rating <= pts[0][0]) return { add: pts[0][1], sd: c.sd };
  const last = pts[pts.length - 1];
  if (rating >= last[0]) return { add: last[1], sd: c.sd };
  const i = pts.findIndex((q) => q[0] >= rating);
  const [x0, y0] = pts[i - 1];
  const [x1, y1] = pts[i];
  return { add: Math.round(y0 + ((rating - x0) / (x1 - x0)) * (y1 - y0)), sd: c.sd };
}

const PERF_LABEL: Record<OutsidePerf, string> = { rapid: 'rapid', classical: 'klasické tempo', blitz: 'blesk' };
export const outsideLabel = (o: Pick<OutsideRating, 'platform' | 'perf'>) => `${o.platform === 'lichess' ? 'Lichess' : 'Chess.com'} ${PERF_LABEL[o.perf]}`;

/** Odhad na stupnici Lichess rapid, nebo null, když údaj nestačí (málo partií, starý). */
export function outsideEstimate(o: OutsideRating | null | undefined, now: number): { mid: number; sd: number; sdStat: number } | null {
  if (!o || o.games < OUTSIDE_MIN_GAMES || !(o.rating > 0)) return null;
  if (now - o.at > OUTSIDE_MAX_AGE_DAYS * 86_400_000) return null;
  const shift = outsideShift(o.platform, o.perf, o.rating);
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
