// Trenér: z rozboru enginu dělá srozumitelná česká vysvětlení.
import { Chess, type Color, type Square } from 'chess.js';
import type { Analysis, Score } from './engine';
import { isCritical, type PrevMove } from './critical';
import {
  ACC,
  FEMININE,
  MY_ACC,
  MY_NOM,
  PRON_ACC,
  NAME,
  THEIR_ACC,
  VALUE,
  cz,
  forkTargets,
  hangingPieces,
  moveAccuracy,
  parseUci,
  pvToSan,
  tryMove,
  winPct,
} from './chessutil';

export type MoveClass = 'best' | 'good' | 'ok' | 'inaccuracy' | 'mistake' | 'blunder';

export const CLASS_LABEL: Record<MoveClass, string> = {
  best: 'Nejlepší tah',
  good: 'Výborný tah',
  ok: 'Dobrý tah',
  inaccuracy: 'Nepřesnost',
  mistake: 'Chyba',
  blunder: 'Hrubá chyba',
};
export const CLASS_ICON: Record<MoveClass, string> = {
  best: '★',
  good: '✓',
  ok: '·',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

export interface Arrow {
  orig: Square;
  dest: Square;
  brush: 'green' | 'red' | 'blue' | 'yellow';
}

export interface MoveReview {
  ply: number;
  uci: string;
  san: string;
  fenBefore: string;
  fenAfter: string;
  cls: MoveClass;
  drop: number;
  accuracy: number;
  bestUci: string | null;
  bestSan: string | null;
  bestLine: string[];
  scoreAfter: Score | undefined;
  /** krátký nadpis */
  title: string;
  /** vysvětlení po větách */
  lines: string[];
  arrows: Arrow[];
  /** typ přehlédnutí u chyb a hrubých chyb */
  kind?: MistakeKind;
  /** skvělý tah: nejlepší tah v pozici, kde všechno ostatní bylo výrazně horší */
  only?: boolean;
  /** rozhodující pozice (pravidlo v critical.ts); starší rozbory příznak nemají = klidný tah */
  crit?: true;
}

/** Proč jsem to přehlédl? Typy chyb pro přehled v Pokroku. */
export type MistakeKind =
  | 'visici'
  | 'vidlicka'
  | 'sach'
  | 'mat'
  | 'zakladni-rada'
  | 'prehlednuty-mat'
  | 'prilezitost'
  | 'pozicni';

export const KIND_INFO: Record<MistakeKind, { label: string; tip: string; drill: string }> = {
  visici: {
    label: 'Nechal jsem figuru bez ochrany',
    tip: 'Před každým tahem: „Co po tomhle tahu napadá soupeř a je to kryté?“',
    drill: '#/trenink/strazce',
  },
  vidlicka: {
    label: 'Přehlédl jsem soupeřovu vidličku',
    tip: 'Hledej pole, ze kterých soupeřův jezdec nebo dáma napadne dvě tvé figury naráz.',
    drill: '#/ulohy?filtr=vidlicka',
  },
  sach: {
    label: 'Přehlédl jsem soupeřův šach',
    tip: 'Projdi všechny šachy, které soupeř může dát – i ty „nesmyslné“.',
    drill: '#/trenink/propocet/sachy',
  },
  mat: {
    label: 'Dovolil jsem mat',
    tip: 'Když je tvůj král málo krytý, zeptej se před každým tahem: „Může mi dát soupeř šach a co pak?“',
    drill: '#/ulohy?filtr=mat2',
  },
  'zakladni-rada': {
    label: 'Mat na základní řadě',
    tip: 'Udělej králi „okénko“ (h3/h6 nebo g3/g6), než se otevřou linie.',
    drill: '#/ulohy?filtr=mat1',
  },
  'prehlednuty-mat': {
    label: 'Přehlédl jsem vlastní mat',
    tip: 'Než zahraješ tichý tah, projdi všechny své šachy.',
    drill: '#/ulohy?filtr=mat2',
  },
  prilezitost: {
    label: 'Přehlédl jsem vlastní taktiku',
    tip: 'Šachy, braní, hrozby – v tomhle pořadí hledej nejdřív své silné tahy.',
    drill: '#/trenink/propocet/kandidati',
  },
  pozicni: {
    label: 'Strategická chyba',
    tip: 'Hledej plán: nejhůř postavená figura, slabá pole, otevřené linie.',
    drill: '#/trenink/plany',
  },
};

/** Zařadí chybu podle toho, co hráč přehlédl. */
export function mistakeKind(
  fenBefore: string,
  uci: string,
  bestUci: string | null,
  after: Analysis,
  sBefore: Score | undefined,
  sAfter: Score,
): MistakeKind {
  const me = fenBefore.split(' ')[1] as Color;
  const sign = me === 'w' ? 1 : -1;
  const played = tryMove(fenBefore, uci);
  if (!played) return 'pozicni';
  const fenAfter = played.chess.fen();
  // 1) dovolil jsem mat
  if (sAfter.mate !== undefined && sAfter.mate * sign < 0) {
    const pv = after.lines[0]?.pv ?? (after.bestmove ? [after.bestmove] : []);
    const c = new Chess(fenAfter);
    let last: ReturnType<Chess['move']> | null = null;
    for (const u of pv) {
      try {
        last = c.move(parseUci(u));
      } catch {
        break;
      }
    }
    if (c.isCheckmate() && last) {
      const k = c.findPiece({ type: 'k', color: me })[0];
      const rank = me === 'w' ? '1' : '8';
      if (k && k[1] === rank && (last.piece === 'r' || last.piece === 'q') && last.to[1] === rank) return 'zakladni-rada';
    }
    return 'mat';
  }
  // 2) měl jsem mat a nezahrál ho
  if (sBefore?.mate !== undefined && sBefore.mate * sign > 0) return 'prehlednuty-mat';
  // 3) co udělá soupeř
  const reply = after.bestmove ? tryMove(fenAfter, after.bestmove) : null;
  if (reply) {
    const m = reply.move;
    if (forkTargets(reply.chess, m.to).length >= 2) return 'vidlicka';
    if (m.captured) {
      const defended = played.chess.attackers(m.to, me).length > 0;
      if (!defended || VALUE[m.captured] > VALUE[m.piece]) return 'visici';
    }
    if (m.san.includes('+')) return 'sach';
  }
  const hangingBefore = new Set(hangingPieces(new Chess(fenBefore), me).map((h) => h.sq));
  if (hangingPieces(played.chess, me).some((h) => !hangingBefore.has(h.sq) || h.sq === played.move.to)) return 'visici';
  // 4) nevyužil jsem vlastní taktiku
  if (bestUci) {
    const b = tryMove(fenBefore, bestUci);
    if (b && (b.move.captured || b.move.san.includes('+') || forkTargets(b.chess, b.move.to).length >= 2)) return 'prilezitost';
  }
  return 'pozicni';
}

/**
 * Zařazení tahu podle ztráty šance na výhru (0–100 %). Hranice nepřesnost / chyba /
 * hrubá chyba odpovídají Lichess (0,1 / 0,2 / 0,3 na škále −1…1, tj. 5 / 10 / 15 %).
 */
export function classify(drop: number, isBest: boolean): MoveClass {
  if (isBest || drop < 1) return 'best';
  if (drop < 2.5) return 'good';
  if (drop < 5) return 'ok';
  if (drop < 10) return 'inaccuracy';
  if (drop < 15) return 'mistake';
  return 'blunder';
}

const PRAISE = [
  'Výborně, přesně tohle bych zahrál i já.',
  'Skvělý tah!',
  'Přesně tak. Nejlepší tah v pozici.',
  'Paráda, našel jsi nejlepší pokračování.',
];
const GOOD = ['Dobrý tah.', 'Solidní volba.', 'V pořádku, to jde.'];

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length];
}

/** Popíše, co udělá daný tah (braní, šach, mat, vidlička…) – z pohledu toho, kdo ho hraje. */
function describeTactic(fen: string, uci: string, actor: 'me' | 'them'): string | null {
  const r = tryMove(fen, uci);
  if (!r) return null;
  const { chess, move } = r;
  const san = cz(move.san);
  const victimAcc = actor === 'them' ? MY_ACC : THEIR_ACC;
  if (chess.isCheckmate()) return actor === 'them' ? `Soupeř dá mat tahem ${san}.` : `${san} je mat!`;
  const forks = forkTargets(chess, move.to);
  if (forks.length >= 2 && move.piece !== 'p') {
    const names = forks.map((f) => `${victimAcc[f.type]} na ${f.sq}`).join(' a ');
    return actor === 'them'
      ? `Soupeř má vidličku ${san}: napadne současně ${names}.`
      : `Tah ${san} je vidlička – napadá současně ${names}.`;
  }
  if (move.captured) {
    const before = new Chess(fen);
    const defended = before.attackers(move.to, before.turn() === 'w' ? 'b' : 'w').length > 0;
    const what = victimAcc[move.captured];
    if (actor === 'them')
      return defended && VALUE[move.captured] <= VALUE[move.piece]
        ? `Soupeř může tahem ${san} vzít ${what} na ${move.to}.`
        : `Soupeř může tahem ${san} zadarmo vzít ${what} na ${move.to}.`;
    return defended && VALUE[move.captured] <= VALUE[move.piece]
      ? `Tahem ${san} bereš ${what} na ${move.to}.`
      : `Tahem ${san} vyhráváš ${what} na ${move.to}.`;
  }
  if (move.san.includes('+'))
    return actor === 'them' ? `Soupeř odpoví šachem ${san}.` : `Silný je šach ${san}.`;
  if (move.promotion) return actor === 'them' ? `Soupeř promění pěšce: ${san}.` : `Proměna pěšce ${san}!`;
  return null;
}

function mateText(score: Score | undefined, color: Color): string | null {
  if (!score || score.mate === undefined) return null;
  const m = color === 'w' ? score.mate : -score.mate;
  // „jedním tahem“, „ve 2/3/4 tazích“, „v 5 tazích“ (ve jen před dv-, tř-, čt-)
  const inMoves = (n: number) =>
    n === 1 ? 'jedním tahem' : `${[2, 3, 4, 12, 13, 14].includes(n) || (n >= 20 && n < 50) ? 've' : 'v'} ${n} tazích`;
  if (m > 0) return `Máš vynucený mat ${inMoves(m)}.`;
  return `Soupeř má vynucený mat ${inMoves(-m)}.`;
}

/**
 * Hlavní funkce trenéra: zhodnotí tah hráče.
 * @param before rozbor pozice PŘED tahem (hráč na tahu)
 * @param after rozbor pozice PO tahu (soupeř na tahu)
 * @param prev soupeřův předchozí tah (pozice před ním a tah) – pro posouzení, jestli byla pozice rozhodující
 */
export function reviewMove(ply: number, fenBefore: string, uci: string, before: Analysis, after: Analysis, prev?: PrevMove | null): MoveReview {
  const me: Color = fenBefore.split(' ')[1] as Color;
  const played = tryMove(fenBefore, uci)!;
  const fenAfter = played.chess.fen();
  const san = cz(played.move.san);

  const sBefore = before.lines[0]?.score;
  const sAfter = after.lines[0]?.score ?? (played.chess.isCheckmate() ? { mate: me === 'w' ? 1 : -1 } : { cp: 0 });
  const wBefore = sBefore ? winPct(sBefore, me) : 50;
  const wAfter = winPct(sAfter, me);
  const isBest = before.bestmove === uci;
  const drop = Math.max(0, wBefore - wAfter);
  const cls = classify(drop, isBest);

  const bestUci = before.bestmove;
  const bestSan = bestUci ? (tryMove(fenBefore, bestUci) ? cz(tryMove(fenBefore, bestUci)!.move.san) : null) : null;
  const bestLine = bestUci ? pvToSan(fenBefore, before.lines[0]?.pv ?? [bestUci], 5) : [];

  const lines: string[] = [];
  const arrows: Arrow[] = [];
  let title = CLASS_LABEL[cls];

  if (played.chess.isCheckmate()) {
    title = 'Mat!';
    lines.push(`${san} – mat! Gratuluji k vítězství.`);
  } else if (cls === 'best' || cls === 'good') {
    const tactic = describeTactic(fenBefore, uci, 'me');
    lines.push(cls === 'best' ? pick(PRAISE, ply) : pick(GOOD, ply));
    if (tactic) lines.push(tactic);
    const mt = mateText(sAfter, me);
    if (mt && (sAfter.mate ?? 0) * (me === 'w' ? 1 : -1) > 0) lines.push(mt);
  } else {
    // Co je na tahu špatně? 1) Odpověď soupeře
    const reply = after.bestmove;
    let explained = false;
    if (reply) {
      const t = describeTactic(fenAfter, reply, 'them');
      if (t) {
        lines.push(t);
        explained = true;
        const r = parseUci(reply);
        arrows.push({ orig: r.from, dest: r.to, brush: 'red' });
      }
    }
    // 2) Visící figury po tahu
    const hangingNow = hangingPieces(played.chess, me);
    const hangingBefore = new Set(hangingPieces(new Chess(fenBefore), me).map((h) => h.sq));
    const newHanging = hangingNow.filter((h) => !hangingBefore.has(h.sq) || h.sq === played.move.to);
    if (newHanging.length && !explained) {
      const h = newHanging[0];
      const moved = h.sq === played.move.to;
      const verb = FEMININE[h.type] ? 'zůstala' : 'zůstal';
      lines.push(
        moved
          ? `Po tahu ${san} je ${MY_NOM[h.type]} na ${h.sq} ${FEMININE[h.type] ? 'napadená a není dost krytá' : 'napadený a není dost krytý'}.`
          : `${cap(MY_NOM[h.type])} na ${h.sq} teď ${verb} bez dostatečné ochrany.`,
      );
      arrows.push({ orig: h.attacker, dest: h.sq, brush: 'red' });
      explained = true;
    }
    const mt = mateText(sAfter, me);
    if (mt && (sAfter.mate ?? 0) * (me === 'w' ? 1 : -1) < 0) lines.push(mt);
    if (!explained && reply) {
      const replyLine = pvToSan(fenAfter, after.lines[0]?.pv ?? [reply], 4);
      lines.push(`Soupeř teď může hrát ${replyLine.join(' ')} a jeho pozice se zlepší.`);
      const r = parseUci(reply);
      arrows.push({ orig: r.from, dest: r.to, brush: 'red' });
    }
    // 3) Co bylo lepší
    if (bestUci && bestSan) {
      const t = describeTactic(fenBefore, bestUci, 'me');
      const mBefore = mateText(sBefore, me);
      if (mBefore && (sBefore?.mate ?? 0) * (me === 'w' ? 1 : -1) > 0 && (sAfter.mate === undefined || (sAfter.mate ?? 0) * (me === 'w' ? 1 : -1) <= 0))
        lines.push(`Přehlédl jsi mat! ${mBefore.replace('Máš', 'Měl jsi')} ${Math.abs(sBefore?.mate ?? 0) === 1 ? 'Byl to tah' : 'Začínal tahem'} ${bestSan}.`);
      else if (t) lines.push(`Lepší bylo ${bestSan}. ${t}`);
      else lines.push(`Lepší bylo ${bestSan} (${bestLine.join(' ')}).`);
      const b = parseUci(bestUci);
      arrows.push({ orig: b.from, dest: b.to, brush: 'green' });
    }
  }

  // jediný dobrý tah (druhý nejlepší ztrácí aspoň 15 %) a hráč ho našel
  const l2 = before.lines[1]?.score;
  const only = cls === 'best' && !!sBefore && !!l2 && wBefore - winPct(l2, me) >= 15 && wBefore < 97;
  if (only && !played.chess.isCheckmate()) lines[0] = 'Skvělý tah! Tady byl jen jeden dobrý tah a ty jsi ho našel.';
  const kind = cls === 'mistake' || cls === 'blunder' ? mistakeKind(fenBefore, uci, bestUci, after, sBefore, sAfter) : undefined;
  if (kind && kind !== 'pozicni') lines.push(`Tip: ${KIND_INFO[kind].tip}`);
  const crit = isCritical(fenBefore, before, prev);

  return {
    ply,
    uci,
    san,
    fenBefore,
    fenAfter,
    cls,
    drop,
    accuracy: moveAccuracy(drop),
    bestUci,
    bestSan,
    bestLine,
    scoreAfter: sAfter,
    title,
    lines,
    arrows,
    kind,
    only,
    ...(crit ? { crit: true as const } : {}),
  };
}

/** Odpověď na otázku „Co soupeř hrozí?“ – z rozboru pozice s prázdným tahem. */
export function describeThreat(
  nullFen: string,
  a: Analysis,
  me: Color,
  baseWin = 50,
): { text: string; arrow?: Arrow } {
  if (!a.bestmove) return { text: 'Soupeř teď nic konkrétního nehrozí.' };
  const s = a.lines[0]?.score;
  const r = parseUci(a.bestmove);
  const arrow: Arrow = { orig: r.from, dest: r.to, brush: 'red' };
  const t = describeTactic(nullFen, a.bestmove, 'them');
  // jak moc by hrozba bolela? (o kolik by klesla moje šance, kdyby soupeř táhl znovu)
  const pain = s ? baseWin - winPct(s, me) : 0;
  if (t && pain > 10) return { text: `Pozor, hrozba! ${t.replace('Soupeř odpoví', 'Soupeř chystá')}`, arrow };
  if (pain > 15) return { text: `Soupeř chystá ${pvToSan(nullFen, a.lines[0].pv, 3).join(' ')}. Hlídej to.`, arrow };
  return { text: 'Žádná vážná hrozba není. Můžeš se soustředit na svůj plán.' };
}

/** Stupňovaná nápověda: 1 = obecná rada, 2 = která figura, 3 = celý tah. */
export function hint(fen: string, a: Analysis, level: number): { text: string; arrows: Arrow[]; squares: Square[] } {
  if (!a.bestmove) return { text: 'Tady už není co hledat.', arrows: [], squares: [] };
  const r = tryMove(fen, a.bestmove);
  const m = parseUci(a.bestmove);
  const me = fen.split(' ')[1] as Color;
  if (!r) return { text: '', arrows: [], squares: [] };
  if (level <= 1) {
    const before = new Chess(fen);
    const hanging = hangingPieces(before, me);
    let text: string;
    if (r.chess.isCheckmate()) text = 'Tady je mat jedním tahem! Prohlédni všechny šachy.';
    else if (a.lines[0]?.score.mate !== undefined && (a.lines[0].score.mate ?? 0) * (me === 'w' ? 1 : -1) > 0)
      text = 'Máš vynucený mat. Začni šachy – které tahy dávají šach?';
    else if (hanging.length && hanging[0].sq === m.from)
      text = `${cap(MY_NOM[hanging[0].type])} na ${hanging[0].sq} je v ohrožení. Postarej se o ${PRON_ACC[hanging[0].type]}.`;
    else if (r.move.captured) text = 'Podívej se na braní. Nedá se něco výhodně vzít?';
    else if (r.move.san.includes('+')) text = 'Zkus se podívat na šachy.';
    else if (hanging.length) text = `Pozor – ${MY_NOM[hanging[0].type]} na ${hanging[0].sq} není v bezpečí.`;
    else if (forkTargets(r.chess, m.to).length >= 2) text = 'Hledej dvojí úder – tah, který napadne dvě věci najednou.';
    else text = 'Najdi svou nejhůř postavenou figuru a zlepši ji. Nebo zjisti, co chce soupeř, a zabraň tomu.';
    return { text, arrows: [], squares: [] };
  }
  if (level === 2) return { text: `Táhni figurou na ${m.from} (${NAME[r.move.piece]}).`, arrows: [], squares: [m.from] };
  return {
    text: `Nejlepší tah: ${cz(r.move.san)}. ${describeTactic(fen, a.bestmove, 'me') ?? ''}`.trim(),
    arrows: [{ orig: m.from, dest: m.to, brush: 'green' }],
    squares: [],
  };
}

/** Tipy k zásadám zahájení (každý se v partii ukáže nejvýš jednou). */
export function openingTip(fenBefore: string, uci: string, myMoveNumber: number, shown: Set<string>): string | null {
  if (myMoveNumber > 12) return null;
  const r = tryMove(fenBefore, uci);
  if (!r) return null;
  const { move, chess } = r;
  const me = move.color;
  const backRank = me === 'w' ? '1' : '8';
  const undeveloped = ['b', 'c', 'f', 'g']
    .map((f) => chess.get(`${f}${backRank}` as Square))
    .filter((p) => p && p.color === me && (p.type === 'n' || p.type === 'b')).length;

  const tips: [string, boolean, string][] = [
    [
      'queen',
      move.piece === 'q' && myMoveNumber <= 5 && !move.captured,
      'Dámu je lepší v zahájení nevyvádět brzy – soupeř ji bude honit a přitom vyvine své figury. Nejdřív jezdci a střelci.',
    ],
    [
      'rim',
      move.piece === 'n' && (move.to[0] === 'a' || move.to[0] === 'h'),
      '„Jezdec na okraji – hanba a zkáza“. Z okraje kontroluje jezdec jen polovinu polí. Do středu (f3, c3, f6, c6) je obvykle silnější.',
    ],
    [
      'twice',
      myMoveNumber <= 8 && move.piece !== 'p' && move.piece !== 'k' && undeveloped >= 2 && wasMovedBefore(fenBefore, move.from, me),
      'V zahájení je dobré táhnout každou figurou jen jednou, dokud nejsou vyvinuté všechny. Každý tah navíc je ztracené tempo.',
    ],
    [
      'castle',
      myMoveNumber >= 10 && move.piece !== 'k' && !move.san.startsWith('O-O') && kingInCenter(chess, me),
      'Tvůj král je pořád ve středu. Zvaž rošádu – král bude v bezpečí a věž se dostane do hry.',
    ],
    [
      'fpawn',
      move.piece === 'p' && myMoveNumber <= 6 && move.from[0] === 'f' && !move.captured,
      'Tah pěšcem f v zahájení oslabuje diagonálu ke králi (e1–h4 / e8–h5). Dej si pozor na šachy dámou.',
    ],
  ];
  for (const [key, cond, text] of tips) {
    if (cond && !shown.has(key)) {
      shown.add(key);
      return text;
    }
  }
  return null;
}

function wasMovedBefore(fen: string, from: string, me: Color): boolean {
  // figura už není na výchozím poli, pokud stojí mimo základní řadu
  const rank = from[1];
  return me === 'w' ? rank !== '1' : rank !== '8';
}

function kingInCenter(chess: Chess, me: Color): boolean {
  const k = chess.findPiece({ type: 'k', color: me })[0];
  if (!k) return false;
  const rights = chess.getCastlingRights(me);
  return ['d', 'e'].includes(k[0]) && (rights.k || rights.q);
}

export { ACC };

/** Klíčové momenty partie: nejhorší chyby (podle propadu šancí), nejvýš `max`, v pořadí partie. */
export function keyMoments(reviews: (MoveReview | null)[], max = 3): MoveReview[] {
  const bad = reviews.filter(
    (r): r is MoveReview => !!r && !!r.bestUci && (r.cls === 'blunder' || r.cls === 'mistake' || r.cls === 'inaccuracy'),
  );
  return bad
    .sort((a, b) => b.drop - a.drop)
    .slice(0, max)
    .sort((a, b) => a.ply - b.ply);
}

/** Týdenní slepé místo: věta „Tento týden ti nejčastěji utíkaly …“ a téma úloh, které ho procvičí. */
export const KIND_WEEK: Record<MistakeKind, { phrase: string; filter: string | null; theme: string }> = {
  visici: { phrase: 'figury, které jsi nechal bez ochrany', filter: 'pozornost', theme: 'pozornost' },
  vidlicka: { phrase: 'soupeřovy vidličky', filter: 'vidlicka', theme: 'vidličky' },
  sach: { phrase: 'soupeřovy šachy', filter: 'mezitah', theme: 'mezitahy a šachy' },
  mat: { phrase: 'matové útoky na tvého krále', filter: 'mat2', theme: 'mat dvěma tahy' },
  'zakladni-rada': { phrase: 'maty na základní řadě', filter: 'mat1', theme: 'mat jedním tahem' },
  'prehlednuty-mat': { phrase: 'tvoje vlastní maty', filter: 'mat2', theme: 'mat dvěma tahy' },
  prilezitost: { phrase: 'tvoje vlastní taktické šance', filter: 'kombinace', theme: 'kombinace' },
  pozicni: { phrase: 'strategická rozhodnutí', filter: null, theme: 'plány' },
};
