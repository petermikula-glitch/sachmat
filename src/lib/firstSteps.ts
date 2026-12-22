// První kroky (0.46, etapa 4): malé hry pro úplné začátečníky – jedna figura na šachovnici a úkol „dojdi na
// hvězdy“ nebo „seber soupeřovy figury“. Učí, jak se která figura pohybuje a jak bere, bez výkladu pravidel
// najednou (docs/audit-2026-12/content.md, stupeň 0). Čistá logika: tahy figur, úlohy a jejich vyhodnocení.
// Šachovnice tu nemá krále ani soupeře, který by táhl – proto vlastní jednoduchá pravidla místo chess.js.

export type StepPiece = 'r' | 'b' | 'q' | 'n' | 'k' | 'p';

export interface StepTask {
  id: string;
  piece: StepPiece;
  /** výchozí pole figury */
  start: string;
  /** pole, na která má figura dojít (hvězdy) */
  stars?: string[];
  /** soupeřovy figury k sebrání: pole → figura (malé písmeno jako ve FEN) */
  enemies?: Record<string, string>;
  /** nejmenší počet tahů, kterým to jde (hlídá test) */
  best: number;
  text: string;
}

export interface StepUnit {
  piece: StepPiece;
  title: string;
  /** jak se figura pohybuje – jedna dvě věty */
  rule: string;
  tasks: StepTask[];
}

const FILES = 'abcdefgh';
const xy = (sq: string): [number, number] => [FILES.indexOf(sq[0]), Number(sq[1]) - 1];
const name = (x: number, y: number) => FILES[x] + (y + 1);
const on = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8;

const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

/**
 * Pole, kam může bílá figura z `from` táhnout. `enemies` = pole se soupeřovými figurami (dají se sebrat,
 * dál se přes ně nejde). Pěšec jde dopředu (z druhé řady i o dvě pole) a bere šikmo.
 */
export function stepMoves(piece: StepPiece, from: string, enemies: Set<string> = new Set()): string[] {
  const [x, y] = xy(from);
  const out: string[] = [];
  const slide = (dirs: number[][]) => {
    for (const [dx, dy] of dirs) {
      for (let i = 1; i < 8; i++) {
        const nx = x + dx * i;
        const ny = y + dy * i;
        if (!on(nx, ny)) break;
        out.push(name(nx, ny));
        if (enemies.has(name(nx, ny))) break;
      }
    }
  };
  const jump = (dirs: number[][]) => {
    for (const [dx, dy] of dirs) if (on(x + dx, y + dy)) out.push(name(x + dx, y + dy));
  };
  if (piece === 'r') slide(ROOK);
  else if (piece === 'b') slide(BISHOP);
  else if (piece === 'q') slide([...ROOK, ...BISHOP]);
  else if (piece === 'n') jump(KNIGHT);
  else if (piece === 'k') jump([...ROOK, ...BISHOP]);
  else {
    if (on(x, y + 1) && !enemies.has(name(x, y + 1))) {
      out.push(name(x, y + 1));
      if (y === 1 && !enemies.has(name(x, y + 2))) out.push(name(x, y + 2));
    }
    for (const dx of [-1, 1]) if (on(x + dx, y + 1) && enemies.has(name(x + dx, y + 1))) out.push(name(x + dx, y + 1));
  }
  return out;
}

export interface StepState {
  at: string;
  /** hvězdy, které ještě zbývají */
  stars: string[];
  /** soupeřovy figury, které ještě stojí */
  enemies: Record<string, string>;
  moves: number;
  /** pěšec došel na poslední řadu a proměnil se v dámu */
  promoted: boolean;
}

export function startState(t: StepTask): StepState {
  return { at: t.start, stars: [...(t.stars ?? [])], enemies: { ...(t.enemies ?? {}) }, moves: 0, promoted: false };
}

/** figura, kterou hráč právě táhne (pěšec po proměně je dáma) */
export const pieceNow = (t: StepTask, s: StepState): StepPiece => (s.promoted ? 'q' : t.piece);

/** Zahraje tah na `to`; nepovolený tah vrací null. */
export function stepMove(t: StepTask, s: StepState, to: string): StepState | null {
  const piece = pieceNow(t, s);
  if (!stepMoves(piece, s.at, new Set(Object.keys(s.enemies))).includes(to)) return null;
  const enemies = { ...s.enemies };
  delete enemies[to];
  return { at: to, stars: s.stars.filter((x) => x !== to), enemies, moves: s.moves + 1, promoted: s.promoted || (piece === 'p' && to[1] === '8') };
}

export const stepDone = (s: StepState) => !s.stars.length && !Object.keys(s.enemies).length;

/** Nejmenší počet tahů, kterým jde úloha splnit (prohledání do šířky); −1 = nejde. */
export function bestMoves(t: StepTask, limit = 8): number {
  let layer: StepState[] = [startState(t)];
  const seen = new Set<string>();
  const key = (s: StepState) => `${s.at}|${s.stars.join(',')}|${Object.keys(s.enemies).sort().join(',')}|${s.promoted}`;
  for (let depth = 0; depth <= limit; depth++) {
    const next: StepState[] = [];
    for (const s of layer) {
      if (stepDone(s)) return depth;
      const piece = pieceNow(t, s);
      for (const to of stepMoves(piece, s.at, new Set(Object.keys(s.enemies)))) {
        const n = stepMove(t, s, to)!;
        if (!seen.has(key(n))) {
          seen.add(key(n));
          next.push(n);
        }
      }
    }
    layer = next;
  }
  return -1;
}

/** Rozestavení pro šachovnici (část FEN s figurami): bílá figura hráče a soupeřovy figury. */
export function stepFen(t: StepTask, s: StepState): string {
  const board: Record<string, string> = { ...s.enemies, [s.at]: pieceNow(t, s).toUpperCase() };
  const rows: string[] = [];
  for (let y = 7; y >= 0; y--) {
    let row = '';
    let gap = 0;
    for (let x = 0; x < 8; x++) {
      const p = board[name(x, y)];
      if (p) {
        row += (gap || '') + p;
        gap = 0;
      } else gap++;
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} w - - 0 1`;
}

/** Hodnocení: tři hvězdičky za nejkratší řešení, dvě za jeden tah navíc, jinak jedna. */
export function stepRating(t: StepTask, moves: number): 1 | 2 | 3 {
  return moves <= t.best ? 3 : moves === t.best + 1 ? 2 : 1;
}

export const STEP_UNITS: StepUnit[] = [
  {
    piece: 'r',
    title: 'Věž',
    rule: 'Věž chodí rovně: po řadách a po sloupcích, jak daleko chce. Přes figury neskáče.',
    tasks: [
      { id: 'r1', piece: 'r', start: 'a1', stars: ['a6'], best: 1, text: 'Dojdi věží na hvězdu.' },
      { id: 'r2', piece: 'r', start: 'a1', stars: ['h1', 'h8'], best: 2, text: 'Seber obě hvězdy. Stačí dva tahy.' },
      { id: 'r3', piece: 'r', start: 'd4', enemies: { d7: 'p', g7: 'p' }, best: 2, text: 'Věž bere stejně, jako chodí. Seber oba černé pěšce.' },
    ],
  },
  {
    piece: 'b',
    title: 'Střelec',
    rule: 'Střelec chodí šikmo, jak daleko chce. Celou partii zůstává na polích jedné barvy.',
    tasks: [
      { id: 'b1', piece: 'b', start: 'c1', stars: ['g5'], best: 1, text: 'Dojdi střelcem na hvězdu.' },
      { id: 'b2', piece: 'b', start: 'c1', stars: ['a3', 'f8'], best: 2, text: 'Seber obě hvězdy.' },
      { id: 'b3', piece: 'b', start: 'f1', enemies: { b5: 'n', e8: 'r' }, best: 2, text: 'Seber střelcem jezdce i věž.' },
    ],
  },
  {
    piece: 'q',
    title: 'Dáma',
    rule: 'Dáma umí to, co věž i střelec dohromady: rovně i šikmo, jak daleko chce. Je to nejsilnější figura.',
    tasks: [
      { id: 'q1', piece: 'q', start: 'd1', stars: ['d8', 'h4'], best: 2, text: 'Jednou rovně, jednou šikmo. Seber obě hvězdy.' },
      { id: 'q2', piece: 'q', start: 'd1', enemies: { a4: 'p', e8: 'b', h5: 'n' }, best: 3, text: 'Seber dámou všechny tři černé figury.' },
    ],
  },
  {
    piece: 'n',
    title: 'Jezdec',
    rule: 'Jezdec skáče do tvaru písmene L: dvě pole rovně a jedno do strany. Jako jediný přeskakuje figury.',
    tasks: [
      { id: 'n1', piece: 'n', start: 'b1', stars: ['c3'], best: 1, text: 'Skoč jezdcem na hvězdu.' },
      { id: 'n2', piece: 'n', start: 'b1', stars: ['d2', 'f3'], best: 2, text: 'Dva skoky, dvě hvězdy.' },
      { id: 'n3', piece: 'n', start: 'g1', enemies: { f3: 'p', e5: 'p' }, best: 2, text: 'Jezdec bere tam, kam doskočí. Seber oba pěšce.' },
      { id: 'n4', piece: 'n', start: 'a1', stars: ['c5'], best: 2, text: 'Hvězda je dál – najdi cestu na dva skoky.' },
    ],
  },
  {
    piece: 'k',
    title: 'Král',
    rule: 'Král chodí o jedno pole, kterýmkoli směrem. Je nejdůležitější figura – o něj se hraje.',
    tasks: [
      { id: 'k1', piece: 'k', start: 'e1', stars: ['e2', 'f3'], best: 2, text: 'Krok za krokem: seber obě hvězdy.' },
      { id: 'k2', piece: 'k', start: 'e1', enemies: { d2: 'p', c3: 'p' }, best: 2, text: 'I král bere. Seber oba pěšce.' },
    ],
  },
  {
    piece: 'p',
    title: 'Pěšec',
    rule: 'Pěšec chodí jen dopředu o jedno pole, z výchozí řady může o dvě. Bere ale šikmo dopředu. Na poslední řadě se promění v dámu.',
    tasks: [
      { id: 'p1', piece: 'p', start: 'e2', stars: ['e4'], best: 1, text: 'Z výchozí řady může pěšec o dvě pole. Dojdi na hvězdu jedním tahem.' },
      { id: 'p2', piece: 'p', start: 'e4', enemies: { d5: 'p' }, stars: ['d6'], best: 2, text: 'Pěšec bere šikmo. Seber černého pěšce a dojdi na hvězdu.' },
      { id: 'p3', piece: 'p', start: 'a7', stars: ['a8', 'h8'], best: 2, text: 'Dojdi na poslední řadu – pěšec se promění v dámu. Pak s ní seber druhou hvězdu.' },
    ],
  },
];

export const STEP_TASKS: StepTask[] = STEP_UNITS.flatMap((u) => u.tasks);

/** Postup: id úlohy → nejlepší dosažené hodnocení (1–3). */
export type StepProgress = Record<string, number>;

export function unitDone(u: StepUnit, p: StepProgress): boolean {
  return u.tasks.every((t) => (p[t.id] ?? 0) > 0);
}

/** První nesplněná úloha (po jednotkách), nebo null, když je všechno hotové. */
export function nextStep(p: StepProgress): StepTask | null {
  return STEP_TASKS.find((t) => !(p[t.id] > 0)) ?? null;
}

/** Hráč je na Prvních krocích: má je rozdělané (něco hotovo, ale ne všechno z `allIds`). */
export function stepsInProgress(p: StepProgress, allIds: string[]): boolean {
  const done = allIds.filter((id) => (p[id] ?? 0) > 0).length;
  return done > 0 && done < allIds.length;
}
