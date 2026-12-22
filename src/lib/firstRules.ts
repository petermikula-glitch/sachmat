// První kroky, druhá část (0.47): šach, mat a pat. Krátké úlohy na skutečných pozicích – tady už platí pravidla
// (chess.js): poznat šach, dostat krále ze šachu třemi způsoby, rozlišit mat a pat, dát mat jedním tahem.
// Čistá logika: úlohy a jejich vyhodnocení. Každou pozici a odpověď hlídá test.
import { Chess } from 'chess.js';

export type EscapeWay = 'move' | 'block' | 'capture';

export type RuleTask =
  /** je král strany na tahu v šachu? */
  | { id: string; kind: 'check'; fen: string; answer: boolean; text: string; why: string }
  /** dostaň krále ze šachu předepsaným způsobem */
  | { id: string; kind: 'escape'; fen: string; way: EscapeWay; text: string; why: string }
  /** co nastalo pro stranu na tahu: mat, pat, nebo jen šach? */
  | { id: string; kind: 'verdict'; fen: string; answer: 'mat' | 'pat' | 'sach'; text: string; why: string }
  /** dej mat jedním tahem */
  | { id: string; kind: 'mate1'; fen: string; text: string; why: string };

export interface RuleUnit {
  id: string;
  title: string;
  rule: string;
  tasks: RuleTask[];
}

export const WAY_TEXT: Record<EscapeWay, string> = { move: 'uhni králem', block: 'zakryj šach figurou', capture: 'seber figuru, která šach dává' };

/** Jakým způsobem tah `uci` ruší šach v pozici `fen` (null = nepovolený tah nebo pozice bez šachu). */
export function escapeWay(fen: string, uci: string): EscapeWay | null {
  let c: Chess;
  try {
    c = new Chess(fen);
  } catch {
    return null;
  }
  if (!c.inCheck()) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const piece = c.get(from as never);
  const target = c.get(to as never);
  // figury, které šach dávají: soupeřovy figury útočící na pole krále
  const king = c.board().flat().find((p) => p && p.type === 'k' && p.color === c.turn())!.square;
  const checkers = c.attackers(king, c.turn() === 'w' ? 'b' : 'w');
  try {
    c.move({ from, to, promotion: uci[4] ?? 'q' });
  } catch {
    return null;
  }
  if (piece?.type === 'k') return target && checkers.includes(to as never) ? 'capture' : 'move';
  return checkers.includes(to as never) ? 'capture' : 'block';
}

/** Co nastalo pro stranu na tahu. */
export function verdictOf(fen: string): 'mat' | 'pat' | 'sach' | 'nic' {
  const c = new Chess(fen);
  return c.isCheckmate() ? 'mat' : c.isStalemate() ? 'pat' : c.inCheck() ? 'sach' : 'nic';
}

/** Dává tah `uci` mat? (nepovolený tah = false) */
export function isMatingMove(fen: string, uci: string): boolean {
  try {
    const c = new Chess(fen);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    return c.isCheckmate();
  } catch {
    return false;
  }
}

/** Všechny tahy, které dávají mat (UCI). */
export function matingMoves(fen: string): string[] {
  const c = new Chess(fen);
  return c
    .moves({ verbose: true })
    .filter((m) => isMatingMove(fen, m.from + m.to + (m.promotion ?? '')))
    .map((m) => m.from + m.to + (m.promotion ?? ''));
}

export const RULE_UNITS: RuleUnit[] = [
  {
    id: 'sach',
    title: 'Šach',
    rule: 'Šach je útok na krále. Král v šachu nesmí zůstat – a žádný tah ho do šachu nesmí postavit.',
    tasks: [
      { id: 's1', kind: 'check', fen: '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1', answer: true, text: 'Je černý král v šachu?', why: 'Ano. Věž na e2 míří po sloupci e přímo na krále a nic mezi nimi nestojí.' },
      { id: 's2', kind: 'check', fen: '4k3/8/8/8/8/8/3R4/4K3 b - - 0 1', answer: false, text: 'Je černý král v šachu?', why: 'Ne. Věž stojí na sloupci d, král na sloupci e – věž na něj nemíří.' },
      { id: 's3', kind: 'check', fen: '4k3/8/8/1B6/8/8/8/4K3 b - - 0 1', answer: true, text: 'Je černý král v šachu?', why: 'Ano. Střelec z b5 míří šikmo přes c6 a d7 na e8.' },
      { id: 's4', kind: 'check', fen: '4k3/8/6N1/8/8/8/8/4K3 b - - 0 1', answer: false, text: 'Je černý král v šachu?', why: 'Ne. Jezdec z g6 skáče na e7, f8, h8, e5, f4 a h4 – na e8 nedosáhne.' },
    ],
  },
  {
    id: 'ze-sachu',
    title: 'Tři způsoby, jak ze šachu',
    rule: 'Ze šachu vedou tři cesty: uhnout králem, zakrýt šach vlastní figurou, nebo sebrat figuru, která šach dává.',
    tasks: [
      { id: 'z1', kind: 'escape', fen: '4r2k/8/8/8/8/8/8/4K3 w - - 0 1', way: 'move', text: 'Bílý král je v šachu od věže. Uhni králem.', why: 'Král musí pryč ze sloupce e – na d1, d2, f1 nebo f2.' },
      { id: 'z2', kind: 'escape', fen: '4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', way: 'block', text: 'Zakryj šach střelcem.', why: 'Střelec na e3 se postaví mezi věž a krále. Věž už na krále nevidí.' },
      { id: 'z3', kind: 'escape', fen: '4r2k/8/8/1B6/8/8/8/4K3 w - - 0 1', way: 'capture', text: 'Seber věž, která dává šach.', why: 'Střelec z b5 bere věž na e8. Kdo dával šach, je pryč.' },
    ],
  },
  {
    id: 'mat-pat',
    title: 'Mat a pat',
    rule: 'Mat: král je v šachu a žádná ze tří cest nepomůže – partie končí. Pat: král v šachu není, ale hráč nemá žádný povolený tah – remíza.',
    tasks: [
      { id: 'm1', kind: 'verdict', fen: 'R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1', answer: 'mat', text: 'Černý je na tahu. Co nastalo?', why: 'Mat. Věž dává šach po osmé řadě, král nemá kam (pěšci mu stojí v cestě) a věž nejde sebrat ani zakrýt.' },
      { id: 'm2', kind: 'verdict', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', answer: 'pat', text: 'Černý je na tahu. Co nastalo?', why: 'Pat. Král v šachu není, ale všechna pole kolem něj hlídá dáma nebo bílý král. Remíza – bílý o výhru přišel.' },
      { id: 'm3', kind: 'verdict', fen: 'R5k1/5pp1/8/8/8/8/8/4K3 b - - 0 1', answer: 'sach', text: 'Černý je na tahu. Co nastalo?', why: 'Jen šach. Král uteče na h7 – pěšec, který tam stál, chybí.' },
      { id: 'm4', kind: 'verdict', fen: '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', answer: 'mat', text: 'Černý je na tahu. Co nastalo?', why: 'Mat. Dáma dává šach z g7 a král ji sebrat nemůže, protože ji kryje bílý král.' },
    ],
  },
  {
    id: 'mat-1',
    title: 'Mat jedním tahem',
    rule: 'Najdi tah, po kterém je soupeřův král v šachu a nemá žádnou ze tří cest.',
    tasks: [
      { id: 'j1', kind: 'mate1', fen: '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', text: 'Dej věží mat jedním tahem.', why: 'Věž na a8: šach po osmé řadě a králi stojí v cestě vlastní pěšci.' },
      { id: 'j2', kind: 'mate1', fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', text: 'Dej dámou mat jedním tahem.', why: 'Dáma na f8: král nemá kam, pole g7 a h7 hlídá bílý král.' },
      { id: 'j3', kind: 'mate1', fen: '6k1/R7/8/8/8/8/8/1R2K3 w - - 0 1', text: 'Dvě věže: jedna hlídá sedmou řadu, druhá dá mat.', why: 'Věž na b8: šach po osmé řadě, a na sedmou řadu král nemůže – tu drží druhá věž.' },
    ],
  },
];

export const RULE_TASKS: RuleTask[] = RULE_UNITS.flatMap((u) => u.tasks);
