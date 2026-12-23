// Přehled cvičení: na co které cvičení míří (typy přehlédnutí z partií), jak se jeho účinek dá změřit
// v partiích a které dlaždice v Tréninku ukázat hned a které schovat pod „Další“. Čistá logika.
import type { MistakeKind } from './coach';

/**
 * Na co cvičení míří: typ přehlédnutí z partií, nebo
 *  - 'propocet' – chyby zahrané po rozmyslu (ne ve spěchu): nedopočítaná varianta,
 *  - 'hrube'    – hrubé chyby celkově (obrana horších pozic).
 */
export type Target = MistakeKind | 'propocet' | 'hrube';

/**
 * Jak se účinek cvičení měří v partiích:
 *  - { kinds } – kolikrát na partii se objevily tyto typy přehlédnutí,
 *  - 'slow'    – chyby zahrané po rozmyslu (déle než 5 s) na partii se změřeným časem,
 *  - 'blunders' – hrubé chyby na partii,
 *  - null      – z partií se změřit nedá (zahájení, koncovky).
 */
export type Measure = { kinds: MistakeKind[] } | 'slow' | 'blunders' | null;

export interface Exercise {
  id: string;
  label: string;
  /** odkaz na cvičení */
  href: string;
  targets: Target[];
  measure: Measure;
  /** co se měří, slovy („nekryté figury“) */
  measureLabel: string;
}

const TACTIC_KINDS: MistakeKind[] = ['visici', 'vidlicka', 'sach', 'mat', 'zakladni-rada', 'prehlednuty-mat', 'prilezitost'];

export const EXERCISES: Exercise[] = [
  // Pozornost
  { id: 'chyby', label: 'Moje chyby', href: '#/trenink/chyby', targets: TACTIC_KINDS, measure: { kinds: TACTIC_KINDS }, measureLabel: 'taktická přehlédnutí' },
  { id: 'strazce', label: 'Strážce', href: '#/trenink/strazce', targets: ['visici', 'sach', 'mat'], measure: { kinds: ['visici', 'sach', 'mat'] }, measureLabel: 'nekryté figury, šachy a maty soupeře' },
  { id: 'jetu', label: 'Taktika, nebo klid?', href: '#/trenink/jetu', targets: ['prilezitost', 'prehlednuty-mat'], measure: { kinds: ['prilezitost', 'prehlednuty-mat'] }, measureLabel: 'přehlédnutá vlastní taktika' },
  { id: 'zmena', label: 'Co se změnilo?', href: '#/trenink/zmena', targets: ['visici', 'vidlicka', 'sach'], measure: { kinds: ['visici', 'vidlicka', 'sach'] }, measureLabel: 'nekryté figury, vidličky a šachy' },
  { id: 'sken', label: 'Rychlý sken', href: '#/trenink/sken', targets: ['visici'], measure: { kinds: ['visici'] }, measureLabel: 'nekryté figury' },
  // v partii s trenérem (není dlaždice): odhad soupeřovy odpovědi v rozhodující chvíli
  { id: 'kontrola', label: 'Kontrola před tahem', href: '#/hra', targets: ['visici', 'vidlicka', 'sach', 'mat'], measure: { kinds: ['visici', 'vidlicka', 'sach', 'mat'] }, measureLabel: 'přehlédnuté hrozby soupeře' },
  // Taktika a propočet
  { id: 'ulohy', label: 'Taktické úlohy', href: '#/ulohy', targets: ['prilezitost', 'vidlicka', 'prehlednuty-mat'], measure: { kinds: ['prilezitost', 'vidlicka', 'prehlednuty-mat'] }, measureLabel: 'přehlédnutá taktika' },
  { id: 'zapis', label: 'Zapiš celou variantu', href: '#/ulohy', targets: ['propocet'], measure: 'slow', measureLabel: 'chyby po rozmyslu' },
  { id: 'varianta', label: 'Celá varianta zpaměti', href: '#/trenink/propocet/varianta', targets: ['propocet'], measure: 'slow', measureLabel: 'chyby po rozmyslu' },
  { id: 'konec', label: 'Jak to skončí?', href: '#/trenink/propocet/konec', targets: ['propocet'], measure: 'slow', measureLabel: 'chyby po rozmyslu' },
  { id: 'propocet', label: 'Propočet', href: '#/trenink/propocet', targets: ['propocet', 'prilezitost', 'sach'], measure: 'slow', measureLabel: 'chyby po rozmyslu' },
  { id: 'bourka', label: 'Bouřka úloh', href: '#/trenink/bourka', targets: ['prilezitost', 'vidlicka'], measure: { kinds: ['prilezitost', 'vidlicka'] }, measureLabel: 'přehlédnutá taktika' },
  { id: 'datel', label: 'Woodpecker', href: '#/trenink/datel', targets: ['prilezitost', 'vidlicka'], measure: { kinds: ['prilezitost', 'vidlicka'] }, measureLabel: 'přehlédnutá taktika' },
  // Strategie
  { id: 'kurz', label: 'Kurz', href: '#/kurz', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  { id: 'plany', label: 'Vyber plán', href: '#/trenink/plany', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  { id: 'najdi-plan', label: 'Plány mistrů', href: '#/trenink/najdi-plan', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  { id: 'hodnoceni', label: 'Hodnocení pozice', href: '#/trenink/hodnoceni', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  { id: 'typicke', label: 'Typické pozice', href: '#/trenink/typicke', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  { id: 'hadej', label: 'Hádej tah', href: '#/trenink/hadej', targets: ['pozicni'], measure: { kinds: ['pozicni'] }, measureLabel: 'strategické chyby' },
  // Zahájení a koncovky
  { id: 'repertoar', label: 'Zahájení', href: '#/trenink/repertoar', targets: [], measure: null, measureLabel: '' },
  { id: 'koncovky', label: 'Koncovky', href: '#/trenink/koncovky', targets: [], measure: null, measureLabel: '' },
  { id: 'technika', label: 'Technika', href: '#/trenink/technika', targets: [], measure: null, measureLabel: '' },
  { id: 'obrana', label: 'Ubraň horší pozici', href: '#/trenink/obrana', targets: ['hrube'], measure: 'blunders', measureLabel: 'hrubé chyby' },
];

/** typ přehlédnutí krátce (do vět a doporučení) */
export const KIND_SHORT: Record<MistakeKind, string> = {
  visici: 'figury bez ochrany',
  vidlicka: 'soupeřovy vidličky',
  sach: 'soupeřovy šachy',
  mat: 'mat od soupeře',
  'zakladni-rada': 'mat na základní řadě',
  'prehlednuty-mat': 'přehlédnutý vlastní mat',
  prilezitost: 'nevyužitá vlastní taktika',
  pozicni: 'strategické chyby',
};

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);

/** Cvičení podle odkazu dlaždice (bez parametrů za „?“); úlohy s filtrem jsou pořád „ulohy“. */
export function exerciseByHref(href: string): Exercise | undefined {
  const path = href.split('?')[0];
  return EXERCISES.find((e) => e.id !== 'zapis' && e.id !== 'kontrola' && e.href === path);
}

/**
 * Slabiny hráče jako cíle cvičení: nejčastější typy přehlédnutí (nejvýš tři, každý aspoň 2× za poslední
 * měsíce) a propočet, když hráč chybuje hlavně po rozmyslu (méně než čtvrtina chyb ve spěchu).
 */
export function weaknessTargets(kinds: { kind: MistakeKind; n: number }[], hastePct: number | null): Target[] {
  const out: Target[] = kinds.filter((k) => k.n >= 2).slice(0, 3).map((k) => k.kind);
  if (hastePct !== null && hastePct < 25) out.push('propocet');
  return out;
}

/** Míří cvičení na některou ze slabin? */
export function targetsWeakness(id: string, weak: Target[]): boolean {
  const e = exerciseById(id);
  return !!e && e.targets.some((t) => weak.includes(t));
}

export interface TileLayout<T> {
  /** dlaždice vidět hned (doporučená první) */
  main: T[];
  /** dlaždice pod „Další“ */
  rest: T[];
  /** id cvičení, která jsou pod „Další“ jen proto, že je hráč nepoužívá a nemíří na jeho slabiny */
  hidden: string[];
}

/**
 * Rozdělení dlaždic skupiny: doporučená (`pick`) je vždy první a vždy vidět. Dalších `shown − 1` míst
 * dostanou jen cvičení, která hráč používá nebo která míří na jeho slabiny; ostatní jdou pod „Další“
 * (nikdy nezmizí úplně). Dokud slabiny neznáme (`active` = false), platí původní pořadí, a když hráč
 * zapne „Ukazovat všechna cvičení“ (`showAll`), je vidět všechno. Cvičení, na která odkazuje dnešní plán, by měla
 * být `relevant` a `prefer` (dostanou volné místo dřív než ostatní).
 */
export function arrangeTiles<T extends { href: string }>(
  tiles: T[],
  pick: string,
  o: { showAll: boolean; active: boolean; relevant: (id: string) => boolean; shown?: number; prefer?: (id: string) => boolean },
): TileLayout<T> {
  const shown = o.shown ?? 2;
  const path = (h: string) => h.split('?')[0];
  const i = tiles.findIndex((t) => path(t.href) === path(pick));
  const ordered = i > 0 ? [tiles[i], ...tiles.slice(0, i), ...tiles.slice(i + 1)] : [...tiles];
  if (o.showAll) return { main: ordered, rest: [], hidden: [] };
  if (!o.active) return { main: ordered.slice(0, shown), rest: ordered.slice(shown), hidden: [] };
  const idOf = (t: T) => exerciseByHref(t.href)?.id ?? path(t.href);
  const [first, ...rest0] = ordered;
  // cvičení z dnešního plánu (`prefer`) dostanou volná místa jako první
  const others = o.prefer ? [...rest0.filter((t) => o.prefer!(idOf(t))), ...rest0.filter((t) => !o.prefer!(idOf(t)))] : rest0;
  const main = first ? [first] : [];
  const rest: T[] = [];
  const hidden: string[] = [];
  for (const t of others) {
    const ok = o.relevant(idOf(t));
    if (ok && main.length < shown) main.push(t);
    else {
      rest.push(t);
      if (!ok) hidden.push(idOf(t));
    }
  }
  return { main, rest, hidden };
}
