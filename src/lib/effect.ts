// „Co ti pomáhá“: souvislost mezi tím, která cvičení hráč dělá, a tím, jak se mění jeho partie.
// Pro každé cvičení se porovná jeho měřítko v partiích (např. nekryté figury na partii) ve dvou obdobích
// – posledních 30 dní proti předchozím 30, nebo měsíc proti předchozímu – a cvičení se zařadí:
// „vypadá to, že pomáhá“ / „zatím nevíme“ / „nezabírá“. Je to souvislost, ne důkaz: výsledek
// ovlivňují i soupeři, tempo a forma, proto jsou prahy přísné a bez dost dat se nic netvrdí.
import type { MistakeKind } from './coach';
import { EXERCISES, KIND_SHORT, type Exercise, type Measure } from './exercises';
import { useIn, type UsageLog } from './usage';
import { Z } from './significance';

/** nejméně partií v každém z obou období */
export const MIN_GAMES = 5;
/** nejméně dní s cvičením (v obou obdobích dohromady), aby se o účinku dalo mluvit */
export const MIN_USE_DAYS = 4;
/** „nezabírá“ se řekne až po víc dnech cvičení */
export const NO_EFFECT_DAYS = 6;
/** „pomáhá“: pokles aspoň o tolik na partii… */
export const HELP_ABS = 0.15;
/** …a zároveň aspoň o pětinu */
export const HELP_REL = 0.2;
/** „nezabírá“: chyba se pořád objevuje aspoň takhle často na partii a neklesla */
export const STILL_THERE = 0.2;
/** „pomáhá“: v dřívějším období aspoň tolik chyb (z jedné nebo dvou se pokles poznat nedá)… */
export const HELP_MIN_EVENTS = 4;
/** …a pokles aspoň dvakrát větší než běžné kolísání (směrodatná odchylka počtu chyb na partii, Poisson; ./significance) */
export const HELP_SE = Z;
/**
 * „pomáhá“ jen s rozdílem v dávce: v novějším období aspoň o tolik dní cvičení víc než v dřívějším. Cvičení,
 * které hráč dělal stejně v obou obdobích (nebo jen v dřívějším), pokles chyb vysvětlit nemůže.
 */
export const HELP_MORE_DAYS = 3;
/** „nezabírá“: v novějším období aspoň tolik chyb a partií */
export const NO_EFFECT_MIN_EVENTS = 3;
export const NO_EFFECT_MIN_GAMES = 8;

export type Verdict = 'helps' | 'unclear' | 'no-effect' | 'no-data';

export interface Window {
  from: string;
  to: string;
}

/** partie potřebné k měření (jen partie se známým dnem hraní) */
export interface EffectGame {
  date: string;
  blunders: number;
  timedErr?: number;
  fastErr?: number;
}

export interface EffectSource {
  games: EffectGame[];
  /** kolik přehlédnutí daných typů bylo v období (ze záznamu typů po dnech nebo po měsících) */
  kindCount: (kinds: MistakeKind[], w: Window) => number;
  usage: UsageLog;
}

export interface EffectRow {
  id: string;
  label: string;
  href: string;
  measureLabel: string;
  /** dny s cvičením a počet použití v obou obdobích dohromady */
  useDays: number;
  uses: number;
  /** měřítko na partii v dřívějším a novějším období (null = bez partií) */
  before: number | null;
  now: number | null;
  gamesBefore: number;
  gamesNow: number;
  verdict: Verdict;
  /** proč „no-data“: málo partií, málo cvičení */
  reason?: 'games' | 'uses';
}

const inW = (d: string, w: Window) => d >= w.from && d <= w.to;

/** Hodnota měřítka na partii v období a počet partií, ze kterých je. */
export function measureIn(m: Exclude<Measure, null>, w: Window, src: Pick<EffectSource, 'games' | 'kindCount'>): { value: number | null; games: number } {
  const games = src.games.filter((g) => inW(g.date, w));
  if (m === 'slow') {
    const timed = games.filter((g) => typeof g.timedErr === 'number');
    if (!timed.length) return { value: null, games: 0 };
    const slow = timed.reduce((a, g) => a + Math.max(0, (g.timedErr ?? 0) - (g.fastErr ?? 0)), 0);
    return { value: slow / timed.length, games: timed.length };
  }
  if (!games.length) return { value: null, games: 0 };
  if (m === 'blunders') return { value: games.reduce((a, g) => a + g.blunders, 0) / games.length, games: games.length };
  return { value: src.kindCount(m.kinds, w) / games.length, games: games.length };
}

/** Zařazení podle čísel (prahy nahoře). */
export function classify(r: {
  before: number | null;
  now: number | null;
  gamesBefore: number;
  gamesNow: number;
  useDays: number;
  /** dny cvičení v novějším a dřívějším období zvlášť (bez nich se rozdíl v dávce nehlídá) */
  useDaysNow?: number;
  useDaysBefore?: number;
}): { verdict: Verdict; reason?: 'games' | 'uses' } {
  if (r.gamesBefore < MIN_GAMES || r.gamesNow < MIN_GAMES || r.before === null || r.now === null) return { verdict: 'no-data', reason: 'games' };
  if (r.useDays < MIN_USE_DAYS) return { verdict: 'no-data', reason: 'uses' };
  const diff = r.now - r.before;
  // počty chyb (měřítko je průměr na partii) a běžné kolísání rozdílu dvou průměrů: počet chyb v partii bereme
  // jako Poissonův (rozptyl průměru = průměr / počet partií)
  const eventsBefore = Math.round(r.before * r.gamesBefore);
  const eventsNow = Math.round(r.now * r.gamesNow);
  const se = Math.sqrt(r.before / r.gamesBefore + r.now / r.gamesNow);
  const moreNow = r.useDaysNow === undefined || r.useDaysBefore === undefined || r.useDaysNow - r.useDaysBefore >= HELP_MORE_DAYS;
  if (moreNow && eventsBefore >= HELP_MIN_EVENTS && diff <= -HELP_ABS && r.now <= r.before * (1 - HELP_REL) && -diff >= HELP_SE * se)
    return { verdict: 'helps' };
  if (
    eventsNow >= NO_EFFECT_MIN_EVENTS &&
    r.gamesNow >= NO_EFFECT_MIN_GAMES &&
    diff > -0.05 &&
    r.now >= STILL_THERE &&
    r.useDays >= NO_EFFECT_DAYS
  )
    return { verdict: 'no-effect' };
  return { verdict: 'unclear' };
}

/**
 * Účinek každého použitého cvičení (s měřitelným cílem): měřítko v období `before` proti `now`
 * a dny cvičení v obou obdobích dohromady. Cvičení, která hráč v těch obdobích vůbec nedělal, ve výsledku nejsou.
 */
export function effectRows(src: EffectSource, before: Window, now: Window, exercises: Exercise[] = EXERCISES): EffectRow[] {
  const rows: EffectRow[] = [];
  for (const e of exercises) {
    if (!e.measure) continue;
    const use = useIn(src.usage, e.id, before.from, now.to);
    if (!use.count) continue;
    const b = measureIn(e.measure, before, src);
    const n = measureIn(e.measure, now, src);
    const useNow = useIn(src.usage, e.id, now.from, now.to).days;
    const useBefore = useIn(src.usage, e.id, before.from, before.to).days;
    const r = { before: b.value, now: n.value, gamesBefore: b.games, gamesNow: n.games, useDays: use.days, useDaysNow: useNow, useDaysBefore: useBefore };
    rows.push({ id: e.id, label: e.label, href: e.href, measureLabel: e.measureLabel, uses: use.count, ...r, ...classify(r) });
  }
  // nejdřív co pomáhá (podle poklesu), pak ostatní podle toho, kolik se cvičí
  const drop = (r: EffectRow) => (r.before !== null && r.now !== null ? r.before - r.now : 0);
  const rank: Record<Verdict, number> = { helps: 0, 'no-effect': 1, unclear: 2, 'no-data': 3 };
  return rows.sort((x, y) => rank[x.verdict] - rank[y.verdict] || drop(y) - drop(x) || y.useDays - x.useDays);
}

const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Posledních 30 dní (včetně dneška) a předchozích 30 – stejně jako „Projevuje se trénink v partiích?“. */
export function recentWindows(today: string): { before: Window; now: Window } {
  return { before: { from: addDays(today, -59), to: addDays(today, -30) }, now: { from: addDays(today, -29), to: today } };
}

/** Počítání typů přehlédnutí ze záznamu po dnech (den → typ → počet). */
export function kindCountByDay(kindDays: Record<string, Partial<Record<string, number>>>) {
  return (kinds: MistakeKind[], w: Window) => {
    let n = 0;
    for (const [d, ks] of Object.entries(kindDays)) if (inW(d, w)) for (const k of kinds) n += ks?.[k] ?? 0;
    return n;
  };
}

/** Počítání typů přehlédnutí ze záznamu po měsících (YYYY-MM → typ → počet); období = celé měsíce. */
export function kindCountByMonth(kindLog: Record<string, Partial<Record<string, number>>>) {
  return (kinds: MistakeKind[], w: Window) => {
    let n = 0;
    for (const [m, ks] of Object.entries(kindLog)) if (m >= w.from.slice(0, 7) && m <= w.to.slice(0, 7)) for (const k of kinds) n += ks?.[k] ?? 0;
    return n;
  };
}

/**
 * Cvičení pro denní plán: míří na některou z nejčastějších chyb (`topKinds`) a vypadá to, že pomáhá.
 * `skip` = cvičení, která už v plánu jsou jinak (chyby, úlohy, kurz). Vrací to s největším poklesem.
 */
export function helpfulFor(rows: EffectRow[], topKinds: MistakeKind[], skip: string[] = ['chyby', 'ulohy', 'kurz', 'kontrola', 'zapis']): EffectRow | null {
  return (
    rows.find((r) => {
      if (r.verdict !== 'helps' || skip.includes(r.id)) return false;
      const e = EXERCISES.find((x) => x.id === r.id);
      return !!e && e.targets.some((t) => topKinds.includes(t as MistakeKind));
    }) ?? null
  );
}

/**
 * Návrh pro hráče („Co ti pomáhá“): na nejčastější chybu cvičení, které pomáhá; jinak cvičení, které na ni míří
 * a nezabírá-li to, co hráč dělá, zkusit jiné (dosud nepoužité má přednost). Null bez známé slabiny.
 */
export function suggestExercise(
  rows: EffectRow[],
  topKinds: MistakeKind[],
  used: (id: string) => boolean,
): { id: string; label: string; href: string; text: string } | null {
  const k = topKinds[0];
  if (!k) return null;
  const helping = rows.find((r) => r.verdict === 'helps' && EXERCISES.find((e) => e.id === r.id)?.targets.includes(k));
  if (helping) return { id: helping.id, label: helping.label, href: helping.href, text: `Pokračuj v cvičení „${helping.label}“ – míří na tvou nejčastější chybu z partií (${KIND_SHORT[k]}) a vypadá to, že pomáhá.` };
  // „nezabírá“ se počítá jen u cvičení na tuto chybu (jiné cvičení, které nezabírá na něco jiného, sem nepatří)
  const blocked = new Set(rows.filter((r) => r.verdict === 'no-effect' && EXERCISES.find((e) => e.id === r.id)?.targets.includes(k)).map((r) => r.id));
  const fits = EXERCISES.filter((e) => e.targets.includes(k) && !blocked.has(e.id) && !['kontrola', 'zapis', 'chyby', 'ulohy'].includes(e.id));
  const pick = (blocked.size ? fits.find((e) => !used(e.id)) : undefined) ?? fits.find((e) => used(e.id)) ?? fits[0];
  if (!pick) return null;
  const why = blocked.size ? `„${[...blocked].map((id) => EXERCISES.find((e) => e.id === id)?.label ?? id).join('“, „')}“ zatím nezabírá – zkus jiný přístup: ` : '';
  return { id: pick.id, label: pick.label, href: pick.href, text: `${why}„${pick.label}“ míří na tvou nejčastější chybu z partií (${KIND_SHORT[k]}).` };
}

const cz1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Krátce čísly: „nekryté figury 1,2 → 0,5 na partii“. */
export function effectNumbers(r: Pick<EffectRow, 'measureLabel' | 'before' | 'now'>): string {
  if (r.before === null || r.now === null) return '';
  return `${r.measureLabel} ${cz1(r.before)} → ${cz1(r.now)} na partii`;
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  helps: 'vypadá to, že pomáhá',
  unclear: 'zatím nevíme',
  'no-effect': 'zatím nezabírá',
  'no-data': 'zatím nevíme',
};
