<script lang="ts">
  // Jedna strategická úloha „Vyber nejlepší plán“ jako otázka testu (test lekce kurzu): pozice, otázka,
  // tři plány na výběr; po odpovědi zdůvodnění a tlačítko dál.
  import Board from './Board.svelte';
  import CoachText from './CoachText.svelte';
  import type { PlanPuzzle } from '../content/plans';
  import { sound } from '../lib/sound';
  import { shuffleOptions } from '../lib/planPick';

  let { puzzle: raw, onresult, onnext, nextLabel = 'Další →' }: { puzzle: PlanPuzzle; onresult: (ok: boolean) => void; onnext: () => void; nextLabel?: string } = $props();
  // správný plán nesmí být vždy první (v datech je) – pořadí se míchá podle id úlohy
  const puzzle = $derived(shuffleOptions(raw));

  let picked = $state<number | null>(null);
  const shapes = $derived(picked !== null ? (puzzle.arrows ?? []).map(([o, d]) => ({ orig: o, dest: d, brush: 'green' })) : []);

  function pick(i: number) {
    if (picked !== null) return;
    picked = i;
    const ok = puzzle.options[i].correct;
    ok ? sound.good() : sound.warn();
    onresult(ok);
  }
</script>

<section class="planquiz">
  <div class="board-col">
    <Board fen={puzzle.fen} orientation={puzzle.side === 'w' ? 'white' : 'black'} {shapes} />
  </div>
  <div class="side card">
    <h2>{puzzle.title}</h2>
    <p class="muted small">Hraješ za {puzzle.side === 'w' ? 'bílého' : 'černého'}. Vyber nejlepší plán.</p>
    <CoachText text={puzzle.question} />
    <div class="opts">
      {#each puzzle.options as o, i}
        <button class="opt" class:right={picked !== null && o.correct} class:wrong={picked === i && !o.correct} disabled={picked !== null} onclick={() => pick(i)}>
          <span>{o.text}</span>
          {#if picked !== null}<span class="why"><CoachText tag="span" text={o.why} /></span>{/if}
        </button>
      {/each}
    </div>
    {#if picked !== null}
      <p class={puzzle.options[picked].correct ? 'good' : 'bad'}>{puzzle.options[picked].correct ? '✓ Přesně tak.' : '✗ Tenhle plán tu nefunguje nejlépe.'}</p>
      <aside class="idea"><strong>Co si zapamatovat:</strong> <CoachText tag="span" text={puzzle.idea} /></aside>
      <div class="row"><button class="primary" onclick={onnext}>{nextLabel}</button></div>
    {/if}
  </div>
</section>

<style>
  .planquiz {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .planquiz {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  .opts {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
    margin-top: 0.6rem;
  }
  .opt {
    text-align: left;
    white-space: normal;
    display: grid;
    gap: 0.3rem;
  }
  .opt:disabled {
    opacity: 1;
  }
  .opt.right {
    outline: 2px solid var(--good);
  }
  .opt.wrong {
    outline: 2px solid var(--bad);
  }
  .why {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .good {
    color: var(--good);
    font-weight: 700;
  }
  .bad {
    color: var(--bad);
    font-weight: 700;
  }
  .idea {
    margin: 0.5rem 0;
    padding: 0.5rem 0.7rem;
    border-left: 3px solid var(--accent);
  }
</style>
