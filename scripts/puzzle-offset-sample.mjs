// Vzorek pro rozdíl „rating úloh − rating z partií“ (docs/kalibrace/ulohy-partie.md).
// Projde členy velkého veřejného týmu na Lichess (veřejné API) a zapíše JEN dvojice čísel – žádná jména:
// rating rapid a rating úloh téhož hráče, oba ustálené (dost partií / úloh, malá odchylka).
// Použití: node scripts/puzzle-offset-sample.mjs [tým] [nejvíc členů]
import { writeFileSync } from 'node:fs';

const team = process.argv[2] ?? 'lichess-swiss';
const MAX_USERS = Number(process.argv[3] ?? 15000);
const OUT = new URL('../docs/kalibrace/puzzle-offset-sample.json', import.meta.url);
const okGame = (p) => p && !p.prov && p.games >= 30 && p.rd <= 110;
// úlohy: aspoň 100 vyřešených, ať rating není jen pár prvních pokusů
const okPuzzle = (p) => p && !p.prov && p.games >= 100 && p.rd <= 110;

const pairs = [];
const res = await fetch(`https://lichess.org/api/team/${team}/users?full=true`, { headers: { Accept: 'application/x-ndjson' } });
if (!res.ok) throw new Error(`Lichess ${res.status}`);
const dec = new TextDecoder();
let buf = '';
let seen = 0;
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
    if (okGame(p.rapid) && okPuzzle(p.puzzle)) pairs.push([p.rapid.rating, p.puzzle.rating, p.puzzle.games]);
    if (seen >= MAX_USERS) break outer;
  }
}
writeFileSync(OUT, JSON.stringify({ team, sampledAt: new Date().toISOString().slice(0, 10), seen, note: '[rapid, úlohy, počet úloh]', pairs }) + '\n');
console.log(`prošlo ${seen} členů, ${pairs.length} dvojic → ${OUT.pathname}`);
