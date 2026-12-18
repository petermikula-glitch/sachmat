// Hodnocení pozice „lidskýma očima“: materiál, aktivita figur, bezpečnost krále, pěšcová struktura,
// volní pěšci a vývin. Engine řekne kdo stojí lépe, tady se vysvětluje proč (podle Silmanových nerovnováh).
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type FactorId = 'material' | 'activity' | 'king' | 'structure' | 'passed' | 'development';

export const FACTORS: { id: FactorId; label: string }[] = [
  { id: 'material', label: 'Materiál' },
  { id: 'activity', label: 'Aktivita figur' },
  { id: 'king', label: 'Bezpečnost krále' },
  { id: 'structure', label: 'Pěšcová struktura' },
  { id: 'passed', label: 'Volný pěšec' },
  { id: 'development', label: 'Vývin' },
];

export interface Factor {
  id: FactorId;
  label: string;
  /** výhoda bílého v „pěšcích“ (záporné = černý) */
  diff: number;
  /** vysvětlení (prázdné, když je faktor vyrovnaný) */
  text: string;
}

const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NOM: Record<PieceSymbol, string> = { p: 'pěšec', n: 'jezdec', b: 'střelec', r: 'věž', q: 'dáma', k: 'král' };
const SIDE: Record<Color, string> = { w: 'Bílý', b: 'Černý' };
const SIDE_GEN: Record<Color, string> = { w: 'bílého', b: 'černého' };
const FILES = 'abcdefgh';

function board(c: Chess) {
  const out: { sq: Square; type: PieceSymbol; color: Color }[] = [];
  for (const row of c.board()) for (const p of row) if (p) out.push({ sq: p.square, type: p.type, color: p.color });
  return out;
}

/** Počet tahů strany `color` (pro stranu, která není na tahu, přes „prázdný tah“). */
function mobility(fen: string, color: Color): number {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  try {
    const c = new Chess(parts.join(' '), { skipValidation: true });
    // pěšcové tahy počítáme méně – aktivita je hlavně o figurách
    return c.moves({ verbose: true }).reduce((s, m) => s + (m.piece === 'p' ? 0.3 : m.piece === 'k' ? 0.2 : 1), 0);
  } catch {
    return 0;
  }
}

function pawnFiles(pieces: ReturnType<typeof board>, color: Color): number[][] {
  const files: number[][] = Array.from({ length: 8 }, () => []);
  for (const p of pieces) if (p.type === 'p' && p.color === color) files[FILES.indexOf(p.sq[0])].push(+p.sq[1]);
  return files;
}

function isPassed(sq: Square, color: Color, enemyFiles: number[][]): boolean {
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1];
  for (const ff of [f - 1, f, f + 1]) {
    if (ff < 0 || ff > 7) continue;
    for (const er of enemyFiles[ff]) if (color === 'w' ? er > r : er < r) return false;
  }
  return true;
}

interface SideInfo {
  material: number;
  mobility: number;
  isolated: Square[];
  doubled: string[];
  passed: { sq: Square; adv: number }[];
  kingScore: number;
  kingNote: string;
  undeveloped: string[];
}

function sideInfo(c: Chess, fen: string, pieces: ReturnType<typeof board>, color: Color): SideInfo {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const mine = pieces.filter((p) => p.color === color);
  let material = mine.reduce((s, p) => s + VAL[p.type], 0);
  if (mine.filter((p) => p.type === 'b').length >= 2) material += 0.5;
  const files = pawnFiles(pieces, color);
  const enemyFiles = pawnFiles(pieces, enemy);
  const isolated: Square[] = [];
  const doubled: string[] = [];
  const passed: { sq: Square; adv: number }[] = [];
  files.forEach((ranks, f) => {
    if (ranks.length > 1) doubled.push(FILES[f]);
    const neighbours = (files[f - 1]?.length ?? 0) + (files[f + 1]?.length ?? 0);
    for (const r of ranks) {
      const sq = `${FILES[f]}${r}` as Square;
      if (!neighbours) isolated.push(sq);
      if (isPassed(sq, color, enemyFiles)) passed.push({ sq, adv: color === 'w' ? r - 2 : 7 - r });
    }
  });

  // bezpečnost krále: pěšcový kryt, otevřené sloupce u krále, útočníci kolem krále
  const king = mine.find((p) => p.type === 'k')!;
  const kf = FILES.indexOf(king.sq[0]);
  const kr = +king.sq[1];
  const dir = color === 'w' ? 1 : -1;
  let shield = 0;
  const open: string[] = [];
  for (const f of [kf - 1, kf, kf + 1]) {
    if (f < 0 || f > 7) continue;
    if (files[f].some((r) => (r - kr) * dir >= 1 && (r - kr) * dir <= 2)) shield++;
    if (!files[f].length) open.push(FILES[f]);
  }
  let attacks = 0;
  for (let df = -1; df <= 1; df++)
    for (let dr = -1; dr <= 1; dr++) {
      const f = kf + df;
      const r = kr + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      attacks += c.attackers(`${FILES[f]}${r}` as Square, enemy).filter((a) => c.get(a)?.type !== 'p').length;
    }
  const enemyQueen = pieces.some((p) => p.type === 'q' && p.color === enemy);
  const heavy = enemyQueen ? 1 : 0.4;
  const center = (kf >= 2 && kf <= 5) && enemyQueen;
  const kingScore = heavy * (shield * 0.25 - open.length * 0.3 - attacks * 0.15 - (center && pieces.length > 20 ? 0.4 : 0));
  const notes: string[] = [];
  if (open.length && enemyQueen) notes.push(`otevřený sloupec ${open.join(', ')} u krále`);
  if (shield <= 1 && enemyQueen) notes.push('málo pěšců před králem');
  if (attacks >= 3) notes.push('soupeřovy figury míří na pole kolem krále');
  if (center && pieces.length > 20) notes.push('král zůstal ve středu');

  // vývin: lehké figury na výchozích polích (jen dokud jsou na desce dámy)
  const undeveloped: string[] = [];
  const back = color === 'w' ? '1' : '8';
  if (pieces.some((p) => p.type === 'q')) {
    for (const p of mine) {
      if (p.type === 'n' && ['b', 'g'].includes(p.sq[0]) && p.sq[1] === back) undeveloped.push(`${p.type === 'n' ? 'J' : 'S'}${p.sq}`);
      if (p.type === 'b' && ['c', 'f'].includes(p.sq[0]) && p.sq[1] === back) undeveloped.push(`S${p.sq}`);
    }
  }
  return {
    material,
    mobility: mobility(fen, color),
    isolated,
    doubled,
    passed,
    kingScore,
    kingNote: notes.join(', '),
    undeveloped,
  };
}

function better(diff: number): Color {
  return diff >= 0 ? 'w' : 'b';
}

/** Rozbor faktorů pozice. */
export function analyseFactors(fen: string): Factor[] {
  const c = new Chess(fen);
  const pieces = board(c);
  const W = sideInfo(c, fen, pieces, 'w');
  const B = sideInfo(c, fen, pieces, 'b');
  const out: Factor[] = [];

  // materiál
  const md = W.material - B.material;
  let mt = '';
  if (Math.abs(md) >= 0.5) {
    const s = better(md);
    const n = Math.abs(md);
    const what = n === 0.5 ? 'dvojici střelců' : n < 1.5 ? 'pěšce navíc' : n < 2.5 ? 'kvalitu nebo dva pěšce navíc' : `materiál navíc (asi ${Math.round(n)} ${Math.round(n) >= 5 ? 'pěšců' : 'pěšce'})`;
    mt = `${SIDE[s]} má ${what}.`;
  }
  out.push({ id: 'material', label: 'Materiál', diff: md, text: mt });

  // aktivita
  const ad = (W.mobility - B.mobility) * 0.06;
  out.push({
    id: 'activity',
    label: 'Aktivita figur',
    diff: ad,
    text:
      Math.abs(ad) >= 0.3
        ? `Figury ${SIDE_GEN[better(ad)]} jsou aktivnější (${Math.round(Math.max(W.mobility, B.mobility))} : ${Math.round(Math.min(W.mobility, B.mobility))} tahů).`
        : '',
  });

  // král
  const kd = W.kingScore - B.kingScore;
  const weak = kd >= 0 ? B : W;
  out.push({
    id: 'king',
    label: 'Bezpečnost krále',
    diff: kd,
    text:
      Math.abs(kd) >= 0.3
        ? `${kd >= 0 ? 'Černý' : 'Bílý'} král je méně bezpečný${weak.kingNote ? `: ${weak.kingNote}` : ''}.`
        : '',
  });

  // struktura
  const sw = -0.3 * W.isolated.length - 0.25 * W.doubled.length;
  const sb = -0.3 * B.isolated.length - 0.25 * B.doubled.length;
  const sd = sw - sb;
  const worse = sd >= 0 ? B : W;
  const wn = sd >= 0 ? 'Černý' : 'Bílý';
  const bits = [
    worse.isolated.length ? `izolovaného pěšce na ${worse.isolated.join(', ')}` : '',
    worse.doubled.length ? `zdvojené pěšce na sloupci ${worse.doubled.join(', ')}` : '',
  ].filter(Boolean);
  out.push({
    id: 'structure',
    label: 'Pěšcová struktura',
    diff: sd,
    text: Math.abs(sd) >= 0.25 && bits.length ? `${wn} má ${bits.join(' a ')}.` : '',
  });

  // volní pěšci
  const pv = (x: SideInfo) => x.passed.reduce((s, p) => s + 0.3 + 0.12 * p.adv, 0);
  const pd = pv(W) - pv(B);
  const pside = pd >= 0 ? W : B;
  out.push({
    id: 'passed',
    label: 'Volný pěšec',
    diff: pd,
    text:
      Math.abs(pd) >= 0.3 && pside.passed.length
        ? `${SIDE[better(pd)]} má volného pěšce na ${pside.passed.map((p) => p.sq).join(', ')}.`
        : '',
  });

  // vývin
  const dd = -0.3 * W.undeveloped.length + 0.3 * B.undeveloped.length;
  const lag = dd >= 0 ? B : W;
  out.push({
    id: 'development',
    label: 'Vývin',
    diff: dd,
    text: Math.abs(dd) >= 0.3 ? `${dd >= 0 ? 'Černý' : 'Bílý'} má nevyvinuté figury (${lag.undeveloped.join(', ')}).` : '',
  });
  return out;
}

// ---------- verdikt ----------

/** 5 stupňů: −2 černý výrazně lépe … +2 bílý výrazně lépe. */
export type Verdict = -2 | -1 | 0 | 1 | 2;

export const VERDICTS: { v: Verdict; label: string }[] = [
  { v: 2, label: 'Bílý výrazně lépe' },
  { v: 1, label: 'Bílý o něco lépe' },
  { v: 0, label: 'Vyrovnáno' },
  { v: -1, label: 'Černý o něco lépe' },
  { v: -2, label: 'Černý výrazně lépe' },
];

export function verdictOf(cp: number): Verdict {
  if (cp >= 250) return 2;
  if (cp >= 80) return 1;
  if (cp > -80) return 0;
  if (cp > -250) return -1;
  return -2;
}

/** Faktory, které rozhodují (ve prospěch strany, která podle enginu stojí lépe). */
export function keyFactors(factors: Factor[], cp: number): Factor[] {
  const v = verdictOf(cp);
  const sign = Math.sign(v);
  const scaled = (f: Factor) => (f.id === 'material' ? f.diff * 1 : f.diff * 1.6);
  const pool = factors.filter((f) => f.text && (sign === 0 || Math.sign(f.diff) === sign));
  return pool.sort((a, b) => Math.abs(scaled(b)) - Math.abs(scaled(a))).slice(0, 2);
}

export interface EvalScore {
  /** 0–2 body za odhad, kdo stojí lépe */
  verdictPoints: number;
  /** trefil aspoň jeden rozhodující faktor */
  factorHit: boolean;
  /** pro test v kurzu: odhad nanejvýš o stupeň vedle a správný důvod */
  ok: boolean;
  key: Factor[];
  text: string;
}

export function scoreEval(fen: string, cp: number, guess: Verdict, chosen: FactorId[]): EvalScore {
  const factors = analyseFactors(fen);
  const key = keyFactors(factors, cp);
  const v = verdictOf(cp);
  const dist = Math.abs(v - guess);
  const verdictPoints = dist === 0 ? 2 : dist === 1 ? 1 : 0;
  // když žádný z faktorů výhodu nevysvětluje (rozhoduje konkrétní taktika), důvod nehodnotíme
  const factorHit =
    key.length === 0 ? v !== 0 || chosen.length === 0 || chosen.some((id) => factors.find((f) => f.id === id)?.text) : chosen.some((id) => key.some((k) => k.id === id));
  const label = VERDICTS.find((x) => x.v === v)!.label;
  const why = key.length
    ? key.map((k) => k.text).join(' ')
    : v === 0
      ? 'Žádný faktor výrazně nepřevažuje.'
      : 'Výhodu tu nedávají dlouhodobé faktory, ale konkrétní tahy – podívej se na nejlepší tah enginu.';
  const text = `${dist === 0 ? 'Přesně.' : dist === 1 ? 'Skoro.' : 'Vedle.'} Engine: ${label.toLowerCase()} (${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}). ${why}`;
  return { verdictPoints, factorHit, ok: dist <= 1 && factorHit, key, text };
}
