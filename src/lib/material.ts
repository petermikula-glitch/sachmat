// Sebraný materiál: které figury kdo sebral a kdo vede o kolik (pěšec 1, jezdec a střelec 3, věž 5, dáma 9).

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const START_COUNT: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
// Figury, které sebral bílý, jsou černé a naopak. U+FE0E drží textovou podobu znaku – hlavně pěšce,
// kterého by iPhone jinak nakreslil jako barevný obrázek jiné velikosti než ostatní figury.
const T = '\uFE0E';
const GLYPH: Record<'w' | 'b', Record<string, string>> = {
  w: { q: '♛' + T, r: '♜' + T, b: '♝' + T, n: '♞' + T, p: '♟' + T },
  b: { q: '♕' + T, r: '♖' + T, b: '♗' + T, n: '♘' + T, p: '♙' + T },
};

export interface Material {
  /** rozdíl materiálu z pohledu bílého (kladné = bílý má víc) */
  diff: number;
  /** sebrané figury jako znaky, od dámy po pěšce: taken.w sebral bílý */
  taken: { w: string; b: string };
  /** kolik figur kdo sebral */
  count: { w: number; b: number };
}

/** Sebraný materiál z pozice (FEN). Proměněný pěšec se počítá jako sebraný pěšec – figur navíc si nevšímá. */
export function materialOf(fen: string): Material {
  const cnt: Record<'w' | 'b', Record<string, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase();
    if (t in VALUE) cnt[ch === t ? 'b' : 'w'][t]++;
  }
  const sum = (c: Record<string, number>) => Object.entries(c).reduce((s, [t, n]) => s + VALUE[t] * n, 0);
  const lost = (side: 'w' | 'b', t: string) => Math.max(0, START_COUNT[t] - cnt[side][t]);
  const taken = (by: 'w' | 'b') => {
    const other = by === 'w' ? 'b' : 'w';
    return Object.keys(START_COUNT)
      .map((t) => GLYPH[by][t].repeat(lost(other, t)))
      .join('');
  };
  const count = (by: 'w' | 'b') => Object.keys(START_COUNT).reduce((n, t) => n + lost(by === 'w' ? 'b' : 'w', t), 0);
  return { diff: sum(cnt.w) - sum(cnt.b), taken: { w: taken('w'), b: taken('b') }, count: { w: count('w'), b: count('b') } };
}
