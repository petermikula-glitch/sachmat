// Sokratovská nápověda: místo hotového tahu trenér klade otázky a hráč odpovídá ťuknutím na pole.
// 1. otázka míří na to podstatné v pozici (hrozba, šachy, nekryté figury, dvojí úder),
// 2. kterou figurou, 3. kam. Učí hledat, ne jen poznat řešení.
import { Chess, type Color, type Square } from 'chess.js';
import { hangingPieces, forkTargets, nullMoveFen, tryMove, parseUci, cz, NAME, ACC, opposite } from './chessutil';

export type SocraticKind = 'threat' | 'checks' | 'loose' | 'fork' | 'piece' | 'target';

export interface SocraticStep {
  kind: SocraticKind;
  question: string;
  /** pole, která má hráč najít */
  answer: Square[];
  /** pole, která se také počítají jako správná (nejsou ale povinná) */
  accept: Square[];
  /** hledá se víc polí najednou */
  multi: boolean;
  /** vysvětlení po kontrole */
  why: string;
}

export interface SocraticResult {
  ok: boolean;
  found: Square[];
  missed: Square[];
  wrong: Square[];
  text: string;
}

const uniq = <T>(a: T[]) => [...new Set(a)];

function pieceOn(chess: Chess, sq: Square): string {
  const p = chess.get(sq);
  return p ? `${NAME[p.type]} na ${sq}` : sq;
}

/** 4. pád: „napadnout jezdce na e5“ */
function pieceOnAcc(chess: Chess, sq: Square): string {
  const p = chess.get(sq);
  return p ? `${ACC[p.type]} na ${sq}` : sq;
}

function listCz(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`;
}

/** Tahy, kterými by soupeř (kdyby byl na tahu) hned dal mat. */
export function mateThreats(fen: string): Square[] {
  const nf = nullMoveFen(fen);
  if (!nf) return [];
  const c = new Chess(nf);
  const out: Square[] = [];
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    if (c.isCheckmate()) out.push(m.to);
    c.undo();
  }
  return uniq(out);
}

/** Otázky k pozici `fen`, kde je nejlepší tah `bestUci`. */
export function socraticSteps(fen: string, bestUci: string): SocraticStep[] {
  const chess = new Chess(fen);
  const me = chess.turn() as Color;
  const them = opposite(me);
  const r = tryMove(fen, bestUci);
  if (!r) return [];
  const m = parseUci(bestUci);
  const san = cz(r.move.san);
  const steps: SocraticStep[] = [];

  const myHanging = hangingPieces(chess, me);
  const theirHanging = hangingPieces(chess, them);
  const mates = mateThreats(fen);
  const givesCheck = r.chess.inCheck();
  const capture = !!r.move.captured;
  const forks = forkTargets(r.chess, m.to);
  const king = chess.findPiece({ type: 'k', color: me })[0];
  const myHangingAfter = new Set(hangingPieces(r.chess, me).map((h) => h.sq));
  // nejlepší tah řeší hrozbu: ohrožená figura uhne, nebo ji tah ochrání (a sám nic nebere ani nešachuje)
  const defends =
    myHanging.some((h) => h.sq === m.from) ||
    (!capture && !givesCheck && myHanging.some((h) => !myHangingAfter.has(h.sq))) ||
    (mates.length > 0 && !givesCheck);

  let first: SocraticStep | null = null;
  if ((myHanging.length || mates.length) && defends) {
    const answer = uniq([...myHanging.map((h) => h.sq), ...(mates.length && king ? [king] : [])]);
    const parts = [
      ...myHanging.map((h) => `${ACC[h.type]} na ${h.sq} napadá ${NAME[chess.get(h.attacker)!.type]} z ${h.attacker}`),
      ...(mates.length ? [`mat na ${listCz(mates)}`] : []),
    ];
    first = {
      kind: 'threat',
      question: 'Nejdřív obrana. Co ti soupeř hrozí? Ťukni na své ohrožené figury (při hrozbě matu na krále).',
      answer,
      accept: mates,
      multi: answer.length > 1,
      why: `Hrozba: ${listCz(parts)}.`,
    };
  } else if (givesCheck) {
    const checks = chess.moves({ verbose: true }).filter((x) => x.san.includes('+') || x.san.includes('#'));
    const from = uniq(checks.map((x) => x.from as Square));
    first = {
      kind: 'checks',
      question: 'Začni šachy. Ťukni na všechny své figury, které můžou dát šach.',
      answer: from,
      accept: [],
      multi: from.length > 1,
      why:
        from.length === 1
          ? `Šach může dát ${pieceOn(chess, from[0])}. U útoku na krále ho vždycky prověř.`
          : `Šach můžou dát: ${listCz(from.map((s) => pieceOn(chess, s)))}. U útoku na krále prověř každý z nich.`,
    };
  } else if (capture && theirHanging.some((h) => h.sq === m.to)) {
    const answer = theirHanging.map((h) => h.sq);
    first = {
      kind: 'loose',
      question: 'Které soupeřovy figury nejsou dost kryté? Ťukni na ně.',
      answer,
      accept: [],
      multi: answer.length > 1,
      why: `Slabě kryté: ${listCz(answer.map((s) => pieceOn(chess, s)))}. Nekrytá figura je první cíl.`,
    };
  } else if (forks.length >= 2) {
    const answer = forks.map((f) => f.sq);
    first = {
      kind: 'fork',
      question: 'Hledej dvojí úder. Které soupeřovy figury jde napadnout jedním tahem najednou? Ťukni na ně.',
      answer,
      accept: [],
      multi: true,
      why: `Jedním tahem jde napadnout ${listCz(answer.map((s) => pieceOnAcc(chess, s)))}. Soupeř zachrání jen jednu.`,
    };
  } else if (capture) {
    first = {
      kind: 'loose',
      question: 'Podívej se na braní. Kterou soupeřovu figuru se vyplatí vzít? Ťukni na ni.',
      answer: [m.to],
      accept: [],
      multi: false,
      why: `Vyplatí se brát ${pieceOnAcc(chess, m.to)}.`,
    };
  }
  if (first) steps.push(first);

  steps.push({
    kind: 'piece',
    question: first
      ? 'Dobře. Kterou figurou to vyřešíš? Ťukni na ni.'
      : 'Žádná přímá taktika tu není. Která tvá figura by se měla pohnout – stojí nejhůř nebo může nejvíc zlepšit pozici? Ťukni na ni.',
    answer: [m.from],
    accept: [],
    multi: false,
    why: `Táhne ${pieceOn(chess, m.from)}.`,
  });
  steps.push({
    kind: 'target',
    question: 'A kam s ní? Ťukni na cílové pole.',
    answer: [m.to],
    accept: [],
    multi: false,
    why: `Nejlepší je ${san}.${r.chess.isCheckmate() ? ' A je to mat!' : ''}`,
  });
  return steps;
}

/** Vyhodnotí odpověď (ťuknutá pole). */
export function checkAnswer(fen: string, step: SocraticStep, picked: string[]): SocraticResult {
  const chess = new Chess(fen);
  const set = new Set(picked as Square[]);
  const ok_ = new Set([...step.answer, ...step.accept]);
  const found = step.answer.filter((s) => set.has(s));
  const extra = step.accept.filter((s) => set.has(s));
  const missed = step.answer.filter((s) => !set.has(s));
  const wrong = [...set].filter((s) => !ok_.has(s));
  // u hrozby matu stačí najít krále nebo pole, kam mat hrozí
  const mateOk = step.kind === 'threat' && extra.length > 0;
  const missedReal = mateOk ? missed.filter((s) => chess.get(s)?.type !== 'k') : missed;
  const ok = missedReal.length === 0 && wrong.length === 0;
  let text: string;
  if (ok) text = step.multi ? 'Výborně, všechno jsi našel.' : 'Správně!';
  else {
    const bits: string[] = [];
    if (found.length || extra.length) bits.push(`Správně: ${listCz([...found, ...extra])}.`);
    if (missedReal.length)
      bits.push(
        step.kind === 'piece' || step.kind === 'target'
          ? `Hledané pole je ${listCz(missedReal)}.`
          : `Přehlédl jsi ${listCz(missedReal.map((s) => pieceOnAcc(chess, s)))}.`,
      );
    if (wrong.length) bits.push(`Na ${listCz(wrong)} to není.`);
    text = bits.join(' ');
  }
  return { ok, found, missed: missedReal, wrong, text: `${text} ${step.why}`.trim() };
}
