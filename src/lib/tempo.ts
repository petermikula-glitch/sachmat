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
/**
 * Podíl chyb ve spěchu jen tehdy, když rychlé tahy chyby prokazatelně přidávají (hasteRisk). Podíl sám nic neříká:
 * v bleskové partii je pod 5 s většina tahů, takže „75 % chyb ve spěchu“ vyjde i hráči, kterému spěch neškodí
 * (druhá kontrola, S2). Podle tohohle se řídí plán, doporučení a zásady; `fastShare` zůstává jen jako popis.
 */
export function provenHaste(recs: { fastErr?: number; timedErr?: number; timedMoves?: number; fastMoves?: number }[]): ReturnType<typeof fastShare> {
  return hasteRisk(recs)?.verdict === 1 ? fastShare(recs) : null;
}

export function hasteRiskText(h: HasteRisk): string {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const nums = `Rychlé tahy (do ${FAST_MS / 1000} s): chyba v ${pct(h.fast)} případů, pomalé: ${pct(h.slow)}`;
  if (h.verdict === 1) return `${nums}. Spěch ti chyby ${h.ratio !== null && h.ratio >= 1.8 ? 'zhruba zdvojnásobuje' : 'přidává'} – před tahem šachy, braní, hrozby.`;
  if (h.verdict === -1) return `${nums}. Rychlé tahy ti chyby nepřidávají – chybuješ spíš tam, kde dlouho počítáš.`;
  return `${nums}. Rozdíl se nedá odlišit od náhody – spěch jako příčina chyb prokázaný není.`;
}

/** Totéž nadvakrát: jedna věta se závěrem pro kartu a čísla, ze kterých vychází (ta jsou v kartě pod „Čísla“). */
export function hasteRiskParts(h: HasteRisk): { lead: string; nums: string } {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const nums = `Rychlé tahy (do ${FAST_MS / 1000} s): chyba v ${pct(h.fast)} případů, pomalé: ${pct(h.slow)}.`;
  if (h.verdict === 1) return { lead: `Spěch ti chyby ${h.ratio !== null && h.ratio >= 1.8 ? 'zhruba zdvojnásobuje' : 'přidává'} – před tahem šachy, braní, hrozby.`, nums };
  if (h.verdict === -1) return { lead: 'Rychlé tahy ti chyby nepřidávají – chybuješ spíš tam, kde dlouho počítáš.', nums };
  return { lead: 'Spěch jako příčina chyb prokázaný není.', nums: `${nums} Rozdíl se nedá odlišit od náhody.` };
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

// ---------- časová tíseň (0.70) ----------
// Rychlý tah může znamenat dvě různé věci: hráč spěchá, i když má času dost, nebo už čas nemá. Lék je jiný
// (zpomalit × hospodařit s časem dřív), proto se obojí měří zvlášť. Jde to jen u partií, kde je znám stav hodin
// před tahem – z Lichess a Chess.com.

/** tíseň = na hodinách méně než tento díl základního času … */
export const TROUBLE_SHARE = 0.1;
/** … nejmíň ale tolik (u bleskových partií by desetina byla pár vteřin) */
export const TROUBLE_MIN_MS = 20_000;

export const troubleLimit = (initialMs: number) => Math.max(TROUBLE_MIN_MS, initialMs * TROUBLE_SHARE);

export interface TroubleStats {
  /** vlastní tahy se známým časem i stavem hodin */
  known: number;
  /** z nich zahrané v časové tísni a kolik z těch bylo chyb */
  low: number;
  lowErr: number;
  /** rychlé tahy (do FAST_MS) zahrané MIMO tíseň a kolik z nich bylo chyb – „spěch bez důvodu“ */
  calmFast: number;
  calmFastErr: number;
  /** chyby mezi všemi tahy se známým stavem hodin */
  errors: number;
}

/** Statistika tísně jedné partie; null, když stav hodin není znám nebo je změřených tahů málo. */
export function troubleStats(
  reviews: (ReviewLike | null | undefined)[],
  times: (number | null | undefined)[] | undefined,
  clock: { before: (number | null)[]; initialMs: number } | undefined,
): TroubleStats | null {
  if (!times?.length || !clock) return null;
  const limit = troubleLimit(clock.initialMs);
  const out: TroubleStats = { known: 0, low: 0, lowErr: 0, calmFast: 0, calmFastErr: 0, errors: 0 };
  for (let i = 0; i < reviews.length; i++) {
    const r = reviews[i];
    const t = times[i];
    const b = clock.before[i];
    if (!r || typeof t !== 'number' || !(t >= 0) || typeof b !== 'number') continue;
    const err = r.cls === 'blunder' || r.cls === 'mistake';
    out.known++;
    if (err) out.errors++;
    if (b < limit) {
      out.low++;
      if (err) out.lowErr++;
    } else if (t < FAST_MS) {
      out.calmFast++;
      if (err) out.calmFastErr++;
    }
  }
  return out.known >= 5 ? out : null;
}

export interface TroubleRisk {
  /** partie se známým stavem hodin a kolik z nich skončilo v tísni (aspoň 3 tahy pod hranicí) */
  games: number;
  troubleGames: number;
  /** chybovost: tahy v tísni, rychlé tahy mimo tíseň, pomalé tahy mimo tíseň (základ pro srovnání) */
  low: number | null;
  calmFast: number | null;
  calmSlow: number;
  /** 1 = tíseň prokazatelně přidává chyby, 0 = nedá se říct / málo tahů v tísni */
  troubleVerdict: 0 | 1;
  /** 1 = rychlé tahy s dostatkem času prokazatelně přidávají chyby */
  hasteVerdict: 0 | 1;
  lowMoves: number;
  calmFastMoves: number;
}

/** nejmíň tahů ve skupině, aby se její chybovost porovnávala */
const TROUBLE_MIN_MOVES = 15;

type TroubleRec = { tKnown?: number; tLow?: number; tLowErr?: number; tCalmFast?: number; tCalmFastErr?: number; tErr?: number };

/**
 * Souhrn přes partie: přidává chyby tíseň, nebo spěch bez důvodu? Každá skupina se porovná s pomalými tahy
 * mimo tíseň (test dvou podílů, 2 směrodatné chyby). null = málo partií se známým stavem hodin.
 */
export function troubleRisk(recs: TroubleRec[]): TroubleRisk | null {
  const known = recs.filter((r) => typeof r.tKnown === 'number' && r.tKnown > 0);
  if (known.length < 5) return null;
  const sum = (k: keyof TroubleRec) => known.reduce((a, r) => a + (r[k] ?? 0), 0);
  const all = sum('tKnown');
  const low = sum('tLow');
  const lowErr = sum('tLowErr');
  const cf = sum('tCalmFast');
  const cfErr = sum('tCalmFastErr');
  const slow = all - low - cf;
  const slowErr = sum('tErr') - lowErr - cfErr;
  if (slow < TROUBLE_MIN_MOVES) return null;
  const base = slowErr / slow;
  const worse = (err: number, n: number): 0 | 1 => {
    if (n < TROUBLE_MIN_MOVES) return 0;
    const p = (err + slowErr) / (n + slow);
    const se = Math.sqrt(p * (1 - p) * (1 / n + 1 / slow));
    return se > 0 && err / n - base >= 2 * se ? 1 : 0;
  };
  return {
    games: known.length,
    troubleGames: known.filter((r) => (r.tLow ?? 0) >= 3).length,
    low: low >= TROUBLE_MIN_MOVES ? lowErr / low : null,
    calmFast: cf >= TROUBLE_MIN_MOVES ? cfErr / cf : null,
    calmSlow: base,
    troubleVerdict: worse(lowErr, low),
    hasteVerdict: worse(cfErr, cf),
    lowMoves: low,
    calmFastMoves: cf,
  };
}

/** Věta pro kartu Pozornost: spěch bez důvodu, tíseň, obojí, nebo nic z toho. */
/** Krátký závěr o tísni a spěchu pro kartu + čísla zvlášť (v kartě pod „Čísla“). */
export function troubleParts(t: TroubleRisk): { lead: string; nums: string } {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const parts = [`V tísni (pod desetinou času, u krátkých partií pod 20 vteřin) jsi skončil v ${t.troubleGames} z ${t.games} partií.`];
  if (t.low !== null) parts.push(`Tahy v tísni: chyba v ${pct(t.low)} případů, rozmyšlené mimo tíseň: ${pct(t.calmSlow)}.`);
  if (t.calmFast !== null) parts.push(`Rychlé tahy s dostatkem času: chyba v ${pct(t.calmFast)} případů, rozmyšlené: ${pct(t.calmSlow)}.`);
  const nums = parts.join(' ');
  if (t.hasteVerdict && t.troubleVerdict) return { lead: 'Spěcháš zbytečně a k tomu se dostáváš do tísně. Před každým tahem zkontroluj šachy, braní a hrozby – i když máš času dost.', nums };
  if (t.hasteVerdict) return { lead: 'Spěcháš zbytečně – čas na hodinách jsi měl. Zpomal tam, kde na to čas máš.', nums };
  if (t.troubleVerdict) return { lead: 'Dostáváš se do tísně. Hospodař s časem dřív – v zahájení a v klidných pozicích hraj svižněji.', nums };
  if (t.low === null && t.calmFast === null) return { lead: 'Na porovnání chyb v tísni a mimo ni zatím nemám dost tahů.', nums };
  return { lead: 'Ani tíseň, ani rychlé tahy ti chyby prokazatelně nepřidávají.', nums };
}

export function troubleText(t: TroubleRisk): string {
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const share = `V tísni (pod desetinou času, u krátkých partií pod 20 vteřin) jsi skončil v ${t.troubleGames} z ${t.games} partií`;
  const haste = t.calmFast !== null ? `rychlé tahy s dostatkem času: chyba v ${pct(t.calmFast)} případů, rozmyšlené: ${pct(t.calmSlow)}` : '';
  const trouble = t.low !== null ? `tahy v tísni: chyba v ${pct(t.low)} případů, rozmyšlené mimo tíseň: ${pct(t.calmSlow)}` : '';
  if (t.hasteVerdict && t.troubleVerdict) return `Spěcháš zbytečně a k tomu se dostáváš do tísně. ${share}; ${trouble}; ${haste}. Začni tím, že před každým tahem zkontroluješ šachy, braní a hrozby – i když máš času dost.`;
  if (t.hasteVerdict) return `Spěcháš zbytečně: ${haste}. Čas na hodinách jsi měl – ${share.charAt(0).toLowerCase()}${share.slice(1)}. Zpomal tam, kde na to čas máš.`;
  if (t.troubleVerdict) return `Dostáváš se do tísně: ${share} a ${trouble}. Hospodař s časem dřív – v zahájení a v klidných pozicích hraj svižněji.`;
  if (t.low === null && t.calmFast === null) return `${share}. Na porovnání chyb v tísni a mimo ni zatím nemám dost tahů.`;
  return `${share}. Ani tíseň, ani rychlé tahy ti chyby prokazatelně nepřidávají${trouble ? ` (${trouble})` : ''}.`;
}

