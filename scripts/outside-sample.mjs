// Vzorek pro převod ratingů na stupnici Lichess rapid (docs/kalibrace/prevod-ratingu.md).
// Projde členy velkého veřejného týmu na Lichess (veřejné API) a zapíše JEN čísla – žádná jména:
//   · ratingy rapid / blitz / classical téhož hráče (jen ustálené: dost partií, malá odchylka),
//   · u hráčů, kteří mají v profilu odkaz na svůj účet na Chess.com, jejich rating rapid / blitz tam.
// Použití: node scripts/outside-sample.mjs [tým] [nejvíc členů] [nejvíc dotazů na Chess.com]
import { writeFileSync } from 'node:fs';

const team = process.argv[2] ?? 'lichess-swiss';
const MAX_USERS = Number(process.argv[3] ?? 15000);
const MAX_CC = Number(process.argv[4] ?? 400);
const OUT = new URL('../docs/kalibrace/outside-sample.json', import.meta.url);
const ok = (p) => p && !p.prov && p.games >= 30 && p.rd <= 110;

const lichess = [];
const ccNames = [];
const res = await fetch(`https://lichess.org/api/team/${team}/users?full=true`, { headers: { Accept: 'application/x-ndjson' } });
if (!res.ok) throw new Error(`Lichess ${res.status}`);
const dec = new TextDecoder();
let buf = '';
let seen = 0;
const started = Date.now();
outer: for await (const chunk of res.body) {
  buf += dec.decode(chunk, { stream: true });
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    seen++;
    let u;
    try {
      u = JSON.parse(line);
    } catch {
      continue;
    }
    if (u.tosViolation || u.disabled) continue;
    const p = u.perfs ?? {};
    const row = {};
    for (const k of ['rapid', 'blitz', 'classical']) if (ok(p[k])) row[k] = p[k].rating;
    if (row.rapid && (row.blitz || row.classical)) lichess.push(row);
    const m = /chess\.com\/(?:member|players?)\/([A-Za-z0-9_-]{3,30})/i.exec(u.profile?.links ?? '');
    if (m && (row.rapid || row.blitz) && ccNames.length < MAX_CC) ccNames.push({ name: m[1].toLowerCase(), li: row });
    if (seen >= MAX_USERS || Date.now() - started > 8 * 60_000) break outer;
  }
}
console.log(`Lichess: ${seen} členů, ${lichess.length} s ustáleným rapidem a dalším tempem, ${ccNames.length} s odkazem na Chess.com`);

const pairs = [];
for (const [i, c] of ccNames.entries()) {
  try {
    const r = await fetch(`https://api.chess.com/pub/player/${c.name}/stats`);
    if (r.ok) {
      const s = await r.json();
      const games = (x) => (x?.record?.win ?? 0) + (x?.record?.loss ?? 0) + (x?.record?.draw ?? 0);
      const row = { li: c.li, cc: {} };
      for (const [key, k] of [['chess_rapid', 'rapid'], ['chess_blitz', 'blitz']]) if (s[key]?.last?.rating && games(s[key]) >= 30 && (s[key].last.rd ?? 0) <= 110) row.cc[k] = s[key].last.rating;
      if (Object.keys(row.cc).length) pairs.push(row);
    }
  } catch {
    /* jeden hráč navíc nevadí */
  }
  if (i % 50 === 49) console.log(`Chess.com: ${i + 1} / ${ccNames.length}, párů ${pairs.length}`);
  await new Promise((r) => setTimeout(r, 250));
}
writeFileSync(OUT, JSON.stringify({ team, sampledAt: new Date().toISOString().slice(0, 10), seen, lichess, pairs }));
console.log(`Hotovo: ${lichess.length} hráčů Lichess, ${pairs.length} párů s Chess.com → ${OUT.pathname}`);
