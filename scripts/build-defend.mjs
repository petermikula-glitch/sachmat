// Pozice pro cvičení „Ubraň horší pozici“: výběr z public/data/positions.json (databáze ohodnocení Lichess, CC0)
// ověřený místním Stockfishem a u koncovek do 7 figur databází koncovek Lichess.
// Bere pozice, kde strana na tahu stojí zřetelně hůř (−1,2 až −2,5), ale ne prohraně:
//   - střední hra ze sady „eval“ (klidné pozice, hodnocení z pohledu bílého → převod na stranu na tahu),
//   - koncovky ze sady „hold“ (hodnocení už z pohledu strany na tahu).
// Výsledek: public/data/defend.json  { source, positions: [{ id, fen, cp, best, phase }] }
//   cp = hodnocení z pohledu strany na tahu (hráče), best = nejlepší obrana (UCI), phase = 'stredni' | 'koncovka'
// Použití: node scripts/build-defend.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { withEngines } from './engine-node.mjs';

const SRC = 'public/data/positions.json';
const OUT = 'public/data/defend.json';
const DEPTH = 18;
const LO = -250;
const HI = -120;
/** na kolik pozic z každé fáze cílíme */
const PER_PHASE = 24;

const data = JSON.parse(readFileSync(SRC, 'utf8'));
const pieces = (fen) => (fen.split(' ')[0].match(/[a-zA-Z]/g) ?? []).length;
const stm = (p) => (p.fen.split(' ')[1] === 'w' ? p.cp : -p.cp);

const cands = [
  ...data.eval.filter((p) => stm(p) >= LO - 10 && stm(p) <= HI + 10).map((p) => ({ ...p, cp: stm(p), phase: 'stredni' })),
  ...data.hold.filter((p) => p.cp <= HI + 10).map((p) => ({ ...p, phase: 'koncovka' })),
];
console.log(`kandidátů: ${cands.length}`);

async function tb(fen) {
  if (pieces(fen) > 7) return 'n/a';
  const url = 'https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen.replace(/ /g, '_')).replace(/%2F/g, '/');
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return (await r.json()).category ?? null;
    await new Promise((s) => setTimeout(s, 1500));
  }
  return null;
}

const checked = await withEngines(4, cands, async (e, p) => {
  const [line] = await e.analyse(p.fen, { depth: DEPTH });
  return { p, line };
});

const ok = [];
for (const { p, line } of checked) {
  if (!line || line.mate !== null) continue;
  if (line.cp < LO || line.cp > HI) continue;
  const cat = await tb(p.fen);
  // prohraná (nebo neověřitelná) koncovka do 7 figur se nebere
  if (cat !== 'n/a' && !['draw', 'cursed-win', 'blessed-loss'].includes(cat)) continue;
  const id = createHash('sha1').update(p.fen).digest('hex').slice(0, 8);
  ok.push({ id, fen: p.fen, cp: Math.round((p.cp + line.cp) / 2), best: line.move, phase: p.phase });
}

const out = [];
for (const phase of ['stredni', 'koncovka']) {
  // rovnoměrně přes celé pásmo hodnocení (od −2,5 po −1,2)
  const list = ok.filter((p) => p.phase === phase).sort((a, b) => a.cp - b.cp || (a.id < b.id ? -1 : 1));
  const n = Math.min(PER_PHASE, list.length);
  const idx = new Set(Array.from({ length: n }, (_, i) => Math.round((i * (list.length - 1)) / Math.max(1, n - 1))));
  out.push(...[...idx].map((i) => list[i]));
}
writeFileSync(OUT, JSON.stringify({ source: 'Lichess evaluation database (CC0), ověřeno Stockfishem (hloubka 18)', positions: out }) + '\n');
console.log(`ověřeno: ${ok.length}, zapsáno: ${out.length} (${out.filter((p) => p.phase === 'stredni').length} střední hra, ${out.filter((p) => p.phase === 'koncovka').length} koncovky)`);
