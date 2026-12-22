// Tematické online partie (0.54): partie začíná z vybrané pozice – ze zahájení, které chcete oba procvičit,
// nebo z typické koncovky. Zahájení jsou zapsaná tahy (pozice se z nich spočítá, překlep tak neprojde testem),
// koncovky pozicí. Tematická partie se nepočítá do ratingu ani do vzájemného skóre.
import { Chess } from 'chess.js';

export interface ThematicStart {
  id: string;
  group: 'Zahájení' | 'Koncovky';
  name: string;
  /** o co v pozici jde – jedna věta */
  idea: string;
  /** tahy od výchozího postavení (SAN), nebo pozice */
  moves?: string;
  fen?: string;
}

export const THEMATIC: ThematicStart[] = [
  { id: 'italska', group: 'Zahájení', name: 'Italská hra', idea: 'Klidný vývin figur a boj o střed.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { id: 'spanelska', group: 'Zahájení', name: 'Španělská hra', idea: 'Bílý tlačí na jezdce, který brání pěšce e5.', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6' },
  { id: 'sicilska', group: 'Zahájení', name: 'Sicilská obrana (otevřená)', idea: 'Nesouměrná hra: bílý útočí na královském křídle, černý na dámském.', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3' },
  { id: 'francouzska', group: 'Zahájení', name: 'Francouzská obrana', idea: 'Zavřený střed; černý podkopává pěšce d4 tahem c5.', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { id: 'caro-kann', group: 'Zahájení', name: 'Caro–Kann', idea: 'Pevná obrana s volným bělopolným střelcem.', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4' },
  { id: 'damsky-gambit', group: 'Zahájení', name: 'Odmítnutý dámský gambit', idea: 'Boj o střed; bílý tlačí na d5.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7' },
  { id: 'kralovska-indicka', group: 'Zahájení', name: 'Královská indická obrana', idea: 'Černý přenechá střed a pak na něj útočí pěšci.', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { id: 'londyn', group: 'Zahájení', name: 'Londýnský systém', idea: 'Jednoduché, pevné postavení bílého proti čemukoli.', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3' },
  { id: 'vez-pesec', group: 'Koncovky', name: 'Věžová koncovka s pěšcem navíc', idea: 'Bílý má pěšce navíc – umí ho prosadit? Černý – umí udržet remízu?', fen: '8/5pk1/6p1/8/3R3P/5PP1/r7/6K1 w - - 0 1' },
  { id: 'pescovka', group: 'Koncovky', name: 'Pěšcová koncovka: vzdálený volný pěšec', idea: 'Volný pěšec na kraji odláká krále – stačí to k výhře?', fen: '8/5pk1/6p1/7p/P6P/6P1/5PK1/8 w - - 0 1' },
  { id: 'dama-vez', group: 'Koncovky', name: 'Dáma proti věži a pěšcům', idea: 'Dáma je silnější, ale věž s pěšci se umí bránit.', fen: '6k1/5pp1/7p/8/8/7P/1q3PP1/3R2K1 w - - 0 1' },
  { id: 'jezdec-strelec', group: 'Koncovky', name: 'Střelec proti jezdci', idea: 'Pěšci na obou křídlech: kdo má lepší lehkou figuru?', fen: '8/pp3pkp/6p1/3n4/8/1P4P1/P3BPKP/8 w - - 0 1' },
];

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Výchozí pozice tématu (FEN). */
export function thematicFen(t: ThematicStart): string {
  if (t.fen) return new Chess(t.fen).fen();
  const c = new Chess();
  for (const m of (t.moves ?? '').split(' ').filter(Boolean)) c.move(m);
  return c.fen();
}

/** Téma, ze kterého partie začala (podle rozmístění figur a strany na tahu), nebo undefined. */
export function thematicOf(startFen: string): ThematicStart | undefined {
  const key = (f: string) => f.split(' ').slice(0, 2).join(' ');
  return THEMATIC.find((t) => key(thematicFen(t)) === key(startFen));
}

export const isThematic = (startFen: string) => startFen.split(' ').slice(0, 2).join(' ') !== START_FEN.split(' ').slice(0, 2).join(' ');
