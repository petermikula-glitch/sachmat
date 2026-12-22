// Měření žebříčku soupeřů „počítač“: úrovně z src/lib/engine.ts hrají zápasy mezi sebou (Node.js ≥ 22.18).
// Hraje se stejným Stockfishem jako v aplikaci (lite WASM, jedno vlákno, hash 16 MB) a stejnými příkazy
// (playCommands – před každým tahem se maže hash). Barvy se střídají, každé zahájení se hraje za obě strany.
//
//   node scripts/level-ladder.mjs                    – sousední úrovně a dvojice ob jednu, 24 partií na dvojici
//   GAMES=40 node scripts/level-ladder.mjs           – jiný počet partií na dvojici (sudé číslo)
//   PAIRS=5-6,6-8 node scripts/level-ladder.mjs      – jen vybrané dvojice (čísla úrovní 1–8)
//   ENGINES=3 node scripts/level-ladder.mjs          – kolik partií běží najednou (výchozí 2)
//   TIME_X=4 node scripts/level-ladder.mjs           – časová pojistka (movetime) krát 4: na vytíženém stroji,
//                                                      aby o síle rozhodoval strop hloubky jako na běžném zařízení
//   TRY='5=10/8/1000,6=13/10/1500' node …            – zkusit jiné nastavení úrovně (skill/hloubka/movetime) bez úpravy kódu
//   OUT=vysledky.jsonl node scripts/level-ladder.mjs – každou partii zapsat jako řádek JSON
//
// Výsledek říká jen to, jak si úrovně stojí proti sobě. Neříká, jaký lidský rating která úroveň má –
// rozdíly mezi enginy se na rozdíly mezi lidmi nepřepočítávají jedna k jedné.
import { appendFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { Engine } from './engine-node.mjs';
import { LEVELS, playCommands } from '../src/lib/engine.ts';

const GAMES = Math.max(2, Number(process.env.GAMES ?? 24));
const ENGINES = Math.max(1, Number(process.env.ENGINES ?? 2));
const TIME_X = Number(process.env.TIME_X ?? 1);
const OUT = process.env.OUT;
/** partie delší než tolik půltahů se počítá jako remíza */
const MAX_PLIES = 600;

// Krátká zahájení (4 půltahy), ať se partie neopakují – nejsilnější úroveň hraje bez náhody.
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

const strengths = LEVELS.map((l) => ({ ...l.strength }));
for (const item of (process.env.TRY ?? '').split(',').filter(Boolean)) {
  const m = item.trim().match(/^(\d+)=(\d+)\/(\d+)\/(\d+)$/);
  if (!m || !strengths[m[1] - 1]) {
    console.error(`Nerozumím TRY „${item}“ – čekám úroveň=skill/hloubka/movetime, např. 5=10/8/1000.`);
    process.exit(1);
  }
  strengths[m[1] - 1] = { skill: Number(m[2]), depth: Number(m[3]), movetime: Number(m[4]) };
}

/** dvojice [slabší, silnější] jako indexy do LEVELS */
const pairs = process.env.PAIRS
  ? process.env.PAIRS.split(',').map((p) => {
      const [a, b] = p.split('-').map((x) => Number(x) - 1);
      if (!strengths[a] || !strengths[b] || a === b) {
        console.error(`Nerozumím dvojici „${p}“ – čekám např. 5-6.`);
        process.exit(1);
      }
      return [Math.min(a, b), Math.max(a, b)];
    })
  : [...strengths.keys()].flatMap((i) => [[i, i + 1], [i, i + 2]]).filter(([, b]) => b < strengths.length).sort((x, y) => x[1] - x[0] - (y[1] - y[0]) || x[0] - y[0]);

const stats = new Map(pairs.map((p) => [p.join('-'), { win: 0, draw: 0, loss: 0, plies: 0, moves: 0, timed: 0 }]));

/** Tah úrovně `level` v pozici `fen`; `timed` = výpočet zastavila časová pojistka, ne strop hloubky. */
async function move(e, level, fen) {
  const s = strengths[level];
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

/** Jedna partie; vrací výsledek z pohledu bílého (1 / 0.5 / 0). */
async function game(e, white, black, opening) {
  const c = new Chess();
  for (const u of opening) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  e.send('ucinewgame');
  let plies = opening.length;
  let moves = 0;
  let timed = 0;
  while (!c.isGameOver() && plies < MAX_PLIES) {
    const m = await move(e, c.turn() === 'w' ? white : black, c.fen());
    if (!m.uci) break;
    c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
    plies++;
    moves++;
    if (m.timed) timed++;
  }
  const result = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 1) : 0.5;
  return { result, plies, moves, timed };
}

const tasks = pairs.flatMap(([lo, hi]) => Array.from({ length: GAMES }, (_, i) => ({ lo, hi, i })));
let next = 0;
let done = 0;
const t0 = Date.now();

async function worker() {
  const e = new Engine('lite-single');
  await e.init({ hash: 16 });
  while (next < tasks.length) {
    const { lo, hi, i } = tasks[next++];
    const hiWhite = i % 2 === 0;
    const opening = OPENINGS[Math.floor(i / 2) % OPENINGS.length];
    const g = await game(e, hiWhite ? hi : lo, hiWhite ? lo : hi, opening);
    const score = hiWhite ? g.result : 1 - g.result;
    const s = stats.get(`${lo}-${hi}`);
    if (score === 1) s.win++;
    else if (score === 0) s.loss++;
    else s.draw++;
    s.plies += g.plies;
    s.moves += g.moves;
    s.timed += g.timed;
    if (OUT) appendFileSync(OUT, JSON.stringify({ lo: lo + 1, hi: hi + 1, hiWhite, opening: opening.join(' '), score, plies: g.plies, timed: g.timed, lows: strengths[lo], his: strengths[hi] }) + '\n');
    done++;
    process.stderr.write(`\r${done}/${tasks.length} partií, ${Math.round((Date.now() - t0) / 1000)} s `);
  }
  e.quit();
}

await Promise.all(Array.from({ length: Math.min(ENGINES, tasks.length) }, worker));
process.stderr.write('\n');

/** Rozdíl v bodech Elo odpovídající skóre (jen mezi těmito enginy), s 95% intervalem. */
function eloDiff(s) {
  const n = s.win + s.draw + s.loss;
  const p = (s.win + s.draw / 2) / n;
  const elo = (x) => -400 * Math.log10(1 / x - 1);
  if (p >= 1) return `víc než +${Math.round(elo(1 - 0.5 / n) / 10) * 10}`;
  if (p <= 0) return `míň než −${Math.round(elo(1 - 0.5 / n) / 10) * 10}`;
  const sd = Math.sqrt((s.win * (1 - p) ** 2 + s.draw * (0.5 - p) ** 2 + s.loss * p ** 2) / n / n);
  const clamp = (x) => Math.max(0.5 / n, Math.min(1 - 0.5 / n, x));
  const r = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x / 10) * 10);
  return `${r(elo(p))} (${r(elo(clamp(p - 1.96 * sd)))} až ${r(elo(clamp(p + 1.96 * sd)))})`;
}

const fmt = (s) => `skill ${s.skill}, hloubka ${s.depth}, nejdéle ${s.movetime} ms`;
console.log(`Úrovně (Stockfish lite, jedno vlákno, hash 16 MB, mazaný před každým tahem${TIME_X !== 1 ? `; časová pojistka ×${TIME_X}` : ''}):`);
strengths.forEach((s, i) => console.log(`  ${i + 1}: ${fmt(s)}`));
console.log('');
console.log('| Dvojice | Partií | Výhry silnější | Remízy | Výhry slabší | Skóre silnější | Rozdíl mezi enginy (Elo, 95 %) | Půltahů na partii | Tahy useknuté časem |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [lo, hi] of pairs) {
  const s = stats.get(`${lo}-${hi}`);
  const n = s.win + s.draw + s.loss;
  const pct = Math.round(((s.win + s.draw / 2) / n) * 100);
  console.log(`| ${hi + 1} proti ${lo + 1} | ${n} | ${s.win} | ${s.draw} | ${s.loss} | ${pct} % | ${eloDiff(s)} | ${Math.round(s.plies / n)} | ${((s.timed / Math.max(1, s.moves)) * 100).toFixed(1)} % |`);
}
const bad = pairs.filter(([lo, hi]) => {
  const s = stats.get(`${lo}-${hi}`);
  return s.win + s.draw / 2 <= s.loss + s.draw / 2;
});
console.log('');
console.log(bad.length ? `POZOR: silnější úroveň nevyhrála zápas: ${bad.map(([lo, hi]) => `${hi + 1} proti ${lo + 1}`).join(', ')}.` : 'Každá silnější úroveň svůj zápas vyhrála.');
process.exit(bad.length ? 1 : 0);
