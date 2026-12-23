// Pozornost podrobněji (0.68): co přesně hráč v partiích přehlíží, jestli se to zlepšuje a jak to souvisí s časem.
// Dovednost Pozornost (lib/skills) říká jen „kolik hrubých chyb na partii“. Tady se z uložených chyb pozná typ
// přehlédnutí a podle něj se vybere cvičení; z posledních partií se spočítá trend. Čistá logika.
import type { MistakeKind } from './coach';
import { rateChange, MIN_GAMES, type Direction } from './significance';

export type OversightGroup = 'figura' | 'hrozba' | 'sance' | 'pozice';

export const OVERSIGHT: Record<OversightGroup, { label: string; kinds: MistakeKind[]; what: string; drill: { href: string; label: string } }> = {
  figura: {
    label: 'Nechaná figura',
    kinds: ['visici'],
    what: 'necháváš figury bez krytí nebo je stavíš na napadené pole',
    drill: { href: '#/trenink/strazce', label: 'Strážce' },
  },
  hrozba: {
    label: 'Soupeřova hrozba',
    kinds: ['vidlicka', 'sach', 'mat', 'zakladni-rada'],
    what: 'přehlížíš, co soupeř svým tahem hrozí – vidličku, šach nebo mat',
    drill: { href: '#/trenink/zmena', label: 'Co se změnilo?' },
  },
  sance: {
    label: 'Promarněná šance',
    kinds: ['prilezitost', 'prehlednuty-mat'],
    what: 'míjíš vlastní taktické šance, které v pozici byly',
    drill: { href: '#/trenink/jetu', label: 'Taktika, nebo klid?' },
  },
  pozice: {
    label: 'Poziční chyba',
    kinds: ['pozicni'],
    what: 'chybuješ spíš plánem než přehlédnutím',
    drill: { href: '#/trenink/plany', label: 'Vyber plán' },
  },
};
const GROUP_IDS = Object.keys(OVERSIGHT) as OversightGroup[];
export const groupOfKind = (k: MistakeKind | undefined): OversightGroup | null => GROUP_IDS.find((g) => k && OVERSIGHT[g].kinds.includes(k)) ?? null;

/** kolik dní zpět se chyby berou a kolik jich je potřeba, aby šlo mluvit o typu */
export const OVERSIGHT_DAYS = 60;
export const OVERSIGHT_MIN = 12;
/** čtyři skupiny se testují naráz – přísnější hranice než 2 směrodatné chyby (druhá kontrola, S5) */
export const OVERSIGHT_Z = 2.5;

export interface OversightProfile {
  /** chyb se známým typem v okně */
  n: number;
  /** počítá se jen z partií proti lidem? (jinak ze všech) */
  human: boolean;
  groups: { id: OversightGroup; n: number; share: number }[];
  /** skupina, které je prokazatelně víc, než kdyby byly chyby rozložené rovnoměrně; null = žádná nevyčnívá */
  dominant: OversightGroup | null;
}

interface MistakeLike {
  kind?: MistakeKind;
  added: string;
  source: 'hra' | 'online' | 'import';
}

const dayBefore = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

/**
 * Jaký typ chyb hráč dělá. Přednost mají chyby z partií proti lidem (online, Lichess, Chess.com), když jich je
 * dost; jinak všechny. „Vyčnívá“ skupina, jejíž podíl je aspoň 2 směrodatné chyby nad čtvrtinou (rovnoměrné
 * rozložení do čtyř skupin) – jinak by při šesti chybách vyhrála ta, která má náhodou tři.
 */
export function oversightProfile(mistakes: MistakeLike[], today: string, days = OVERSIGHT_DAYS): OversightProfile {
  const from = dayBefore(today, days);
  const recent = mistakes.filter((m) => m.added >= from && groupOfKind(m.kind));
  const people = recent.filter((m) => m.source !== 'hra');
  const human = people.length >= OVERSIGHT_MIN;
  const list = human ? people : recent;
  const n = list.length;
  const groups = GROUP_IDS.map((id) => {
    const k = list.filter((m) => groupOfKind(m.kind) === id).length;
    return { id, n: k, share: n ? k / n : 0 };
  }).sort((a, b) => b.n - a.n);
  const base = 1 / GROUP_IDS.length;
  const top = groups[0];
  const dominant = n >= OVERSIGHT_MIN && top.share - base >= OVERSIGHT_Z * Math.sqrt((base * (1 - base)) / n) ? top.id : null;
  return { n, human, groups, dominant };
}

interface GameLike {
  date: string;
  blunders: number;
  source: 'hra' | 'online' | 'import';
  mode?: 'coach' | 'real';
}

export interface AttentionTrend {
  human: boolean;
  /** posledních `n` partií a kolik hrubých chyb na partii */
  now: { n: number; rate: number };
  /** předchozích stejně mnoho partií (null = není s čím srovnat) */
  before: { n: number; rate: number } | null;
  /** −1 = hrubých chyb prokazatelně ubylo, 1 = přibylo, 0 = nedá se říct */
  dir: Direction;
}

/** Trend hrubých chyb: posledních 10 partií proti deseti předchozím (jen partie bez pomoci, přednostně proti lidem). */
export function attentionTrend(history: GameLike[], window = 10): AttentionTrend | null {
  const people = history.filter((g) => g.source !== 'hra');
  const human = people.length >= MIN_GAMES;
  const list = human ? people : history.filter((g) => g.mode === 'real' || g.source !== 'hra');
  if (list.length < MIN_GAMES) return null;
  const nowG = list.slice(-window);
  const beforeG = list.slice(-2 * window, -window);
  const sum = (xs: GameLike[]) => xs.reduce((a, g) => a + g.blunders, 0);
  const now = { n: nowG.length, rate: sum(nowG) / nowG.length };
  const before = beforeG.length >= MIN_GAMES ? { n: beforeG.length, rate: sum(beforeG) / beforeG.length } : null;
  const dir = before ? rateChange({ events: sum(beforeG), n: beforeG.length }, { events: sum(nowG), n: nowG.length }) : 0;
  return { human, now, before, dir };
}

const cz1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Jedna věta o trendu: „1,2 hrubé chyby na partii – méně než dřív (2,1).“ */
export function trendText(t: AttentionTrend): string {
  const who = t.human ? 'proti lidem' : 'bez pomoci';
  const head = `${cz1(t.now.rate)} hrubé chyby na partii (posledních ${t.now.n} partií ${who})`;
  if (!t.before) return `${head}. Na srovnání s dřívějškem zatím nemám dost partií.`;
  if (t.dir === -1) return `${head} – prokazatelně méně než v předchozích ${t.before.n} (${cz1(t.before.rate)}). Jde to dobrým směrem.`;
  if (t.dir === 1) return `${head} – prokazatelně víc než v předchozích ${t.before.n} (${cz1(t.before.rate)}).`;
  return `${head}; v předchozích ${t.before.n} to bylo ${cz1(t.before.rate)}. Rozdíl je v mezích běžného kolísání.`;
}

/** Věta o typu chyb a cvičení, které k němu patří; null = žádný typ nevyčnívá. */
export function oversightText(p: OversightProfile): { text: string; drill: { href: string; label: string } } | null {
  if (!p.dominant) return null;
  const g = OVERSIGHT[p.dominant];
  const top = p.groups[0];
  return {
    text: `Nejčastěji ${g.what}: ${top.n} z ${p.n} chyb za poslední dva měsíce${p.human ? ' v partiích proti lidem' : ''}.`,
    drill: g.drill,
  };
}
