// Kontrola strategických úloh „Vyber nejlepší plán“ Stockfishem (Node.js ≥ 22.18, čte přímo plans.ts).
//
//   node scripts/check-plans.mjs            – zkontroluje všechny úlohy, které mají u možností pole `first`
//   node scripts/check-plans.mjs id1 id2    – jen vybrané úlohy
//   DEPTH=22 node scripts/check-plans.mjs   – jiná hloubka (výchozí 20)
//
// Co se kontroluje (hodnocení v setinách pěšce z pohledu strany na tahu):
//   1. Pozice není rozhodnutá kombinací: nejlepší tah nedává mat a hodnocení je nejvýš ±BALANCE.
//   2. První tah správného plánu je mezi TOP nejlepšími tahy motoru a ztrácí nejvýš CORRECT_LOSS.
//   3. První tah každého chybného plánu je aspoň o WRONG_GAP horší než první tah správného plánu.
import { Chess } from 'chess.js';
import { withEngines } from './engine-node.mjs';
import { PLAN_PUZZLES } from '../src/content/plans.ts';

const DEPTH = Number(process.env.DEPTH ?? 20);
const BALANCE = 200;
const TOP = 3;
const CORRECT_LOSS = 25;
const WRONG_GAP = 30;

const only = process.argv.slice(2);
const puzzles = PLAN_PUZZLES.filter((p) => p.options.every((o) => o.first) && (!only.length || only.includes(p.id)));
if (!puzzles.length) {
  console.error('Žádná úloha ke kontrole.');
  process.exit(1);
}

const uci = (fen, san) => {
  const m = new Chess(fen).move(san);
  return m.from + m.to + (m.promotion ?? '');
};
const sanOf = (fen, u) => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;

const results = await withEngines(4, puzzles, async (engine, p) => {
  const top = await engine.analyse(p.fen, { depth: DEPTH, multipv: TOP + 1 });
  const opts = [];
  for (const o of p.options) {
    const move = uci(p.fen, o.first);
    const [r] = await engine.analyse(p.fen, { depth: DEPTH, searchmoves: [move] });
    opts.push({ san: o.first, move, correct: o.correct, cp: r.cp });
  }
  const best = top[0];
  const right = opts.find((o) => o.correct);
  const rank = top.findIndex((t) => t.move === right.move);
  const errors = [];
  if (best.mate !== null || Math.abs(best.cp) > BALANCE) errors.push(`pozice není vyrovnaná (${best.mate !== null ? 'mat' : best.cp})`);
  if (rank < 0 || rank >= TOP) errors.push(`správný tah ${right.san} není mezi ${TOP} nejlepšími`);
  if (best.cp - right.cp > CORRECT_LOSS) errors.push(`správný tah ztrácí ${best.cp - right.cp}`);
  for (const o of opts) if (!o.correct && right.cp - o.cp < WRONG_GAP) errors.push(`chybný tah ${o.san} je horší jen o ${right.cp - o.cp}`);
  return { p, top, opts, right, rank, errors };
});

let failed = 0;
for (const { p, top, opts, right, rank, errors } of results) {
  const wrong = opts.filter((o) => !o.correct).map((o) => `${o.san} ${o.cp} (−${right.cp - o.cp})`);
  console.log(
    `${errors.length ? 'CHYBA' : 'ok   '} ${p.id.padEnd(34)} nejlepší ${sanOf(p.fen, top[0].move)} ${top[0].cp} | správně ${right.san} ${right.cp} (${rank + 1}.) | chybně ${wrong.join(', ')}`,
  );
  for (const e of errors) console.log(`        ${e}`);
  if (errors.length) failed++;
}
console.log(`\nHloubka ${DEPTH}, úloh ${results.length}, chyb ${failed}. Prahy: |hodnocení| ≤ ${BALANCE}, správný tah v první trojici a ztráta ≤ ${CORRECT_LOSS}, chybné tahy horší aspoň o ${WRONG_GAP}.`);
process.exit(failed ? 1 : 0);
