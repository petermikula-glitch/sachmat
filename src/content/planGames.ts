// Mistrovské partie jen pro úlohy „Plány mistrů“ (bez komentáře v knížce). Zápisy pocházejí z databáze
// mistrovských partií Lichess (https://explorer.lichess.ovh/masters/pgn/<lichessId>), stažené a ověřené skriptem
// scripts/fetch-master-games.mjs („verify“ každou partii znovu stáhne, vypíše hráče a turnaj ze zdroje a porovná
// rok, výsledek a tahy).
// Zápisy partií jsou historická fakta; jména hráčů a názvy turnajů jsou v české podobě.

export interface PlanGame {
  id: string;
  white: string;
  black: string;
  year: number;
  event: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  /** id partie v databázi mistrovských partií Lichess (zdroj zápisu) */
  lichessId: string;
  /** celá partie v anglické SAN notaci od základního postavení */
  moves: string[];
}

const m = (s: string): string[] => s.replace(/\d+\./g, ' ').trim().split(/\s+/);

export const PLAN_GAMES: PlanGame[] = [
  {
    id: 'adams-korcnoj',
    white: 'Michael Adams',
    black: 'Viktor Korčnoj',
    year: 1994,
    event: 'Garmisch-Partenkirchen',
    result: '1-0',
    lichessId: '3cpDRndt',
    moves: m(
      '1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Be2 Nge7 7.Na3 cxd4 8.cxd4 Nf5 9.Nc2 Be7 10.O-O Bd7 11.Rb1 ' +
      'a5 12.g4 Nh4 13.Nxh4 Bxh4 14.Be3 Be7 15.f4 Nb4 16.a3 Nxc2 17.Qxc2 Rc8 18.Qd3 O-O 19.Kh1 Qc6 20.f5 f6 ' +
      '21.Rbc1 Qb6 22.Rxc8 Bxc8 23.Qd2 Bd7 24.exf6 Bxf6 25.g5 Bd8 26.f6 gxf6 27.Rg1 f5 28.g6 e5 29.Bh6 Re8 ' +
      '30.Bh5 Qxd4 31.gxh7+ Kxh7 32.Rg7+ Kh8 33.Qxd4 exd4 34.Rxd7 Re1+ 35.Kg2 Bf6 36.Rf7 Re6 37.Bg6 Be7 38.Bxf5 ' +
      'Rxh6 39.Rxe7 Rb6 40.Re2 Kg7 41.h4 Kf6 42.Bd3 Rb3 43.Rd2 a4 44.Kf3 b5 45.Kf4 b4 46.axb4 Rxb4 47.h5 Rb3 ' +
      '48.h6 Rb8 49.Rg2 Rf8 50.h7',
    ),
  },
  {
    id: 'tringov-korcnoj',
    white: 'Georgi Tringov',
    black: 'Viktor Korčnoj',
    year: 1972,
    event: 'Skopje (šachová olympiáda)',
    result: '0-1',
    lichessId: 'FITsyPmK',
    moves: m(
      '1.e4 e6 2.d4 d5 3.Nc3 Bb4 4.e5 c5 5.a3 Bxc3+ 6.bxc3 Ne7 7.a4 Nbc6 8.Nf3 Qa5 9.Qd2 Bd7 10.Bd3 f6 11.O-O ' +
      'fxe5 12.Nxe5 Nxe5 13.dxe5 O-O 14.c4 Qc7 15.Re1 Bc6 16.Qe2 dxc4 17.Bxc4 Bd5 18.Bxd5 Nxd5 19.c4 Ne7 20.Bb2 ' +
      'Rad8 21.Rad1 Rd7 22.Rd6 Nf5 23.Rxe6 Qc8 24.Rd6 Nxd6 25.exd6 Rdf7 26.f3 Qd7 27.Qd1 Re8 28.Be5 Re6 29.f4 ' +
      'b6 30.Re3 Rf5 31.Rd3 Rf7 32.h3 Re8 33.Rg3 Re6 34.Rd3 Re8 35.Rg3 Qb7 36.Qd3 Qc6 37.Qc3 Qd7 38.a5 Re6 ' +
      '39.axb6 axb6 40.Qb2 Rxd6 41.Bxd6 Qxd6',
    ),
  },
  {
    id: 'dvojris-vaganjan',
    white: 'Semjon Dvojris',
    black: 'Rafael Vaganjan',
    year: 2004,
    event: 'Izmir (Evropský pohár klubů)',
    result: '0-1',
    lichessId: 'e2ocpU1D',
    moves: m(
      '1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Qb6 5.Nf3 Nc6 6.a3 c4 7.Nbd2 Na5 8.Be2 Bd7 9.O-O Ne7 10.Rb1 Qc7 11.Nh4 Ng6 ' +
      '12.Ndf3 Nxh4 13.Nxh4 Be7 14.Nf3 f5 15.Bg5 Bc6 16.g3 O-O-O 17.Bxe7 Qxe7 18.Nh4 g5 19.Ng2 f4 20.Kh1 Rdf8 ' +
      '21.Bh5 Nb3 22.f3 Be8 23.Bxe8 Qxe8 24.gxf4 gxf4 25.Rf2 Rhg8 26.Qc2 Rf5 27.Kg1 Rfg5 28.Rd1 Qh5 29.Kh1 Rf5',
    ),
  },
  {
    id: 'karpov-kavalek',
    white: 'Anatolij Karpov',
    black: 'Lubomír Kaválek',
    year: 1974,
    event: 'Nice (šachová olympiáda)',
    result: '1-0',
    lichessId: 'hWZ7TghL',
    moves: m(
      '1.c4 c5 2.Nf3 g6 3.d4 cxd4 4.Nxd4 Nc6 5.e4 Nf6 6.Nc3 d6 7.Be2 Nxd4 8.Qxd4 Bg7 9.Bg5 O-O 10.Qd2 Be6 ' +
      '11.Rc1 Qa5 12.b3 Rfc8 13.f3 a6 14.Na4 Qxd2+ 15.Kxd2 Rc6 16.Nc3 Rac8 17.Nd5 Kf8 18.Be3 Nd7 19.h4 Bxd5 ' +
      '20.exd5 R6c7 21.h5 Kg8 22.f4 Nc5 23.Bg4 Ne4+ 24.Kd3 f5 25.Bf3 b5 26.g4 bxc4+ 27.Rxc4 Rxc4 28.bxc4 Nc5+ ' +
      '29.Bxc5 Rxc5 30.h6 Bf8 31.Kc3 fxg4 32.Bxg4 Kf7 33.Be6+ Kf6 34.Bg8 Rc7 35.Bxh7 e6 36.Bg8 exd5 37.h7 Bg7 ' +
      '38.Bxd5 Bh8 39.Kd3 Kf5 40.Ke3 Re7+ 41.Kf3 a5 42.a4 Rc7 43.Be4+ Kf6 44.Rh6 Rg7 45.Kg4',
    ),
  },
  {
    id: 'korcnoj-jansa',
    white: 'Viktor Korčnoj',
    black: 'Vlastimil Jansa',
    year: 1976,
    event: 'Hastings',
    result: '0-1',
    lichessId: 'kEMaQL5J',
    moves: m(
      '1.c4 c5 2.Nf3 g6 3.e4 Nc6 4.d4 cxd4 5.Nxd4 Nf6 6.Nc3 d6 7.Nb3 Bg7 8.f3 O-O 9.Be2 Qb6 10.Bg5 Be6 11.Qd2 ' +
      'Rfc8 12.Nd5 Bxd5 13.Be3 Bh6 14.Bxh6 Be6 15.Qc3 Qb4 16.Rc1 Qxc3+ 17.Rxc3 Ne5 18.Nd2 a6 19.f4 Nc6 20.f5 ' +
      'Bd7 21.Rf1 Ne5 22.Bg5 Kg7 23.Bxf6+ exf6 24.g4 b5 25.Kf2 Rab8 26.b3 bxc4 27.Nxc4 Bb5 28.Rfc1 Bxc4 29.Bxc4 ' +
      'Nxg4+ 30.Kg3 Ne5 31.Bd5 Rxc3+ 32.Rxc3 Rb5 33.a4 Rb4 34.Kf4 g5+ 35.Ke3 Ng4+ 36.Kd2 h5 37.Rc7 Ne5 38.Ra7 ' +
      'g4 39.Rxa6 h4 40.Ke2 g3 41.Kf1 Rd4',
    ),
  },
  {
    id: 'short-andersson',
    white: 'Nigel Short',
    black: 'Ulf Andersson',
    year: 1990,
    event: 'Wijk aan Zee',
    result: '1-0',
    lichessId: 'F70Kc0FP',
    moves: m(
      '1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 g6 5.c4 Nf6 6.Nc3 d6 7.Be2 Bg7 8.Be3 O-O 9.O-O Bd7 10.Nc2 Qa5 11.f4 ' +
      'Rac8 12.Rb1 a6 13.b4 Qd8 14.Qd3 Bg4 15.Kh1 Bxe2 16.Qxe2 e6 17.c5 d5 18.Rfd1 Re8 19.a4 Qe7 20.b5 axb5 ' +
      '21.e5 Nd7 22.Nxb5 Rb8 23.Nd6 Rf8 24.Nd4 f6 25.Nxb7 Nxd4 26.Bxd4 fxe5 27.fxe5 Rf4 28.c6 Rxd4 29.Rxd4 Nxe5 ' +
      '30.Rdb4 Nxc6 31.Rb6 Nd4 32.Qg4 Rf8 33.a5 Be5 34.a6 Qf6 35.Rg1 Bc7 36.Rbb1 Qe5 37.Qh3 Bb8 38.Nc5 Qd6 ' +
      '39.Rb7 h5 40.Nd7 Qxa6',
    ),
  },
  {
    id: 'timman-short',
    white: 'Jan Timman',
    black: 'Nigel Short',
    year: 1987,
    event: 'Brusel',
    result: '1-0',
    lichessId: 'C0dEhSJ0',
    moves: m(
      '1.d4 e6 2.c4 f5 3.g3 Nf6 4.Bg2 d5 5.Nf3 c6 6.O-O Bd6 7.b3 Qe7 8.Ne5 O-O 9.Bb2 Bd7 10.Qc1 Be8 11.Ba3 Nbd7 ' +
      '12.Nd3 Bf7 13.Bxd6 Qxd6 14.Qa3 Qxa3 15.Nxa3 Rfe8 16.f4 a5 17.Rfc1 Kf8 18.Nb1 h6 19.Nc3 Ke7 20.Ne5 g5 ' +
      '21.Bh3 Rec8 22.e3 Bh5 23.Rc2 gxf4 24.Nxd7 Nxd7 25.gxf4 Rg8+ 26.Kf1 Raf8 27.Rb1 Bf3 28.cxd5 exd5 29.Kf2 ' +
      'Bg4 30.Bf1 Kd6 31.b4 axb4 32.Rxb4 Rb8 33.a4 Nf6 34.h3 Bh5 35.a5 Bf7 36.Rcb2 Kc7 37.Bd3 Be6 38.Na4 Nd7 ' +
      '39.Nc5 Nxc5 40.dxc5 Bd7 41.Rb6 Be6 42.Rb1 Bd7 43.Bc2 Be6 44.R6b2 Bd7 45.Ke2 d4 46.a6 dxe3 47.a7',
    ),
  },
  {
    id: 'sirov-ivancuk',
    white: 'Alexej Širov',
    black: 'Vasyl Ivančuk',
    year: 1992,
    event: 'Manila (šachová olympiáda)',
    result: '0-1',
    lichessId: 'JaAYzlbs',
    moves: m(
      '1.d4 e6 2.c4 f5 3.g3 Nf6 4.Bg2 c6 5.Nf3 d5 6.O-O Bd6 7.b3 Qe7 8.Ne5 O-O 9.Nd2 Nbd7 10.Ndf3 Ne4 11.Nd3 b6 ' +
      '12.Nfe5 Bb7 13.Nxd7 Qxd7 14.f3 Nf6 15.c5 bxc5 16.Nxc5 Bxc5 17.dxc5 e5 18.e4 Ba6 19.Re1 fxe4 20.fxe4 d4 ' +
      '21.Qd2 Ng4 22.Bh3 h5 23.Ba3 Qf7 24.Bb4 Rae8 25.Ba5 Re6 26.Bf1 Nf2 27.Bxa6 Qf3',
    ),
  },
  {
    id: 'kasparov-anand',
    white: 'Garri Kasparov',
    black: 'Viswanathan Anand',
    year: 1996,
    event: 'Moskva (PCA Grand Prix, Kremlin Stars)',
    result: '1-0',
    lichessId: 'CrgVMPGe',
    moves: m(
      '1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be2 e6 7.f4 Be7 8.O-O O-O 9.Be3 Qc7 10.g4 Re8 11.g5 ' +
      'Nfd7 12.Bd3 Nc6 13.Qh5 g6 14.Qh4 Bf8 15.Rf3 Bg7 16.Nde2 b5 17.Rh3 Nf8 18.f5 Ne5 19.f6 Bh8 20.a3 Rb8 ' +
      '21.b4 Bb7 22.Rf1 Rbc8 23.Bd4 Nc6 24.Be3 Ne5 25.Rf4 Qd7 26.Qh6 Nxd3 27.cxd3 e5 28.Rf1 Rc7 29.Bb6 Rc6 ' +
      '30.Nd5 Bc8 31.Re3 Qb7 32.Bd8 Ne6 33.Ne7+ Rxe7 34.fxe7 Qd7 35.Rh3',
    ),
  },
  {
    id: 'beljavskij-kasparov',
    white: 'Alexandr Beljavskij',
    black: 'Garri Kasparov',
    year: 1989,
    event: 'Barcelona (Světový pohár)',
    result: '0-1',
    lichessId: 'jVduwwYT',
    moves: m(
      '1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 d6 6.Be2 Be7 7.O-O O-O 8.f4 a6 9.Kh1 Qc7 10.a4 Re8 11.Be3 ' +
      'Nc6 12.Qd2 Bd7 13.Nb3 b6 14.Bf3 Rab8 15.g4 Bc8 16.g5 Nd7 17.Qf2 Bf8 18.h4 Bb7 19.h5 Na5 20.Rad1 Nc4 ' +
      '21.Bc1 Rbc8 22.Bg2 Nc5 23.Nd4 d5 24.e5 Ne4 25.Nxe4 dxe4 26.b3 Na5 27.Be3 g6 28.Rd2 Red8 29.hxg6 hxg6 ' +
      '30.Qh4 Nc6 31.c3 Ne7 32.c4 Rxd4 33.Bxd4 Nf5 34.Qh3 Kg7 35.Qc3 a5 36.c5 Nxd4 37.Rxd4 Bxc5 38.Rc4 Rh8+ ' +
      '39.Bh3 e3+ 40.Kh2 Qc6 41.Qc2 Ba6 42.Kg3 Bxc4 43.Qxc4 Qd7 44.Bg4 Qd2 45.Be2 Rd8 46.Rc1 Rd4 47.Qc2 Qb4 ' +
      '48.Qc3 Rxf4 49.Qxb4 Rxb4 50.Bc4 Be7 51.Kf3 Bxg5 52.Ra1 Kf8 53.Ra2 Ke7 54.Rg2 e2 55.Rxe2 b5 56.Bxb5 Rxb3+ ' +
      '57.Kg4 Be3 58.Rc2 Bd4 59.Kf4 Rh3 60.Rc8 Rh4+ 61.Kg3 Rh8',
    ),
  },
  {
    id: 'hubner-anand',
    white: 'Robert Hübner',
    black: 'Viswanathan Anand',
    year: 1996,
    event: 'Dortmund',
    result: '0-1',
    lichessId: '1OcVMVPI',
    moves: m(
      '1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be2 e6 7.O-O Be7 8.f4 O-O 9.Be3 Nc6 10.Qe1 Nxd4 11.Bxd4 ' +
      'b5 12.a3 Bb7 13.Bd3 Nd7 14.Rd1 Qc7 15.Kh1 e5 16.Be3 Rac8 17.Qg3 Bf6 18.f5 Kh8 19.Rf2 Be7 20.Rfd2 Qa5 ' +
      '21.Qe1 h6 22.h3 Nf6 23.Bf2 Rxc3 24.bxc3 Qxa3 25.c4 bxc4 26.Bxc4 Nxe4 27.Rd3 Qa4 28.Rb3 Qxc4 29.Rxb7 Qxc2 ' +
      '30.Bg1 Bg5 31.Rdb1 Bf4 32.R1b3 d5 33.Rf3 Rc8 34.Rxf7 Ng5 35.Rxf4 exf4 36.Re7 f3',
    ),
  },
  {
    id: 'carlsen-nakamura',
    white: 'Magnus Carlsen',
    black: 'Hikaru Nakamura',
    year: 2011,
    event: 'Londýn (London Chess Classic)',
    result: '1-0',
    lichessId: 'gNvEgzI7',
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Bc5 5.c3 d6 6.Bb3 a6 7.Nbd2 Ba7 8.Nf1 h6 9.Ng3 O-O 10.O-O Be6 11.h3 Qd7 ' +
      '12.Be3 Ne7 13.Nh4 Ng6 14.Nhf5 Ne7 15.Nxe7+ Qxe7 16.Bxa7 Rxa7 17.f4 c5 18.Bc2 b5 19.Qd2 Rb7 20.a3 a5 ' +
      '21.Rf2 b4 22.axb4 axb4 23.Raf1 bxc3 24.bxc3 exf4 25.Rxf4 Nh7 26.d4 cxd4 27.cxd4 Qg5 28.Kh2 Nf6 29.Bd1 ' +
      'Rfb8 30.h4 Qg6 31.Rxf6 gxf6 32.Qf4 Rb2 33.Bh5 Qg7 34.Bf3 Ra8 35.d5 Bc8 36.Nh5 Qf8 37.Nxf6+ Kh8 38.Rc1 ' +
      'Kg7 39.e5 dxe5 40.Nh5+ Kh7 41.Be4+',
    ),
  },
  {
    id: 'kamskij-jakovenko',
    white: 'Gata Kamskij',
    black: 'Dmitrij Jakovenko',
    year: 2014,
    event: 'Loo (mistrovství Ruska družstev)',
    result: '0-1',
    lichessId: '21WGNe89',
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3 d6 6.O-O a6 7.Bb3 Ba7 8.Re1 O-O 9.h3 h6 10.Nbd2 Re8 11.Nf1 Be6 ' +
      '12.Ng3 Bxb3 13.Qxb3 Rb8 14.a4 d5 15.Qc2 a5 16.Bd2 Qd7 17.b4 axb4 18.cxb4 Nd4 19.Nxd4 Bxd4 20.Rab1 Rbd8 ' +
      '21.Re2 c6 22.Kh2 Rc8 23.Nf5 Ba7 24.Rb3 d4 25.a5 b5 26.Re1 Qe6 27.Qd1 Kh7 28.Rb2 Ng8 29.f4 Bb8 30.Qf3 Qf6 ' +
      '31.Rf1 c5 32.bxc5 Rxc5 33.fxe5 Bxe5+ 34.Kg1 Rec8 35.Qg4 Rc2 36.Rfb1 g6 37.Ng3 h5 38.Nxh5 gxh5 39.Qxh5+ ' +
      'Nh6 40.Rf1 Qg6 41.Qxg6+ Kxg6 42.Rfb1 f6 43.Kf1 Nf7 44.Ke1 Rxb2 45.Rxb2 Nd6 46.Kd1 Kf7 47.Rc2 Rg8 48.g4 ' +
      'Ke6 49.Bb4 Kd7 50.Rc5 Rh8 51.g5 Rxh3 52.gxf6 Ke6 53.Kc2 Bxf6 54.a6 Rh8 55.Rd5 Be5 56.Bxd6 Bxd6 57.Rxb5 ' +
      'Rc8+ 58.Kb2 Bc5 59.Kb3 Kd6 60.Rb7 Rc6 61.Rh7 Rb6+ 62.Kc2 Rb8 63.Rh6+ Kc7 64.Rg6 Ba7 65.Rh6 Rb5 66.Rg6 ' +
      'Rb4 67.e5 Rb8 68.e6 Bc5 69.Rh6 Kd6 70.Rg6 Re8 71.e7+ Kc7 72.Kb3 Rxe7 73.Kc4 Ba7 74.Rh6 Rd7 75.Rh1 Rd6 ' +
      '76.Ra1 Rc6+ 77.Kd5 Rc5+ 78.Ke4 Kd6 79.Rh1 Re5+ 80.Kf4 Re7 81.Rb1 Kc6 82.Kf5 Bb6 83.Ra1 Kb5 84.Ra2 Ra7 ' +
      '85.Ke5 Rxa6 86.Rb2+ Kc6',
    ),
  },
  {
    id: 'anand-kramnik',
    white: 'Viswanathan Anand',
    black: 'Vladimir Kramnik',
    year: 2010,
    event: 'Wijk aan Zee',
    result: '1-0',
    lichessId: 'vFTXUJm4',
    moves: m(
      '1.e4 e5 2.Nf3 Nf6 3.Nxe5 d6 4.Nf3 Nxe4 5.d4 d5 6.Bd3 Nc6 7.O-O Be7 8.c4 Nb4 9.Be2 O-O 10.Nc3 Bf5 11.a3 ' +
      'Nxc3 12.bxc3 Nc6 13.Re1 Re8 14.cxd5 Qxd5 15.Bf4 Rac8 16.h3 Be4 17.Qc1 Na5 18.Qe3 Bf8 19.c4 Qd8 20.Ne5 ' +
      'Bf5 21.Qc3 b6 22.Rad1 Qf6 23.Qg3 Nc6 24.Ng4 Qg6 25.d5 Na5 26.Bxc7 Bc2 27.Rc1 Nb3 28.Rxc2 Qxc2 29.Nh6+ ' +
      'Kh8 30.Nxf7+ Kg8 31.Nh6+ Kh8 32.Nf7+ Kg8 33.Nh6+ Kh8 34.Be5 Qg6 35.Bg4 Rxc4 36.Qxb3 Rxe5 37.Rxe5 Rc1+ ' +
      '38.Kh2 Bd6 39.f4 Bxe5 40.fxe5 gxh6 41.Qe3 Qb1 42.d6 Rh1+ 43.Kg3 Re1 44.Qf4 Rf1 45.Bf3',
    ),
  },
  {
    id: 'karpov-nunn',
    white: 'Anatolij Karpov',
    black: 'John Nunn',
    year: 1985,
    event: 'Amsterdam (turnaj OHRA)',
    result: '1-0',
    lichessId: 'BMbiok1U',
    moves: m(
      '1.e4 c5 2.Nf3 d6 3.d4 Nf6 4.Nc3 cxd4 5.Nxd4 a6 6.Be2 e5 7.Nb3 Be7 8.O-O O-O 9.Be3 Be6 10.Qd2 Nbd7 11.a4 ' +
      'Rc8 12.a5 Qc7 13.Rfd1 Rfd8 14.Qe1 Qc6 15.Bf3 Bc4 16.Nc1 h6 17.N1a2 Nc5 18.Nb4 Qe8 19.g3 Rc7 20.Bg2 Rdc8 ' +
      '21.b3 Be6 22.Ncd5 Nxd5 23.Nxd5 Bxd5 24.Rxd5 Rc6 25.Rad1 Ne6 26.c4 Bg5 27.Ba7 Ra8 28.Bb6 Bd8 29.Be3 Bc7 ' +
      '30.Qe2 b6 31.b4 bxa5 32.b5 axb5 33.cxb5 Rc5 34.Bxc5 Nxc5 35.Bf1 a4 36.Qc2 a3 37.Bc4 Ne6 38.R5d3 Nd4 ' +
      '39.Qa2 Bb6 40.Rxa3',
    ),
  },
  {
    id: 'winants-kasparov',
    white: 'Luc Winants',
    black: 'Garri Kasparov',
    year: 1987,
    event: 'Brusel',
    result: '0-1',
    lichessId: 'A0LGXTF7',
    moves: m(
      '1.d4 Nf6 2.c4 e6 3.Nf3 d5 4.Nc3 Be7 5.Bg5 h6 6.Bh4 O-O 7.e3 b6 8.cxd5 Nxd5 9.Bxe7 Qxe7 10.Nxd5 exd5 ' +
      '11.Rc1 Be6 12.Qa4 c5 13.Qa3 Rc8 14.Be2 Kf8 15.dxc5 bxc5 16.O-O a5 17.Rc3 Nd7 18.Rfc1 Rcb8 19.Rb3 c4 ' +
      '20.Rxb8+ Rxb8 21.Qxa5 Rxb2 22.Nd4 Kg8 23.Ra1 Nc5 24.Qa8+ Kh7 25.Qa3 Rb6 26.Bd1 g6 27.Bc2 Bd7 28.h3 Qd6 ' +
      '29.Qa5 Ba4 30.Bxa4 Ra6 31.Qb5 Rxa4 32.a3 c3 33.Nc2 Qc7 34.Rb1 Ra7 35.Qe8 Rb7 36.Rb4 Kg7 37.g3 Ne6 38.Qa4 ' +
      'Ng5 39.h4 Ne4 40.Kg2 Ra7 41.Qb5 Qe5 42.Qb6 Qf5 43.f3 Ng5 44.hxg5 Qxc2+ 45.Kg1 Qd1+ 46.Kg2 Qe2+ 47.Kh3 ' +
      'Qxf3 48.Qxa7 Qh1+ 49.Kg4 h5+ 50.Kf4 Qf1+ 51.Ke5 Qf5+ 52.Kd6 Qe6+ 53.Kc7 Qe7+ 54.Kb6 Qxa7+ 55.Kxa7 c2',
    ),
  },
];
