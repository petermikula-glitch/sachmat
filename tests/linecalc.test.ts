// Úlohy v režimu „Zapiš celou variantu“: porovnání zapsané varianty s řešením, texty a statistika.
// Pozice a řešení jsou skutečné úlohy z databáze Lichess; hodnocení „enginu“ jsou pevná (napodobená),
// aby test nezávisel na Stockfishi – čísla odpovídají hloubce 12 místního Stockfishe (viz komentáře).
import { describe, it, expect } from 'vitest';
import { tryMove } from '../src/lib/chessutil';
import { canExtend, parseLineText } from '../src/lib/fullline';
import {
  EMPTY_LINECALC,
  addLineVerdict,
  inMove,
  judgeLine,
  lineCalcLine,
  lineCalcSummary,
  pawns,
  replyTolerance,
  verdictText,
  type Evaluate,
  type LineVerdict,
} from '../src/lib/lineCalc';
import { mergeValue } from '../src/lib/sync';

// Lichess 07CoK: po 1… c4 vazba 2. Sb4 Dxb4 3. Dxb4+ (bílý vyhraje dámu za střelce)
const PIN = '5k1r/1p1n1pp1/p2q1n1p/3p4/P1pP4/5N2/1PPB1PPP/R3Q1K1 w - - 0 19';
const PIN_SOL = ['d2b4', 'd6b4', 'e1b4'];
// mat 2. tahem, poslední tah má tři možnosti: 1. Vxe8+ Jf8 2. Vxf8# / exf8D# / exf8V#
const MATE2 = '3Rr2k/p1p1P1pp/2B3nb/8/2P5/1P5K/PB5P/6q1 w - - 0 31';
const MATE2_SOL = ['d8e8', 'g6f8', 'e8f8'];
// vidlička s dvojšachem: 1… Jc2+ 2. Kf1 Jxd4
const FORK = 'r5k1/pp3pb1/5Pp1/q7/1n1Q4/BP2P3/P4P2/R3K2R b KQ - 0 27';
const FORK_SOL = ['b4c2', 'e1f1', 'c2d4'];

const fenAfter = (fen: string, moves: string[]) => moves.reduce((f, u) => tryMove(f, u)!.chess.fen(), fen);

/** Napodobený engine: pozice (po tazích z PIN) → hodnocení z pohledu bílého a nejlepší tah. */
function fakeEngine(table: [string[], number, string?][]): { evaluate: Evaluate; calls: string[] } {
  const map = new Map(table.map(([moves, cp, best]) => [fenAfter(PIN, moves), { cp, best }]));
  const calls: string[] = [];
  return {
    calls,
    evaluate: async (fen) => {
      calls.push(fen);
      return map.get(fen) ?? null;
    },
  };
}

// hodnocení místního Stockfishe (hloubka 12) po druhém tahu bílého a odpovědích černého
const ENGINE = fakeEngine([
  [['d2b4', 'd6b4'], 830, 'e1b4'], // řešení
  [['d2b4', 'f6e4'], 814, 'b4d6'], // stejně dobrá obrana (o 16 setin horší pro černého)
  [['d2b4', 'f6g8'], 1400, 'b4d6'], // jasně horší obrana
  [['d2b4', 'f6e4', 'b4d6'], 820], // po jiné obraně bere dámu – dobrý tah
  [['d2b4', 'f6e4', 'a1a2'], 100], // po jiné obraně slabý tah
]);

describe('judgeLine – kde se výpočet rozešel', () => {
  it('celá varianta jako řešení je správně (engine se neptá)', async () => {
    const e = fakeEngine([]);
    const v = await judgeLine(PIN, PIN_SOL, PIN_SOL, { evaluate: e.evaluate });
    expect(v).toEqual({ ok: true, matched: 3, total: 3 });
    expect(e.calls).toHaveLength(0);
  });

  it('tahy zapsané navíc nevadí', async () => {
    const v = await judgeLine(PIN, PIN_SOL, [...PIN_SOL, 'f8g8'], {});
    expect(v.ok).toBe(true);
  });

  it('jiný vlastní tah = chyba ve vlastním tahu', async () => {
    const v = await judgeLine(PIN, PIN_SOL, ['d2e3', 'd6b4'], { evaluate: ENGINE.evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'own', at: 0, played: 'd2e3', expected: 'd2b4', matched: 0 });
    expect(verdictText(PIN, PIN_SOL, ['d2e3', 'd6b4'], v)).toEqual({
      title: 'Hned první tah je jinak',
      text: 'Tvůj výpočet se rozešel v 1. tahu: počítal jsi s tahem Se3, ale správně je Sb4.',
    });
  });

  it('horší odpověď soupeře, než je v řešení = chyba v odpovědi soupeře', async () => {
    const line = ['d2b4', 'f6g8', 'b4d6'];
    const v = await judgeLine(PIN, PIN_SOL, line, { evaluate: ENGINE.evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'reply', at: 1, played: 'f6g8', expected: 'd6b4', matched: 1, replyLoss: 570 });
    const t = verdictText(PIN, PIN_SOL, line, v);
    expect(t.title).toBe('Soupeř se brání jinak');
    expect(t.text).toBe(
      'Tvůj výpočet se rozešel v 1. tahu: počítal jsi s odpovědí soupeře …Jg8, ale soupeř zahraje …Dxb4. ' +
        'Tahle obrana je pro soupeře výrazně lepší – vždycky hledej jeho nejsilnější odpověď, ne tu, která se hodí tobě.',
    );
  });

  it('stejně dobrá odpověď soupeře není chyba, když je správně i můj další tah', async () => {
    const line = ['d2b4', 'f6e4', 'b4d6'];
    const v = await judgeLine(PIN, PIN_SOL, line, { evaluate: ENGINE.evaluate });
    expect(v).toEqual({ ok: true, matched: 1, total: 3, fairReply: { at: 1, played: 'f6e4', expected: 'd6b4' } });
    const t = verdictText(PIN, PIN_SOL, line, v);
    expect(t.title).toBe('✓ Výpočet sedí');
    expect(t.text).toBe(
      'Celou variantu jsi spočítal správně. V 1. tahu jsi počítal s obranou …Je4, řešení pokračuje …Dxb4. ' +
        'Podle enginu je tvoje obrana pro soupeře stejně dobrá, takže to chyba není.',
    );
  });

  it('tolerance roste s výhodou: při +8 je o pěšce horší obrana pořád „stejně dobrá“, při +1 už ne', async () => {
    const line = ['d2b4', 'f6e4', 'b4d6'];
    const at = (sol: number, alt: number) =>
      fakeEngine([
        [['d2b4', 'd6b4'], sol, 'e1b4'],
        [['d2b4', 'f6e4'], alt, 'b4d6'],
        [['d2b4', 'f6e4', 'b4d6'], alt],
      ]).evaluate;
    expect(replyTolerance(830)).toBe(143);
    expect(replyTolerance(-200)).toBe(60);
    expect(replyTolerance(99999)).toBe(260);
    expect((await judgeLine(PIN, PIN_SOL, line, { evaluate: at(830, 930) })).ok).toBe(true);
    const small = await judgeLine(PIN, PIN_SOL, line, { evaluate: at(100, 200) });
    expect(small).toMatchObject({ ok: false, kind: 'reply', replyLoss: 100 });
    expect(verdictText(PIN, PIN_SOL, line, small).text).toContain('Tahle obrana je pro soupeře lepší asi o jednoho pěšce –');
    expect([20, 90, 150, 200, 340].map(pawns)).toEqual(['půl pěšce', 'jednoho pěšce', '1,5 pěšce', '2 pěšce', '3,5 pěšce']);
    expect([400, 480, 525, 900].map(pawns)).toEqual(['4 pěšce', '5 pěšců', '5,5 pěšce', '9 pěšců']);
    // po řešení vyhrávám, po zapsané obraně mám mat – obrana soupeře v zápisu je jasně horší
    expect(await judgeLine(PIN, PIN_SOL, line, { evaluate: at(830, 9990) })).toMatchObject({ ok: false, kind: 'reply' });
  });

  it('stejně dobrá odpověď, ale slabý můj další tah = chyba ve vlastním tahu (s tahem enginu)', async () => {
    const line = ['d2b4', 'f6e4', 'a1a2'];
    const v = await judgeLine(PIN, PIN_SOL, line, { evaluate: ENGINE.evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'own', at: 2, played: 'a1a2', expected: 'b4d6', fairReply: { at: 1 } });
    expect(verdictText(PIN, PIN_SOL, line, v).text).toContain('Po ní ale tvůj Va2 nestačí – silnější je Sxd6+.');
  });

  it('stejně dobrá odpověď a pak konec zápisu = výpočet skončil předčasně', async () => {
    const line = ['d2b4', 'f6e4'];
    const v = await judgeLine(PIN, PIN_SOL, line, { evaluate: ENGINE.evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'short', at: 2, expected: 'b4d6', fairReply: { at: 1 } });
    expect(verdictText(PIN, PIN_SOL, line, v).text).toContain('Jenže po ní jsi už nenapsal svůj další tah – silné je Sxd6+.');
  });

  it('varianta kratší než řešení = výpočet skončil předčasně', async () => {
    const v = await judgeLine(PIN, PIN_SOL, ['d2b4'], { evaluate: ENGINE.evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'short', at: 1, matched: 1, expected: 'd6b4' });
    expect(verdictText(PIN, PIN_SOL, ['d2b4'], v)).toEqual({
      title: 'Výpočet skončil předčasně',
      text: 'Co jsi zapsal, sedí, ale řešení pokračuje dál: 1… Dxb4 2. Dxb4+. Po svém posledním tahu se vždycky zeptej, co soupeř odpoví.',
    });
    const v2 = await judgeLine(PIN, PIN_SOL, ['d2b4', 'd6b4'], {});
    expect(verdictText(PIN, PIN_SOL, ['d2b4', 'd6b4'], v2).text).toBe(
      'Co jsi zapsal, sedí, ale řešení pokračuje dál: 2. Dxb4+. Chyběl ti ještě jeden tvůj tah. Počítej, dokud se pozice neuklidní.',
    );
  });

  it('bez enginu se jiná odpověď soupeře počítá jako rozdíl, ale s poznámkou', async () => {
    const line = ['d2b4', 'f6e4', 'b4d6'];
    for (const evaluate of [undefined, async () => null, async () => Promise.reject(new Error('engine'))] as (Evaluate | undefined)[]) {
      const v = await judgeLine(PIN, PIN_SOL, line, { evaluate });
      expect(v).toMatchObject({ ok: false, kind: 'reply', at: 1, unverified: true });
      expect(verdictText(PIN, PIN_SOL, line, v).text).toContain('Bez enginu jsem nemohl ověřit');
    }
  });

  it('jiný mat platí; první tah ze seznamu přijatých taky', async () => {
    const v = await judgeLine(MATE2, MATE2_SOL, ['d8e8', 'g6f8', 'e7f8q'], {});
    expect(v).toMatchObject({ ok: true, otherMate: true });
    expect(verdictText(MATE2, MATE2_SOL, ['d8e8', 'g6f8', 'e7f8q'], v).text).toContain('mat je mat');
    const a = await judgeLine(FORK, FORK_SOL, ['b4d3'], { accept: ['b4d3'] });
    expect(a).toMatchObject({ ok: true, altFirst: true });
  });

  it('obrana, po které je soupeř stejně rychle matován, je stejně dobrá', async () => {
    // napodobený engine: po 2. Kf1 i 2. Kd1 hodnotí pozici stejně (černý dává mat 1. tahem)
    const sol = fenAfter(FORK, ['b4c2', 'e1f1']);
    const alt = fenAfter(FORK, ['b4c2', 'e1d1']);
    const evaluate: Evaluate = async (f) => (f === sol || f === alt ? { cp: -9999, best: 'c2d4' } : null);
    const v = await judgeLine(FORK, FORK_SOL, ['b4c2', 'e1d1'], { evaluate });
    expect(v).toMatchObject({ ok: false, kind: 'short', at: 2, fairReply: { at: 1, played: 'e1d1' } });
  });

  it('předložky u čísla tahu', () => {
    expect(inMove(1)).toBe('v 1. tahu');
    expect(inMove(2)).toBe('ve 2. tahu');
    expect(inMove(3)).toBe('ve 3. tahu');
    expect(inMove(4)).toBe('ve 4. tahu');
    expect(inMove(5)).toBe('v 5. tahu');
    expect(inMove(12)).toBe('ve 12. tahu');
    expect(inMove(15)).toBe('v 15. tahu');
    expect(inMove(20)).toBe('ve 20. tahu');
    expect(inMove(25)).toBe('ve 25. tahu');
    expect(inMove(34)).toBe('ve 34. tahu');
    expect(inMove(44)).toBe('ve 44. tahu');
    expect(inMove(50)).toBe('v 50. tahu');
  });
});

describe('zápis varianty textem', () => {
  it('česky i anglicky, s čísly tahů a šachy', () => {
    expect(parseLineText(FORK, [], '1… Jc2+ 2. Kf1 Jxd4')).toEqual({ moves: FORK_SOL, added: 3 });
    expect(parseLineText(FORK, [], 'Nc2+ Kf1 Nxd4').moves).toEqual(FORK_SOL);
    expect(parseLineText(FORK, [], '…jc2, kf1; jxd4').moves).toEqual(FORK_SOL);
    // pokračuje za tahy zadanými na šachovnici
    expect(parseLineText(FORK, ['b4c2'], 'Kf1 Jxd4')).toEqual({ moves: FORK_SOL, added: 2 });
  });

  it('nelegální tah: přečtené tahy zůstanou, zbytek se vrátí k opravě', () => {
    const r = parseLineText(FORK, [], 'Jc2+ Vxa8 Jxd4');
    expect(r.moves).toEqual(['b4c2']);
    expect(r.added).toBe(1);
    expect(r.rest).toBe('Vxa8 Jxd4');
    expect(r.error).toBe('„Vxa8“ tu nejde zahrát (na řadě je tah soupeře). Zkontroluj zápis.');
  });

  it('za matem a přes limit se už nezapisuje', () => {
    const mated = parseLineText(MATE2, [], 'Vxe8+ Jf8 Vxf8 Kg8');
    expect(mated.moves).toEqual(MATE2_SOL);
    expect(mated.error).toContain('Varianta už skončila');
    expect(canExtend(MATE2, MATE2_SOL)).toBe(false);
    expect(canExtend(MATE2, MATE2_SOL.slice(0, 2))).toBe(true);
    const full = parseLineText(FORK, [], 'Jc2+ Kf1 Jxd4', 2);
    expect(full.moves).toHaveLength(2);
    expect(full.error).toBe('Variantu jde zapsat nejvýš na 2 půltahy.');
  });
});

describe('statistika zapsaných variant', () => {
  const ok: LineVerdict = { ok: true, matched: 3, total: 3 };
  const fair: LineVerdict = { ok: true, matched: 1, total: 3, fairReply: { at: 1, played: 'a', expected: 'b' } };
  const reply: LineVerdict = { ok: false, kind: 'reply', matched: 1, total: 3, at: 1 };
  const short: LineVerdict = { ok: false, kind: 'short', matched: 1, total: 3, at: 1 };

  it('sčítá výsledky a najde nejčastější rozdíl', () => {
    let s = EMPTY_LINECALC;
    for (const v of [ok, fair, reply, reply, short]) s = addLineVerdict(s, v);
    expect(s).toEqual({ total: 5, ok: 2, own: 0, reply: 2, short: 1, fair: 1 });
    expect(lineCalcSummary(s)).toMatchObject({ total: 5, pct: 40, common: 'reply', commonText: 'odpověď soupeře' });
    expect(lineCalcLine(s)).toBe('Celá varianta správně: 2 z 5 (40 %) · nejčastěji se rozchází: odpověď soupeře');
    expect(lineCalcLine({ ...s, reply: 0, short: 3 })).toBe('Celá varianta správně: 2 z 5 (40 %) · nejčastěji se rozchází: předčasný konec výpočtu');
    expect(lineCalcLine(EMPTY_LINECALC)).toBe('');
    expect(lineCalcLine(addLineVerdict(EMPTY_LINECALC, ok))).toBe('Celá varianta správně: 1 z 1 (100 %)');
    // nesmysly v uložených datech se nepočítají
    expect(addLineVerdict({ total: -3, ok: NaN } as never, ok)).toEqual({ total: 1, ok: 1, own: 0, reply: 0, short: 0, fair: 0 });
  });

  it('synchronizace sečte počty ze dvou zařízení vůči společnému základu', () => {
    const base = { total: 4, ok: 2, own: 1, reply: 1, short: 0, fair: 0 };
    const a = { total: 6, ok: 3, own: 1, reply: 2, short: 0, fair: 1 };
    const b = { total: 5, ok: 2, own: 1, reply: 1, short: 1, fair: 0 };
    const m = JSON.parse(mergeValue('sachmat.lineCalc', JSON.stringify(a), JSON.stringify(b), JSON.stringify(base)));
    expect(m).toEqual({ total: 7, ok: 3, own: 1, reply: 2, short: 1, fair: 1 });
    // bez základu vyšší hodnota
    expect(JSON.parse(mergeValue('sachmat.lineCalc', JSON.stringify(a), JSON.stringify(b)))).toEqual({ total: 6, ok: 3, own: 1, reply: 2, short: 1, fair: 1 });
  });
});
