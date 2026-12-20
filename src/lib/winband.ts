// Posouzení pozice v trenažérech (koncovky, přehrání zlomu z partie) podle šance na výhru:
// winPct z rozboru enginu, 0–100 % z pohledu hráče. Jedna sada hranic, ať trenažéry mluví stejně.
import type { Color } from 'chess.js';
import type { Analysis } from './engine';
import { winPct } from './chessutil';

export const BAND = {
  /** pozice je vyhraná */
  won: 90,
  /** výhra je pořád na šachovnici – pod touto hranicí „výhra utekla“ */
  winning: 75,
  /** jasně lepší pozice */
  better: 65,
  /** jasně horší pozice (zrcadlo `better`) */
  worse: 35,
  /** pozice se kazí (u obrany) */
  slipping: 25,
  /** pozice je prohraná */
  lost: 8,
} as const;

/** Šance hráče `me` podle hlavní varianty rozboru; null, když rozbor žádnou variantu nemá. */
export function scoreFor(a: Analysis, me: Color): number | null {
  const line = a.lines[0];
  return line ? winPct(line.score, me) : null;
}
