// Vysvětlení úloh z databáze Lichess slovy (src/lib/puzzleExplain.ts).
// Ručně ověřené úlohy: věty musí obsahovat klíčový fakt a nesmí tvrdit motiv, který na šachovnici není.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { explainPuzzle, type FactKind } from '../src/lib/puzzleExplain';

type Raw = [string, string, string, number, string];
const FILES = ['public/data/lichess-puzzles.json', ...readdirSync('public/data/puzzles').map((f) => `public/data/puzzles/${f}`)];
const ALL: Raw[] = FILES.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Raw[]);
const BY_ID = new Map(ALL.map((r) => [r[0], r]));

function explain(id: string) {
  const r = BY_ID.get(id);
  if (!r) throw new Error(`úloha ${id} v datech není`);
  const [, fen, moves, , themes] = r;
  const m = moves.split(' ');
  return explainPuzzle({ fen, pre: m[0], moves: m.slice(1), tags: themes.split(' ') });
}

interface Fixture {
  id: string;
  /** motivy, které musí být nalezené */
  has: FactKind[];
  /** motivy, které tam být nesmí (nepravdivé nebo zavádějící) */
  not?: FactKind[];
  /** útržky textu, které musí ve větách být */
  text: string[];
}

// Každou úlohu jsem prošel na šachovnici: kdo kde stojí, co kryje a jak varianta končí.
const FIXTURES: Fixture[] = [
  // mat na základní řadě
  { id: 'Y8I1T', has: ['backRank'], text: ['král na g1 je zamčený vlastními pěšci na f2, g2 a h2', 'De1#'] },
  { id: '32S78', has: ['backRank'], not: ['fork'], text: ['král na h8 je zamčený vlastními pěšci na g7 a h7', 'Vxf8#'] },
  { id: 'dseGS', has: ['doubleCheck', 'backRank'], text: ['pole e7 hlídá věž na e8', 'král musí uhnout'] },
  // dušený mat
  { id: 'nR9IL', has: ['smothered'], text: ['Dušený mat', 'král na e8', 'jezdec na d6'] },
  { id: '3BnsL', has: ['smothered'], text: ['král na a8 je obklopený vlastními figurami na a7, b7 a b8', 'jezdec na c7'] },
  // mat N tahy – proč král nemůže uhnout
  { id: '17M83', has: ['mate'], text: ['Mat: Dxg7#', 'na f7 a f8 stojí jeho vlastní figury', 'Dámu na g7 kryje střelec na b2'] },
  { id: 'KuLV6', has: ['mate'], text: ['Mat 2 tahy', 'král na a2', 'pole b1 a b3 hlídá jezdec na d2', 'pole a1 a a3 hlídá věž na a6'] },
  { id: 'Xg98O', has: ['mate'], not: ['fork'], text: ['Věž na f1 kryje střelec na h3'] },
  { id: '8otry', has: ['mate'], not: ['fork'], text: ['pole b4 hlídá pěšec na a3'] },
  // vidlička
  { id: 'Jtq2i', has: ['fork'], text: ['jezdec na d3 napadá krále na b4 i střelce na e5', 'Král musí uhnout', 'Jxe5'] },
  { id: 'acUtD', has: ['fork', 'material'], text: ['jezdec na c2 napadá krále na e1 i věž na a1', 'získáš věž a pěšce za jezdce'] },
  { id: '2WZvE', has: ['fork', 'promotion'], text: ['pěšec na f7 napadá krále na e8 i jezdce na g8', 'promění se v jezdce se šachem'] },
  // výměna dam není vidlička (dáma za dámu)
  { id: '9m01V', has: [], not: ['fork', 'intermezzo', 'material'], text: [] },
  // obrácená vazba
  { id: 'StioU', has: ['skewer'], text: ['věž na a7 napadá krále na c7 a za ním stojí věž na g7', 'Vxg7'] },
  { id: 'j9qvX', has: ['skewer'], text: ['střelec na e3 napadá krále na g5 a za ním stojí věž na h6'] },
  // vazba
  { id: 'rqrvQ', has: ['pin'], text: ['věž na c1 váže věž na d1 ke králi na g1'] },
  { id: '7xbKZ', has: ['pin', 'trapped'], text: ['střelec na e4 váže dámu na g2 ke králi na h1', 'Jxe4'] },
  // odtažený útok, odtažený šach, dvojšach
  { id: 'NsyJm', has: ['discovered'], text: ['jezdec odskočí z e5', 'dáma na c7 teď napadá střelce na f4', 'dává šach'] },
  { id: '00GBX', has: ['discoveredCheck', 'fork'], text: ['otevře střelci na c4 cestu ke králi na g8', 'přitom bere věž'] },
  { id: 'SLDrA', has: ['doubleCheck', 'mate'], text: ['šach dává jezdec na c7 i dáma na a4', 'mat'] },
  // visící figura
  { id: 'mxG7n', has: ['hanging', 'backRank'], text: ['střelec na c8 nebyl krytý', 'Dxc8#'] },
  { id: 'AsqFo', has: ['hanging', 'capturingDefender'], text: ['věž na d8 nebyla krytá', 'která hlídala pole e8'] },
  // odstranění obránce
  { id: '543Ee', has: ['capturingDefender'], text: ['Sxe6 sebere věž na e6, která hlídala pole d6', 'Vxd6 bere střelce'] },
  // odlákání a vlákání
  { id: 'H34Cz', has: ['deflection'], text: ['už král nehlídá pole g6', 'Kxg6 bere věž'] },
  { id: '9H81E', has: ['deflection', 'backRank'], text: ['po Dxf2+ Kh1 už král nehlídá pole f1', 'Dxf1# je mat'] },
  { id: 'jwlR6', has: ['attraction', 'promotion', 'mate'], text: ['stojí král na h7, kde mu g8=D# dá mat', 'Dámu na g8 kryje věž na g4'] },
  { id: 'Soj8P', has: ['attraction', 'mate'], text: ['stojí král na e1, kde mu Vd1# dá mat', 'pole e2 hlídá jezdec na c3'] },
  // chycená figura
  { id: 'WgDbX', has: ['trapped'], text: ['střelec na a8 nemá bezpečný ústup', 'axb7'] },
  { id: '1TPOW', has: ['trapped'], text: ['věž na h8 se nemůže hnout', 'Sxh8'] },
  // proměna
  { id: 'rlFlM', has: ['promotion'], text: ['pěšec dojde na g1 a promění se v dámu'] },
  // mezitah
  { id: 'QQGPf', has: ['intermezzo', 'fork'], text: ['místo okamžitého braní na f4 přijde nejdřív Jxe2+', 'získáš věž za jezdce'] },
  // tichý tah
  { id: 'L3TGn', has: ['quiet'], text: ['Vg7 nic nebere ani nedává šach, ale napadá dámu na h7'] },
  { id: '2VYjm', has: ['quiet'], text: ['f6 nic nebere ani nedává šach, ale napadá dámu na e5 a hrozí Vh1#'] },
];

describe('vysvětlení úloh z Lichess', () => {
  for (const f of FIXTURES) {
    it(`${f.id}: ${f.has.join(', ') || 'bez falešných motivů'}`, () => {
      const e = explain(f.id);
      const kinds = e.facts.map((x) => x.kind);
      for (const k of f.has) expect(kinds, e.sentences.join(' | ')).toContain(k);
      for (const k of f.not ?? []) expect(kinds, e.sentences.join(' | ')).not.toContain(k);
      const all = e.sentences.join(' ');
      for (const t of f.text) expect(all).toContain(t);
      expect(e.sentences.length).toBeLessThanOrEqual(3);
      if (f.has.length) expect(e.concrete).toBe(true);
    });
  }

  it('nevýhoda tahu bez ověřitelného faktu → obecná rada k tématu, nic vymyšleného', () => {
    for (const id of ['5Vs84', '0Jrpo']) {
      const e = explain(id);
      expect(e.concrete).toBe(false);
      expect(e.facts).toEqual([]);
      expect(e.sentences.join(' ')).toContain('Nevýhoda tahu');
    }
  });

  it('nesmyslná data nespadnou', () => {
    expect(explainPuzzle({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: ['e2e4'], tags: ['fork'] }).concrete).toBe(false);
    expect(explainPuzzle({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e5'], tags: [] }).sentences).toEqual([]);
  });

  it('široký průchod: žádná výjimka, věty neprázdné, změřené pokrytí', () => {
    // rovnoměrný vzorek ze všech sad
    const N = 3000;
    const step = Math.floor(ALL.length / N);
    let concrete = 0;
    let n = 0;
    const perTag = new Map<string, [number, number]>();
    for (let k = 0; k < ALL.length && n < N; k += step, n++) {
      const [id, fen, moves, , themes] = ALL[k];
      const m = moves.split(' ');
      const tags = themes.split(' ');
      let e;
      try {
        e = explainPuzzle({ fen, pre: m[0], moves: m.slice(1), tags });
      } catch (err) {
        throw new Error(`úloha ${id}: ${err}`);
      }
      expect(e.sentences.length).toBeLessThanOrEqual(3);
      for (const s of e.sentences) {
        expect(s.trim().length, id).toBeGreaterThan(10);
        expect(s, id).not.toMatch(/undefined|null|NaN|\[object/);
      }
      for (const f of e.facts) for (const sq of f.squares) expect(sq, id).toMatch(/^[a-h][1-8]$/);
      if (e.concrete) concrete++;
      for (const t of tags) {
        const c = perTag.get(t) ?? [0, 0];
        c[0]++;
        if (e.concrete) c[1]++;
        perTag.set(t, c);
      }
    }
    const share = concrete / n;
    const pct = (t: string) => {
      const c = perTag.get(t);
      return c ? `${t} ${Math.round((100 * c[1]) / c[0])} % (${c[0]})` : `${t} –`;
    };
    console.log(
      `Pokrytí: ${concrete}/${n} úloh (${(share * 100).toFixed(1)} %) má aspoň jeden konkrétní fakt.\n` +
        ['mate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'deflection', 'attraction', 'trappedPiece', 'intermezzo', 'quietMove', 'zugzwang', 'endgame'].map(pct).join(', '),
    );
    expect(share).toBeGreaterThan(0.75);
  });
});
