// České skloňování po číslovce na jednom místě: 1 den · 2–4 dny · 0 a 5+ dní.
// Dřív si to každá obrazovka psala sama (`n < 5 ? 'dny' : 'dní'`) a zapomínala na nulu – odtud „0 dny“.

/** Tvar slova k počtu: `one` pro 1, `few` pro 2–4, `many` pro 0, 5 a víc (i pro necelá čísla). */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  return a === 1 ? one : a === 2 || a === 3 || a === 4 ? few : many;
}

/** Počet i se slovem: „1 den“, „3 dny“, „0 dní“. */
export function count(n: number, one: string, few: string, many: string): string {
  return `${n} ${plural(n, one, few, many)}`;
}

/** Nejčastější slova (1. pád po číslovce). */
export const dny = (n: number) => plural(n, 'den', 'dny', 'dní');
export const ulohy = (n: number) => plural(n, 'úloha', 'úlohy', 'úloh');
export const partie = (n: number) => plural(n, 'partie', 'partie', 'partií');
export const pozice = (n: number) => plural(n, 'pozice', 'pozice', 'pozic');
export const pokusy = (n: number) => plural(n, 'pokus', 'pokusy', 'pokusů');
export const vyhry = (n: number) => plural(n, 'výhra', 'výhry', 'výher');
export const remizy = (n: number) => plural(n, 'remíza', 'remízy', 'remíz');
export const prohry = (n: number) => plural(n, 'prohra', 'prohry', 'proher');
export const tydny = (n: number) => plural(n, 'týden', 'týdny', 'týdnů');
