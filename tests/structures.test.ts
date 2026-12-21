// Pěšcové struktury: rozpoznání podle pěšců a přehled „Moje typické pozice“ (src/lib/structures.ts).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { FAMOUS_GAMES } from '../src/content/games';
import { STRUCTURES } from '../src/content/structures';
import {
  classifyFen,
  classifyGame,
  pawnsAtPlies,
  pawnsFromFen,
  summarize,
  summarizeCached,
  scoreText,
  STRUCTURE_IDS,
  START_FEN,
  MIN_GAMES,
  type StructGame,
} from '../src/lib/structures';

/** [FEN, očekávaná struktura, vlastník] – ručně sestavené pozice */
const CASES: [string, string, 'w' | 'b' | null][] = [
  // izolovaný pěšec bílého (d4, bez pěšců c a e; černý bez pěšce d)
  ['r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 9', 'iqp', 'w'],
  // izolovaný pěšec černého (d5)
  ['r1bq1rk1/pp2bppp/2n2n2/3p4/8/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 9', 'iqp', 'b'],
  // visící pěšci černého c5 + d5 (bez pěšců b a e), bílý bez pěšců c a d
  ['r2q1rk1/p3bppp/1n2bn2/2pp4/8/1P2PN2/PB2BPPP/RN1Q1RK1 w - - 0 11', 'hanging', 'b'],
  // visící pěšci bílého c4 + d4
  ['r1bq1rk1/pp2bppp/2n1pn2/8/2PP4/5N2/P3BPPP/R1BQ1RK1 w - - 0 10', 'hanging', 'w'],
  // karlovarská (Smyslov – Keres, 11. tah)
  ['r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBPN2/PPQ2PPP/R4RK1 w - - 8 11', 'carlsbad', 'w'],
  // obrácená karlovarská: výměnná Caro-Kann (minoritní útok má černý)
  ['r1bqkb1r/pp3ppp/2n1pn2/3p4/3P1B2/2PB4/PP3PPP/RN1QK1NR w KQkq - 0 7', 'carlsbad', 'b'],
  // francouzský řetěz
  ['rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4', 'french', 'w'],
  // královská indická se zavřeným středem (Tajmanov – Najdorf)
  ['r1bq1rk1/pppnnpbp/3p2p1/3Pp3/2P1P3/2N1B3/PP2BPPP/R2QNRK1 b - - 4 10', 'kid', 'w'],
  // Maroczyho pevnost (zrychlený drak)
  ['r1bq1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1B3/PP2BPPP/R2QK2R w KQ - 0 9', 'maroczy', 'w'],
  // sicilská s …e5 (Smyslov – Rudakovskij)
  ['r4rk1/ppq1bppp/3pbn2/4p3/4PP2/2N1B3/PPP1B1PP/R3QRK1 w - - 2 13', 'sicilian-e5', 'b'],
  // Scheveningen: malý střed d6 + e6
  ['rnbqkb1r/1p3ppp/p2ppn2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 7', 'small-center', 'b'],
  // holandský Stonewall černého
  ['rnbq1rk1/pp2b1pp/2p1pn2/3p1p2/2PP4/5NP1/PP2PPBP/RNBQ1RK1 w - - 0 7', 'stonewall', 'b'],
  // Stonewall bílého (londýnský systém s f4)
  ['r1bq1rk1/pp3ppp/2nbpn2/2pp4/3P1P2/2PBPN2/PP4PP/RNBQ1RK1 b - - 0 8', 'stonewall', 'w'],
  // italská hra: klidný střed e4/e5
  ['r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5', 'e4e5', null],
  // otevřený střed (Englisch – Steinitz)
  ['r4rk1/ppp2pbp/6p1/3q4/6b1/1N2B3/PPPQ1PPP/R4RK1 b - - 1 14', 'open', null],
  // výměnná francouzská: zrcadlové pěšce
  ['rnbqkbnr/ppp2ppp/8/3p4/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4', 'symmetric', null],
];

describe('rozpoznání struktury podle pěšců', () => {
  it.each(CASES)('%s → %s', (fen, id, owner) => {
    expect(classifyFen(fen)).toEqual({ id, owner });
  });

  it('každá struktura má aspoň jednu ručně sestavenou pozici a texty pro hráče', () => {
    for (const id of STRUCTURE_IDS) {
      expect(CASES.some((c) => c[1] === id), id).toBe(true);
      const s = STRUCTURES[id];
      expect(s.id).toBe(id);
      expect(s.ownerPlans.length, id).toBeGreaterThanOrEqual(2);
      // struktury s vlastníkem mají plány pro obě strany
      if (CASES.some((c) => c[1] === id && c[2])) {
        expect(s.ownerLabel && s.otherLabel, id).toBeTruthy();
        expect(s.otherPlans?.length ?? 0, id).toBeGreaterThanOrEqual(2);
      }
      expect(s.links.length, id).toBeGreaterThanOrEqual(1);
      for (const l of s.links) expect(l.href).toMatch(/^#\/(knizka|trenink)\//);
    }
  });

  it('negativní případy: napětí ve středu, sicilská po 1. tahu, otevřená hra s d4', () => {
    // 1.e4 e5 2.Jf3 Jc6 3.d4: napětí, žádná ustálená struktura
    expect(classifyFen('r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq d3 0 3')).toBeNull();
    // 1.e4 c5
    expect(classifyFen('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')).toBeNull();
    // izolovaný pěšec d4 proti pěšci d5 není „IQP“ (obě strany mají pěšce d) – je to symetrie
    expect(classifyFen('rnbqkb1r/pp3ppp/5n2/3p4/3P4/2N5/PP3PPP/R1BQKBNR w KQkq - 0 6')?.id).toBe('symmetric');
    // pěšec d4 se sousedem na c3 není izolovaný
    expect(classifyFen('r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2PB1N2/PP3PPP/R1BQ1RK1 w - - 0 9')?.id).not.toBe('iqp');
    // visící pěšci se sousedem b nejsou visící
    expect(classifyFen('r2q1rk1/pp2bppp/1n2bn2/2pp4/8/1P2PN2/PB2BPPP/RN1Q1RK1 w - - 0 11')?.id).not.toBe('hanging');
    // francouzská před postupem e5 (napětí e4/d5) není francouzský řetěz
    expect(classifyFen('rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3')).toBeNull();
  });

  it('pěšci z FEN', () => {
    const p = pawnsFromFen(START_FEN);
    expect(p.w.size).toBe(8);
    expect(p.b.has('e7')).toBe(true);
  });
});

const uciOf = (moves: string[]): string[] => {
  const c = new Chess();
  return moves.map((m) => {
    const x = c.move(m);
    return x.from + x.to + (x.promotion ?? '');
  });
};

describe('přehrání partie (UCI)', () => {
  it('pěšci po půltazích souhlasí s chess.js – i s rošádou, braním mimochodem a proměnou', () => {
    for (const g of FAMOUS_GAMES) {
      const u = uciOf(g.moves);
      const plies = [10, 20, 30, 40, g.moves.length].filter((n) => n <= g.moves.length);
      const at = pawnsAtPlies(u, plies)!;
      const c = new Chess();
      g.moves.forEach((m, i) => {
        c.move(m);
        if (at.has(i + 1)) expect([...at.get(i + 1)!.w].sort(), `${g.id} ${i + 1}`).toEqual([...pawnsFromFen(c.fen()).w].sort());
        if (at.has(i + 1)) expect([...at.get(i + 1)!.b].sort(), `${g.id} ${i + 1}`).toEqual([...pawnsFromFen(c.fen()).b].sort());
      });
    }
    // braní mimochodem a proměna
    const ep = uciOf(['e4', 'a6', 'e5', 'd5', 'exd6', 'a5', 'dxc7', 'a4', 'cxb8=Q']);
    const p = pawnsAtPlies(ep, [5, 9])!;
    expect(p.get(5)!.b.has('d5')).toBe(false);
    expect(p.get(5)!.w.has('d6')).toBe(true);
    expect(p.get(9)!.w.size).toBe(7);
    // nečitelný tah
    expect(pawnsAtPlies(['e2e4', 'xx'], [2])).toBeNull();
  });

  it('struktura vzorových partií odpovídá jejich tématu', () => {
    const expected: Record<string, string> = {
      'botvinnik-vidmar': 'iqp',
      'botvinnik-zagorjanskij': 'iqp',
      'smyslov-keres': 'carlsbad',
      'smyslov-rudakovskij': 'sicilian-e5',
      'fischer-petrosjan': 'iqp',
      'tajmanov-najdorf': 'kid',
      'karpov-unzicker': 'kid',
      'fischer-spasskij': 'hanging',
      'englisch-steinitz': 'open',
    };
    for (const [id, s] of Object.entries(expected)) {
      const g = FAMOUS_GAMES.find((x) => x.id === id)!;
      expect(classifyGame(START_FEN, uciOf(g.moves))?.id, id).toBe(s);
    }
    // krátká partie a partie z jiné pozice se neposuzují
    const opera = FAMOUS_GAMES.find((x) => x.id === 'reti-tartakower')!;
    expect(classifyGame(START_FEN, uciOf(opera.moves))).toBeNull();
    expect(classifyGame('8/8/4k3/8/8/4K3/4P3/8 w - - 0 1', uciOf(FAMOUS_GAMES.find((x) => x.id === 'smyslov-keres')!.moves))).toBeNull();
  });
});

describe('přehled struktur ve hráčových partiích', () => {
  const game = (id: string, src: string, myColor: 'w' | 'b', outcome: StructGame['outcome'], at: number): StructGame => ({
    id,
    startFen: START_FEN,
    moves: uciOf(FAMOUS_GAMES.find((g) => g.id === src)!.moves),
    myColor,
    outcome,
    at,
  });

  it('počty, výsledky z pohledu hráče, vlastník struktury a pořadí partií', () => {
    const games = [
      game('a', 'botvinnik-vidmar', 'w', 'win', 1), // IQP, měl ho hráč
      game('b', 'botvinnik-zagorjanskij', 'w', 'draw', 5), // IQP soupeře
      game('c', 'fischer-petrosjan', 'b', 'loss', 3), // IQP, hráč černý = jeho
      game('d', 'smyslov-keres', 'b', 'win', 2), // karlovarská, minoritní útok soupeře
      game('e', 'tajmanov-najdorf', 'b', 'win', 4),
      game('f', 'reti-tartakower', 'w', 'win', 6), // krátká (11 tahů) – nepočítá se
      { ...game('g', 'smyslov-keres', 'w', 'win', 7), startFen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1' },
    ];
    const s = summarize(games);
    expect(s.total).toBe(7);
    expect(s.usable).toBe(5);
    expect(s.classified).toBe(5);
    expect(s.rows.map((r) => r.id)).toEqual(['iqp', 'carlsbad', 'kid']);
    const iqp = s.rows[0];
    expect(iqp).toMatchObject({ games: 3, win: 1, draw: 1, loss: 1, mine: 2, theirs: 1 });
    expect(iqp.ids).toEqual(['b', 'c', 'a']);
    expect(scoreText(iqp)).toBe('+1 =1 −1');
    expect(s.rows[1]).toMatchObject({ games: 1, mine: 0, theirs: 1 });
    expect(s.usable).toBeGreaterThanOrEqual(MIN_GAMES);
  });

  it('prázdný archiv a málo partií', () => {
    expect(summarize([])).toEqual({ total: 0, usable: 0, classified: 0, rows: [] });
    const few = summarize([game('x', 'smyslov-keres', 'w', 'win', 1)]);
    expect(few.usable).toBeLessThan(MIN_GAMES);
  });

  it('mezipaměť: stejný archiv se nepočítá znovu, změna archivu ano', () => {
    const games = [game('a', 'botvinnik-vidmar', 'w', 'win', 1), game('d', 'smyslov-keres', 'b', 'win', 2)];
    const first = summarizeCached(games);
    expect(summarizeCached([...games])).toBe(first);
    const more = summarizeCached([...games, game('e', 'tajmanov-najdorf', 'b', 'loss', 3)]);
    expect(more).not.toBe(first);
    expect(more.classified).toBe(3);
  });
});
