// Úlohy pro test lekce „Obrana horší pozice“ (src/content/defendTest.ts). Z pozic cvičení Obrana
// (public/data/defend.json – horší, ale udržitelné pozice) vybere ty, kde jde obranu poznat jedním tahem:
// motor (hloubka 18, 6 variant) najde tahy, které pozici drží (nejvýš o 50 setin horší než nejlepší),
// a úloha se vezme, jen když takové tahy jsou nejvýš tři a existuje aspoň jeden přirozený tah, který je o 120+ horší.
// Použití: node scripts/build-defend-test.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { withEngines } from './engine-node.mjs';

const root = (p) => new URL(`../${p}`, import.meta.url);
const { positions } = JSON.parse(readFileSync(root('public/data/defend.json'), 'utf8'));
const HOLD = 50;
const WORSE = 120;

const rows = await withEngines(2, positions, async (e, p) => {
  const lines = await e.analyse(p.fen, { depth: 18, multipv: 6 });
  if (lines.length < 3) return null;
  const top = lines[0].cp;
  const ok = lines.filter((l) => top - l.cp <= HOLD).map((l) => l.move);
  const bad = lines.filter((l) => top - l.cp >= WORSE);
  if (ok.length > 3 || !bad.length || top < -350) return null;
  return { id: p.id, fen: p.fen, phase: p.phase, cp: top, best: lines[0].move, ok, trap: bad[0].move, trapCp: bad[0].cp };
});
const out = rows.filter(Boolean);
const body = `// Úlohy pro test lekce „Obrana horší pozice“ (0.66). Generuje scripts/build-defend-test.mjs z pozic cvičení
// Obrana: hráč je v horší pozici a má najít tah, který ji drží. \`ok\` = všechny tahy, které drží (podle motoru,
// hloubka 18, nejvýš o ${HOLD} setin horší než nejlepší); \`trap\` = přirozený tah, který pozici zhorší o ${WORSE}+ setin.
// Neupravuj ručně.
export interface DefendTask {
  id: string;
  fen: string;
  phase: 'stredni' | 'koncovka';
  /** hodnocení po nejlepší obraně z pohledu hráče (setiny pěšce) */
  cp: number;
  best: string;
  ok: string[];
  trap: string;
  trapCp: number;
}

export const DEFEND_TASKS: DefendTask[] = ${JSON.stringify(out, null, 2)};
`;
writeFileSync(root('src/content/defendTest.ts'), body);
console.log(`${out.length} úloh z ${positions.length} pozic`);
