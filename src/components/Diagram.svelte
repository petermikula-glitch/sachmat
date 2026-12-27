<script lang="ts">
  import { Chess } from 'chess.js';
  import Board from './Board.svelte';
  import { cz } from '../lib/chessutil';
  import { pending, go } from '../lib/store.svelte';

  interface Props {
    fen?: string;
    moves?: string[];
    line?: string[];
    arrows?: [string, string, ('green' | 'red' | 'blue' | 'yellow')?][];
    marks?: string[];
    caption: string;
    orientation?: 'white' | 'black';
    play?: boolean;
  }
  let { fen, moves = [], line = [], arrows = [], marks = [], caption, orientation, play = false }: Props = $props();

  const base = $derived.by(() => {
    const c = new Chess(fen);
    let last: [string, string] | null = null;
    for (const m of moves) {
      const mv = c.move(m);
      last = [mv.from, mv.to];
    }
    return { fen: c.fen(), last };
  });

  const steps = $derived.by(() => {
    const c = new Chess(base.fen);
    const out: { fen: string; san: string; last: [string, string] }[] = [];
    for (const m of line) {
      const mv = c.move(m);
      out.push({ fen: c.fen(), san: cz(mv.san), last: [mv.from, mv.to] });
    }
    return out;
  });

  let idx = $state(0);
  const cur = $derived(idx === 0 ? { fen: base.fen, last: base.last } : steps[idx - 1]);
  const shapes = $derived(idx === 0 ? arrows.map(([o, d, b]) => ({ orig: o, dest: d, brush: b ?? 'green' })) : []);
  // jako v šachové knize: diagram je z pohledu bílého, pokud kapitola výslovně neřekne jinak
  // (dřív se otáčel podle strany na tahu, takže se pohled v jedné kapitole střídal)
  const orient = $derived(orientation ?? 'white');
  const moveNo = $derived(+base.fen.split(' ')[5]);
  const blackFirst = $derived(base.fen.split(' ')[1] === 'b');

  function label(i: number) {
    const ply = i + (blackFirst ? 1 : 0);
    const no = moveNo + Math.floor(ply / 2);
    if (ply % 2 === 0) return `${no}.`;
    return i === 0 ? `${no}…` : '';
  }

  function playIt() {
    pending.fen = cur.fen;
    go('/hra');
  }
</script>

<figure class="diagram">
  <div class="db">
    <Board fen={cur.fen} orientation={orient} lastMove={cur.last} {shapes} marked={idx === 0 ? marks : []} />
  </div>
  {#if steps.length}
    <div class="line" role="group" aria-label="Přehrát variantu">
      <button onclick={() => (idx = Math.max(0, idx - 1))} disabled={idx === 0} aria-label="Zpět">◀</button>
      <div class="sans">
        {#each steps as s, i}
          <span class="lbl">{label(i)}</span><button class="san" class:on={idx === i + 1} onclick={() => (idx = i + 1)}
            >{s.san}</button
          >
        {/each}
      </div>
      <button onclick={() => (idx = Math.min(steps.length, idx + 1))} disabled={idx === steps.length} aria-label="Dál"
        >▶</button
      >
    </div>
  {/if}
  <figcaption>
    {caption}
    {#if play}
      <br /><button class="link" onclick={playIt}>♟ Zahrát si tuto pozici s trenérem</button>
    {/if}
  </figcaption>
</figure>

<style>
  .diagram {
    margin: 1rem 0;
    background: var(--panel);
    border-radius: var(--radius);
    padding: 0.6rem;
  }
  .db {
    max-width: 420px;
    margin: 0 auto;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.5rem;
  }
  .sans {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.25rem;
    align-items: center;
  }
  .lbl {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .san {
    background: none;
    border: 0;
    color: var(--text);
    font: inherit;
    padding: 0.1rem 0.3rem;
    min-block-size: 32px;
    min-inline-size: 0;
    border-radius: 4px;
  }
  .san.on {
    background: var(--accent);
    color: var(--on-accent);
  }
  figcaption {
    margin-top: 0.5rem;
    font-size: var(--fs-base);
    text-wrap: pretty;
  }
</style>
