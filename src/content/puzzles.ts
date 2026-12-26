// Úvodní sada taktických úloh. Každá pozice i řešení jsou ověřené enginem Stockfish 19.
// Formát: fen = pozice, kde je řešitel na tahu; moves = řešení v UCI
// (tahy řešitele a odpovědi soupeře se střídají).
// Velká sada úloh pochází z otevřené databáze Lichess (CC0): https://database.lichess.org/#puzzles
import { FILTERS } from './themes';

export interface Puzzle {
  id: string;
  fen: string;
  /** tah soupeře, který se zahraje před úlohou (formát Lichess) */
  pre?: string;
  moves: string[];
  /** další první tahy, které úlohu také řeší */
  accept?: string[];
  rating: number;
  /** témata (klíče podle Lichess, viz themes.ts) */
  tags: string[];
  title?: string;
  explain?: string;
  source: 'vlastni' | 'lichess';
  /** rozšířená sada (public/data/puzzles/<set>.json), ze které úloha pochází; základní výběr ji nemá */
  set?: string;
}

export const OWN_PUZZLES: Puzzle[] = (
  [
  {
    id: 'm1-zakladni-rada',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    moves: ['d1d8'],
    rating: 600,
    tags: ['mateIn1', 'backRankMate'],
    title: 'Slabá základní řada',
    explain:
      'Černý král je zamčený vlastními pěšci f7, g7, h7. Věž na d8 dá mat – král nemá kam utéct. Proto se říká, že je dobré „udělat králi okénko“ tahem h6 nebo g6.',
  },
  {
    id: 'm1-cerny-rada',
    fen: '1r4k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    moves: ['b8b1'],
    rating: 600,
    tags: ['mateIn1', 'backRankMate'],
    title: 'Teď ty za černého',
    explain: 'Stejný motiv z druhé strany: bílý král je zavřený pěšci f2, g2, h2 a Vb1 je mat.',
  },
  {
    id: 'm1-dama',
    fen: '6k1/5ppp/8/8/8/8/1Q3PPP/1R4K1 w - - 0 1',
    moves: ['b2b8'],
    rating: 650,
    tags: ['mateIn1', 'backRankMate'],
    title: 'Dáma s podporou',
    explain: 'Db8 je mat: dámu kryje věž b1, takže ji král nemůže vzít, a pěšci mu brání v útěku.',
  },
  {
    id: 'brani-s-matem',
    fen: '2r3k1/5ppp/8/8/8/1Q6/5PPP/2R3K1 w - - 0 1',
    moves: ['c1c8'],
    rating: 700,
    tags: ['mateIn1', 'backRankMate', 'capturingDefender'],
    title: 'Kdo hlídá základní řadu?',
    explain:
      'Černá věž c8 je jediný obránce základní řady. Vxc8 ji sebere a zároveň dá mat. Vždy kontroluj braní – nejen kvůli materiálu, ale i kvůli matu.',
  },
  {
    id: 'm1-duseny',
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    moves: ['g5f7'],
    rating: 800,
    tags: ['mateIn1', 'smotheredMate'],
    title: 'Dušený mat',
    explain:
      'Král je obklopen vlastními figurami. Jezdec na f7 dává šach a není ho čím vzít – to je „dušený mat“. Pamatuj: jezdec skáče přes figury, takže před ním obrana nepomůže.',
  },
  {
    id: 'arabsky-mat',
    fen: '7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1',
    moves: ['a7h7'],
    rating: 900,
    tags: ['mateIn1', 'arabianMate'],
    title: 'Věž a jezdec',
    explain:
      'Vh7 je mat. Jezdec na f6 kryje věž na h7 i pole g8. Tomuto obrazci se říká „arabský mat“ – je jeden z nejstarších známých matů.',
  },
  {
    id: 'obrana-mat',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    moves: ['g7g6'],
    // i …Jh6 kryje f7 stejně dobře jako …Df6 (kontrola motorem 26. 12. 2026)
    accept: ['d8e7', 'd8f6', 'g8h6'],
    rating: 900,
    tags: ['defensiveMove', 'opening', 'attackingF2F7'],
    title: 'Co hrozí? (školácký mat)',
    explain:
      'Bílý hrozí Dxf7 mat – dáma a střelec míří na f7, které hlídá jen král. Nejlepší je g6 (napadne dámu a zavře cestu), dobré jsou i De7 nebo Df6. Chyba by byla Jf6?? kvůli Dxf7#. Lekce: po každém soupeřově tahu se zeptej „co tím chce?“.',
  },
  {
    id: 'vidlicka-jezdec',
    fen: 'q3k3/pp3ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1',
    moves: ['b5c7', 'e8d8', 'c7a8'],
    rating: 1000,
    tags: ['fork'],
    title: 'Královská vidlička',
    explain:
      'Jc7+ napadá současně krále na e8 a dámu na a8. Černý musí řešit šach, a pak bílý sebere dámu. Jezdcové vidličky jsou zrádné, protože jezdec útočí „za roh“.',
  },
  {
    id: 'vidlicka-cerny',
    fen: '4k3/pp3ppp/8/8/3n4/8/PP3PPP/R3K3 b - - 0 1',
    moves: ['d4c2', 'e1d1', 'c2a1'],
    rating: 1000,
    tags: ['fork'],
    title: 'Vidlička na c2',
    explain:
      'Jc2+ napadá krále na e1 i věž na a1. Pole c2 (a u černého c7) je oblíbené místo pro jezdcovou vidličku – hlídej ho.',
  },
  {
    id: 'dvojity-utok-dama',
    fen: 'r5k1/6pp/8/8/8/8/6PP/3Q2K1 w - - 0 1',
    moves: ['d1d5', 'g8f8', 'd5a8'],
    rating: 1000,
    tags: ['fork', 'hangingPiece'],
    title: 'Dáma útočí dvakrát',
    explain:
      'Dd5+ dává šach králi po diagonále d5–g8 a zároveň napadá nekrytou věž a8 po diagonále d5–a8. Nekryté figury jsou nejčastějším terčem dvojích úderů.',
  },
  {
    id: 'vazba-pesec',
    fen: '4k3/pp3ppp/2n5/1B6/3P4/8/PP3PPP/6K1 w - - 0 1',
    moves: ['d4d5'],
    rating: 1100,
    tags: ['pin'],
    title: 'Útok na svázanou figuru',
    explain:
      'Jezdec c6 je svázaný – nesmí ustoupit, protože za ním stojí král (střelec b5 míří na e8). Tah d5 ho napadne pěšcem a jezdec je ztracený. Na svázanou figuru útoč – nejlépe pěšcem.',
  },
  {
    id: 'obracena-vazba',
    fen: '8/pp6/8/8/4k2q/8/5PPP/R5K1 w - - 0 1',
    moves: ['a1a4', 'e4d5', 'a4h4'],
    rating: 1100,
    tags: ['skewer'],
    title: 'Šach a za králem dáma',
    explain:
      'Va4+ dává šach po 4. řadě. Král musí uhnout a věž pak sebere dámu na h4, která stála za ním. Je to „obrácená vazba“: cennější figura je vepředu a musí uhnout.',
  },
  {
    id: 'odtazeny-sach',
    fen: '8/3q2pk/7p/8/4N3/8/5PPP/1B4K1 w - - 0 1',
    moves: ['e4f6', 'h7h8', 'f6d7'],
    accept: ['e4c5'],
    rating: 1200,
    tags: ['discoveredAttack', 'doubleCheck'],
    title: 'Odtažení',
    explain:
      'Střelec b1 míří na krále h7, jen mu stojí v cestě vlastní jezdec. Když jezdec odskočí s napadením dámy (Jf6+ nebo Jc5), střelec dá šach a černý nestihne dámu zachránit.',
  },
  {
    id: 'm2-duseny',
    fen: '5r1k/6pp/7N/3Q4/8/8/6PP/6K1 w - - 0 1',
    moves: ['d5g8', 'f8g8', 'h6f7'],
    rating: 1300,
    tags: ['mateIn2', 'sacrifice', 'attraction', 'smotheredMate'],
    title: 'Oběť dámy a dušený mat',
    explain:
      'Dg8+! Král dámu vzít nemůže (kryje ji jezdec h6), takže musí brát věž: Vxg8. Teď je král úplně obklopen vlastními figurami a Jf7 je dušený mat. Nebát se obětovat, když je na konci mat!',
  },
  ] as Omit<Puzzle, 'source'>[]
).map((p) => ({ ...p, source: 'vlastni' as const }));

type Raw = [string, string, string, number, string];
let base: Puzzle[] | null = null;
const chunks = new Map<string, Puzzle[]>();

function parse(raw: Raw[], set?: string): Puzzle[] {
  return raw.map(([id, fen, moves, rating, themes]) => {
    const m = moves.split(' ');
    const p: Puzzle = { id, fen, pre: m[0], moves: m.slice(1), rating, tags: themes.split(' '), source: 'lichess' as const };
    if (set) p.set = set;
    return p;
  });
}

async function fetchJson(url: string): Promise<Raw[]> {
  try {
    const res = await fetch(url);
    if (res.ok) return await res.json();
  } catch {
    /* offline a bez cache */
  }
  return [];
}

/** Témata, pro která existuje rozšířená sada úloh (public/data/puzzles/<id>.json). */
export const CHUNKED = ['mat1', 'mat2', 'mat3', 'odtazeni', 'vazba', 'vidlicka', 'mezitah', 'kombinace', 'pozornost', 'koncovka'];

/** Sada těžkých úloh pro pokročilé (2300–2900). Není v CHUNKED: do mixu se donačítá jen hráči s vysokým ratingem úloh. */
export const HARD_SET = 'mistr';
/** od jakého ratingu úloh se těžká sada přidává do mixu */
export const HARD_SET_FROM = 2150;

/** Počet úloh v aplikaci celkem (základní výběr + rozšířené sady), pro texty. */
export const PUZZLE_TOTAL_TEXT = 'přes 40 000';

const pendingChunks = new Map<string, Promise<boolean>>();
/**
 * Načte rozšířenou sadu jednoho tématu (jednou; při chybě se příště zkusí znovu).
 * Vrací true, když je sada k dispozici (false = nepodařilo se ji stáhnout, např. offline bez cache).
 */
export function loadChunk(id: string): Promise<boolean> {
  if (chunks.has(id)) return Promise.resolve(true);
  let p = pendingChunks.get(id);
  if (!p) {
    p = fetchJson(`/data/puzzles/${id}.json`).then((raw) => {
      const list = parse(raw, id);
      if (list.length) chunks.set(id, list);
      pendingChunks.delete(id);
      return list.length > 0;
    });
    pendingChunks.set(id, p);
  }
  return p;
}

let pendingBase: Promise<Puzzle[]> | null = null;
/** Základní výběr (vlastní úlohy + výběr z Lichess) – je v aplikaci i offline. */
export function loadBasePuzzles(): Promise<Puzzle[]> {
  if (base) return Promise.resolve(base);
  pendingBase ??= fetchJson('/data/lichess-puzzles.json').then((raw) => {
    pendingBase = null;
    const lichess = parse(raw);
    // nepovedené načtení si nepamatujeme – příště se zkusí znovu
    if (!lichess.length) return [...OWN_PUZZLES];
    return (base ??= [...OWN_PUZZLES, ...lichess]);
  });
  return pendingBase;
}

/**
 * Načte úlohy: vlastní + základní výběr z databáze Lichess (je i offline)
 * a pro zvolené téma navíc rozšířenou sadu (načítá se až při výběru tématu).
 */
export async function loadPuzzles(filter?: string): Promise<Puzzle[]> {
  const out = [...(await loadBasePuzzles())];
  if (filter && CHUNKED.includes(filter)) await loadChunk(filter);
  // témata bez vlastní sady berou úlohy ze sad, kde je jich nejvíc
  const extra = filter ? FILTERS.find((f) => f.id === filter)?.sets : undefined;
  if (extra) await Promise.all(extra.filter((c) => CHUNKED.includes(c) || c === HARD_SET).map((c) => loadChunk(c)));
  for (const list of chunks.values()) out.push(...list);
  return out;
}

/**
 * Najde úlohy podle id (pevná sada Woodpecker). Nejdřív hledá v tom, co je načtené, pak donačte
 * rozšířené sady: napřed ty z `hint` (sady, ze kterých byla sada vybrána), při nouzi všechny.
 * `missing` = id, která se nenašla; `failed` = sady, které se nepodařilo stáhnout (offline).
 * Když je `failed` prázdné a něco chybí, úloha už v databázi opravdu není.
 */
export async function findPuzzles(ids: string[], hint: string[] = []): Promise<{ found: Map<string, Puzzle>; missing: string[]; failed: string[] }> {
  const found = new Map<string, Puzzle>();
  const want = new Set(ids);
  const scan = (list: Puzzle[]) => {
    for (const p of list) if (want.has(p.id) && !found.has(p.id)) found.set(p.id, p);
  };
  scan(await loadBasePuzzles());
  for (const list of chunks.values()) scan(list);
  const failed: string[] = [];
  const order = [...hint.filter((c) => CHUNKED.includes(c)), ...CHUNKED.filter((c) => !hint.includes(c))];
  for (const c of order) {
    if (found.size >= want.size) break;
    if (chunks.has(c)) continue;
    if (await loadChunk(c)) scan(chunks.get(c)!);
    else failed.push(c);
  }
  return { found, missing: ids.filter((id) => !found.has(id)), failed };
}

/** Deterministická „taktika dne“ – pro všechny stejná, mění se o půlnoci (a během dne zůstává stejná). */
export async function dailyPuzzle(day: string): Promise<Puzzle> {
  // jen ze základního výběru: rozšířené sady se donačítají během dne a úloha dne by se tím měnila
  const all = await loadBasePuzzles();
  const pool = all.filter((p) => p.source === 'lichess' && p.rating >= 1100 && p.rating <= 1800);
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return pool.length ? pool[Math.abs(h) % pool.length] : OWN_PUZZLES[0];
}
