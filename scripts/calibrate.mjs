// Kalibrace soupeřů napříč styly: „hráč“ = (styl, úroveň), hráči hrají zápasy mezi sebou (Node.js ≥ 22.18).
// Hráči: e1–e8 = styl „Počítač“, h1–h8 = „Jako člověk“, m1–m8 = Maia.
// Tahy vznikají stejně jako v aplikaci (src/lib/opponent.ts):
//  - e: Stockfish podle LEVELS[úroveň].strength přes playCommands (hash se před každým tahem maže),
//  - h: kniha zahájení podle pásma (bookBand, bookMove; soubory public/data/book/<pásmo>.json), pak rozbor
//       plnou silou s MultiPV 6 (stejné příkazy jako engine.analyse) a chooseHumanMove,
//  - m: síť Maia (stejný model, stejné kódování a losování jako src/lib/maia.ts), v Node přes onnxruntime-web.
// Každý hráč má v partii vlastní proces Stockfishe (lite WASM, jedno vlákno, hash 16 MB), takže si hráči
// navzájem nečtou z paměti motoru.
//
//   node scripts/calibrate.mjs                         – samo vybírá dvojice, dokud nevyprší BUDGET_MIN
//   BUDGET_MIN=75 node scripts/calibrate.mjs           – nejdéle tolik minut (výchozí 60); rozehrané partie se dohrají
//   GAMES=24 node scripts/calibrate.mjs                – nejvíc partií na dvojici (sudé číslo, výchozí 16)
//   TARGET=100 node scripts/calibrate.mjs              – kolik partií na hráče stačí
//   HIGH_SHARE=0.3 node scripts/calibrate.mjs          – úrovně 7–8 si samy vybírají soupeře jen do tohoto dílu TARGET
//                                                        (výchozí 0.5)
//   SLOW_SHARE=0.16 node scripts/calibrate.mjs         – totéž pro „Jako člověk“ 7–8 (výchozí 0.25): rozbor do hloubky 14
//                                                        s MultiPV 6 trvá přes sekundu na tah, partie je asi 15× delší;
//                                                        po dosažení tohoto počtu už je nedostanou za soupeře ani ostatní
//   PAIRS=e5-h1,h2-m6 node scripts/calibrate.mjs       – jen tyto dvojice, každá GAMES partií (bez vybírání)
//   PLAYERS=e,h node scripts/calibrate.mjs             – jen některé styly nebo hráči (např. e,h nebo e1,e2,h1)
//   ENGINES=2 node scripts/calibrate.mjs               – kolik partií běží najednou (výchozí 2)
//   TIME_X=3 node scripts/calibrate.mjs                – časové pojistky (movetime) krát 3, viz level-ladder.mjs
//   OUT=jine.jsonl node scripts/calibrate.mjs          – kam se partie zapisují (výchozí docs/kalibrace/games.jsonl)
//
// Skript navazuje: partie, které už v souboru jsou, se počítají a nehrají znovu.
// Výběr dvojic: po každém kole se z dosavadních partií odhadne síla a každý hráč dostane soupeře, proti kterému
// je očekávané skóre mezi 10 % a 90 % – beznadějné dvojice se nehrají. Každé zahájení se hraje za obě barvy.
// Vyhodnocení: node scripts/calibrate-fit.mjs
import './ts-resolve.mjs';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { Engine } from './engine-node.mjs';
import { expected, fitRatings, readGames } from './calibrate-fit.mjs';

const { LEVELS, playCommands } = await import('../src/lib/engine.ts');
const { bookBand, bookMove, chooseHumanMove, humanDepth } = await import('../src/lib/human.ts');
const codec = await import('../src/lib/maiaCodec.ts');

const root = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const GAMES = Math.max(2, Number(process.env.GAMES ?? 16));
const ENGINES = Math.max(1, Number(process.env.ENGINES ?? 2));
const TIME_X = Number(process.env.TIME_X ?? 1);
const BUDGET_MS = Number(process.env.BUDGET_MIN ?? 60) * 60_000;
const TARGET = Number(process.env.TARGET ?? 100);
const HIGH_SHARE = Number(process.env.HIGH_SHARE ?? 0.5);
const SLOW_SHARE = Number(process.env.SLOW_SHARE ?? 0.25);
const OUT = process.env.OUT ?? root('docs/kalibrace/games.jsonl');
/** partie delší než tolik půltahů se počítá jako remíza */
const MAX_PLIES = 600;

// stejná zahájení jako v level-ladder.mjs
const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6',
  'e2e4 c7c5 g1f3 d7d6',
  'e2e4 e7e6 d2d4 d7d5',
  'e2e4 c7c6 d2d4 d7d5',
  'd2d4 d7d5 c2c4 e7e6',
  'd2d4 g8f6 c2c4 g7g6',
  'd2d4 d7d5 g1f3 g8f6',
  'c2c4 e7e5 b1c3 g8f6',
  'e2e4 e7e5 f1c4 g8f6',
  'g1f3 d7d5 g2g3 g8f6',
  'e2e4 d7d5 e4d5 d8d5',
  'd2d4 g8f6 c2c4 e7e6',
].map((o) => o.split(' '));

// ---------- hráči ----------
const want = (process.env.PLAYERS ?? 'e,h,m').split(',').map((s) => s.trim()).filter(Boolean);
const ALL = ['e', 'h', 'm'].flatMap((st) => LEVELS.map((_, i) => st + (i + 1)));
const players = ALL.filter((id) => want.includes(id) || want.includes(id[0]));
const level = (id) => Number(id.slice(1)) - 1;
if (players.length < 2) {
  console.error('PLAYERS: čekám aspoň dva hráče, např. e,h nebo e1,e2,h1.');
  process.exit(1);
}

// ---------- Maia v Node ----------
// src/lib/maia.ts se v Node načíst nedá (Web Worker, import „?url“), proto se tu opakuje jeho jádro:
// gameFens → encodeHistory → síť (elo_self = elo_oppo = eloInput(rating)) → legalPolicy → sampleMove(MAIA_SAMPLING).
let maiaSession = null;
let ort = null;
let maiaChain = Promise.resolve();
const maiaSrc = readFileSync(root('src/lib/maia.ts'), 'utf8');
const sm = maiaSrc.match(/MAIA_SAMPLING: Sampling = \{ temperature: ([\d.]+), topP: ([\d.]+) \}/);
const mm = maiaSrc.match(/modelUrl: '([^']+)'/);
if (players.some((p) => p[0] === 'm')) {
  if (!sm || !mm) {
    console.error('V src/lib/maia.ts jsem nenašel MAIA_SAMPLING nebo modelUrl – skript je potřeba upravit.');
    process.exit(1);
  }
  ort = await import('onnxruntime-web/wasm');
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = 'error';
  maiaSession = await ort.InferenceSession.create(new Uint8Array(readFileSync(root('public' + mm[1]))), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'basic',
  });
}
const MAIA_SAMPLING = sm ? { temperature: Number(sm[1]), topP: Number(sm[2]) } : null;

/** rozdělení tahů podle Maii (jako maiaPolicy v aplikaci); výpočty jdou po jednom */
function maiaPolicy(startFen, moves, rating) {
  const run = async () => {
    const fens = codec.gameFens(startFen, moves);
    const elo = codec.eloInput(rating);
    const out = await maiaSession.run({
      history: new ort.Tensor('float32', codec.encodeHistory(fens), [1, 64, 96]),
      elo_self: new ort.Tensor('float32', Float32Array.of(elo), [1]),
      elo_oppo: new ort.Tensor('float32', Float32Array.of(elo), [1]),
    });
    return codec.legalPolicy(fens[fens.length - 1], out.logits_move.data);
  };
  const p = maiaChain.then(run);
  maiaChain = p.catch(() => {});
  return p;
}

// ---------- styl „Jako člověk“ ----------
const books = new Map();
function loadBook(band) {
  if (!books.has(band)) books.set(band, JSON.parse(readFileSync(root(`public/data/book/${band}.json`), 'utf8')));
  return books.get(band);
}

/** stejné čtení řádku „info“ jako parseInfo v src/lib/engine.ts (ta funkce se nevyváží) */
function parseInfo(line, whiteToMove) {
  const t = line.split(' ');
  let depth = 0;
  let idx = 0;
  let score = null;
  let pv = [];
  for (let i = 0; i < t.length; i++) {
    switch (t[i]) {
      case 'depth':
        depth = +t[++i];
        break;
      case 'multipv':
        idx = +t[++i] - 1;
        break;
      case 'score': {
        const kind = t[++i];
        const v = +t[++i];
        const sign = whiteToMove ? 1 : -1;
        score = kind === 'mate' ? { mate: v * sign } : { cp: v * sign };
        if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') return null;
        break;
      }
      case 'pv':
        pv = t.slice(i + 1);
        i = t.length;
        break;
    }
  }
  if (!score || !pv.length) return null;
  return { idx, line: { score, pv, depth } };
}

/** engine.analyse(fen, { depth, movetime, multipv }) z aplikace: plná síla, hash se nemaže */
async function analyse(e, fen, { depth, movetime, multipv }) {
  e.send('setoption name UCI_LimitStrength value false');
  e.send('setoption name Skill Level value 20');
  e.send(`setoption name MultiPV value ${multipv}`);
  e.send(`position fen ${fen}`);
  e.send(`go depth ${depth} movetime ${movetime}`);
  const out = await e.until((l) => l.startsWith('bestmove'));
  const whiteToMove = fen.split(' ')[1] !== 'b';
  const lines = [];
  for (const l of out) {
    if (!l.startsWith('info ') || !l.includes(' pv ')) continue;
    const p = parseInfo(l, whiteToMove);
    if (p) lines[p.idx] = p.line;
  }
  const bm = out.at(-1).split(' ')[1];
  return { bestmove: bm && bm !== '(none)' ? bm : null, lines: lines.filter(Boolean) };
}

// ---------- jeden tah ----------
/**
 * Tah hráče `id`. Vrací { uci, timed, book, depth }:
 * timed = výpočet zastavila časová pojistka dřív než strop hloubky, depth = hloubka rozboru (jen styl h).
 */
async function move(e, id, fen, moves) {
  const lv = LEVELS[level(id)];
  if (id[0] === 'm') {
    const pick = codec.sampleMove(await maiaPolicy(DEFAULT_POSITION, moves, lv.rating), MAIA_SAMPLING);
    return { uci: pick?.uci ?? null };
  }
  if (id[0] === 'e') {
    const s = lv.strength;
    const { setup, go } = playCommands({ ...s, movetime: Math.round(s.movetime * TIME_X) });
    for (const c of setup) e.send(c);
    e.send('setoption name MultiPV value 1');
    e.send(`position fen ${fen}`);
    e.send(go);
    const out = await e.until((l) => l.startsWith('bestmove'));
    const info = out.findLast((l) => l.startsWith('info depth'));
    const depth = Number(info?.match(/^info depth (\d+)/)?.[1] ?? 0);
    // mat nalezený dřív než na stropu hloubky není zásah pojistky
    const timed = depth < s.depth && !/ score mate /.test(info ?? '');
    const bm = out.at(-1).split(' ')[1];
    return { uci: bm && bm !== '(none)' ? bm : null, timed };
  }
  const rating = lv.rating;
  if (moves.length < 16) {
    const m = bookMove(loadBook(bookBand(rating)), DEFAULT_POSITION, moves);
    if (m) return { uci: m, book: true };
  }
  const depth = humanDepth(rating);
  const a = await analyse(e, fen, { depth, movetime: Math.round((depth >= 16 ? 4500 : 700) * TIME_X), multipv: 6 });
  const reached = a.lines[0]?.depth ?? 0;
  const timed = reached < depth && a.lines[0]?.score.mate === undefined;
  const uci = chooseHumanMove(fen, a.lines, fen.split(' ')[1], rating, moves.at(-1)?.slice(2, 4)) ?? a.bestmove;
  return { uci, timed, depth: reached };
}

/** Jedna partie; výsledek z pohledu bílého (1 / 0.5 / 0). */
async function game(engines, white, black, opening) {
  const c = new Chess();
  const moves = [];
  for (const u of opening) {
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    moves.push(u);
  }
  for (const e of engines) e.send('ucinewgame');
  const side = () => ({ moves: 0, timed: 0, book: 0, depths: {} });
  const st = { w: side(), b: side() };
  while (!c.isGameOver() && moves.length < MAX_PLIES) {
    const turn = c.turn();
    const m = await move(engines[turn === 'w' ? 0 : 1], turn === 'w' ? white : black, c.fen(), moves);
    if (!m.uci) break;
    c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
    moves.push(m.uci);
    const s = st[turn];
    s.moves++;
    if (m.timed) s.timed++;
    if (m.book) s.book++;
    if (m.depth !== undefined) s.depths[m.depth] = (s.depths[m.depth] ?? 0) + 1;
  }
  const result = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 1) : 0.5;
  const end = c.isCheckmate() ? 'mat' : c.isStalemate() ? 'pat' : c.isThreefoldRepetition() ? 'opakování' : c.isInsufficientMaterial() ? 'materiál' : c.isDraw() ? '50 tahů' : 'délka';
  return { result, plies: moves.length, end, w: st.w, b: st.b };
}

// ---------- co už je odehráno ----------
mkdirSync(dirname(OUT), { recursive: true });
const played = readGames(OUT);
const key = (a, b) => (ALL.indexOf(a) <= ALL.indexOf(b) ? `${a}-${b}` : `${b}-${a}`);
const pairCount = new Map();
for (const g of played) pairCount.set(key(g.white, g.black), (pairCount.get(key(g.white, g.black)) ?? 0) + 1);
const gamesOf = (id) => played.reduce((a, g) => a + (g.white === id || g.black === id ? 1 : 0), 0);

// ---------- výběr dvojic ----------
/** hrubý odhad síly, než jsou partie: e = číslo z LEVELS; h o dost výš (dřívější měření: h1 poráží e3 19–1); m jako e */
const guess = (id) => LEVELS[level(id)].rating + (id[0] === 'h' ? 700 : 0);

function estimate() {
  const ix = new Map(players.map((id, i) => [id, i]));
  const rows = played.filter((g) => ix.has(g.white) && ix.has(g.black)).map((g) => ({ a: ix.get(g.white), b: ix.get(g.black), s: g.result }));
  // dvě smyšlené remízy s hrubým odhadem: dokud je partií málo, drží hráče poblíž odhadu
  const r = fitRatings(players, rows, { prior: players.map(guess), priorGames: 2 });
  return new Map(players.map((id, i) => [id, r[i]]));
}

/** Další kolo: každý hráč, který ještě nemá dost partií, dostane dva nejužitečnější soupeře; dvojice hraje 2 partie. */
function nextRound() {
  const r = estimate();
  const chosen = new Map();
  const slow = (id) => id[0] === 'h' && level(id) >= 6;
  const need = (id) => gamesOf(id) < TARGET * (slow(id) ? SLOW_SHARE : level(id) >= 6 ? HIGH_SHARE : 1);
  const order = players.filter(need).sort((x, y) => gamesOf(x) - gamesOf(y));
  for (const p of order) {
    const cands = players
      .filter((q) => q !== p && (need(q) || !slow(q)))
      .map((q) => {
        const e = expected(r.get(p), r.get(q));
        const n = pairCount.get(key(p, q)) ?? 0;
        // užitečnost: vyrovnané dvojice řeknou nejvíc; dvojice napříč styly mají přednost (kvůli nim se měří);
        // čím víc partií dvojice má, tím míň se vyplatí další
        const score = (e * (1 - e) * (q[0] !== p[0] ? 1.3 : 1)) / (1 + n / 4);
        return { q, e, n, score };
      })
      .filter((c) => c.n + 2 <= GAMES);
    let ok = cands.filter((c) => c.e >= 0.1 && c.e <= 0.9).sort((x, y) => y.score - x.score).slice(0, 2);
    // nikdo vhodný (hráč je mimo ostatní): nejbližšího soupeře jen „oťukat“ čtyřmi partiemi
    if (!ok.length) ok = cands.filter((c) => c.n < 4).sort((x, y) => y.score - x.score).slice(0, 1);
    for (const c of ok) chosen.set(key(p, c.q), key(p, c.q).split('-'));
  }
  return [...chosen.values()];
}

function fixedPairs() {
  return process.env.PAIRS.split(',').map((p) => {
    const [a, b] = p.trim().split('-');
    if (!ALL.includes(a) || !ALL.includes(b) || a === b) {
      console.error(`Nerozumím dvojici „${p}“ – čekám např. e5-h1 (e = Počítač, h = Jako člověk, m = Maia, číslo = úroveň).`);
      process.exit(1);
    }
    return key(a, b).split('-');
  });
}

/** partie dvojice číslo i: zahájení ⌊i/2⌋, v sudých hraje bílými první z dvojice */
function tasksFor([a, b], count) {
  const n = pairCount.get(key(a, b)) ?? 0;
  return Array.from({ length: Math.max(0, Math.min(count, GAMES - n)) }, (_, k) => {
    const i = n + k;
    const oi = Math.floor(i / 2) % OPENINGS.length;
    return i % 2 === 0 ? { white: a, black: b, oi } : { white: b, black: a, oi };
  });
}

// ---------- hraní ----------
const t0 = Date.now();
let done = 0;
const overBudget = () => Date.now() - t0 > BUDGET_MS;

async function playAll(tasks, pool) {
  let next = 0;
  await Promise.all(
    pool.map(async (engines) => {
      while (next < tasks.length && !overBudget()) {
        const t = tasks[next++];
        const started = Date.now();
        const g = await game(engines, t.white, t.black, OPENINGS[t.oi]);
        const rec = { white: t.white, black: t.black, opening: OPENINGS[t.oi].join(' '), result: g.result, plies: g.plies, end: g.end, w: g.w, b: g.b, timeX: TIME_X, ms: Date.now() - started };
        appendFileSync(OUT, JSON.stringify(rec) + '\n');
        played.push(rec);
        pairCount.set(key(t.white, t.black), (pairCount.get(key(t.white, t.black)) ?? 0) + 1);
        done++;
        process.stderr.write(`${done} partií (${played.length} celkem), ${Math.round((Date.now() - t0) / 1000)} s: ${t.white}–${t.black} ${g.result} (${g.plies} půltahů)\n`);
      }
    }),
  );
}

// každá souběžná partie má dva motory: jeden pro bílého, jeden pro černého
const pool = [];
for (let i = 0; i < ENGINES; i++) {
  const pair = [new Engine('lite-single'), new Engine('lite-single')];
  await Promise.all(pair.map((e) => e.init({ hash: 16 })));
  pool.push(pair);
}

if (process.env.PAIRS) {
  await playAll(fixedPairs().flatMap((p) => tasksFor(p, GAMES)), pool);
} else {
  for (let round = 1; !overBudget(); round++) {
    const tasks = nextRound().flatMap((p) => tasksFor(p, 2));
    if (!tasks.length) break;
    process.stderr.write(`— kolo ${round}: ${tasks.length} partií —\n`);
    await playAll(tasks, pool);
  }
}
for (const e of pool.flat()) e.quit();
console.log(`Odehráno ${done} partií za ${Math.round((Date.now() - t0) / 60000)} min, v ${OUT} je jich ${played.length}. Vyhodnocení: node scripts/calibrate-fit.mjs`);
process.exit(0);
