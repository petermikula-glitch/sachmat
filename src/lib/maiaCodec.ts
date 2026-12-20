// Maia 3 – převod mezi šachovou pozicí a vstupem/výstupem neuronové sítě.
// Čistě výpočetní část (bez sítě, bez workeru), aby šla testovat proti referenční implementaci
// https://github.com/CSSLab/maia3 (maia3/dataset.py, maia3/utils.py) – viz tests/maia.test.ts.
//
// Vstup sítě: 64 polí (a1 = 0, b1 = 1 … h8 = 63) × 96 kanálů = 8 pozic historie × 12 kanálů.
//   Kanály jedné pozice: P N B R Q K hráče na tahu (0–5) a P N B R Q K soupeře (6–11).
//   Pozice se vždy kreslí z pohledu hráče na tahu: je-li na tahu černý, šachovnice se překlopí
//   (řady 1↔8) a barvy se prohodí. Každá pozice historie se překlápí podle SVÉHO hráče na tahu.
//   Pořadí: nejstarší pozice první, aktuální poslední; kratší historii doplní zepředu nejstarší pozice.
//   (Práva rošády ani braní mimochodem ve vstupu nejsou – síť je čte z historie; legalitu hlídáme my.)
// Výstup sítě: 4352 čísel (logitů): 64 × 64 tahů „odkud–kam“ a 256 proměn pěšce (a7a8q, a7a8r, a7a8b,
//   a7a8n, a7b8q …), vše opět z pohledu hráče na tahu.
import { Chess } from 'chess.js';

/** velikost výstupu sítě (slovník tahů) */
export const POLICY_SIZE = 64 * 64 + 8 * 8 * 4;
/** počet pozic historie na vstupu */
export const HISTORY = 8;
/** kanály jedné pozice */
export const PLANES = 12;
/** délka vstupu sítě: 64 polí × 96 kanálů */
export const INPUT_SIZE = 64 * HISTORY * PLANES;

const PIECES = 'pnbrqk';
const PROMOTIONS = 'qrbn';

/** rozsah ratingu, se kterým síť dává smysl (trénovaná na partiích z Lichess; sama ořezává na 0–5000) */
export const ELO_MIN = 600;
export const ELO_MAX = 2600;

/** Rating úrovně soupeře → vstup sítě. */
export function eloInput(rating: number): number {
  return Number.isFinite(rating) ? Math.max(ELO_MIN, Math.min(ELO_MAX, Math.round(rating))) : 1500;
}

/** index pole: a1 = 0, b1 = 1 … h8 = 63 */
function square(name: string): number {
  return name.charCodeAt(0) - 97 + 8 * (name.charCodeAt(1) - 49);
}

function squareName(index: number): string {
  return String.fromCharCode(97 + (index & 7), 49 + (index >> 3));
}

/** Tah zrcadlený podle vodorovné osy (řada r → 9 − r); proměna zůstává. */
export function mirrorUci(uci: string): string {
  const flip = (r: string) => String(9 - Number(r));
  return uci[0] + flip(uci[1]) + uci[2] + flip(uci[3]) + uci.slice(4);
}

/**
 * Index tahu ve slovníku sítě. Tah je zapsaný z pohledu hráče na tahu (tedy jako by táhl bílý).
 * Vrací −1 pro tah, který ve slovníku není.
 */
export function vocabIndex(uci: string): number {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return -1;
  if (uci.length === 5) {
    if (uci[1] !== '7' || uci[3] !== '8') return -1;
    return 4096 + (uci.charCodeAt(0) - 97) * 32 + (uci.charCodeAt(2) - 97) * 4 + PROMOTIONS.indexOf(uci[4]);
  }
  return square(uci.slice(0, 2)) * 64 + square(uci.slice(2, 4));
}

/** Opačný směr k vocabIndex: tah (z pohledu hráče na tahu) pro index 0–4351. */
export function vocabMove(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= POLICY_SIZE) throw new RangeError(`index tahu mimo slovník: ${index}`);
  if (index >= 4096) {
    const k = index - 4096;
    return `${String.fromCharCode(97 + (k >> 5))}7${String.fromCharCode(97 + ((k >> 2) & 7))}8${PROMOTIONS[k & 3]}`;
  }
  return squareName(index >> 6) + squareName(index & 63);
}

/** Index skutečného tahu (UCI na skutečné šachovnici) pro hráče na tahu. */
export function moveIndex(uci: string, turn: 'w' | 'b'): number {
  return vocabIndex(turn === 'w' ? uci : mirrorUci(uci));
}

/** Skutečný tah (UCI na skutečné šachovnici) pro index ve výstupu sítě. */
export function indexMove(index: number, turn: 'w' | 'b'): string {
  const uci = vocabMove(index);
  return turn === 'w' ? uci : mirrorUci(uci);
}

/**
 * Jedna pozice z FEN → seznam jedniček ve vstupu: pole*12 + kanál (z pohledu hráče na tahu).
 * Stačí první dvě části FEN (rozestavení a kdo je na tahu).
 */
export function encodeBoard(fen: string): number[] {
  const [placement, turn] = fen.trim().split(/\s+/);
  const rows = placement?.split('/');
  if (rows?.length !== 8 || (turn !== 'w' && turn !== 'b')) throw new Error(`neplatný FEN: ${fen}`);
  const ones: number[] = [];
  for (let r = 0; r < 8; r++) {
    // FEN začíná 8. řadou
    const rank = 7 - r;
    let file = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      const type = PIECES.indexOf(ch.toLowerCase());
      if (type < 0 || file > 7) throw new Error(`neplatný FEN: ${fen}`);
      const white = ch !== ch.toLowerCase();
      const mine = white === (turn === 'w');
      const sq = (turn === 'w' ? rank : 7 - rank) * 8 + file;
      ones.push(sq * PLANES + type + (mine ? 0 : 6));
      file++;
    }
    if (file !== 8) throw new Error(`neplatný FEN: ${fen}`);
  }
  return ones.sort((a, b) => a - b);
}

/**
 * Vstup sítě (64 × 96) z pozic partie.
 * @param fens pozice od nejstarší po aktuální (aktuální je poslední); použije se posledních 8
 */
export function encodeHistory(fens: string[]): Float32Array {
  if (!fens.length) throw new Error('chybí pozice');
  const recent = fens.slice(-HISTORY);
  const out = new Float32Array(INPUT_SIZE);
  const pad = HISTORY - recent.length;
  for (let slot = 0; slot < HISTORY; slot++) {
    // chybějící začátek historie nahrazuje nejstarší známá pozice
    const fen = recent[Math.max(0, slot - pad)];
    for (const one of encodeBoard(fen)) {
      const sq = Math.floor(one / PLANES);
      out[sq * HISTORY * PLANES + slot * PLANES + (one % PLANES)] = 1;
    }
  }
  return out;
}

/**
 * Pozice partie (FEN) od výchozí po aktuální – podklad pro encodeHistory.
 * Vrací jen posledních `keep` pozic. Nelegální tah v zápisu → výjimka.
 */
export function gameFens(startFen: string, moves: string[], keep = HISTORY): string[] {
  const chess = new Chess(startFen);
  const fens = [chess.fen()];
  for (const uci of moves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    fens.push(chess.fen());
  }
  return fens.slice(-keep);
}

export interface MoveProb {
  /** tah v UCI na skutečné šachovnici */
  uci: string;
  /** pravděpodobnost podle sítě (po vynechání nelegálních tahů), součet přes všechny tahy = 1 */
  p: number;
}

/** Legální tahy pozice s indexem ve výstupu sítě. */
export function legalMoves(fen: string): { uci: string; index: number }[] {
  const chess = new Chess(fen);
  const turn = chess.turn();
  return chess.moves({ verbose: true }).map((m) => {
    const uci = m.from + m.to + (m.promotion ?? '');
    return { uci, index: moveIndex(uci, turn) };
  });
}

/**
 * Rozdělení pravděpodobnosti přes LEGÁLNÍ tahy pozice (softmax jen přes legální indexy), seřazené
 * od nejpravděpodobnějšího. Prázdné pole = pozice nemá legální tah.
 */
export function legalPolicy(fen: string, logits: ArrayLike<number>): MoveProb[] {
  if (logits.length !== POLICY_SIZE) throw new Error(`výstup sítě má ${logits.length} čísel místo ${POLICY_SIZE}`);
  const moves = legalMoves(fen);
  if (!moves.length) return [];
  let max = -Infinity;
  for (const m of moves) {
    const v = logits[m.index];
    if (m.index < 0 || !Number.isFinite(v)) throw new Error(`síť nevrátila hodnotu pro tah ${m.uci}`);
    if (v > max) max = v;
  }
  let sum = 0;
  const out = moves.map((m) => {
    const p = Math.exp(logits[m.index] - max);
    sum += p;
    return { uci: m.uci, p };
  });
  for (const m of out) m.p /= sum;
  return out.sort((a, b) => b.p - a.p);
}

/** Výpočet sítě: vstup (viz encodeHistory) a rating hráče na tahu a jeho soupeře → 4352 logitů. */
export type Infer = (input: Float32Array, elo: number, oppElo: number) => Promise<ArrayLike<number>>;

/**
 * Jak často který tah v pozici hrají lidé dané síly: legální tah (UCI) → pravděpodobnost, bez losování.
 * Pozice je ta po odehrání `moves` z `startFen`; předchozí pozice partie jdou do sítě jako historie.
 * Klíče jsou seřazené od nejčastějšího tahu, součet je 1; pozice bez legálního tahu → prázdný objekt.
 * Nelegální tah v zápisu → výjimka.
 */
export async function gameMoveProbs(startFen: string, moves: string[], elo: number, infer: Infer): Promise<Record<string, number>> {
  const fens = gameFens(startFen, moves);
  const rating = eloInput(elo);
  const logits = await infer(encodeHistory(fens), rating, rating);
  return Object.fromEntries(legalPolicy(fens[fens.length - 1], logits).map((m) => [m.uci, m.p]));
}

export interface Sampling {
  /** 0 = vždy nejpravděpodobnější tah; 1 = přesně podle sítě; mezi tím se potlačují málo pravděpodobné tahy */
  temperature: number;
  /** výběr jen z nejpravděpodobnějších tahů, jejichž součet nepřesáhne topP (1 = bez omezení) */
  topP: number;
}

/**
 * Vylosuje tah z rozdělení (seřazeného sestupně, viz legalPolicy) – stejný postup jako
 * sample_from_logits v referenční implementaci. Vždy vrací některý z předaných tahů.
 */
export function sampleMove(policy: MoveProb[], { temperature, topP }: Sampling, rnd: () => number = Math.random): MoveProb | null {
  if (!policy.length) return null;
  if (!(temperature > 0)) return policy[0];
  const weights = policy.map((m) => Math.pow(m.p, 1 / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let keep = policy.length;
  if (topP < 1) {
    let cumulative = 0;
    keep = 0;
    for (const w of weights) {
      cumulative += w / total;
      // nejlepší tah zůstává vždy
      if (keep > 0 && cumulative > topP) break;
      keep++;
    }
  }
  let kept = 0;
  for (let i = 0; i < keep; i++) kept += weights[i];
  let x = rnd() * kept;
  for (let i = 0; i < keep; i++) {
    x -= weights[i];
    if (x <= 0) return policy[i];
  }
  return policy[0];
}
