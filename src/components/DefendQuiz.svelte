<script lang="ts">
  // Jedna úloha testu lekce „Obrana horší pozice“: stojíš hůř, najdi tah, který pozici drží.
  // Správně je každý tah ze seznamu `ok` (spočítaný motorem předem); po odpovědi ukáže nejlepší obranu.
  import Board from './Board.svelte';
  import type { Square } from 'chess.js';
  import { Chess } from 'chess.js';
  import { cz } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import type { DefendTask } from '../content/defendTest';

  let { task, onresult, onnext, nextLabel = 'Další →' }: { task: DefendTask; onresult: (ok: boolean) => void; onnext: () => void; nextLabel?: string } = $props();

  let played = $state<string | null>(null);
  const side = $derived(task.fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const ok = $derived(played !== null && task.ok.includes(played));
  const san = (uci: string) => {
    try {
      return cz(new Chess(task.fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }).san);
    } catch {
      return uci;
    }
  };
  const fen = $derived.by(() => {
    if (!played) return task.fen;
    const c = new Chess(task.fen);
    try {
      c.move({ from: played.slice(0, 2), to: played.slice(2, 4), promotion: played[4] || undefined });
    } catch {
      return task.fen;
    }
    return c.fen();
  });
  const shapes = $derived(played && !ok ? [{ orig: task.best.slice(0, 2), dest: task.best.slice(2, 4), brush: 'green' }] : []);

  function onmove(from: Square, to: Square, promotion?: string) {
    if (played) return;
    played = from + to + (promotion ?? '');
    const good = task.ok.includes(played);
    good ? sound.good() : sound.warn();
    onresult(good);
  }
</script>

<section class="defquiz" data-task={task.id}>
  <div class="board-col">
    {#key task.id + (played ?? '')}
      <Board fen={played && !ok ? task.fen : fen} orientation={side} movable={played ? 'none' : side} {onmove} {shapes} />
    {/key}
  </div>
  <div class="side card">
    <h2>Stojíš hůř. Najdi obranu.</h2>
    <p class="muted small">
      Hraješ za {side === 'white' ? 'bílého' : 'černého'}. {task.phase === 'koncovka' ? 'Koncovka' : 'Střední hra'} – soupeř má výhodu, ale pozice se dá
      držet. Zahraj tah, který ji udrží.
    </p>
    {#if played}
      {#if ok}
        <p class="good" data-testid="defend-ok">✓ {san(played)} pozici drží.{played !== task.best ? ` Nejpřesnější bylo ${san(task.best)}.` : ''}</p>
      {:else}
        <p class="bad" data-testid="defend-bad">✗ {san(played)} pozici zhoršuje. Držela ji obrana {san(task.best)} (zelená šipka).</p>
      {/if}
      <div class="row"><button class="primary" onclick={onnext}>{nextLabel}</button></div>
    {/if}
  </div>
</section>

<style>
  .defquiz {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .defquiz {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  .good {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
</style>
