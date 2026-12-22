// Partie s počítačem (views/Game.svelte): tvar uložené partie a čisté výpočty kolem ní –
// pozice a zápis, výsledek, odhad ratingu, graf, hodiny. Bez stavu obrazovky a bez enginu.
import { Chess } from 'chess.js';
import { cz, parseUci, winPct } from './chessutil';
import { LEVELS } from './engine';
import type { MoveReview } from './coach';
import type { PrecheckLog } from './precheck';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type Outcome = 'win' | 'loss' | 'draw';
export type OpponentStyle = 'engine' | 'human' | 'maia';
export type GameMode = 'coach' | 'real';

/** Partie tak, jak se ukládá do zařízení (klíč sachmat.game). */
export interface SavedGame {
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
  level: number;
  reviews: (MoveReview | null)[];
  result: string | null;
  tips: string[];
  counted: boolean;
  /** šance bílého (0–100) po každém tahu – graf partie */
  evals?: (number | null)[];
  /** styl soupeře: Stockfish s omezenou silou, nebo „lidský“ */
  style?: OpponentStyle;
  /** s trenérem (rady, varování), nebo naostro (bez pomoci, rozbor až po partii) */
  mode?: GameMode;
  outcome?: Outcome;
  /** naostro: rozbor celé partie po skončení je hotový */
  reviewed?: boolean;
  /** přesnost a historie partie už jsou zapsané ve statistikách */
  recorded?: boolean;
  /** čas posledního uložení (ms) */
  at?: number;
  /** naostro na čas: zbývající čas (ms) a přídavek za tah */
  clock?: { me: number; opp: number; inc: number; label: string };
  /** čas nad vlastními tahy (ms, podle půltahu; soupeřovy tahy null) */
  times?: (number | null)[];
  /** partie s trenérem: kolikrát Strážce zastavil chybný tah */
  guarded?: number;
  /** Moje zásady platné na začátku partie */
  rules?: string[];
  /** partie s trenérem: kontroly před tahem v této partii (kolik a u kterého půltahu poslední), viz precheck.ts */
  precheck?: PrecheckLog;
  /**
   * naostro: měřená partie (los barvy, hodiny, navržený soupeř – lib/measured) se počítá do úrovně; `false` =
   * tréninková partie naostro. U partií rozehraných před 0.27 chybí – ty se počítají jako dřív.
   */
  measured?: boolean;
  /** čas konce partie (ms) – brána „nejdřív krátký rozbor“ (tilt.ts); `at` se mění i po konci (graf, rozbor) */
  endedAt?: number;
}

export function loadGame(): SavedGame | null {
  try {
    const raw = localStorage.getItem('sachmat.game');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ---------- hodiny (jen naostro) ----------

export const CLOCKS: { id: string; label: string; min: number; inc: number }[] = [
  { id: 'none', label: 'Bez hodin', min: 0, inc: 0 },
  { id: '5+3', label: '5 + 3', min: 5, inc: 3 },
  { id: '10+5', label: '10 + 5', min: 10, inc: 5 },
  { id: '15+10', label: '15 + 10', min: 15, inc: 10 },
  { id: '30+0', label: '30 min', min: 30, inc: 0 },
];

/** Hodiny nové partie naostro podle volby v okně nové partie; „Bez hodin“ a neznámá volba = bez hodin. */
export function clockFor(id: string): SavedGame['clock'] | undefined {
  const ck = CLOCKS.find((c) => c.id === id && c.min > 0);
  return ck ? { me: ck.min * 60_000, opp: ck.min * 60_000, inc: ck.inc * 1000, label: ck.label } : undefined;
}

/** „9:05“ – zbývající čas; započatá vteřina se počítá celá */
export const fmtClock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/**
 * Zapíše čas nad tahem na půltahu `i` (ms; null = neměřeno). Pole se přitom srovná s partií:
 * časy tahů, které se mezitím vrátily, se zahodí a přeskočené půltahy (tahy soupeře) dostanou null.
 */
export function putMoveTime(times: (number | null)[], i: number, ms: number | null) {
  if (times.length > i) times.splice(i);
  while (times.length < i) times.push(null);
  times[i] = ms;
}

// ---------- pozice a zápis ----------

/** Všechny pozice partie, tahy česky a poslední tah ke každé pozici; `chess` drží celou historii (opakování pozic). */
export function buildPositions(startFen: string, moves: string[]) {
  const c = new Chess(startFen);
  const fens = [c.fen()];
  const sans: string[] = [];
  const lasts: ([string, string] | null)[] = [null];
  for (const u of moves) {
    const m = c.move(parseUci(u));
    fens.push(c.fen());
    sans.push(cz(m.san));
    lasts.push([m.from, m.to]);
  }
  return { fens, sans, lasts, over: c.isGameOver(), chess: c };
}

/** Zápis po dvojicích (číslo tahu, index půltahu bílého a černého); partie z pozice může začínat černým. */
export function movePairs(startFen: string, count: number): { no: number; w?: number; b?: number }[] {
  const out: { no: number; w?: number; b?: number }[] = [];
  const startBlack = startFen.split(' ')[1] === 'b';
  const startNo = +startFen.split(' ')[5] || 1;
  for (let i = 0; i < count; i++) {
    const idx = i + (startBlack ? 1 : 0);
    const no = startNo + Math.floor(idx / 2);
    if (idx % 2 === 0) out.push({ no, w: i });
    else {
      if (!out.length || out[out.length - 1].no !== no) out.push({ no });
      out[out.length - 1].b = i;
    }
  }
  return out;
}

/** „3. Sc4“ / „3... Sc5“ – tah s číslem (nabídka tahů v sebereflexi) */
export function moveLabel(startFen: string, i: number, san: string | undefined): string {
  const startB = startFen.split(' ')[1] === 'b';
  const k = i + (startB ? 1 : 0);
  return `${Math.floor(k / 2) + 1}.${k % 2 ? '..' : ''} ${san ?? ''}`;
}

/**
 * Vrácení tahu: kolik půltahů z `n` zůstane, když se vrací až po poslední vlastní tah.
 * null = není co vracet (žádný tah, nebo partii začal soupeř a jiný tah v ní není).
 */
export function undoTarget(startFen: string, n: number, myColor: 'w' | 'b'): number | null {
  if (!n) return null;
  const startTurn = startFen.split(' ')[1];
  const colorOf = (i: number) => ((i % 2 === 0) === (startTurn === 'w') ? 'w' : 'b');
  do {
    n--;
  } while (n > 0 && colorOf(n) !== myColor);
  if (colorOf(n) !== myColor) return null;
  return n;
}

// ---------- konec partie ----------

/** Výsledek dohrané partie česky; null, dokud se hraje. `c` musí mít celou historii tahů (trojí opakování). */
export function gameOverResult(c: Chess, myColor: 'w' | 'b'): { result: string; outcome: Outcome } | null {
  if (!c.isGameOver()) return null;
  let result: string;
  let outcome: Outcome;
  if (c.isCheckmate()) {
    const loser = c.turn();
    outcome = loser === myColor ? 'loss' : 'win';
    result = outcome === 'win' ? 'Vyhrál jsi matem!' : 'Prohrál jsi – mat.';
  } else {
    outcome = 'draw';
    result = c.isStalemate()
      ? 'Remíza – pat.'
      : c.isThreefoldRepetition()
        ? 'Remíza – trojí opakování pozice.'
        : c.isInsufficientMaterial()
          ? 'Remíza – nedostatek materiálu.'
          : 'Remíza – 50 tahů bez braní a tahu pěšcem.';
  }
  return { result, outcome };
}

/** kolik tahů v partii zahrál hráč */
export function ownMoves(g: Pick<SavedGame, 'moves' | 'myColor'>): number {
  return g.myColor === 'w' ? Math.ceil(g.moves.length / 2) : Math.floor(g.moves.length / 2);
}

/**
 * Počítá se partie do ratingu? Jen měřená partie naostro od výchozí pozice, a to od druhého tahu hráče:
 * od té chvíle je vzdání i opuštění prohra. (Dřív až od 10. tahu – prohru šlo beztrestně zahodit, výhru ne.)
 */
export function isRated(g: Pick<SavedGame, 'startFen' | 'moves' | 'myColor' | 'mode' | 'measured'>): boolean {
  return g.startFen === START && g.mode === 'real' && g.measured !== false && ownMoves(g) >= 2;
}

/**
 * Změna odhadu ratingu po partii (Elo proti síle soupeře). Prvních deset partií se odhad hýbe rychleji.
 * `games` = počet partií započítaných do ratingu včetně této (jen partie naostro).
 */
export function ratingDelta(rating: number, opp: number, outcome: Outcome, games: number): number {
  const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const expected = 1 / (1 + Math.pow(10, (opp - rating) / 400));
  const k = games <= 10 ? 60 : 30;
  return Math.round(k * (score - expected));
}

/** Průměrná přesnost ohodnocených tahů (0, když žádný není). */
export function accuracy(list: MoveReview[]): number {
  if (!list.length) return 0;
  return Math.round(list.reduce((s, r) => s + r.accuracy, 0) / list.length);
}

// ---------- graf průběhu partie ----------

/**
 * Výchozí hodnoty grafu (šance bílého po každém půltahu): co už je spočítané, zůstává; výchozí pozice je 50
 * a hodnocení z rozboru vlastních tahů se převezme. Zbylá místa (null) dopočítá engine.
 */
export function seedEvals(count: number, existing: (number | null)[] | undefined, reviews: (MoveReview | null)[]): (number | null)[] {
  const ev: (number | null)[] = existing?.length === count ? [...existing] : Array.from({ length: count }, () => null);
  ev[0] ??= 50;
  reviews.forEach((r, i) => {
    if (r?.scoreAfter && ev[i + 1] === null) ev[i + 1] = winPct(r.scoreAfter, 'w');
  });
  return ev;
}

/** Hodnota grafu pro pozici, kde partie skončila (mat, remíza); null = pozici musí ohodnotit engine. */
export function finalEval(fen: string): number | null {
  const c = new Chess(fen);
  if (c.isCheckmate()) return c.turn() === 'w' ? 0 : 100;
  if (c.isGameOver()) return 50;
  return null;
}

/** šance bílého (0–100) → přibližné hodnocení v centipěšcích (pro ukazatel z grafu partie) */
export function cpFromWin(w: number): number {
  const x = Math.max(-0.999, Math.min(0.999, (w - 50) / 50));
  return Math.round(-Math.log(2 / (x + 1) - 1) / 0.00368208);
}

// ---------- texty ----------

/** Soupeř v archivu partií: „Lidský soupeř · Úroveň 3“ */
export function archiveOpponent(g: Pick<SavedGame, 'style' | 'level'>): string {
  return `${g.style === 'engine' ? 'Počítač' : g.style === 'maia' ? 'Maia' : 'Lidský soupeř'} · ${LEVELS[g.level]?.label ?? ''}`;
}

/** Soupeř v hlavičce PGN: „Stockfish (Úroveň 3)“ */
export function pgnOpponent(g: Pick<SavedGame, 'style' | 'level'>): string {
  return `${g.style === 'human' ? 'Lidský soupeř' : g.style === 'maia' ? 'Maia' : 'Stockfish'} (${LEVELS[g.level]?.label ?? ''})`;
}

/** Úvodní slovo trenéra k nové partii. `guardOn` = Strážce pozornosti je zapnutý (jen s trenérem). */
export function introMessage(g: Pick<SavedGame, 'myColor' | 'level' | 'style'>, mode: GameMode, guardOn: boolean): { title: string; lines: string[] } {
  const vs = `Hraješ ${g.myColor === 'w' ? 'bílými' : 'černými'} proti soupeři: ${LEVELS[g.level].label}${g.style === 'human' ? ', hraje jako člověk' : g.style === 'maia' ? ', hraje Maia (zkušební)' : ''}.`;
  return mode === 'real'
    ? {
        title: 'Partie naostro',
        lines: [
          vs,
          'Hraješ naostro: žádné nápovědy, varování ani vracení tahů. Hraj s tím, co ses naučil.',
          'Po partii ti ohodnotím každý tah a můžeš si ji se mnou projít.',
        ],
      }
    : {
        title: 'Partie s trenérem',
        lines: [
          vs,
          guardOn
            ? 'Strážce pozornosti je zapnutý: když uděláš hrubou chybu, zastavím tě a dám ti šanci to opravit.'
            : 'Strážce pozornosti je vypnutý – chyby rozebereme po tahu.',
          'Před každým tahem si projdi: Co chtěl soupeř? Šachy, braní, hrozby – jeho i moje.',
        ],
      };
}
