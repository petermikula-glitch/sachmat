// „Kontrola před tahem“: kdy se spustí, porovnání tipu hráče s enginem, výsledek, statistika a synchronizace.
import { describe, it, expect } from 'vitest';
import type { Analysis } from '../src/lib/engine';
import { reviewMove } from '../src/lib/coach';
import { isCritical } from '../src/lib/critical';
import {
  PRECHECK_GAP,
  PRECHECK_MAX,
  precheckEnabled,
  precheckDue,
  logPrecheck,
  judgeGuess,
  isDanger,
  precheckResult,
  precheckAdvice,
  threatLines,
  addPrecheck,
  precheckSummary,
  EMPTY_PRECHECK,
  replaysRejected,
  type PrecheckWhen,
} from '../src/lib/precheck';
import { HELP_LEVELS, MAX_HELP, helpLevelOf } from '../src/lib/teacher';
import { mergeValue, COUNTER_KEYS } from '../src/lib/sync';

const A = (fen: string, lines: [number | { mate: number }, string[]][]): Analysis => ({
  fen,
  bestmove: lines[0]?.[1][0] ?? null,
  lines: lines.map(([s, pv]) => ({ score: typeof s === 'number' ? { cp: s } : s, pv, depth: 14 })),
});

/** bílý na tahu, černá dáma na d5 visí: Dxd5 vyhrává dámu, cokoli jiného (h3) ztrácí vlastní dámu po Dxd1+ */
const QUEENS = '6k1/5ppp/8/3q4/8/8/5PPP/3Q2K1 w - - 0 1';
const AFTER_H3 = '6k1/5ppp/8/3q4/8/7P/5PP1/3Q2K1 b - - 0 1';

describe('kdy se kontrola spustí', () => {
  const base: PrecheckWhen = { real: false, enabled: true, critical: true, needed: true, log: null, ply: 20, gameOver: false };

  it('jen v rozhodující chvíli partie s trenérem, se zapnutou kontrolou a dokud ji hráč potřebuje', () => {
    expect(precheckDue(base)).toBe(true);
    expect(precheckDue({ ...base, real: true })).toBe(false);
    expect(precheckDue({ ...base, enabled: false })).toBe(false);
    expect(precheckDue({ ...base, critical: false })).toBe(false);
    expect(precheckDue({ ...base, needed: false })).toBe(false);
    // po matu nebo patu není co odhadovat
    expect(precheckDue({ ...base, gameOver: true })).toBe(false);
  });

  it('nejvýš PRECHECK_MAX× za partii a s rozestupem PRECHECK_GAP půltahů', () => {
    let log = logPrecheck(null, 10);
    expect(log).toEqual({ n: 1, ply: 10 });
    // stejný půltah (po „Vybrat jiný tah“) ani hned další tah se znovu nekontroluje
    expect(precheckDue({ ...base, log, ply: 10 })).toBe(false);
    expect(precheckDue({ ...base, log, ply: 10 + PRECHECK_GAP - 2 })).toBe(false);
    expect(precheckDue({ ...base, log, ply: 10 + PRECHECK_GAP })).toBe(true);
    for (let i = 1; i < PRECHECK_MAX; i++) log = logPrecheck(log, 10 + i * PRECHECK_GAP);
    expect(log.n).toBe(PRECHECK_MAX);
    expect(precheckDue({ ...base, log, ply: 200 })).toBe(false);
  });

  it('míra pomoci: na nejvyšší úrovni („Bez Strážce“) se nespouští, jinak podle nastavení (výchozí zapnuto)', () => {
    for (const l of HELP_LEVELS) {
      const level = helpLevelOf(l.settings);
      expect(precheckEnabled(undefined, level, MAX_HELP)).toBe(level < MAX_HELP);
      expect(precheckEnabled(true, level, MAX_HELP)).toBe(level < MAX_HELP);
      expect(precheckEnabled(false, level, MAX_HELP)).toBe(false);
    }
  });

  it('testovací pozice je rozhodující (podle critical.ts)', () => {
    expect(isCritical(QUEENS, A(QUEENS, [[900, ['d1d5', 'h7h6']], [-900, ['h2h3', 'd5d1']]]))).toBe(true);
  });
});

describe('porovnání tipu hráče s enginem', () => {
  // po h3: černý vezme dámu se šachem; Dd2 / Dd4 jsou jen o něco slabší, Dxd1+ je jasně nejlepší
  const after = A(AFTER_H3, [
    [-950, ['d5d1', 'g1h2']],
    [-920, ['d5d4']],
    [-100, ['d5a2']],
  ]);

  it('přesně nejlepší odpověď → best', () => {
    expect(judgeGuess('d5d1', after, null, 'b')).toBe('best');
  });
  it('odpověď mezi variantami jen o kousek horší → equal; výrazně horší → weaker', () => {
    expect(judgeGuess('d5d4', after, null, 'b')).toBe('equal');
    expect(judgeGuess('d5a2', after, null, 'b')).toBe('weaker');
  });
  it('odpověď mimo varianty: rozhodne její vlastní hodnocení', () => {
    expect(judgeGuess('h7h6', after, { cp: -940 }, 'b')).toBe('equal');
    expect(judgeGuess('h7h6', after, { cp: 50 }, 'b')).toBe('weaker');
    // bez hodnocení se nedá říct, že je stejně dobrá
    expect(judgeGuess('h7h6', after, null, 'b')).toBe('weaker');
    // mat je pro soupeře vždycky aspoň stejně dobrý
    expect(judgeGuess('h7h6', A(AFTER_H3, [[-300, ['d5d1']]]), { mate: -1 }, 'b')).toBe('equal');
  });
  it('„Nic nebezpečného“ → none', () => {
    expect(judgeGuess(null, after, null, 'b')).toBe('none');
  });
  it('soupeř bílými: hodnocení z jeho pohledu', () => {
    const w = A('4k3/8/8/8/8/8/8/4K2R w K - 0 1', [[500, ['h1h8']], [480, ['e1g1']]]);
    expect(judgeGuess('e1g1', w, null, 'w')).toBe('equal');
    expect(judgeGuess('e1d1', w, { cp: -50 }, 'w')).toBe('weaker');
  });
});

describe('výsledek kontroly', () => {
  // skutečné hodnocení tahu h3 trenérem (coach.ts): hrubá chyba
  const before = A(QUEENS, [[900, ['d1d5', 'h7h6']], [-900, ['h2h3', 'd5d1']]]);
  const afterH3 = A(AFTER_H3, [[-950, ['d5d1', 'g1h2']]]);
  const review = reviewMove(1, QUEENS, 'h2h3', before, afterH3);

  it('tah, který ztrácí dámu, je nebezpečný; dobrý tah ne', () => {
    expect(review.cls).toBe('blunder');
    expect(isDanger(review.cls)).toBe(true);
    for (const c of ['best', 'good', 'ok', 'inaccuracy']) expect(isDanger(c)).toBe(false);
    expect(isDanger('mistake')).toBe(true);
  });

  it('vysvětlení hrozby neprozradí lepší tah', () => {
    expect(review.lines.some((l) => l.startsWith('Lepší bylo'))).toBe(true);
    const t = threatLines(review.lines);
    expect(t.length).toBeGreaterThan(0);
    expect(t.some((l) => /Lepší bylo|Přehlédl jsi mat/.test(l))).toBe(false);
  });

  it('správný tip u nebezpečného tahu: hrozba nalezena, rada vybrat jiný tah', () => {
    const r = precheckResult('best', true, 'Dxd1+');
    expect(r).toMatchObject({ found: true, danger: true, threatFound: true, tone: 'warn', title: 'Správně, tohle je soupeřova nejlepší odpověď.' });
    expect(precheckAdvice(r, 'blunder')).toContain('hrubá chyba');
  });

  it('„Nic nebezpečného“, když hrozba je: nenalezeno, varování s nejlepší odpovědí', () => {
    const r = precheckResult('none', true, 'Dxd1+');
    expect(r).toMatchObject({ found: false, danger: true, threatFound: false, tone: 'warn' });
    expect(r.title).toContain('Dxd1+');
    expect(precheckAdvice(r, 'mistake')).toContain('zhoršil');
  });

  it('„Nic nebezpečného“ u bezpečného tahu je správně; slabší tip u bezpečného tahu ne', () => {
    expect(precheckResult('none', false, 'h6')).toMatchObject({ found: true, danger: false, tone: 'good' });
    const w = precheckResult('weaker', false, 'h6');
    expect(w).toMatchObject({ found: false, danger: false, tone: 'info' });
    expect(precheckAdvice(w, 'good')).toContain('snese');
    expect(precheckResult('equal', false, 'h6')).toMatchObject({ found: true, threatFound: false, tone: 'good' });
  });
});

describe('odmítnutý tah', () => {
  it('stejný tah ve stejné pozici po „Vybrat jiný tah“ zruší připsanou záchranu; jiný tah nebo pozice ne', () => {
    const fen = '6k1/5ppp/8/3q4/8/8/5PPP/3Q2K1 w - - 0 1';
    const r = { fen, uci: 'h2h3' };
    expect(replaysRejected(r, fen, 'h2h3')).toBe(true);
    expect(replaysRejected(r, fen, 'd1d5')).toBe(false);
    expect(replaysRejected(r, fen.replace(' w ', ' b '), 'h2h3')).toBe(false);
    expect(replaysRejected(null, fen, 'h2h3')).toBe(false);
  });
});

describe('statistika kontrol', () => {
  it('počítá kontroly, správné odpovědi, nalezené hrozby a změněné tahy', () => {
    let s = EMPTY_PRECHECK;
    s = addPrecheck(s, precheckResult('best', true, 'x'), true);
    s = addPrecheck(s, precheckResult('none', true, 'x'), false);
    s = addPrecheck(s, precheckResult('none', false, 'x'), false);
    expect(s).toEqual({ checks: 3, found: 2, threats: 2, threatsFound: 1, changed: 1 });
    expect(precheckSummary(s)).toBe(
      'Správně jsi odhadl soupeřovu odpověď ve 2 ze 3 případů. Když tah něco kazil (2×), hrozbu jsi odhalil 1×. Po kontrole jsi tah změnil 1×.',
    );
  });
  it('bez kontrol žádný řádek; jedna kontrola česky správně', () => {
    expect(precheckSummary(EMPTY_PRECHECK)).toBeNull();
    expect(precheckSummary(addPrecheck(EMPTY_PRECHECK, precheckResult('none', false, 'x'), false))).toBe(
      'Správně jsi odhadl soupeřovu odpověď v 1 z 1 případu. Tah jsi po kontrole zatím nikdy nezměnil.',
    );
    expect(precheckSummary({ checks: 10, found: 7, threats: 0, threatsFound: 0, changed: 3 })).toContain('ve 7 z 10 případů');
  });
  it('synchronizace: počítadla ze dvou zařízení se sčítají', () => {
    expect(COUNTER_KEYS.has('sachmat.precheck')).toBe(true);
    const base = { checks: 2, found: 1, threats: 1, threatsFound: 0, changed: 0 };
    const a = { checks: 4, found: 2, threats: 2, threatsFound: 1, changed: 1 };
    const b = { checks: 3, found: 2, threats: 1, threatsFound: 0, changed: 1 };
    const m = JSON.parse(mergeValue('sachmat.precheck', JSON.stringify(a), JSON.stringify(b), JSON.stringify(base)));
    expect(m).toEqual({ checks: 5, found: 3, threats: 2, threatsFound: 1, changed: 2 });
  });
});
