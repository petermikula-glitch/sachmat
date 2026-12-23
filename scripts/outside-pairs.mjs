// Druhá část vzorku pro převod ratingů: hráči, kteří mají v profilu na Lichess odkaz na svůj účet na Chess.com.
// Projde členy týmu (id), profily stáhne po dávkách (POST /api/users), u nalezených odkazů se zeptá Chess.com
// na rating. Do docs/kalibrace/outside-sample.json doplní pole `pairs` – JEN čísla, žádná jména.
// Použití: node scripts/outside-pairs.mjs [tým] [nejvíc členů] [nejvíc dotazů na Chess.com]
import { readFileSync, writeFileSync } from 'node:fs';

const team = process.argv[2] ?? 'lichess-swiss';
const MAX_USERS = Number(process.argv[3] ?? 12000);
const MAX_CC = Number(process.argv[4] ?? 500);
const OUT = new URL('../docs/kalibrace/outside-sample.json', import.meta.url);
const ok = (p) => p && !p.prov && p.games >= 30 && p.rd <= 110;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ids = [];
const res = await fetch(`https://lichess.org/api/team/${team}/users?full=true`, { headers: { Accept: 'application/x-ndjson' } });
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
    try {
      const u = JSON.parse(line);
      if (!u.tosViolation && !u.disabled && (ok(u.perfs?.rapid) || ok(u.perfs?.blitz))) ids.push(u.id);
    } catch {
      /* neúplný řádek */
    }
    if (seen >= MAX_USERS || Date.now() - started > 7 * 60_000) break outer;
  }
}
console.log(`členů ${seen}, s ustáleným ratingem ${ids.length}`);

const linked = [];
for (let i = 0; i < ids.length && linked.length < MAX_CC; i += 300) {
  const r = await fetch('https://lichess.org/api/users', { method: 'POST', body: ids.slice(i, i + 300).join(',') });
  if (r.status === 429) {
    await sleep(60_000);
    i -= 300;
    continue;
  }
  if (!r.ok) continue;
  for (const u of await r.json()) {
    const m = /chess\.com\/(?:member|players?)\/([A-Za-z0-9_-]{3,30})/i.exec(u.profile?.links ?? '');
    if (!m) continue;
    const li = {};
    for (const k of ['rapid', 'blitz']) if (ok(u.perfs?.[k])) li[k] = u.perfs[k].rating;
    linked.push({ name: m[1].toLowerCase(), li });
  }
  await sleep(1200);
}
console.log(`s odkazem na Chess.com ${linked.length}`);

const pairs = [];
for (const [i, c] of linked.slice(0, MAX_CC).entries()) {
  try {
    const r = await fetch(`https://api.chess.com/pub/player/${c.name}/stats`);
    if (r.ok) {
      const s = await r.json();
      const games = (x) => (x?.record?.win ?? 0) + (x?.record?.loss ?? 0) + (x?.record?.draw ?? 0);
      const cc = {};
      for (const [key, k] of [['chess_rapid', 'rapid'], ['chess_blitz', 'blitz']]) if (s[key]?.last?.rating && games(s[key]) >= 30 && (s[key].last.rd ?? 0) <= 110) cc[k] = s[key].last.rating;
      if (Object.keys(cc).length) pairs.push({ li: c.li, cc });
    }
  } catch {
    /* jeden hráč navíc nevadí */
  }
  if (i % 50 === 49) console.log(`Chess.com ${i + 1} / ${linked.length}, párů ${pairs.length}`);
  await sleep(250);
}
const data = JSON.parse(readFileSync(OUT, 'utf8'));
data.pairs = pairs;
data.pairsFrom = { seen, linked: linked.length };
writeFileSync(OUT, JSON.stringify(data));
console.log(`hotovo: ${pairs.length} párů`);
