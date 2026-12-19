// Repertoár z vlastních partií: kde nejčastěji opouštím naučené varianty (a kde mě z nich vyvádí soupeř).
// Čistá logika: partie (prvních pár tahů) se porovnají se stromem variant repertoáru.
import { Chess } from 'chess.js';

export interface OpeningGame {
  /** datum partie YYYY-MM-DD */
  d: string;
  /** moje barva */
  c: 'w' | 'b';
  /** první tahy partie v UCI (stačí ~16 půltahů) */
  m: string[];
}

export interface RepLineLike {
  id: string;
  opening: string;
  side: 'w' | 'b';
  moves: string[];
}
export interface RepertoireLike {
  id: string;
  name: string;
  /** barva repertoáru; rozhoduje barva každé varianty (vlastní varianty jsou za obě barvy v jednom repertoáru) */
  side: 'w' | 'b';
  lines: RepLineLike[];
}

interface Node {
  kids: Map<string, Node>;
  /** český zápis tahu, který do uzlu vede, a varianta, ze které pochází */
  san: string;
  rep: string;
  opening: string;
}

const CZ: Record<string, string> = { N: 'J', B: 'S', R: 'V', Q: 'D', K: 'K' };
const czSan = (s: string) => s.replace(/[NBRQK]/g, (x) => CZ[x]);

function buildTree(reps: RepertoireLike[], side: 'w' | 'b'): Node {
  const root: Node = { kids: new Map(), san: '', rep: '', opening: '' };
  for (const r of reps) {
    for (const l of r.lines) {
      if (l.side !== side) continue;
      const c = new Chess();
      let n = root;
      for (const san of l.moves) {
        let mv;
        try {
          mv = c.move(san);
        } catch {
          break;
        }
        const uci = mv.from + mv.to + (mv.promotion ?? '');
        let k = n.kids.get(uci);
        if (!k) {
          k = { kids: new Map(), san: czSan(mv.san), rep: r.id, opening: l.opening };
          n.kids.set(uci, k);
        }
        n = k;
      }
    }
  }
  return root;
}

export interface Deviation {
  /** 'me' = opustil jsem repertoár já; 'opp' = soupeř zahrál tah, který v repertoáru nemám */
  who: 'me' | 'opp';
  count: number;
  /** číslo tahu (1 = první tah partie) a zápis typu „4.“ / „4…“ */
  moveNo: string;
  /** co se zahrálo (česky) a co říká repertoár */
  played: string;
  expected: string[];
  opening: string;
  rep: string;
  /** tahy před odchylkou, česky („1.e4 e5 2.Jf3 Jc6“) */
  path: string;
  last: string;
  /** moje barva v těch partiích */
  side: 'w' | 'b';
  /** tahy partie až po odchylku včetně (UCI) – podklad pro „Přidat odpověď do repertoáru“ */
  uci: string[];
}

/** Odchylky od repertoáru seřazené podle četnosti (nejdřív moje, pak soupeřovy). */
export function repertoireDeviations(games: OpeningGame[], reps: RepertoireLike[]): Deviation[] {
  const trees = { w: buildTree(reps, 'w'), b: buildTree(reps, 'b') };
  const found = new Map<string, Deviation>();
  for (const g of games) {
    let n = trees[g.c];
    if (!n.kids.size) continue;
    const c = new Chess();
    const path: string[] = [];
    for (let i = 0; i < g.m.length; i++) {
      const uci = g.m[i];
      const myMove = (i % 2 === 0) === (g.c === 'w');
      const next = n.kids.get(uci);
      let mv;
      try {
        mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      } catch {
        break;
      }
      const no = Math.floor(i / 2) + 1;
      if (next) {
        path.push(`${i % 2 === 0 ? `${no}.` : ''}${czSan(mv.san)}`);
        n = next;
        continue;
      }
      // odchylka má smysl až uvnitř repertoáru: aspoň jeden můj tah podle něj a repertoár na tomto místě něco říká
      const myPlies = g.c === 'w' ? Math.ceil(i / 2) : Math.floor(i / 2);
      if (!n.kids.size || myPlies < 1) break;
      const first = [...n.kids.values()][0];
      const key = `${myMove ? 'me' : 'opp'}|${g.c}|${g.m.slice(0, i + 1).join(' ')}`;
      const dev = found.get(key) ?? {
        who: myMove ? 'me' : 'opp',
        count: 0,
        moveNo: `${no}${i % 2 === 0 ? '.' : '…'}`,
        played: czSan(mv.san),
        expected: [...n.kids.values()].map((k) => k.san),
        opening: first.opening,
        rep: first.rep,
        path: path.join(' '),
        last: g.d,
        side: g.c,
        uci: g.m.slice(0, i + 1),
      };
      dev.count++;
      if (g.d > dev.last) dev.last = g.d;
      found.set(key, dev);
      break;
    }
  }
  return [...found.values()].sort((a, b) => (a.who === b.who ? b.count - a.count || (a.last < b.last ? 1 : -1) : a.who === 'me' ? -1 : 1));
}
