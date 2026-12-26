// Společná stupnice síly soupeřů ze zápasů z scripts/calibrate.mjs (Node.js ≥ 22.18).
//
//   node scripts/calibrate-fit.mjs                 – čte docs/kalibrace/games.jsonl, píše docs/kalibrace/ratings.json
//   IN=jine.jsonl OUT=jine.json node scripts/calibrate-fit.mjs
//   BOOT=2000 node scripts/calibrate-fit.mjs       – počet opakování bootstrapu pro intervaly (výchozí 1000)
//
// Model: Bradley–Terry v podobě Elo – očekávané skóre 1 / (1 + 10^((Rb − Ra) / 400)), maximální věrohodnost,
// remíza se počítá jako půl výhry a půl prohry. Aby 100% skóre nevedlo k nekonečnu, má každý hráč navíc jednu
// smyšlenou remízu s „průměrným“ hráčem. Stupnice se nakonec posune tak, aby průměr soupeřů stylu „Počítač“
// byl stejný jako průměr jejich vnitřních čísel v LEVELS (1475). Intervaly: bootstrap přes partie (2,5.–97,5. percentil).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEVELS, BASE_LEVELS } from '../src/lib/engine.ts';

const K = Math.LN10 / 400;
export const STYLES = { e: 'engine', h: 'human', m: 'maia' };
export const STYLE_CS = { e: 'Počítač', h: 'Jako člověk', m: 'Maia' };
// kotva: průměr prvních osmi soupeřů „Počítač“ (úrovně 9–10 přibyly v 0.98 a stupnici neposouvají)
export const ENGINE_MEAN = LEVELS.slice(0, BASE_LEVELS).reduce((a, l) => a + l.rating, 0) / BASE_LEVELS;

export const expected = (ra, rb) => 1 / (1 + Math.exp(-K * (ra - rb)));

/** Řešení soustavy A x = b (Gaussova eliminace s výběrem pivota). */
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/**
 * Odhad ratingů.
 * @param {string[]} ids hráči
 * @param {{a: number, b: number, s: number, w?: number}[]} rows partie: indexy hráčů a skóre hráče `a` (1 / 0.5 / 0)
 * @param {{prior?: number[], priorGames?: number, start?: number[]}} [opt] prior = kde stojí smyšlený soupeř každého
 *   hráče (výchozí 0 pro všechny), priorGames = kolik smyšlených remíz s ním hráč má (výchozí 1)
 * @returns {number[]} ratingy (neukotvené)
 */
export function fitRatings(ids, rows, opt = {}) {
  const n = ids.length;
  const prior = opt.prior ?? new Array(n).fill(0);
  const pg = opt.priorGames ?? 1;
  let r = opt.start ? [...opt.start] : [...prior];
  for (let it = 0; it < 60; it++) {
    const g = new Array(n).fill(0);
    const H = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const { a, b, s, w = 1 } of rows) {
      const e = expected(r[a], r[b]);
      const d = w * (s - e);
      const v = w * e * (1 - e);
      g[a] += d;
      g[b] -= d;
      H[a][a] += v;
      H[b][b] += v;
      H[a][b] -= v;
      H[b][a] -= v;
    }
    for (let i = 0; i < n; i++) {
      const e = expected(r[i], prior[i]);
      g[i] += pg * (0.5 - e);
      H[i][i] += pg * e * (1 - e);
    }
    // Newtonův krok (v jednotkách Elo), omezený kvůli stabilitě
    const step = solve(H, g).map((x) => Math.max(-300, Math.min(300, x / K)));
    for (let i = 0; i < n; i++) r[i] += step[i];
    if (Math.max(...step.map(Math.abs)) < 0.01) break;
  }
  return r;
}

/** Posun stupnice: průměr soupeřů „Počítač“ = průměr jejich čísel v LEVELS. */
export function anchor(ids, r) {
  const eng = ids.map((id, i) => (id[0] === 'e' && Number(id.slice(1)) <= BASE_LEVELS ? r[i] : null)).filter((x) => x !== null);
  if (!eng.length) return r;
  const shift = ENGINE_MEAN - eng.reduce((a, b) => a + b, 0) / eng.length;
  return r.map((x) => x + shift);
}

export function readGames(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

/** generátor náhodných čísel se semínkem (mulberry32) – ať jsou intervaly při každém spuštění stejné */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const order = (id) => 'ehm'.indexOf(id[0]) * 100 + Number(id.slice(1));
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

/** Celý výpočet: ratingy, intervaly, rozdíly stylů na stejné úrovni, tabulka dvojic. */
export function analyse(games, boot = 1000) {
  const ids = [...new Set(games.flatMap((g) => [g.white, g.black]))].sort((x, y) => order(x) - order(y));
  const ix = new Map(ids.map((id, i) => [id, i]));
  const rows = games.map((g) => ({ a: ix.get(g.white), b: ix.get(g.black), s: g.result }));
  const raw = fitRatings(ids, rows);
  const r = anchor(ids, raw);

  const rnd = rng(20261222);
  const samples = [];
  for (let k = 0; k < boot; k++) {
    const pick = Array.from({ length: rows.length }, () => rows[Math.floor(rnd() * rows.length)]);
    samples.push(anchor(ids, fitRatings(ids, pick, { start: raw })));
  }
  const interval = (f) => {
    if (!samples.length) return [NaN, NaN];
    const v = samples.map(f).sort((x, y) => x - y);
    return [pct(v, 0.025), pct(v, 0.975)];
  };

  const players = ids.map((id, i) => {
    const mine = games.filter((g) => g.white === id || g.black === id);
    const pts = mine.reduce((a, g) => a + (g.white === id ? g.result : 1 - g.result), 0);
    const [lo, hi] = interval((s) => s[i]);
    const side = mine.map((g) => (g.white === id ? g.w : g.b)).filter(Boolean);
    const moves = side.reduce((a, s) => a + s.moves, 0);
    const timed = side.reduce((a, s) => a + s.timed, 0);
    const book = side.reduce((a, s) => a + (s.book ?? 0), 0);
    const depths = {};
    for (const s of side) for (const [d, c] of Object.entries(s.depths ?? {})) depths[d] = (depths[d] ?? 0) + c;
    return { id, style: STYLES[id[0]], level: Number(id.slice(1)), rating: r[i], lo, hi, games: mine.length, score: mine.length ? pts / mine.length : null, moves, timed, book, depths };
  });

  const gaps = [];
  for (const st of ['h', 'm'])
    for (let lv = 1; lv <= LEVELS.length; lv++) {
      const a = ix.get(st + lv);
      const b = ix.get('e' + lv);
      if (a === undefined || b === undefined) continue;
      const [lo, hi] = interval((s) => s[a] - s[b]);
      gaps.push({ style: STYLES[st], level: lv, gap: r[a] - r[b], lo, hi });
    }

  const pairMap = new Map();
  for (const g of games) {
    const [x, y] = order(g.white) <= order(g.black) ? [g.white, g.black] : [g.black, g.white];
    const p = pairMap.get(x + '-' + y) ?? { a: x, b: y, n: 0, win: 0, draw: 0, loss: 0 };
    const s = g.white === x ? g.result : 1 - g.result;
    p.n++;
    if (s === 1) p.win++;
    else if (s === 0) p.loss++;
    else p.draw++;
    pairMap.set(x + '-' + y, p);
  }
  const pairs = [...pairMap.values()].map((p) => ({ ...p, score: (p.win + p.draw / 2) / p.n, expected: expected(r[ix.get(p.a)], r[ix.get(p.b)]) }));
  return { ids, players, gaps, pairs };
}

export const name = (id) => `${STYLE_CS[id[0]]} ${id.slice(1)}`;
const rd = (x) => (Number.isFinite(x) ? String(Math.round(x)) : '–');
const sg = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x));

/** nejčastější a průměrná hloubka, na které skončil rozbor (styl „Jako člověk“) */
function depthNote(depths) {
  const e = Object.entries(depths).map(([d, c]) => [Number(d), c]);
  const n = e.reduce((a, [, c]) => a + c, 0);
  if (!n) return '–';
  const mean = e.reduce((a, [d, c]) => a + d * c, 0) / n;
  const top = e.sort((x, y) => y[1] - x[1])[0];
  return `nejčastěji ${top[0]} (${Math.round((top[1] / n) * 100)} %), průměr ${mean.toFixed(1)}`;
}

export function markdown(res, total) {
  const out = [];
  out.push(`Partií celkem: ${total}. Stupnice: průměr soupeřů „Počítač“ = ${ENGINE_MEAN}.`, '');
  out.push('| Soupeř | Číslo v aplikaci | Naměřeno | 95% interval | ± | Partií | Skóre | Tahy useknuté časem | Hloubka rozboru |');
  out.push('|---|---|---|---|---|---|---|---|---|');
  for (const p of res.players) {
    const computed = p.moves - p.book;
    const cut = p.style === 'maia' ? '–' : computed ? `${((p.timed / computed) * 100).toFixed(1)} %` : '–';
    out.push(
      `| ${name(p.id)} | ${LEVELS[p.level - 1].rating} | ${rd(p.rating)} | ${rd(p.lo)} až ${rd(p.hi)} | ${rd((p.hi - p.lo) / 2)} | ${p.games} | ${p.score === null ? '–' : Math.round(p.score * 100) + ' %'} | ${cut} | ${p.style === 'human' ? depthNote(p.depths) : '–'} |`,
    );
  }
  out.push('', '| Úroveň | Jako člověk − Počítač (95 %) | Maia − Počítač (95 %) |', '|---|---|---|');
  for (let lv = 1; lv <= LEVELS.length; lv++) {
    const cell = (st) => {
      const g = res.gaps.find((x) => x.style === st && x.level === lv);
      return g ? `${sg(g.gap)} (${sg(g.lo)} až ${sg(g.hi)})` : '–';
    };
    out.push(`| ${lv} | ${cell('human')} | ${cell('maia')} |`);
  }
  out.push('', '| Dvojice | Partií | Výhry první | Remízy | Výhry druhé | Skóre první | Podle stupnice |', '|---|---|---|---|---|---|---|');
  for (const p of res.pairs.sort((x, y) => order(x.a) - order(y.a) || order(x.b) - order(y.b)))
    out.push(`| ${name(p.a)} – ${name(p.b)} | ${p.n} | ${p.win} | ${p.draw} | ${p.loss} | ${Math.round(p.score * 100)} % | ${Math.round(p.expected * 100)} % |`);
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const IN = process.env.IN ?? fileURLToPath(new URL('../docs/kalibrace/games.jsonl', import.meta.url));
  const OUT = process.env.OUT ?? fileURLToPath(new URL('../docs/kalibrace/ratings.json', import.meta.url));
  const games = readGames(IN);
  if (!games.length) {
    console.error(`V ${IN} nejsou žádné partie.`);
    process.exit(1);
  }
  const res = analyse(games, Math.max(0, Number(process.env.BOOT ?? 1000)));
  const json = {};
  for (const st of Object.values(STYLES)) {
    const list = res.players.filter((p) => p.style === st);
    if (!list.length) continue;
    json[st] = LEVELS.map((_, i) => {
      const p = list.find((x) => x.level === i + 1);
      return p ? { rating: Math.round(p.rating), lo: Math.round(p.lo), hi: Math.round(p.hi), games: p.games, score: Math.round(p.score * 1000) / 1000 } : null;
    });
  }
  writeFileSync(OUT, JSON.stringify(json, null, 2) + '\n');
  console.log(markdown(res, games.length));
}
