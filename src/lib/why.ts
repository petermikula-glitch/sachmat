// Myšlenkový postup v partii: „Co hrozí?“, „Proč tento tah?“ a sebereflexe po partii.
// Trenér nehodnotí jen tah, ale i důvod, proč ho hráč zahrál.
import { Chess, type Color, type Square } from 'chess.js';
import { hangingPieces, forkTargets, tryMove, parseUci, opposite, cz, ACC, NAME } from './chessutil';
import { CLASS_LABEL, type MoveReview, type MistakeKind } from './coach';
import { mateThreats } from './socratic';

// ---------- Co hrozí? ----------

/** 2. pád: „tahem jezdce“, „tahem dámy“ */
const GEN: Record<string, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věže', q: 'dámy', k: 'krále' };

export interface ThreatQuiz {
  /** pole, na která hráč může ťuknout (ohrožená figura, pole hrozby) */
  answer: Square[];
  /** vysvětlení po odpovědi */
  text: string;
}

/** Otázka „co hrozí?“ podle hrozby, kterou našel engine v pozici s prázdným tahem. */
export function threatQuiz(fen: string, threatUci: string): ThreatQuiz | null {
  const c = new Chess(fen);
  const me = c.turn() as Color;
  const nf = fen.split(' ');
  nf[1] = nf[1] === 'w' ? 'b' : 'w';
  nf[3] = '-';
  const r = tryMove(nf.join(' '), threatUci);
  if (!r) return null;
  const m = parseUci(threatUci);
  const answer = new Set<Square>([m.to]);
  const parts: string[] = [];
  const victim = c.get(m.to);
  if (r.chess.isCheckmate()) {
    const k = c.findPiece({ type: 'k', color: me })[0];
    if (k) answer.add(k);
    parts.push(`matem: ${cz(r.move.san)} (z ${m.from} na ${m.to})`);
  }
  // po hrozícím tahu napadené figury (vidlička, dvojí úder)
  const forks = forkTargets(r.chess, m.to).filter((t) => t.type !== 'k');
  for (const t of forks) answer.add(t.sq);
  const hanging = hangingPieces(r.chess, me);
  for (const h of hanging) answer.add(h.sq);
  if (!parts.length) {
    // ve větě jmenujeme jen to, co táhnoucí figura opravdu napadá (ne figury, které visely už předtím)
    const hit = [...new Set([...forks.map((t) => t.sq), ...hanging.filter((h) => h.attacker === m.to).map((h) => h.sq)])].filter(
      (s) => s !== m.to && c.get(s)?.color === me,
    );
    const hitTxt = hit.map((s) => `${ACC[c.get(s)!.type]} na ${s}`).join(' a ');
    const chk = r.chess.inCheck() ? ' se šachem' : '';
    if (victim && victim.color === me) parts.push(`sebrat ${ACC[victim.type]} na ${m.to}${chk}${hitTxt ? ` a napadnout ${hitTxt}` : ''}`);
    else if (r.move.promotion) parts.push(`proměnit pěšce na ${m.to}${chk}`);
    else if (hitTxt) parts.push(`tahem ${GEN[r.move.piece]} na ${m.to}${chk} napadnout ${hitTxt}`);
    else parts.push(`tahem ${GEN[r.move.piece]} z ${m.from} na ${m.to}${chk}`);
  }
  return { answer: [...answer], text: `Soupeř hrozí ${parts.join(', ')}.` };
}

export function threatAnswerOk(quiz: ThreatQuiz, picked: string[]): boolean {
  return picked.some((p) => quiz.answer.includes(p as Square));
}

// ---------- Proč tento tah? ----------

export type Reason = 'defend' | 'capture' | 'attack' | 'improve' | 'plan';

export const REASONS: { id: Reason; label: string }[] = [
  { id: 'defend', label: 'Bráním se – kryji nebo uhýbám' },
  { id: 'capture', label: 'Beru materiál' },
  { id: 'attack', label: 'Útočím – šach nebo hrozba' },
  { id: 'improve', label: 'Zlepšuji figuru, vyvíjím' },
  { id: 'plan', label: 'Jiný plán / intuice' },
];

export interface MoveFacts {
  reasons: Set<Reason>;
  /** figury, které visely a tahem jsou zachráněné */
  saved: Square[];
  /** figury, které po tahu dál visí */
  stillHanging: Square[];
  /** co tah hrozí (napadené nekryté soupeřovy figury, šach) */
  threats: string[];
}

/** Co tah ve skutečnosti dělá. */
export function moveFacts(fenBefore: string, uci: string): MoveFacts | null {
  const before = new Chess(fenBefore);
  const me = before.turn() as Color;
  const them = opposite(me);
  const r = tryMove(fenBefore, uci);
  if (!r) return null;
  const { move, chess: after } = r;
  const reasons = new Set<Reason>();
  const hangBefore = hangingPieces(before, me);
  const hangAfter = new Set(hangingPieces(after, me).map((h) => h.sq));
  const saved: Square[] = [];
  for (const h of hangBefore) {
    if (h.sq === move.from) {
      if (!hangAfter.has(move.to)) saved.push(h.sq);
    } else if (!hangAfter.has(h.sq)) saved.push(h.sq);
  }
  // mateThreats(fen) = maty strany, která NENÍ na tahu
  const mateBefore = mateThreats(fenBefore).length > 0;
  const mateAfter = !after.isGameOver() && mateInOne(after);
  if (saved.length || (mateBefore && !mateAfter)) reasons.add('defend');
  if (move.captured) reasons.add('capture');

  const threats: string[] = [];
  if (after.inCheck()) threats.push('dává šach');
  const theirBefore = new Set(hangingPieces(before, them).map((h) => h.sq));
  for (const h of hangingPieces(after, them)) {
    if (!theirBefore.has(h.sq) || h.attacker === move.to) threats.push(`napadá ${ACC[h.type]} na ${h.sq}`);
  }
  const forks = forkTargets(after, move.to);
  if (forks.length >= 2) threats.push(`je to dvojí úder (${forks.map((f) => `${NAME[f.type]} ${f.sq}`).join(' a ')})`);
  // hrozba matu: kdybych byl hned znovu na tahu
  if (!after.inCheck() && !after.isGameOver() && mateThreats(after.fen()).length) threats.push('hrozí matem');
  if (threats.length) reasons.add('attack');

  const backRank = me === 'w' ? '1' : '8';
  const developed = (move.piece === 'n' || move.piece === 'b') && move.from[1] === backRank;
  const castle = move.san.startsWith('O-O');
  let mobility = false;
  if (!move.captured && move.piece !== 'p' && move.piece !== 'k') {
    const nb = before.moves({ square: move.from as Square }).length;
    const nf = after.fen().split(' ');
    nf[1] = me;
    nf[3] = '-';
    try {
      const na = new Chess(nf.join(' ')).moves({ square: move.to as Square }).length;
      mobility = na >= nb + 2;
    } catch {
      /* neplatná pozice */
    }
  }
  if (developed || castle || mobility) reasons.add('improve');
  return {
    reasons,
    saved,
    stillHanging: hangBefore.filter((h) => !saved.includes(h.sq) && h.sq !== move.from).map((h) => h.sq),
    threats: [...new Set(threats)],
  };
}

/** Má strana na tahu mat jedním tahem? */
function mateInOne(c: Chess): boolean {
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    const mate = c.isCheckmate();
    c.undo();
    if (mate) return true;
  }
  return false;
}

const GOOD = new Set(['best', 'good', 'ok']);

/** Zpětná vazba na odpověď „proč jsem tah zahrál“. */
export function whyFeedback(review: MoveReview, reason: Reason, facts: MoveFacts): { ok: boolean; text: string } {
  const good = GOOD.has(review.cls);
  const actual = [...facts.reasons].filter((r) => r !== 'plan');
  const label = (r: Reason) => REASONS.find((x) => x.id === r)!.label.toLowerCase();
  const threatTxt = facts.threats.length ? ` Tvůj tah ${facts.threats.join(', ')}.` : '';
  const matches = reason === 'plan' ? actual.length === 0 || actual.includes('improve') : facts.reasons.has(reason);
  const bad = review.lines[0] ? ` ${review.lines[0]}` : '';
  if (good && matches) return { ok: true, text: `Dobrý tah ze správného důvodu.${threatTxt}` };
  if (good)
    return {
      ok: false,
      text: actual.length
        ? `Tah je dobrý, ale hlavně z jiného důvodu: ${actual.map(label).join('; ')}.${threatTxt} Vědět proč je stejně důležité jako najít tah.`
        : `Tah je v pořádku, ale nic z toho, co říkáš, nedělá: je to klidný tah.${threatTxt}`,
    };
  if (reason === 'defend' && facts.stillHanging.length)
    return {
      ok: false,
      text: `Chtěl ses bránit, ale ${facts.stillHanging.length === 1 ? 'figura' : 'figury'} na ${facts.stillHanging.join(' a ')} dál visí. ${CLASS_LABEL[review.cls]}.${bad}`,
    };
  if (reason === 'capture' && !facts.reasons.has('capture'))
    return { ok: false, text: `Tah nic nebere. ${CLASS_LABEL[review.cls]}.${bad}` };
  if (matches)
    return {
      ok: false,
      text: `Důvod sedí, ale tah má háček – ${CLASS_LABEL[review.cls].toLowerCase()}.${bad} Před tahem se vždy podívej, co po něm může soupeř.`,
    };
  return { ok: false, text: `${CLASS_LABEL[review.cls]}.${bad}` };
}

// ---------- Sebereflexe po partii ----------

export type Surprise = 'threat' | 'check' | 'capture' | 'plan' | 'nothing';

export const SURPRISES: { id: Surprise; label: string }[] = [
  { id: 'threat', label: 'Hrozba nebo dvojí úder' },
  { id: 'check', label: 'Šach nebo mat' },
  { id: 'capture', label: 'Braní, výměna' },
  { id: 'plan', label: 'Soupeřův plán' },
  { id: 'nothing', label: 'Nic mě nepřekvapilo' },
];

const SURPRISE_OF: Partial<Record<MistakeKind, Surprise>> = {
  visici: 'capture',
  vidlicka: 'threat',
  sach: 'check',
  mat: 'check',
  'zakladni-rada': 'check',
  pozicni: 'plan',
};

export interface TurningPoint {
  /** index tahu v seznamu tahů (0 = první půltah) */
  index: number;
  review: MoveReview;
}

/** Zlom partie: můj tah s největší ztrátou (alespoň nepřesnost). */
export function turningPoint(reviews: (MoveReview | null)[]): TurningPoint | null {
  let best: TurningPoint | null = null;
  reviews.forEach((r, i) => {
    if (!r || r.drop < 8) return;
    if (!best || r.drop > best.review.drop) best = { index: i, review: r };
  });
  return best;
}

export interface ReflectionResult {
  /** 'exact' = trefa, 'near' = do dvou mých tahů, 'miss', 'none' = partie bez zlomu */
  verdict: 'exact' | 'near' | 'miss' | 'none' | 'unknown';
  lines: string[];
}

/** Porovná hráčův odhad zlomu (index tahu nebo null = nevím) s rozborem. */
export function compareReflection(
  reviews: (MoveReview | null)[],
  sans: string[],
  guess: number | null,
  surprise: Surprise | null,
): ReflectionResult {
  const tp = turningPoint(reviews);
  const no = (i: number) => `${Math.floor(i / 2) + 1}.${i % 2 ? '..' : ''} ${sans[i] ?? ''}`.trim();
  const lines: string[] = [];
  let verdict: ReflectionResult['verdict'];
  if (!tp) {
    verdict = 'none';
    lines.push(
      guess === null
        ? 'Správně – partie neměla jasný zlom, hrál jsi bez vážné chyby.'
        : `Tah ${no(guess)} nebyl chyba – podle rozboru partie jasný zlom neměla.`,
    );
  } else {
    const dist = guess === null ? Infinity : Math.abs(guess - tp.index) / 2;
    verdict = guess === null ? 'unknown' : dist === 0 ? 'exact' : dist <= 2 ? 'near' : 'miss';
    const where = `${no(tp.index)} (${CLASS_LABEL[tp.review.cls].toLowerCase()})`;
    if (verdict === 'exact') lines.push(`Přesně tak! Zlom byl ${where}. Své chyby vidíš – to je velký krok.`);
    else if (verdict === 'near')
      lines.push(`Skoro. Zlom byl ${where}, ${guess! > tp.index ? 'dřív' : 'později'}, než sis myslel.`);
    else if (verdict === 'miss') lines.push(`Zlom byl jinde: ${where}. Takové chvíle se učíme poznávat.`);
    else lines.push(`Zlom byl ${where}.`);
    if (tp.review.lines[0]) lines.push(tp.review.lines[0]);
  }
  // co hráče překvapilo vs. typ chyb v partii
  const kinds = reviews.filter((r): r is MoveReview => !!r && !!r.kind && (r.cls === 'mistake' || r.cls === 'blunder'));
  if (surprise && kinds.length) {
    const expected = SURPRISE_OF[kinds[0].kind!];
    if (expected && expected === surprise) lines.push('A víš i proč: přesně tohle tě v partii stálo body.');
    else if (expected && surprise === 'nothing')
      lines.push('Pozor – „nic mě nepřekvapilo“, ale chyby vznikly z přehlédnutí. Nejvíc bolí to, co nevidíme.');
    else if (expected) lines.push(`Body tě ale stálo hlavně: ${SURPRISES.find((s) => s.id === expected)!.label.toLowerCase()}.`);
  }
  return { verdict, lines };
}
