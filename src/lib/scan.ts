// Cvičení „Rychlý sken“ (pozornost): čistá logika bez stavu – testovatelná bez prohlížeče.
// Pozice z úlohy (po úvodním tahu soupeře) je vidět jen pár sekund. Hráč za tu dobu ťuká na figury:
//  - „Nekryté figury“: figury obou stran (bez králů a pěšců), na jejichž pole nemíří žádná vlastní figura,
//  - „Kdo může útočit“: figury strany na tahu, které můžou dát šach nebo něco sebrat (povolené tahy).
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { FEMININE, NAME, VALUE, cz, opposite, piecesOf, tryMove } from './chessutil';

export type ScanMode = 'nekryte' | 'utok';

export const SCAN_MODES: { id: ScanMode; title: string; text: string }[] = [
  {
    id: 'nekryte',
    title: 'Nekryté figury',
    text: 'Ťukni na všechny figury obou barev, které nikdo z vlastních nekryje. Krále a pěšce nepočítej.',
  },
  {
    id: 'utok',
    title: 'Kdo může útočit',
    text: 'Ťukni na všechny figury strany na tahu (i pěšce a krále), které můžou dát šach nebo něco sebrat.',
  },
];

/** Počet pozic v jednom kole. */
export const SCAN_ROUNDS = 10;
/** Nabízené časové limity v sekundách. */
export const SCAN_TIMES = [5, 10, 15] as const;
export const SCAN_DEFAULT_TIME = 10;
/** Kolik správných odpovědí smí pozice mít – víc se za pár sekund najít nedá, nula není trénink. */
export const SCAN_MIN_ANSWERS = 1;
export const SCAN_MAX_ANSWERS = 5;
/** Pozice s méně figurami (včetně pěšců a králů) jsou na sken moc snadné. */
export const SCAN_MIN_PIECES = 14;
/** Kolik naposledy použitých úloh si cvičení pamatuje, aby se neopakovaly. */
export const SCAN_SEEN = 300;

/** Figury, které se v režimu „Nekryté figury“ počítají (bez krále a pěšců). */
const COUNTED: PieceSymbol[] = ['n', 'b', 'r', 'q'];

export interface ScanPiece {
  sq: Square;
  type: PieceSymbol;
  color: Color;
}

function load(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/** Pořadí pro texty a testy: nejcennější první, pak podle pole. */
function byValue(a: ScanPiece, b: ScanPiece): number {
  return VALUE[b.type] - VALUE[a.type] || a.sq.localeCompare(b.sq);
}

/**
 * Nekryté figury obou barev: jezdci, střelci, věže a dámy, na jejichž pole nemíří žádná figura stejné barvy.
 * Krytí se počítá geometricky (chess.attackers): kryje i král a i figura, která je svázaná.
 */
export function undefendedPieces(fen: string): ScanPiece[] {
  const chess = load(fen);
  if (!chess) return [];
  const out: ScanPiece[] = [];
  for (const color of ['w', 'b'] as Color[]) {
    for (const { sq, type } of piecesOf(chess, color)) {
      if (!COUNTED.includes(type)) continue;
      if (!chess.attackers(sq, color).length) out.push({ sq, type, color });
    }
  }
  return out.sort(byValue);
}

export interface Striker extends ScanPiece {
  /** povolené tahy této figury, které berou nebo dávají šach (česká notace) */
  moves: string[];
}

/** Figury strany na tahu, které mají aspoň jeden povolený tah s braním nebo šachem. */
export function strikingPieces(fen: string): Striker[] {
  const chess = load(fen);
  if (!chess) return [];
  const map = new Map<Square, Striker>();
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured && !/[+#]/.test(m.san)) continue;
    const s = map.get(m.from) ?? { sq: m.from, type: m.piece, color: m.color, moves: [] };
    const san = cz(m.san);
    if (!s.moves.includes(san)) s.moves.push(san);
    map.set(m.from, s);
  }
  return [...map.values()].sort(byValue);
}

/** Správné odpovědi pro daný režim (pole). */
export function scanAnswers(fen: string, mode: ScanMode): Square[] {
  return (mode === 'nekryte' ? undefendedPieces(fen) : strikingPieces(fen)).map((p) => p.sq);
}

/** Smí hráč na tohle pole vůbec ťuknout? (Prázdná pole a figury, které se v režimu nepočítají, nereagují.) */
export function tappable(fen: string, mode: ScanMode, sq: Square): boolean {
  const chess = load(fen);
  const p = chess?.get(sq);
  if (!chess || !p) return false;
  return mode === 'nekryte' ? COUNTED.includes(p.type) : p.color === chess.turn();
}

/** Počet figur a pěšců na šachovnici (včetně králů). */
export function pieceTotal(fen: string): number {
  let n = 0;
  for (const c of fen.split(' ')[0]) if (/[a-z]/i.test(c)) n++;
  return n;
}

// ---------- výběr pozic ----------

export interface ScanSource {
  id: string;
  fen: string;
  /** tah soupeře zahraný před úlohou (UCI) */
  pre?: string;
  rating: number;
}

export interface ScanTask {
  id: string;
  /** pozice po úvodním tahu soupeře */
  fen: string;
  mode: ScanMode;
  answers: Square[];
}

/** Z úlohy udělá zadání, nebo null (bez úvodního tahu, konec partie, málo figur, nevhodný počet odpovědí). */
export function scanTask(p: ScanSource, mode: ScanMode): ScanTask | null {
  if (!p.pre) return null;
  const after = tryMove(p.fen, p.pre);
  if (!after || after.chess.isGameOver()) return null;
  const fen = after.chess.fen();
  if (pieceTotal(fen) < SCAN_MIN_PIECES) return null;
  const answers = scanAnswers(fen, mode);
  if (answers.length < SCAN_MIN_ANSWERS || answers.length > SCAN_MAX_ANSWERS) return null;
  return { id: p.id, fen, mode, answers };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Vybere kolo pozic. Na obtížnosti úlohy tu nezáleží (nic se neřeší), proto se bere celá sada
 * v náhodném pořadí, nejdřív úlohy, které hráč nedávno neviděl. Pozic s jedinou odpovědí je nejvýš
 * třetina, ať se nedá spolehnout na „najdu jednu a končím“. Stejná pozice se v kole neopakuje.
 */
export function pickScanTasks(
  puzzles: ScanSource[],
  mode: ScanMode,
  count: number = SCAN_ROUNDS,
  rnd: () => number = Math.random,
  skip?: Set<string>,
): ScanTask[] {
  if (count <= 0) return [];
  const order = [...shuffle(puzzles.filter((p) => !skip?.has(p.id)), rnd), ...shuffle(puzzles.filter((p) => skip?.has(p.id)), rnd)];
  const maxSingle = Math.ceil(count / 3);
  const out: ScanTask[] = [];
  const spare: ScanTask[] = [];
  const fens = new Set<string>();
  let singles = 0;
  let scanned = 0;
  for (const p of order) {
    if (out.length >= count) break;
    // pojistka proti dlouhému hledání ve velké sadě
    if (++scanned > 3000 && out.length + spare.length >= count) break;
    const t = scanTask(p, mode);
    if (!t) continue;
    const key = t.fen.split(' ').slice(0, 2).join(' ');
    if (fens.has(key)) continue;
    fens.add(key);
    if (t.answers.length === 1 && singles >= maxSingle) {
      spare.push(t);
      continue;
    }
    if (t.answers.length === 1) singles++;
    out.push(t);
  }
  while (out.length < count && spare.length) out.push(spare.shift()!);
  return out;
}

// ---------- vyhodnocení ----------

export interface ScanResult {
  /** správně označené */
  found: Square[];
  /** přehlédnuté */
  missed: Square[];
  /** označené omylem */
  wrong: Square[];
}

export function gradeScan(answers: Square[], taps: Square[]): ScanResult {
  const t = [...new Set(taps)];
  return {
    found: answers.filter((s) => t.includes(s)),
    missed: answers.filter((s) => !t.includes(s)),
    wrong: t.filter((s) => !answers.includes(s)),
  };
}

export const isPerfect = (r: ScanResult) => !r.missed.length && !r.wrong.length;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** „bílý jezdec“, „černá věž“ */
function colored(color: Color, type: PieceSymbol): string {
  const f = FEMININE[type];
  return `${color === 'w' ? (f ? 'bílá' : 'bílý') : f ? 'černá' : 'černý'} ${NAME[type]}`;
}
/** „král e1“, „král e1 a jezdec c3“ */
function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`;
}

export type ScanStatus = 'found' | 'missed' | 'wrong';

export interface ScanLine {
  sq: Square;
  status: ScanStatus;
  text: string;
}

/** Jedna věta o figuře na poli `sq`: proč patří (nebo nepatří) mezi odpovědi. */
export function explainSquare(fen: string, mode: ScanMode, sq: Square, status: ScanStatus): string {
  const chess = load(fen);
  const p = chess?.get(sq);
  if (!chess || !p) return sq;
  const who = `${cap(colored(p.color, p.type))} ${sq}`;
  const pron = FEMININE[p.type] ? 'ji' : 'ho';
  if (mode === 'nekryte') {
    if (status !== 'wrong') {
      const enemy = opposite(p.color);
      const attacked = chess.attackers(sq, enemy).length > 0;
      return `${who} – nikdo ${pron} nekryje${attacked ? ` a ${enemy === 'w' ? 'bílý' : 'černý'} na ${FEMININE[p.type] ? 'ni' : 'něj'} útočí: visí!` : '.'}`;
    }
    const guards = chess.attackers(sq, p.color).map((a) => `${NAME[chess.get(a)!.type]} ${a}`);
    return `${who} je ${FEMININE[p.type] ? 'krytá' : 'krytý'}: ${guards.length > 1 ? 'kryjí' : 'kryje'} ${pron} ${list(guards)}.`;
  }
  const name = `${cap(NAME[p.type])} ${sq}`;
  if (status !== 'wrong') {
    const s = strikingPieces(fen).find((x) => x.sq === sq);
    return `${name}: ${s ? s.moves.join(', ') : ''}`;
  }
  // míří na soupeřovu figuru, ale povolený tah to není (vazba nebo šach; král nesmí brát krytou figuru)
  const targets = piecesOf(chess, opposite(p.color)).filter((t) => chess.attackers(t.sq, p.color).includes(sq));
  if (p.type === 'k' && targets.length && targets.every((t) => chess.attackers(t.sq, opposite(p.color)).length > 0)) return `${name} nemůže brát krytou figuru.`;
  return targets.length
    ? `${name} sice na soupeřovu figuru míří, ale takový tah teď není povolený (vazba nebo šach).`
    : `${name} nemůže dát šach ani nic sebrat.`;
}

/** Řádky výsledku: nejdřív přehlédnuté, pak omyly, nakonec nalezené. */
export function scanLines(fen: string, mode: ScanMode, r: ScanResult): ScanLine[] {
  const line = (sq: Square, status: ScanStatus) => ({ sq, status, text: explainSquare(fen, mode, sq, status) });
  return [...r.missed.map((s) => line(s, 'missed')), ...r.wrong.map((s) => line(s, 'wrong')), ...r.found.map((s) => line(s, 'found'))];
}

// ---------- souhrn kola a statistika ----------

export interface ScanSummary {
  positions: number;
  /** pozice bez jediné chyby */
  perfect: number;
  found: number;
  answers: number;
  wrong: number;
}

export function summarizeScan(results: ScanResult[]): ScanSummary {
  return results.reduce<ScanSummary>(
    (s, r) => ({
      positions: s.positions + 1,
      perfect: s.perfect + (isPerfect(r) ? 1 : 0),
      found: s.found + r.found.length,
      answers: s.answers + r.found.length + r.missed.length,
      wrong: s.wrong + r.wrong.length,
    }),
    { positions: 0, perfect: 0, found: 0, answers: 0, wrong: 0 },
  );
}

export function scanAdvice(s: ScanSummary, mode: ScanMode): string {
  if (!s.positions) return '';
  if (s.perfect === s.positions) return 'Bezchybné kolo! Zkus kratší čas, nebo druhý režim.';
  const missRate = s.answers ? 1 - s.found / s.answers : 0;
  if (missRate >= 0.4)
    return mode === 'nekryte'
      ? 'Hodně nekrytých figur ti uniklo. Skenuj systematicky: nejdřív figury jedné barvy od dámy po jezdce, u každé se zeptej „kdo ji kryje?“, pak druhou barvu.'
      : 'Hodně šachů a braní ti uniklo. Projdi figury jednu po druhé – i pěšce a krále – a u každé se zeptej: „můžu dát šach? můžu něco vzít?“';
  if (s.wrong > s.answers - s.found)
    return mode === 'nekryte'
      ? 'Častěji ses spletl u krytých figur. Pozor na krytí na dálku – střelec nebo věž z druhé strany šachovnice, i král.'
      : 'Častěji jsi označil figuru, která nemůže dát šach ani nic sebrat. Ověř si cestu: nestojí jí něco v cestě, není svázaná?';
  return 'Dobrá práce. Sken před každým tahem je návyk – čím rychlejší, tím méně přehlédnutí v partii.';
}

export interface ScanLog {
  /** čas dokončení kola (ISO) */
  at: string;
  mode: ScanMode;
  /** časový limit na pozici v sekundách */
  sec: number;
  positions: number;
  perfect: number;
  found: number;
  answers: number;
  wrong: number;
}

/** Kolik posledních kol si cvičení pamatuje v historii. */
export const SCAN_LOG = 60;

export interface ScanStats {
  /** nejlepší kolo (počet bezchybných pozic) podle režimu a času, klíč „nekryte-10“ */
  best: Record<string, number>;
  /** dokončená kola */
  sessions: number;
  positions: number;
  perfect: number;
  found: number;
  answers: number;
  wrong: number;
  /** naposledy použité úlohy (id) */
  seen: string[];
  /** poslední kola (od nejstaršího) */
  log: ScanLog[];
  /** naposledy zvolený režim a čas („nekryte-10“) – text, ať se při synchronizaci nesčítá */
  last?: string;
}

export const EMPTY_SCAN: ScanStats = { best: {}, sessions: 0, positions: 0, perfect: 0, found: 0, answers: 0, wrong: 0, seen: [], log: [] };

export const bestKey = (mode: ScanMode, sec: number) => `${mode}-${sec}`;

/** Rozloží klíč „nekryte-10“ zpět na režim a čas; neplatný klíč → výchozí volba. */
export function parseKey(key: string | undefined): { mode: ScanMode; sec: number } {
  const [m, s] = (key ?? '').split('-');
  const mode: ScanMode = m === 'utok' ? 'utok' : 'nekryte';
  const sec = (SCAN_TIMES as readonly number[]).includes(Number(s)) ? Number(s) : SCAN_DEFAULT_TIME;
  return { mode, sec };
}

/** Přičte dokončené kolo ke statistice. Rekord se počítá jen z úplného kola. */
export function addScanRound(
  stats: ScanStats,
  mode: ScanMode,
  sec: number,
  s: ScanSummary,
  at: string,
  fullRound: number = SCAN_ROUNDS,
): { stats: ScanStats; newBest: boolean } {
  const key = bestKey(mode, sec);
  const newBest = s.positions >= fullRound && s.perfect > (stats.best[key] ?? 0);
  return {
    newBest,
    stats: {
      ...stats,
      best: newBest ? { ...stats.best, [key]: s.perfect } : { ...stats.best },
      sessions: stats.sessions + 1,
      positions: stats.positions + s.positions,
      perfect: stats.perfect + s.perfect,
      found: stats.found + s.found,
      answers: stats.answers + s.answers,
      wrong: stats.wrong + s.wrong,
      log: [...stats.log, { at, mode, sec, ...s }].slice(-SCAN_LOG),
      last: key,
    },
  };
}
