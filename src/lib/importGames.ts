// Načtení vlastních partií z Lichess a Chess.com (veřejná API, volá se přímo z prohlížeče) a jejich rozbor.
// Dřív to bylo uvnitř obrazovky Rozbor partií odjinud; od 0.65 to sdílí i automatický rozbor nových partií
// (lib/autoImport.svelte.ts).
import { Chess } from 'chess.js';
import { lichessTimes, chesscomTimes, lichessClockBefore, chesscomClockBefore } from './clocktimes';
import { localDay } from './played';
import { openingOf } from './openings';
import { replay, START_FEN } from './owngame';
import { reviewOutsideGame, type OutsideReview } from './importReview';

export type Platform = 'lichess' | 'chesscom';

export interface Imported {
  key: string;
  platform: Platform;
  url: string;
  date: string;
  white: string;
  black: string;
  myColor: 'w' | 'b';
  result: string;
  speed: string;
  startFen: string;
  moves: string[];
  /** čas partie (ms) */
  ts: number;
  /** čas dohrání (ms), když ho server uvádí */
  end?: number;
  /** čas nad vlastními tahy (ms podle půltahu) z hodin partie; korespondenční partie a partie bez hodin ho nemají */
  times?: (number | null)[];
  oppRating?: number;
  /** stav hodin před vlastními tahy a základní čas – pro rozpoznání časové tísně */
  clock?: { before: (number | null)[]; initialMs: number };
}

function toMoves(c: Chess): string[] {
  return c.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

const turnOf = (fen: string) => (fen.split(' ')[1] === 'b' ? 'b' : 'w');
/** id v archivu Moje partie: stálé pro tutéž partii (opakovaný import ji jen aktualizuje), bezpečné v adrese */
export const archiveId = (g: Imported) => g.key.replace(/[^A-Za-z0-9_-]+/g, '-');

function parse(pgn: string): { startFen: string; moves: string[] } | null {
  try {
    const c = new Chess();
    c.loadPgn(pgn);
    const hist = c.history({ verbose: true });
    if (!hist.length) return null;
    return { startFen: hist[0].before, moves: toMoves(c) };
  } catch {
    return null;
  }
}

export async function loadLichess(name: string): Promise<Imported[]> {
  const res = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=20&pgnInJson=true&clocks=true&perfType=bullet,blitz,rapid,classical,correspondence`,
    { headers: { Accept: 'application/x-ndjson' } },
  );
  if (res.status === 404) throw new Error('Hráč na Lichess nenalezen.');
  if (res.status === 429) throw new Error('Lichess teď odmítá další požadavky – zkus to za minutu.');
  if (!res.ok) throw new Error(`Lichess odpověděl chybou ${res.status}.`);
  const text = await res.text();
  const out: Imported[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const g = JSON.parse(line);
    if (g.variant !== 'standard' || !g.pgn) continue;
    // rozehraná partie nemá výsledek – uložila by se jako remíza a už by se neopravila
    if (g.status === 'started' || g.status === 'created') continue;
    const p = parse(g.pgn);
    if (!p) continue;
    const w = g.players?.white?.user?.name ?? 'Anonym';
    const b = g.players?.black?.user?.name ?? 'Anonym';
    const myColor = w.toLowerCase() === name.toLowerCase() ? 'w' : 'b';
    const oppRating = g.players?.[myColor === 'w' ? 'black' : 'white']?.rating;
    out.push({
      key: `import-lichess-${g.id}`,
      platform: 'lichess',
      url: `https://lichess.org/${g.id}`,
      date: new Date(g.createdAt).toLocaleDateString('cs-CZ'),
      ts: g.createdAt ?? 0,
      white: w,
      black: b,
      myColor,
      result: g.winner ? (g.winner === (myColor === 'w' ? 'white' : 'black') ? 'výhra' : 'prohra') : 'remíza',
      speed: g.speed ?? '',
      end: g.lastMoveAt ?? g.createdAt ?? undefined,
      times: lichessTimes(g, p.moves.length, myColor, turnOf(p.startFen)),
      clock: lichessClockBefore(g, p.moves.length, myColor, turnOf(p.startFen)),
      oppRating: typeof oppRating === 'number' ? oppRating : undefined,
      ...p,
    });
  }
  return out;
}

export async function loadChessCom(name: string): Promise<Imported[]> {
  const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`);
  if (res.status === 404) throw new Error('Hráč na Chess.com nenalezen.');
  if (!res.ok) throw new Error(`Chess.com odpověděl chybou ${res.status}.`);
  const archives: string[] = (await res.json()).archives ?? [];
  const out: Imported[] = [];
  // poslední měsíc, případně i předchozí, když je v něm málo partií
  for (const url of archives.slice(-2).reverse()) {
    const r = await fetch(url);
    if (!r.ok) continue;
    const list = ((await r.json()).games ?? []).reverse();
    for (const g of list) {
      if (g.rules !== 'chess' || !g.pgn) continue;
      const p = parse(g.pgn);
      if (!p) continue;
      const me = g.white?.username?.toLowerCase() === name.toLowerCase() ? 'w' : 'b';
      const myRes = (me === 'w' ? g.white : g.black)?.result;
      const oppRating = (me === 'w' ? g.black : g.white)?.rating;
      const drawn = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(myRes);
      out.push({
        key: `import-chesscom-${g.uuid ?? g.url}`,
        platform: 'chesscom',
        url: g.url,
        date: new Date(g.end_time * 1000).toLocaleDateString('cs-CZ'),
        ts: g.end_time * 1000,
        white: g.white?.username ?? '?',
        black: g.black?.username ?? '?',
        myColor: me,
        result: myRes === 'win' ? 'výhra' : drawn ? 'remíza' : 'prohra',
        speed: g.time_class ?? '',
        end: g.end_time ? g.end_time * 1000 : undefined,
        times: chesscomTimes(g, p.moves.length, me, turnOf(p.startFen)),
        clock: chesscomClockBefore(g, p.moves.length, me, turnOf(p.startFen)),
        oppRating: typeof oppRating === 'number' ? oppRating : undefined,
        ...p,
      });
      if (out.length >= 20) break;
    }
    if (out.length >= 20) break;
  }
  return out;
}

/** Rozebere jednu načtenou partii a uloží chyby, záznam do historie i partii do archivu (jako ruční rozbor). */
export async function reviewImported(g: Imported, onProgress: (done: number, total: number) => void = () => {}, signal?: { cancelled: boolean }): Promise<OutsideReview> {
  const opp = g.myColor === 'w' ? g.black : g.white;
  const site = g.platform === 'lichess' ? 'Lichess' : 'Chess.com';
  const op = g.startFen === START_FEN ? await openingOf(replay(g.startFen, g.moves).fens).catch(() => null) : null;
  return reviewOutsideGame(
    {
      key: g.key,
      startFen: g.startFen,
      moves: g.moves,
      myColor: g.myColor,
      outcome: g.result === 'výhra' ? 'win' : g.result === 'prohra' ? 'loss' : 'draw',
      label: `proti ${opp}`,
      from: `${site} proti ${opp}`,
      // den, kdy se partie hrála (místní čas) – podle něj se počítá do týdenních čísel
      date: localDay(g.ts || Date.now()),
      playedAt: g.end ?? (g.ts || undefined),
      times: g.times,
      clock: g.clock,
      archive: { id: archiveId(g), source: 'import', site, url: g.url, opponent: opp, oppRating: g.oppRating, opening: op?.name },
    },
    onProgress,
    signal,
  );
}
