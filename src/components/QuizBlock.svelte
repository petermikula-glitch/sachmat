<script lang="ts">
  // Kvíz v knížce: buď „zahraj řešení na šachovnici“ (quiz), nebo výběr odpovědi (choice).
  import { untrack } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from './Board.svelte';
  import { md } from '../lib/md';
  import { cz } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import type { Block } from '../content/book';

  type Quiz = Extract<Block, { t: 'quiz' }>;
  type Choice = Extract<Block, { t: 'choice' }>;
  let {
    block,
    n,
    ondone,
    prior = null,
  }: {
    block: Quiz | Choice;
    n: number;
    /** ok = správně napoprvé; value = co si zapamatovat (u výběru číslo odpovědi) */
    ondone?: (ok: boolean, value: number | boolean) => void;
    /** dřívější odpověď (kvíz rozdělaný minule): u výběru číslo možnosti, u tahu true/false */
    prior?: number | boolean | null;
  } = $props();

  const start = $derived.by(() => {
    const c = new Chess(block.fen);
    for (const m of block.moves ?? []) c.move(m);
    return c.fen();
  });
  const orient = $derived<'white' | 'black'>(block.orientation ?? (start.split(' ')[1] === 'b' ? 'black' : 'white'));

  let fen = $state('');
  let step = $state(0);
  let lastMove = $state<[string, string] | null>(null);
  let phase = $state<'ask' | 'wrong' | 'ok' | 'shown'>('ask');
  let picked = $state<number | null>(null);
  let reported = false;

  $effect(() => {
    fen = start;
    step = 0;
    lastMove = null;
    phase = 'ask';
    picked = null;
    reported = false;
    // otázka zodpovězená už dřív: ukážeme rovnou výsledek
    const pr = untrack(() => prior);
    if (pr === null || pr === undefined) return;
    reported = true;
    if (block.t === 'choice') picked = typeof pr === 'number' ? pr : block.correct;
    else {
      const c = new Chess(start);
      let last: [string, string] | null = null;
      for (const m of block.solution) {
        const mv = c.move(m);
        last = [mv.from, mv.to];
      }
      fen = c.fen();
      lastMove = last;
      phase = pr ? 'ok' : 'shown';
    }
  });

  function report(ok: boolean, value: number | boolean = ok) {
    if (reported) return;
    reported = true;
    ondone?.(ok, value);
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (block.t !== 'quiz' || phase === 'ok' || phase === 'shown') return;
    const c = new Chess(fen);
    let mv;
    try {
      mv = c.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return;
    }
    const want = block.solution[step];
    const ok = mv.san.replace(/[+#]/g, '') === want.replace(/[+#]/g, '') || (c.isCheckmate() && step === block.solution.length - 1);
    if (!ok) {
      sound.warn();
      phase = 'wrong';
      report(false);
      // vrátit desku
      const keep = fen;
      fen = c.fen();
      setTimeout(() => (fen = keep), 500);
      return;
    }
    sound.move();
    fen = c.fen();
    lastMove = [from, to];
    step++;
    if (step >= block.solution.length) return finish();
    // odpověď soupeře
    const reply = block.solution[step];
    setTimeout(() => {
      const c2 = new Chess(fen);
      const m2 = c2.move(reply);
      fen = c2.fen();
      lastMove = [m2.from, m2.to];
      sound.move();
      step++;
      if (step >= block.solution.length) finish();
    }, 450);
  }

  function finish() {
    if (phase === 'ask') {
      sound.good();
      report(true);
    }
    phase = phase === 'wrong' ? 'shown' : 'ok';
  }

  function showSolution() {
    if (block.t !== 'quiz') return;
    report(false);
    const c = new Chess(start);
    let last: [string, string] | null = null;
    for (const m of block.solution) {
      const mv = c.move(m);
      last = [mv.from, mv.to];
    }
    fen = c.fen();
    lastMove = last;
    phase = 'shown';
  }

  function pick(i: number) {
    if (block.t !== 'choice' || picked !== null) return;
    picked = i;
    const ok = i === block.correct;
    ok ? sound.good() : sound.warn();
    report(ok, i);
  }

  const solutionText = $derived.by(() => {
    if (block.t !== 'quiz') return '';
    const c = new Chess(start);
    return block.solution.map((m) => cz(c.move(m).san)).join(' ');
  });
  const choiceShapes = $derived(
    block.t === 'choice' && picked !== null
      ? (block.arrows ?? []).map(([o, d, b]) => ({ orig: o, dest: d, brush: b ?? 'green' }))
      : [],
  );
</script>

<section class="quiz card">
  <p class="q"><span class="num">{n}.</span> {@html md(block.question)}</p>
  {#if block.t === 'quiz'}
    <div class="qb">
      <Board
        {fen}
        orientation={orient}
        movable={phase === 'ok' || phase === 'shown' ? 'none' : orient}
        {lastMove}
        onmove={onMove}
      />
    </div>
    {#if phase === 'wrong'}<p class="bad">To není ono. Zkus to znovu, nebo si ukaž řešení.</p>{/if}
    {#if phase === 'ok' || phase === 'shown'}
      <p class={phase === 'ok' ? 'good' : ''}>{phase === 'ok' ? '✓ Správně!' : 'Řešení'}: {solutionText}</p>
      <p>{@html md(block.explanation)}</p>
    {:else}
      <button class="link" onclick={showSolution}>Ukázat řešení</button>
    {/if}
  {:else}
    {#if block.fen || block.moves}
      <div class="qb"><Board fen={start} orientation={orient} shapes={choiceShapes} /></div>
    {/if}
    <div class="opts">
      {#each block.options as o, i}
        <button
          class="opt"
          class:right={picked !== null && i === block.correct}
          class:wrong={picked === i && i !== block.correct}
          disabled={picked !== null}
          onclick={() => pick(i)}>{@html md(o)}</button
        >
      {/each}
    </div>
    {#if picked !== null}
      <p class={picked === block.correct ? 'good' : 'bad'}>{picked === block.correct ? '✓ Správně!' : '✗ Ne tak docela.'}</p>
      <p>{@html md(block.explanation)}</p>
    {/if}
  {/if}
</section>

<style>
  .quiz {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin: 0.75rem 0;
  }
  .q {
    margin: 0;
    font-weight: 600;
  }
  .num {
    color: var(--accent);
  }
  .qb {
    max-width: 360px;
    width: 100%;
  }
  .opts {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .opt {
    text-align: left;
    white-space: normal;
  }
  .opt.right {
    outline: 2px solid var(--good);
  }
  .opt.wrong {
    outline: 2px solid var(--bad);
  }
  .good {
    color: var(--good);
    font-weight: 600;
  }
  .bad {
    color: var(--bad);
  }
</style>
