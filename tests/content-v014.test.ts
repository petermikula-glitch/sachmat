// v0.14: vzorové partie podle strategického tématu a nové strategické úlohy.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { FAMOUS_GAMES, GAME_THEMES } from '../src/content/games';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const clean = (s: string) => s.replace(/[+#!?]/g, '');

/** id → [počet půltahů, výsledek, koncová pozice podle zdrojového PGN] */
const MODEL_GAMES: Record<string, [number, string, string]> = {
  'botvinnik-vidmar': [47, '1-0', '2r1q1k1/pp1R1rpp/5b2/8/3P4/1B5Q/PP4PP/3R2K1 b'],
  'botvinnik-zagorjanskij': [83, '1-0', '3Q1k2/1r2r2b/1p6/p2p1pR1/5R2/1P2PB1P/P4PK1/q7 b'],
  'smyslov-keres': [81, '1-0', 'r5k1/5pp1/2q3n1/5Q2/P2R2P1/4PN1P/5P2/6K1 b'],
  'smyslov-rudakovskij': [55, '1-0', '6rk/p4pRp/5Q2/1pqpp3/4P3/1PP5/P5PP/3R3K b'],
  'fischer-petrosjan': [67, '1-0', 'r3k3/1R3R2/p2r2p1/5p2/1nBp1P1p/8/P2K2PP/8 b'],
  'tajmanov-najdorf': [85, '0-1', '5r1k/8/3p4/1p1Pp1Rp/4Pn2/5P1q/1P1N1b1B/3RN2K b'],
  'fischer-spasskij': [81, '1-0', '4q2k/2r1r3/4PR1p/p1p5/P1Bp1Q1P/1P6/6P1/6K1 b'],
  'englisch-steinitz': [86, '0-1', '8/8/1p6/2p5/p1P4P/P3Kpk1/1P6/8 w'],
};

function replay(moves: string[]): { fens: string[]; last: Chess } {
  const c = new Chess();
  const fens = [c.fen()];
  for (const m of moves) {
    const r = c.move(m);
    // zápis v souboru je přesný SAN včetně + a #
    expect(r.san).toBe(m);
    fens.push(c.fen());
  }
  return { fens, last: c };
}

describe('v0.14: vzorové partie podle strategického tématu', () => {
  it('id všech partií jsou jedinečná a bez diakritiky', () => {
    const ids = FAMOUS_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEBAB);
  });

  it('je jich osm, každá má téma a původní partie zůstaly', () => {
    for (const id of Object.keys(MODEL_GAMES)) expect(FAMOUS_GAMES.some((g) => g.id === id), id).toBe(true);
    const themed = FAMOUS_GAMES.filter((g) => g.theme);
    expect(themed.map((g) => g.id).sort()).toEqual(Object.keys(MODEL_GAMES).sort());
    for (const g of themed) expect(GAME_THEMES[g.theme!].length, g.id).toBeGreaterThan(5);
    expect(FAMOUS_GAMES.length).toBe(18);
    expect(FAMOUS_GAMES[0].id).toBe('morphy-opera');
    // vzorové partie tvoří v seznamu jeden souvislý blok (kvůli nadpisu skupiny)
    const first = FAMOUS_GAMES.findIndex((g) => g.theme);
    expect(FAMOUS_GAMES.slice(first).every((g) => g.theme)).toBe(true);
  });

  for (const [id, [plies, result, endFen]] of Object.entries(MODEL_GAMES)) {
    it(`${id}: tahy jsou legální a partie končí jako ve zdroji`, () => {
      const g = FAMOUS_GAMES.find((x) => x.id === id)!;
      const { fens, last } = replay(g.moves);
      expect(g.moves.length).toBe(plies);
      expect(g.result).toBe(result);
      expect(last.fen().split(' ').slice(0, 2).join(' ')).toBe(endFen);
      // partie skončily vzdáním: na šachovnici není mat ani pat a prohrávající je ten, kdo se vzdal
      expect(last.isGameOver()).toBe(false);
      // sledujeme vítěze
      expect(g.orientation).toBe(result === '1-0' ? 'white' : 'black');

      expect(g.lead.length).toBeGreaterThan(80);
      expect(g.lesson.length).toBeGreaterThan(80);
      const noteKeys = Object.keys(g.notes).map(Number);
      expect(noteKeys.length).toBeGreaterThanOrEqual(15);
      for (const k of noteKeys) {
        expect(Number.isInteger(k) && k >= 0 && k < g.moves.length, `${id}: poznámka ${k}`).toBe(true);
        expect(g.notes[k].length).toBeGreaterThan(10);
      }
      // poslední tah má komentář (jak partie skončila)
      expect(g.notes[g.moves.length - 1], `${id}: komentář k poslednímu tahu`).toBeTruthy();

      expect(g.stops.length).toBeGreaterThanOrEqual(3);
      expect(g.stops.length).toBeLessThanOrEqual(5);
      const stopPlies = g.stops.map((s) => s.ply);
      expect(new Set(stopPlies).size).toBe(stopPlies.length);
      expect([...stopPlies].sort((a, b) => a - b)).toEqual(stopPlies);
      for (const s of g.stops) {
        expect(s.ply).toBeGreaterThan(0);
        expect(s.ply).toBeLessThan(g.moves.length);
        expect(new Chess(fens[s.ply]).turn()).toBe(g.orientation === 'white' ? 'w' : 'b');
        expect(s.answer.map(clean)).toContain(clean(g.moves[s.ply]));
        for (const a of s.answer) expect(() => new Chess(fens[s.ply]).move(a), `${id}: ${a}`).not.toThrow();
        expect(s.question.length).toBeGreaterThan(15);
        expect(s.hint?.length ?? 0).toBeGreaterThan(5);
      }
    });
  }
});

// ---------------------------------------------------------------- strategické úlohy
import { PLAN_PUZZLES } from '../src/content/plans';

const NEW_PLANS = [
  'meranska-uder-c5',
  'stredova-vetsina-prulom-d5',
  'francouzska-vymena-strelcu-e5',
  'nestejnopolni-strelci-zachrana',
  'dg-strelec-c8-na-b7',
  'jezdec-na-blokadu-f3',
  'benoni-profylaxe-a4',
  'scheveningen-zastav-g5',
  'caro-kann-ustup-pro-strelce',
  'zavrena-sicilska-damske-kridlo',
  'kralovsky-indicky-utok-kridlo',
  'vez-na-sedmou-radu',
  'nimcovic-opora-pro-jezdce-e4',
  'maroczy-jezdec-na-c5',
  'nimcovic-zdvojeny-pesec-c4',
  'zaostaly-pesec-c6',
  'utok-na-kridle-uder-ve-stredu',
  'winawer-nerosuj-do-obeti',
  'vymena-dam-s-pescem-navic',
  'vymena-dam-aktivni-dama',
];

/** Varianty, o které se opírají vysvětlení (od pozice úlohy) – musí být legální. */
const PLAN_LINES: Record<string, string[][]> = {
  'meranska-uder-c5': [['c5', 'd5', 'Qc7'], ['Be7', 'e5', 'Nd5', 'Nxd5', 'cxd5'], ['b4', 'Na4', 'c5', 'e5']],
  'stredova-vetsina-prulom-d5': [['d5', 'Na5'], ['a4', 'Na5', 'Ba2', 'Nc4'], ['e5', 'Ne7']],
  'francouzska-vymena-strelcu-e5': [['Bf4', 'Bxf4', 'Nxf4'], ['Ng5', 'h6', 'Nh3'], ['Be3', 'Ng4']],
  'nestejnopolni-strelci-zachrana': [['Nxe4', 'Bxe4'], ['Be7', 'Nd2'], ['Be5', 'Nd2']],
  'dg-strelec-c8-na-b7': [['b6', 'Rc1', 'Bb7'], ['g5', 'Bg3'], ['Nh5', 'Bxe7', 'Qxe7', 'cxd5', 'exd5', 'Nxd5']],
  'jezdec-na-blokadu-f3': [['Nd2', 'O-O', 'Nf3'], ['Bxf6', 'Bxf6', 'Qh5+', 'g6'], ['Qc2', 'Bd6']],
  'benoni-profylaxe-a4': [['a4', 'Re8', 'Nd2'], ['Nd2', 'b5'], ['Bg5', 'h6']],
  'scheveningen-zastav-g5': [['h6', 'Rg1', 'Nc6'], ['Be7', 'g5', 'Nfd7'], ['d5', 'exd5', 'Nxd5', 'Bb5+']],
  'caro-kann-ustup-pro-strelce': [['h5'], ['e6', 'g4', 'Bg6', 'h5', 'Be4', 'f3'], ['c5', 'dxc5']],
  'zavrena-sicilska-damske-kridlo': [['Rb8', 'Qd2', 'b5'], ['d5', 'Bxc5'], ['e5', 'fxe5']],
  'kralovsky-indicky-utok-kridlo': [['Nf1', 'a5', 'h4'], ['c4', 'bxc4', 'dxc4'], ['d4', 'Qb6', 'c3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4']],
  'vez-na-sedmou-radu': [['Rc7', 'Rab8', 'Rfc1'], ['f4', 'Rfe8'], ['b4', 'Rfc8', 'Rfd1', 'Rc4']],
  'nimcovic-opora-pro-jezdce-e4': [['f5', 'Bxe4', 'fxe4'], ['O-O', 'Nxe4', 'Bxe4', 'Bxe4'], ['d5', 'Qa4+', 'Nc6', 'Nxe4', 'dxe4', 'Bxe4']],
  'maroczy-jezdec-na-c5': [['a5', 'b3', 'Nd7', 'Be3', 'Nc5'], ['e5', 'Be3'], ['e6', 'Rfd1']],
  'nimcovic-zdvojeny-pesec-c4': [['Ba6', 'f4', 'f5'], ['d5', 'cxd5', 'exd5', 'exd5', 'Qxd5'], ['f5', 'exf5', 'exf5']],
  'zaostaly-pesec-c6': [['Na4', 'Rc7', 'Nc5'], ['e4', 'dxe4'], ['h4', 'c5']],
  'utok-na-kridle-uder-ve-stredu': [['d5', 'exd5', 'Nxd5'], ['h6', 'g5', 'hxg5', 'Bxg5'], ['Na5', 'Bb5']],
  'winawer-nerosuj-do-obeti': [['Qa5', 'Bd2', 'c4'], ['O-O', 'Bxh7+', 'Kxh7', 'Ng5+', 'Kg6', 'h4'], ['Ng6', 'h4']],
  'vymena-dam-s-pescem-navic': [['Qxc5', 'Rxc5', 'Nd4'], ['Qf4', 'Qc2'], ['Qg3', 'Qc2', 'Ng5', 'Qxb2']],
  'vymena-dam-aktivni-dama': [['Qxe5', 'Nxe5'], ['Bd4', 'Qxg3', 'hxg3', 'Re2'], ['Bf2', 'Qxc3']],
};

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(c: Chess): number {
  let d = 0;
  for (const row of c.board()) for (const p of row) if (p) d += (p.color === 'w' ? 1 : -1) * VAL[p.type];
  return d;
}

describe('v0.14: nové strategické úlohy', () => {
  it('je jich 20 a id všech úloh jsou jedinečná', () => {
    const ids = PLAN_PUZZLES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEBAB);
    for (const id of NEW_PLANS) expect(ids, id).toContain(id);
    expect(new Set(NEW_PLANS).size).toBe(20);
    expect(PLAN_PUZZLES.length).toBe(48);
    expect(Object.keys(PLAN_LINES).sort()).toEqual([...NEW_PLANS].sort());
  });

  it('žádné dvě úlohy nemají stejnou pozici', () => {
    const keys = PLAN_PUZZLES.map((p) => p.fen.split(' ').slice(0, 2).join(' '));
    expect(new Set(keys).size).toBe(keys.length);
  });

  for (const id of NEW_PLANS) {
    it(`${id}: pozice, možnosti a vysvětlení`, () => {
      const p = PLAN_PUZZLES.find((x) => x.id === id)!;
      const c = new Chess(p.fen); // neplatný FEN vyhodí výjimku
      expect(c.turn()).toBe(p.side);
      expect(c.isGameOver()).toBe(false);
      expect(c.isCheck()).toBe(false);
      // materiál je vyrovnaný nejvýš na jednoho pěšce
      expect(Math.abs(material(c))).toBeLessThanOrEqual(1);
      expect([1, 2, 3]).toContain(p.level);
      expect(p.title.length).toBeGreaterThan(5);
      expect(p.question.length).toBeGreaterThan(30);
      expect(p.idea.length).toBeGreaterThan(60);

      expect(p.options).toHaveLength(3);
      expect(p.options.filter((o) => o.correct)).toHaveLength(1);
      const firsts = new Set<string>();
      for (const o of p.options) {
        expect(o.text.length, o.text).toBeGreaterThan(10);
        // vysvětlení říká proč: aspoň jedna celá věta
        expect(o.why.length, o.text).toBeGreaterThan(60);
        expect(o.first, o.text).toBeTruthy();
        const mv = new Chess(p.fen).move(o.first!);
        expect(mv.san.replace(/[+#]/g, '')).toBe(o.first);
        firsts.add(o.first!);
      }
      expect(firsts.size).toBe(3);

      // první šipka ukazuje první tah správného plánu
      const right = new Chess(p.fen).move(p.options.find((o) => o.correct)!.first!);
      expect(p.arrows?.length).toBeGreaterThan(0);
      expect(p.arrows![0]).toEqual([right.from, right.to]);
      for (const a of p.arrows!) for (const s of a) expect(s).toMatch(/^[a-h][1-8]$/);

      // varianty z vysvětlení jsou legální a každá možnost má aspoň jednu
      const lines = PLAN_LINES[id];
      for (const o of p.options) expect(lines.some((l) => l[0] === o.first), `${id}: chybí varianta pro ${o.first}`).toBe(true);
      for (const line of lines) {
        const g = new Chess(p.fen);
        for (const m of line) expect(() => g.move(m), `${id}: ${line.join(' ')} – ${m}`).not.toThrow();
      }
    });
  }

  it('konkrétní tvrzení z vysvětlení platí', () => {
    const after = (id: string, line: string[]) => {
      const g = new Chess(PLAN_PUZZLES.find((x) => x.id === id)!.fen);
      for (const m of line) g.move(m);
      return g;
    };
    // rošáda nechá jezdce e4 napospas: bílý získá figuru
    const nimzo = PLAN_PUZZLES.find((x) => x.id === 'nimcovic-opora-pro-jezdce-e4')!;
    expect(material(after(nimzo.id, ['O-O', 'Nxe4', 'Bxe4', 'Bxe4'])) - material(new Chess(nimzo.fen))).toBe(3);
    // …d5? Da4+ je šach a dáma zároveň napadá střelce b4
    const qa4 = after(nimzo.id, ['d5', 'Qa4+']);
    expect(qa4.isCheck()).toBe(true);
    expect(qa4.isAttacked('b4', 'w')).toBe(true);
    // Caro-Kann: po …e6? g4 Sg6 h5 Se4 f3 nemá střelec bezpečné pole
    const caro = after('caro-kann-ustup-pro-strelce', ['e6', 'g4', 'Bg6', 'h5', 'Be4', 'f3']);
    const bishopMoves = caro.moves({ square: 'e4', verbose: true });
    expect(bishopMoves.length).toBeGreaterThan(0);
    for (const m of bishopMoves) expect(caro.isAttacked(m.to, 'w'), m.san).toBe(true);
    // zavřená sicilská: po …d5 visí pěšec c5
    expect(material(after('zavrena-sicilska-damske-kridlo', ['d5', 'Bxc5']))).toBe(1);
    // královský indický útok: po d4 černý získá pěšce
    expect(material(after('kralovsky-indicky-utok-kridlo', ['d4', 'Qb6', 'c3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4']))).toBe(-1);
    // dámský gambit: po …Jh5 padne pěšec d5
    expect(material(after('dg-strelec-c8-na-b7', ['Nh5', 'Bxe7', 'Qxe7', 'cxd5', 'exd5', 'Nxd5']))).toBe(1);
    // nestejnopolní střelci po výměně jezdců
    const ocb = after('nestejnopolni-strelci-zachrana', ['Nxe4', 'Bxe4']);
    const bishops = ocb.board().flat().filter((x) => x?.type === 'b') as { square: string }[];
    expect(bishops).toHaveLength(2);
    const dark = (sq: string) => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;
    expect(dark(bishops[0].square)).not.toBe(dark(bishops[1].square));
    // Smyslov–Botvinnik: po Sf2 bere dáma pěšce c3 a materiál je vyrovnaný
    expect(material(after('vymena-dam-aktivni-dama', ['Bf2', 'Qxc3']))).toBe(0);
  });
});

describe('v0.14: úvod partie se v seznamu ukazuje jako prostý text', () => {
  it('úvody partií neobsahují značky zvýraznění', () => {
    for (const g of FAMOUS_GAMES) expect(g.lead, g.id).not.toContain('**');
  });
});
