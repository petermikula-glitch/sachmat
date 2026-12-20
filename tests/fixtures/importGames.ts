// Vzorové odpovědi Lichess a Chess.com pro testy importu (tvar podle veřejné dokumentace obou API).
// Sdílí je testy logiky (tests/clocktimes.test.ts) i prohlížečový test (e2e/import-archive.spec.ts).

/** 12 tahů každého; bílý ve 3. tahu dá dámu za pěšce */
export const SANS = 'e4 e5 Qh5 Nc6 Qxe5+ Nxe5 d4 Nc6 Nf3 Nf6 Bd3 d5 e5 Ne4 O-O Be7 c3 O-O Nbd2 f5 exf6 Nxf6 Re1 Bd6'.split(' ');

/** zbývající čas po každém půltahu v setinách vteřiny (tempo 3+2); bílý hraje rychle, hrubou chybu za 1,5 s */
export const CLOCKS_CS = [
  18000, 18000, 17950, 17800, 18000, 17700, 17900, 17500, 17800, 17300, 17700, 17100, 17600, 16900, 17500, 16700, 17400, 16500, 17300, 16300, 17200, 16100,
  17100, 15900,
];

const clk = (cs: number, tenths = false) => {
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = (cs % 6000) / 100;
  const sec = tenths ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0');
  return `${h}:${String(m).padStart(2, '0')}:${sec}`;
};

/** zápis tahů s komentáři hodin; Lichess píše `{ [%clk 0:03:00] }`, Chess.com `{[%clk 0:03:00.0]}` */
export function movetext(sans: string[], clocks: (number | null)[] | null, style: 'lichess' | 'chesscom', result = '0-1'): string {
  const out: string[] = [];
  sans.forEach((san, i) => {
    const c = clocks?.[i];
    const comment = c === null || c === undefined ? '' : style === 'lichess' ? ` { [%clk ${clk(c)}] }` : ` {[%clk ${clk(c, true)}]}`;
    const no = Math.floor(i / 2) + 1;
    // oba servery po komentáři opakují číslo tahu u černého („1... e5“)
    out.push(i % 2 === 0 ? `${no}. ${san}${comment}` : `${comment && clocks?.[i - 1] != null ? `${no}... ` : ''}${san}${comment}`);
  });
  return `${out.join(' ')} ${result}`;
}

export interface LichessOpts {
  id?: string;
  white?: string;
  black?: string;
  whiteRating?: number;
  blackRating?: number;
  winner?: 'white' | 'black' | null;
  createdAt?: number;
  /** čas posledního tahu (výchozí 6 minut po začátku) */
  lastMoveAt?: number;
  /** false = odpověď bez pole `clocks` (časy jen v PGN), null = partie úplně bez hodin */
  clocks?: number[] | false | null;
  clock?: { initial: number; increment: number } | null;
  speed?: string;
}

/** Jedna partie tak, jak ji vrací `GET lichess.org/api/games/user/{jméno}?pgnInJson=true&clocks=true` (řádek NDJSON). */
export function lichessGame(o: LichessOpts = {}) {
  const clocks = o.clocks === undefined ? CLOCKS_CS : o.clocks;
  const clock = o.clock === undefined ? { initial: 180, increment: 2 } : o.clock;
  const createdAt = o.createdAt ?? Date.UTC(2026, 11, 14, 18, 30);
  const result = o.winner === null ? '1/2-1/2' : (o.winner ?? 'black') === 'white' ? '1-0' : '0-1';
  const headers = [
    '[Event "Rated blitz game"]',
    `[Site "https://lichess.org/${o.id ?? 'abcd1234'}"]`,
    `[White "${o.white ?? 'tester'}"]`,
    `[Black "${o.black ?? 'Souper'}"]`,
    `[Result "${result}"]`,
    '[Variant "Standard"]',
    ...(clock ? [`[TimeControl "${clock.initial}+${clock.increment}"]`] : ['[TimeControl "-"]']),
  ];
  return {
    id: o.id ?? 'abcd1234',
    rated: true,
    variant: 'standard',
    speed: o.speed ?? 'blitz',
    perf: o.speed ?? 'blitz',
    createdAt,
    lastMoveAt: o.lastMoveAt ?? createdAt + 6 * 60_000,
    status: 'resign',
    players: {
      white: { user: { name: o.white ?? 'tester', id: (o.white ?? 'tester').toLowerCase() }, rating: o.whiteRating ?? 1480 },
      black: { user: { name: o.black ?? 'Souper', id: (o.black ?? 'Souper').toLowerCase() }, rating: o.blackRating ?? 1532 },
    },
    ...(o.winner === null ? {} : { winner: o.winner ?? 'black' }),
    moves: SANS.join(' '),
    ...(clocks ? { clocks } : {}),
    pgn: `${headers.join('\n')}\n\n${movetext(SANS, clocks === null ? null : clocks || CLOCKS_CS, 'lichess', result)}\n`,
    ...(clock ? { clock: { ...clock, totalTime: clock.initial + 40 * clock.increment } } : {}),
  };
}

export interface ChessComOpts {
  uuid?: string;
  white?: string;
  black?: string;
  timeControl?: string;
  timeClass?: string;
  clocks?: (number | null)[] | null;
  endTime?: number;
}

/** Jedna partie tak, jak ji vrací měsíční archiv `api.chess.com/pub/player/{jméno}/games/{rok}/{měsíc}`. */
export function chesscomGame(o: ChessComOpts = {}) {
  const tc = o.timeControl ?? '180+2';
  const clocks = o.clocks === undefined ? CLOCKS_CS : o.clocks;
  const headers = [
    '[Event "Live Chess"]',
    '[Site "Chess.com"]',
    '[Date "2026.12.14"]',
    `[White "${o.white ?? 'tester'}"]`,
    `[Black "${o.black ?? 'Souper'}"]`,
    '[Result "0-1"]',
    '[CurrentPosition "r1bq1rk1/ppp3pp/2nb1n2/3p4/3P4/2PB1N2/PP1N1PPP/R1B1R1K1 w - - 2 13"]',
    `[TimeControl "${tc}"]`,
    '[Termination "Souper won by resignation"]',
  ];
  return {
    url: 'https://www.chess.com/game/live/123456789',
    pgn: `${headers.join('\n')}\n\n${movetext(SANS, clocks, 'chesscom')}\n`,
    time_control: tc,
    end_time: o.endTime ?? Math.floor(Date.UTC(2026, 11, 14, 18, 36) / 1000),
    rated: true,
    uuid: o.uuid ?? '11111111-2222-3333-4444-555555555555',
    time_class: o.timeClass ?? 'blitz',
    rules: 'chess',
    white: { rating: 1480, result: 'resigned', username: o.white ?? 'tester' },
    black: { rating: 1532, result: 'win', username: o.black ?? 'Souper' },
  };
}
