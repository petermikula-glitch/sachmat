// Zápisy mistrovských partií pro „Najdi plán“ z databáze mistrovských partií Lichess (explorer.lichess.ovh/masters).
// Nástroj pro přípravu obsahu (ne pro aplikaci ani CI); bez klíče, s pauzou mezi dotazy.
//
//   node scripts/fetch-master-games.mjs explore "e2e4 e7e6 d2d4" [od] [do]
//        – nejlepší partie v pozici po tazích (UCI), volitelně jen z let od–do
//   node scripts/fetch-master-games.mjs pgn <id>
//        – PGN partie (hlavička + tahy)
//   node scripts/fetch-master-games.mjs moves <id>
//        – tahy partie jako řádek pro m('…') v src/content/planGames.ts
//   node scripts/fetch-master-games.mjs verify
//        – každou partii z src/content/planGames.ts znovu stáhne podle `lichessId`, vypíše hráče a turnaj ze zdroje
//          a porovná rok, výsledek a tahy
import { Chess } from 'chess.js';

const BASE = 'https://explorer.lichess.ovh/masters';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, type = 'json') {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'sachmat-content-script' } });
    if (res.status === 429) {
      console.error('429 – čekám minutu');
      await sleep(61_000);
      continue;
    }
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    await sleep(1200);
    return type === 'json' ? res.json() : res.text();
  }
  throw new Error(`${url}: příliš mnoho pokusů`);
}

/** PGN → { headers, sans } (tahy přehrané a znovu zapsané knihovnou chess.js) */
export function parsePgn(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  const headers = c.getHeaders();
  return { headers, sans: c.history() };
}

export const fetchPgn = (id) => get(`${BASE}/pgn/${id}`, 'text');

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'explore') {
  const play = (args[0] ?? '').trim().split(/[\s,]+/).filter(Boolean).join(',');
  const q = new URLSearchParams({ play, topGames: '15', moves: '12' });
  if (args[1]) q.set('since', args[1]);
  if (args[2]) q.set('until', args[2]);
  const d = await get(`${BASE}?${q}`);
  console.log(`partií: ${d.white + d.draws + d.black} (+${d.white} =${d.draws} −${d.black})`);
  console.log('tahy:', d.moves.map((m) => `${m.san}(${m.uci}) ${m.white + m.draws + m.black}`).join(', '));
  for (const g of d.topGames)
    console.log(`${g.id}  ${g.year}  ${g.white.name} (${g.white.rating}) – ${g.black.name} (${g.black.rating})  ${g.winner ?? 'remíza'}`);
} else if (cmd === 'pgn') {
  console.log(await fetchPgn(args[0]));
} else if (cmd === 'moves') {
  const { headers, sans } = parsePgn(await fetchPgn(args[0]));
  console.log(JSON.stringify(headers));
  const out = [];
  sans.forEach((s, i) => out.push(i % 2 === 0 ? `${i / 2 + 1}.${s}` : s));
  console.log(out.join(' '));
} else if (cmd === 'verify') {
  const { PLAN_GAMES } = await import('../src/content/planGames.ts');
  let bad = 0;
  for (const g of PLAN_GAMES) {
    const { headers, sans } = parsePgn(await fetchPgn(g.lichessId));
    const errs = [];
    if (String(headers.Date ?? '').slice(0, 4) !== String(g.year)) errs.push(`rok ${headers.Date} ≠ ${g.year}`);
    const result = headers.Result === '1/2-1/2' ? '1/2-1/2' : headers.Result;
    if (result !== g.result) errs.push(`výsledek ${headers.Result} ≠ ${g.result}`);
    if (sans.length !== g.moves.length || sans.some((s, i) => s !== g.moves[i])) {
      const i = sans.findIndex((s, j) => s !== g.moves[j]);
      errs.push(`tahy se liší (půltah ${i < 0 ? sans.length : i}: zdroj ${sans[i]} / uloženo ${g.moves[i]})`);
    }
    console.log(`${errs.length ? 'CHYBA' : 'ok   '} ${g.id.padEnd(28)} ${headers.White} – ${headers.Black}, ${headers.Event} ${headers.Date} (${g.lichessId})`);
    for (const e of errs) console.log(`        ${e}`);
    if (errs.length) bad++;
  }
  console.log(`\nPartií ${PLAN_GAMES.length}, nesouhlasí ${bad}.`);
  process.exit(bad ? 1 : 0);
} else {
  console.error('Použití: explore "<uci tahy>" [od] [do] | pgn <id> | moves <id> | verify');
  process.exit(1);
}
