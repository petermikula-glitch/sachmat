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
  | { id: string; kind: 'mate1'; fen: string; text: string; why: string }
  /** zahraj určitý tah (rošáda, braní mimochodem, proměna); `accept` = povolené tahy v UCI */
  | { id: string; kind: 'move'; fen: string; accept: string[]; text: string; why: string; miss: string }
  /** smí strana na tahu udělat rošádu (`side`: malou / velkou)? */
  | { id: string; kind: 'castle'; fen: string; side: 'k' | 'q'; answer: boolean; text: string; why: string }
  /** výběr z možností (hodnota figur, výhodná výměna, zápis tahu); pozice a šipka tahu jsou nepovinné */
  | { id: string; kind: 'choice'; fen?: string; arrow?: [string, string]; options: string[]; answer: number; text: string; why: string }
  /** ťukni na pole daného jména; `coords: false` = bez popisků na okraji šachovnice */
  | { id: string; kind: 'square'; fen: string; target: string; coords: boolean; text: string; why: string };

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

/** Smí strana na tahu v pozici udělat rošádu na danou stranu? */
export function canCastle(fen: string, side: 'k' | 'q'): boolean {
  return new Chess(fen).moves({ verbose: true }).some((m) => m.flags.includes(side));
}

/** hodnota figur v pěšcích (král se nepočítá) */
export const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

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

/** Třetí část prvních kroků: zvláštní tahy a hodnota figur. */
export const SPECIAL_UNITS: RuleUnit[] = [
  {
    id: 'rosada',
    title: 'Rošáda',
    rule: 'Rošáda je jediný tah dvěma figurami: král jde o dvě pole k věži a věž ho přeskočí. Schová krále a zapojí věž.',
    tasks: [
      { id: 'o1', kind: 'move', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', accept: ['e1g1'], text: 'Udělej malou rošádu: táhni králem o dvě pole doprava.', why: 'Král stojí na g1 a věž ho přeskočila na f1. Malá rošáda je ta na kratší straně.', miss: 'Rošáda se hraje králem: z e1 o dvě pole doprava na g1.' },
      { id: 'o2', kind: 'move', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', accept: ['e1c1'], text: 'Teď velkou rošádu: králem o dvě pole doleva.', why: 'Král stojí na c1 a věž přeskočila na d1. Velká rošáda je ta na delší straně.', miss: 'Velká rošáda: králem z e1 o dvě pole doleva na c1.' },
      { id: 'o3', kind: 'castle', fen: '4k3/8/8/8/8/5r2/8/4K2R w K - 0 1', side: 'k', answer: false, text: 'Smí bílý udělat malou rošádu?', why: 'Nesmí. Král by při ní přešel přes pole f1, na které míří černá věž – a přes napadené pole král nesmí.' },
      { id: 'o4', kind: 'castle', fen: '4k3/8/8/8/4r3/8/8/4K2R w K - 0 1', side: 'k', answer: false, text: 'Smí bílý udělat malou rošádu?', why: 'Nesmí. Král je v šachu – ze šachu se rošádou utéct nedá.' },
      { id: 'o5', kind: 'castle', fen: '4k3/8/8/8/8/7r/8/4K2R w K - 0 1', side: 'k', answer: true, text: 'Černá věž útočí na bílou věž. Smí bílý udělat malou rošádu?', why: 'Smí. Vadí jen útok na krále a na pole, přes která král jde. Napadená věž rošádě nebrání.' },
    ],
  },
  {
    id: 'pesec-zvlast',
    title: 'Braní mimochodem a proměna',
    rule: 'Dvě zvláštnosti pěšce: soupeřova pěšce, který kolem tebe právě poskočil o dvě pole, můžeš hned sebrat „mimochodem“; a pěšec, který dojde na poslední řadu, se promění v jinou figuru.',
    tasks: [
      { id: 'x1', kind: 'move', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', accept: ['e5d6'], text: 'Černý pěšec právě poskočil z d7 na d5, vedle tvého. Seber ho mimochodem.', why: 'Tvůj pěšec šel šikmo na d6 – jako by černý poskočil jen o jedno pole – a černý pěšec z d5 zmizel. Jde to jen hned v dalším tahu.', miss: 'Braní mimochodem: pěšcem z e5 šikmo na d6, na pole, které černý pěšec přeskočil.' },
      { id: 'x2', kind: 'move', fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1', accept: ['a7a8q'], text: 'Doveď pěšce na poslední řadu a vyber dámu.', why: 'Pěšec se proměnil v dámu. Můžeš si vybrat i věž, střelce nebo jezdce, ale dáma je skoro vždy nejlepší.', miss: 'Táhni pěšcem z a7 na a8 a z nabídky vyber dámu.' },
    ],
  },
  {
    id: 'hodnota',
    title: 'Hodnota figur',
    rule: 'Figury se počítají na pěšce: pěšec 1, jezdec 3, střelec 3, věž 5, dáma 9. Král se nepočítá – o něj se hraje.',
    tasks: [
      { id: 'h1', kind: 'choice', options: ['Věž', 'Střelec', 'Jsou stejně cenné'], answer: 0, text: 'Která figura má větší hodnotu?', why: 'Věž má hodnotu 5 pěšců, střelec 3.' },
      { id: 'h2', kind: 'choice', options: ['Jezdec', 'Tři pěšci', 'Je to zhruba stejné'], answer: 2, text: 'Co je víc: jezdec, nebo tři pěšci?', why: 'Jezdec má hodnotu 3 pěšců, takže je to zhruba vyrovnané.' },
      { id: 'h3', kind: 'choice', fen: '4k3/8/2p5/3r4/4B3/8/8/4K3 w - - 0 1', options: ['Ano, vyplatí', 'Ne, nevyplatí'], answer: 0, text: 'Střelec může vzít věž, pěšec ho pak ale sebere. Vyplatí se to bílému?', why: 'Vyplatí. Získáš věž za 5 a ztratíš střelce za 3 – jsi o 2 pěšce napřed.' },
      { id: 'h4', kind: 'choice', fen: '4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1', options: ['Ano, vyplatí', 'Ne, nevyplatí'], answer: 1, text: 'Dáma může vzít pěšce, kterého kryje jiný pěšec. Vyplatí se to bílému?', why: 'Nevyplatí. Získáš pěšce za 1 a ztratíš dámu za 9. Než bereš, spočítej, co ztratíš.' },
    ],
  },
];

const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';
const START_POS = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Čtvrtá část prvních kroků: názvy polí, zápis tahů a remízy. */
export const NOTATION_UNITS: RuleUnit[] = [
  {
    id: 'pole',
    title: 'Šachovnice a názvy polí',
    rule: 'Každé pole má jméno: písmeno sloupce (a–h, zleva doprava z pohledu bílého) a číslo řady (1–8, zdola nahoru). Nejdřív písmeno, potom číslo.',
    tasks: [
      { id: 'a1', kind: 'square', fen: EMPTY, target: 'e4', coords: true, text: 'Ťukni na pole e4.', why: 'Sloupec e, čtvrtá řada. Tady často začíná partie tahem pěšce.' },
      { id: 'a2', kind: 'square', fen: EMPTY, target: 'a1', coords: true, text: 'Ťukni na pole a1.', why: 'Levý dolní roh z pohledu bílého. Na začátku tu stojí bílá věž.' },
      { id: 'a3', kind: 'square', fen: EMPTY, target: 'h8', coords: false, text: 'Teď bez popisků: ťukni na pole h8.', why: 'Pravý horní roh – poslední sloupec, poslední řada.' },
      { id: 'a4', kind: 'square', fen: EMPTY, target: 'c6', coords: false, text: 'A ještě jednou bez popisků: pole c6.', why: 'Třetí sloupec zleva (a, b, c), šestá řada zdola.' },
    ],
  },
  {
    id: 'zapis',
    title: 'Zápis tahů',
    rule: 'Tah se zapisuje písmenem figury a cílovým polem: K král, D dáma, V věž, S střelec, J jezdec; pěšec písmeno nemá. Braní je „x“, šach „+“, mat „#“, rošáda O-O nebo O-O-O.',
    tasks: [
      { id: 't1', kind: 'choice', fen: START_POS, arrow: ['g1', 'f3'], options: ['Jf3', 'Sf3', 'f3'], answer: 0, text: 'Jezdec jde z g1 na f3. Jak se ten tah zapíše?', why: 'J jako jezdec a cílové pole: Jf3. Samotné „f3“ by byl tah pěšcem.' },
      { id: 't2', kind: 'choice', fen: START_POS, arrow: ['e2', 'e4'], options: ['Pe4', 'e4', 'e2'], answer: 1, text: 'Pěšec jde z e2 na e4. Jak se ten tah zapíše?', why: 'Pěšec písmeno nemá, píše se jen cílové pole: e4.' },
      { id: 't3', kind: 'choice', fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', arrow: ['e4', 'd5'], options: ['d5', 'exd5', 'Pxd5'], answer: 1, text: 'Pěšec z e4 bere pěšce na d5. Jak se to zapíše?', why: 'U braní pěšcem se píše sloupec, ze kterého bere, pak „x“ a cílové pole: exd5.' },
      { id: 't4', kind: 'choice', fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', arrow: ['d1', 'd8'], options: ['Dd8', 'Dd8+', 'Dd8#'], answer: 1, text: 'Dáma jde z d1 na d8 a dává šach. Jak se to zapíše?', why: 'D jako dáma, cílové pole a „+“ za šach: Dd8+. Mat by měl „#“ – tady ale král dámu sebere.' },
      { id: 't5', kind: 'choice', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', arrow: ['e1', 'g1'], options: ['Kg1', 'O-O', 'O-O-O'], answer: 1, text: 'Malá rošáda bílého. Jak se zapíše?', why: 'Malá rošáda se píše O-O, velká O-O-O.' },
    ],
  },
  {
    id: 'remizy',
    title: 'Remízy',
    rule: 'Partie nemusí mít vítěze. Remíza nastane patem, trojím opakováním stejné pozice, po 50 tazích bez braní a tahu pěšcem, když nikdo nemá čím dát mat, nebo dohodou.',
    tasks: [
      { id: 'd1', kind: 'choice', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', options: ['Bílý vyhrál', 'Remíza', 'Hraje se dál'], answer: 1, text: 'Černý je na tahu, v šachu není a nemá žádný povolený tah. Jak partie skončila?', why: 'Pat je remíza – i když má bílý dámu navíc. Proto pozor, ať soupeři vždycky necháš tah.' },
      { id: 'd2', kind: 'choice', fen: '8/8/4k3/8/8/3BK3/8/8 w - - 0 1', options: ['Ano', 'Ne'], answer: 1, text: 'Bílému zbyl král a střelec, černému jen král. Dá se ještě dát mat?', why: 'Nedá. Král se střelcem (nebo s jezdcem) mat nedají – partie je remíza pro nedostatek materiálu.' },
      { id: 'd3', kind: 'choice', options: ['Dvakrát', 'Třikrát', 'Pětkrát'], answer: 1, text: 'Kolikrát se musí zopakovat stejná pozice, aby byla remíza?', why: 'Třikrát. Stejná pozice se stejným hráčem na tahu – typicky když jeden dává věčný šach.' },
      { id: 'd4', kind: 'choice', fen: '8/8/4k3/8/8/3RK3/8/8 w - - 0 1', options: ['Ano', 'Ne'], answer: 0, text: 'Bílému zbyl král a věž, černému jen král. Dá se ještě dát mat?', why: 'Dá. Král s věží mat dát umí – naučíš se to v trenažéru koncovek.' },
    ],
  },
];

export const RULE_TASKS: RuleTask[] = [...RULE_UNITS, ...SPECIAL_UNITS, ...NOTATION_UNITS].flatMap((u) => u.tasks);

// ---------- závěrečná zkouška ----------

/** kolik úloh má závěrečná zkouška a kolik jich je potřeba napoprvé */
export const EXAM_SIZE = 15;
export const EXAM_PASS = 12;

/**
 * Úlohy závěrečné zkoušky: napříč všemi okruhy pravidel (z každého aspoň jedna), dohromady EXAM_SIZE,
 * v pořadí okruhů. `rnd` vybírá, která úloha z okruhu přijde.
 */
export function examTasks(rnd: () => number = Math.random): RuleTask[] {
  const units = [...RULE_UNITS, ...SPECIAL_UNITS, ...NOTATION_UNITS];
  const pools = units.map((u) => [...u.tasks].sort(() => rnd() - 0.5));
  const out: RuleTask[][] = units.map(() => []);
  let left = EXAM_SIZE;
  // po kolech: z každého okruhu jednu, dokud není plno
  for (let round = 0; left > 0 && round < 5; round++)
    for (let i = 0; i < units.length && left > 0; i++) {
      const t = pools[i][round];
      if (!t) continue;
      out[i].push(t);
      left--;
    }
  return out.flat();
}

/** okruh, do kterého úloha patří (pro „zopakuj si“ po zkoušce) */
export function unitOfTask(id: string): RuleUnit | undefined {
  return [...RULE_UNITS, ...SPECIAL_UNITS, ...NOTATION_UNITS].find((u) => u.tasks.some((t) => t.id === id));
}

