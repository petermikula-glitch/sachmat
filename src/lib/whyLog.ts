// Deník přehlédnutí: u nejhorší chyby z partie se hráč jedním ťuknutím vyjádří, PROČ se stala. Rozbor motorem
// pozná, co hráč přehlédl (visící figura, vidlička); proč – jestli hrozbu neviděl, nebo viděl a přepočítal se –
// ví jen on. Čistá logika bez úložiště.

export type WhyCause = 'hrozba' | 'propocet' | 'plan' | 'spech' | 'nevedel';

export const WHY_CAUSES: { id: WhyCause; label: string; short: string; drill: { href: string; label: string } }[] = [
  { id: 'hrozba', label: 'Neviděl jsem, co soupeř hrozí', short: 'neviděná hrozba', drill: { href: '#/trenink/zmena', label: 'Co se změnilo?' } },
  { id: 'propocet', label: 'Viděl jsem to, ale spočítal jsem to špatně', short: 'špatný propočet', drill: { href: '#/trenink/propocet/varianta', label: 'Celá varianta zpaměti' } },
  { id: 'plan', label: 'Hleděl jsem jen na svůj plán', short: 'jen vlastní plán', drill: { href: '#/trenink/strazce', label: 'Strážce' } },
  { id: 'spech', label: 'Spěchal jsem', short: 'spěch', drill: { href: '#/trenink/zasady', label: 'Moje zásady' } },
  { id: 'nevedel', label: 'Nevěděl jsem, co hrát', short: 'nevěděl jsem, co hrát', drill: { href: '#/trenink/plany', label: 'Vyber plán' } },
];

/** odpověď u jedné chyby: příčina (nebo přeskočeno) a den */
export interface WhyEntry {
  c: WhyCause | 'skip';
  at: string;
}
export type WhyLog = Record<string, WhyEntry>;

interface MistakeLike {
  id: string;
  cls: string;
  added: string;
  source: string;
}

/** jak staré chyby se ještě ptáme (po týdnu si hráč důvod nepamatuje) */
export const WHY_ASK_DAYS = 7;
/** okno pro souhrn */
export const WHY_DAYS = 60;
/** od kolika odpovědí se říká, co převažuje */
export const WHY_MIN = 6;

const dayBefore = (today: string, days: number) => new Date(new Date(today + 'T12:00:00').getTime() - days * 86_400_000).toISOString().slice(0, 10);

/**
 * Na kterou chybu se zeptat: nejnovější nezodpovězená z partie (ne z úloh a cvičení) za poslední týden, hrubé
 * chyby napřed. Nejvýš jedna otázka naráz; přeskočená se už nenabízí.
 */
export function nextWhy<T extends MistakeLike>(mistakes: T[], log: WhyLog, today: string): T | null {
  const from = dayBefore(today, WHY_ASK_DAYS);
  const open = mistakes.filter((m) => !log[m.id] && m.added >= from && m.added <= today && (m.source === 'hra' || m.source === 'online' || m.source === 'import'));
  if (!open.length) return null;
  return [...open].sort((a, b) => (b.added > a.added ? 1 : b.added < a.added ? -1 : 0) || (a.cls === 'blunder' ? -1 : 1) - (b.cls === 'blunder' ? -1 : 1))[0];
}

export interface WhySummary {
  /** odpovědi s příčinou (bez přeskočených) v okně */
  n: number;
  counts: { id: WhyCause; n: number }[];
  /** nejčastější příčina, když je odpovědí dost a je jasně navrch (aspoň o dvě víc než druhá) */
  top: WhyCause | null;
}

export function whySummary(log: WhyLog, today: string, days = WHY_DAYS): WhySummary {
  const from = dayBefore(today, days);
  const rows = Object.values(log).filter((e) => e && e.c !== 'skip' && typeof e.at === 'string' && e.at >= from);
  const counts = WHY_CAUSES.map((c) => ({ id: c.id, n: rows.filter((e) => e.c === c.id).length })).sort((a, b) => b.n - a.n);
  const n = rows.length;
  const top = n >= WHY_MIN && counts[0].n - counts[1].n >= 2 ? counts[0].id : null;
  return { n, counts, top };
}

/** Věta pro kartu Pozornost; null, dokud není žádná odpověď. */
export function whyText(s: WhySummary): { text: string; drill?: { href: string; label: string } } | null {
  if (!s.n) return null;
  const name = (id: WhyCause) => WHY_CAUSES.find((c) => c.id === id)!;
  const list = s.counts
    .filter((c) => c.n)
    .map((c) => `${c.n}× ${name(c.id).short}`)
    .join(', ');
  const head = `Podle tvých odpovědí u ${s.n} ${s.n === 1 ? 'chyby' : 'chyb'} za poslední dva měsíce: ${list}.`;
  if (s.top) return { text: `${head} Nejčastěji: ${name(s.top).short}.`, drill: name(s.top).drill };
  if (s.n < WHY_MIN) return { text: `${head} Na závěr je to zatím málo – stačí ${WHY_MIN} odpovědí.` };
  return { text: `${head} Žádná příčina zatím jasně nepřevažuje.` };
}
