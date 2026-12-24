// Průběžné hodnocení partie slovy: číslo z motoru („+1,2“) hráči do 1600 moc neřekne, „stojíš lépe“ ano.
import type { Score } from './engine';

export interface EvalWord {
  /** číslo z pohledu hráče: „+1,2“, „−0,4“, „M3“ */
  num: string;
  /** slovní hodnocení z pohledu hráče */
  word: string;
  tone: 'good' | 'bad' | 'even';
}

/** hranice v pěšcích: do 0,5 vyrovnané, do 1,5 mírně, do 3,5 lepší/horší, do 7 o hodně, dál rozhodnuto.
 *  Slova jsou krátká schválně: stojí ve stavovém řádku telefonu vedle stavu partie a hodnocení posledního tahu. */
const STEPS: [number, string, string][] = [
  [1.5, 'mírně lepší', 'mírně horší'],
  [3.5, 'lepší', 'horší'],
  [7, 'o hodně lepší', 'o hodně horší'],
  [Infinity, 'vyhrané', 'prohrané'],
];

/** Hodnocení pozice z pohledu hráče (motor ho udává z pohledu bílého). */
export function evalWord(score: Score, myColor: 'w' | 'b'): EvalWord {
  const side = myColor === 'w' ? 1 : -1;
  if (score.mate !== undefined) {
    const m = score.mate * side;
    if (m > 0) return { num: `M${m}`, word: m === 1 ? 'mat jedním tahem' : `mat do ${m} tahů`, tone: 'good' };
    if (m < 0) return { num: `−M${-m}`, word: m === -1 ? 'hrozí mat jedním tahem' : `hrozí mat do ${-m} tahů`, tone: 'bad' };
    return { num: '0', word: 'mat', tone: 'even' };
  }
  const v = ((score.cp ?? 0) * side) / 100;
  const num = `${v > 0.04 ? '+' : v < -0.04 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`;
  const a = Math.abs(v);
  if (a < 0.5) return { num, word: 'vyrovnané', tone: 'even' };
  const step = STEPS.find(([limit]) => a < limit)!;
  return v > 0 ? { num, word: step[1], tone: 'good' } : { num, word: step[2], tone: 'bad' };
}

/**
 * Body pro malý graf průběhu: šance hráče na výhru (0–100) v posledních `last` pozicích.
 * `whiteWin` jsou šance bílého po každém půltahu (null = neznámé, vynechá se). Vrací [pořadí 0…1, šance].
 */
export function trailPoints(whiteWin: (number | null)[], myColor: 'w' | 'b', last = 30): [number, number][] {
  const from = Math.max(0, whiteWin.length - last);
  const span = Math.max(1, whiteWin.length - 1 - from);
  const out: [number, number][] = [];
  for (let i = from; i < whiteWin.length; i++) {
    const w = whiteWin[i];
    if (w === null || w === undefined) continue;
    out.push([(i - from) / span, myColor === 'w' ? w : 100 - w]);
  }
  return out;
}
