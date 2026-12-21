// Kontrola úloh „Najdi plán“ Stockfishem (Node.js ≥ 22.18, čte přímo masterPlans.ts). Nástroj pro přípravu
// obsahu, ne pro CI.
//
//   node scripts/check-master-plans.mjs            – úlohy, které mají u všech možností pole `first`
//   node scripts/check-master-plans.mjs id1 id2    – jen vybrané úlohy
//   DEPTH=22 node scripts/check-master-plans.mjs   – jiná hloubka (výchozí 20)
//
// Co se kontroluje (hodnocení v setinách pěšce z pohledu strany, za kterou hráč vybírá plán):
//   1. První tah správného plánu (= první tah partie) je mezi TOP nejlepšími tahy motoru, nebo ztrácí
//      nejvýš CORRECT_LOSS.
//   2. První tah každého chybného plánu je aspoň o WRONG_GAP horší než první tah správného plánu.
//   3. Strana, která plán provádí, v ukázaném pokračování nehraje hrubou chybu: žádný její tah neztrácí
//      víc než BLUNDER proti nejlepšímu tahu (hloubka CONT_DEPTH). Větší ztráty se vypíšou i tak.
//   Pozice s |hodnocením| nad BALANCE se jen označí (úloha je o plánu, ne o výpočtu).
import { Chess } from 'chess.js';
import { withEngines } from './engine-node.mjs';
import { MASTER_PLANS } from '../src/content/masterPlans.ts';
import { FAMOUS_GAMES } from '../src/content/games.ts';
import { PLAN_GAMES } from '../src/content/planGames.ts';

/** výchozí pozice a pokračování úlohy (totéž jako planLine v src/lib/masterPlans.ts, který Node nenačte) */
function planLine(p) {
  const game = [...FAMOUS_GAMES, ...PLAN_GAMES].find((g) => g.id === p.game);
  const c = new Chess();
  for (const m of game.moves.slice(0, p.ply)) c.move(m);
  const fen = c.fen();
  const fens = [fen];
  const sans = [];
  for (const m of game.moves.slice(p.ply, p.ply + p.length)) {
    sans.push(c.move(m).san);
    fens.push(c.fen());
  }
  return { fen, fens, sans };
}

const DEPTH = Number(process.env.DEPTH ?? 20);
const CONT_DEPTH = Number(process.env.CONT_DEPTH ?? 18);
const TOP = 3;
const CORRECT_LOSS = 30;
const WRONG_GAP = 30;
const BLUNDER = 150;
const BALANCE = 250;

const only = process.argv.slice(2);
const list = MASTER_PLANS.filter((p) => p.options.every((o) => o.first) && (!only.length || only.includes(p.id)));
if (!list.length) {
  console.error('Žádná úloha ke kontrole.');
  process.exit(1);
}

const uci = (fen, san) => {
  const m = new Chess(fen).move(san);
  return m.from + m.to + (m.promotion ?? '');
};
const sanOf = (fen, u) => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
const fmt = (cp) => (Math.abs(cp) >= 90000 ? `mat${cp > 0 ? '' : '−'}` : (cp / 100).toFixed(2));

const results = await withEngines(4, list, async (engine, p) => {
  const line = planLine(p);
  const fen = line.fen;
  const top = await engine.analyse(fen, { depth: DEPTH, multipv: TOP });
  const opts = [];
  for (const o of p.options) {
    const move = uci(fen, o.first);
    const [r] = await engine.analyse(fen, { depth: DEPTH, searchmoves: [move] });
    opts.push({ san: o.first, move, correct: o.correct, cp: r.cp });
  }
  const right = opts.find((o) => o.correct);
  const errors = [];
  if (right.san !== line.sans[0]) errors.push(`první tah správného plánu ${right.san} není první tah partie ${line.sans[0]}`);
  const best = top[0];
  const rank = top.findIndex((t) => t.move === right.move);
  const loss = best.cp - right.cp;
  if ((rank < 0 || rank >= TOP) && loss > CORRECT_LOSS) errors.push(`správný tah ${right.san} není mezi ${TOP} nejlepšími a ztrácí ${loss}`);
  for (const o of opts) if (!o.correct && right.cp - o.cp < WRONG_GAP) errors.push(`chybný tah ${o.san} je horší jen o ${right.cp - o.cp}`);
  // tahy strany s plánem v pokračování
  const slips = [];
  for (let i = 0; i < line.sans.length; i += 2) {
    const f = line.fens[i];
    const [b] = await engine.analyse(f, { depth: CONT_DEPTH });
    const mv = uci(f, line.sans[i]);
    if (b.move === mv) continue;
    const [r] = await engine.analyse(f, { depth: CONT_DEPTH, searchmoves: [mv] });
    const l = b.cp - r.cp;
    if (l > 60) slips.push({ i, san: line.sans[i], loss: l, best: sanOf(f, b.move) });
    if (l > BLUNDER) errors.push(`v pokračování ${line.sans[i]} ztrácí ${l} (lepší ${sanOf(f, b.move)})`);
  }
  return { p, fen, top, opts, right, rank, loss, slips, errors };
});

let failed = 0;
for (const { p, fen, top, opts, right, rank, loss, slips, errors } of results) {
  const wrong = opts.filter((o) => !o.correct).map((o) => `${o.san} ${fmt(o.cp)} (−${right.cp - o.cp})`);
  const tops = top.map((t) => `${sanOf(fen, t.move)} ${fmt(t.cp)}`).join(', ');
  console.log(
    `${errors.length ? 'CHYBA' : 'ok   '} ${p.id.padEnd(36)} motor: ${tops} | správně ${right.san} ${fmt(right.cp)} (${rank >= 0 ? rank + 1 + '.' : 'mimo ' + TOP}, −${Math.max(0, loss)}) | chybně ${wrong.join(', ')}${Math.abs(top[0].cp) > BALANCE ? ' | pozor: hodnocení ' + fmt(top[0].cp) : ''}`,
  );
  for (const s of slips) console.log(`        nepřesnost v pokračování: ${s.san} −${s.loss} (motor ${s.best})`);
  for (const e of errors) console.log(`        ${e}`);
  if (errors.length) failed++;
}
console.log(
  `\nHloubka ${DEPTH} (pokračování ${CONT_DEPTH}), úloh ${results.length}, chyb ${failed}. Prahy: správný tah v první ${TOP} nebo ztráta ≤ ${CORRECT_LOSS}, chybné tahy horší aspoň o ${WRONG_GAP}, v pokračování žádná ztráta nad ${BLUNDER}.`,
);
process.exit(failed ? 1 : 0);
