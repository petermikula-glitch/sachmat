// Jedna fronta opakování (0.45): co má hráč dnes zopakovat, ze všech míst, kde aplikace opakování plánuje –
// chyby z partií, splněné lekce kurzu, lekce čekající na potvrzení, varianty zahájení a zkažené úlohy.
// Každé místo si dál plánuje opakování po svém (chyby FSRS, lekce 3/10/30 dní, varianty krabičky); tady se jen
// sečtou do jednoho přehledu, aby hráč nemusel obcházet pět obrazovek. Čistá logika.

export type QueueKind = 'chyby' | 'lekce' | 'potvrzeni' | 'zahajeni' | 'ulohy';

export interface QueueItem {
  kind: QueueKind;
  label: string;
  /** kolik položek čeká */
  n: number;
  href: string;
  /** odhad minut na všechny */
  minutes: number;
}

export interface QueueInput {
  /** pozice z Mých chyb, které jsou dnes na řadě */
  mistakesDue: number;
  /** splněné lekce s opakováním na řadě (od nejstarší) */
  lessonReviews: { id: string; title: string }[];
  /** lekce s jedním úspěšným testem, které jde dnes potvrdit */
  lessonConfirms: { id: string; title: string }[];
  /** už trénované varianty zahájení, které jsou dnes na řadě */
  openingsDue: number;
  /** zkažené úlohy, které se mají vrátit */
  puzzlesDue: number;
}

const word = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

/** Fronta od nejdůležitějšího: vlastní chyby z partií, pak kurz, zahájení a úlohy. Prázdné řádky vynechá. */
export function reviewQueue(q: QueueInput): QueueItem[] {
  const out: QueueItem[] = [];
  if (q.mistakesDue > 0)
    out.push({ kind: 'chyby', label: `${q.mistakesDue} ${word(q.mistakesDue, 'pozice', 'pozice', 'pozic')} z tvých partií`, n: q.mistakesDue, href: '#/trenink/chyby', minutes: Math.max(1, Math.round(q.mistakesDue * 0.8)) });
  if (q.lessonReviews.length) {
    const first = q.lessonReviews[0];
    out.push({
      kind: 'lekce',
      label: q.lessonReviews.length === 1 ? `Lekce: ${first.title}` : `${q.lessonReviews.length} ${word(q.lessonReviews.length, 'lekce', 'lekce', 'lekcí')} kurzu (první: ${first.title})`,
      n: q.lessonReviews.length,
      href: `#/kurz/${first.id}/opakovani`,
      minutes: q.lessonReviews.length * 3,
    });
  }
  if (q.lessonConfirms.length) {
    const first = q.lessonConfirms[0];
    out.push({
      kind: 'potvrzeni',
      label: q.lessonConfirms.length === 1 ? `Potvrdit lekci: ${first.title}` : `Potvrdit ${q.lessonConfirms.length} ${word(q.lessonConfirms.length, 'lekci', 'lekce', 'lekcí')} (první: ${first.title})`,
      n: q.lessonConfirms.length,
      href: `#/kurz/${first.id}`,
      minutes: q.lessonConfirms.length * 8,
    });
  }
  if (q.openingsDue > 0)
    out.push({ kind: 'zahajeni', label: `${q.openingsDue} ${word(q.openingsDue, 'varianta', 'varianty', 'variant')} zahájení`, n: q.openingsDue, href: '#/trenink/repertoar', minutes: q.openingsDue * 2 });
  if (q.puzzlesDue > 0)
    out.push({ kind: 'ulohy', label: `${q.puzzlesDue} ${word(q.puzzlesDue, 'zkažená úloha', 'zkažené úlohy', 'zkažených úloh')}`, n: q.puzzlesDue, href: '#/ulohy?filtr=vse', minutes: Math.max(1, Math.round(q.puzzlesDue * 0.75)) });
  return out;
}

export function queueTotal(items: QueueItem[]): { n: number; minutes: number } {
  return { n: items.reduce((a, i) => a + i.n, 0), minutes: items.reduce((a, i) => a + i.minutes, 0) };
}

/** Kolik zkažených úloh se má vrátit: mají chybu a jejich pořadí už přišlo na řadu. */
export function puzzlesDue(progress: Record<string, { fail?: number; due?: number }>, counter: number): number {
  let n = 0;
  for (const p of Object.values(progress)) if (p && (p.fail ?? 0) > 0 && (p.due ?? 0) <= counter) n++;
  return n;
}

/** Kolik už trénovaných variant zahájení je dnes na řadě (nové, ještě netrénované varianty opakováním nejsou). */
export function openingsDue(cards: Record<string, { due?: string }>, today: string): number {
  let n = 0;
  for (const c of Object.values(cards)) if (c && typeof c.due === 'string' && c.due <= today) n++;
  return n;
}
