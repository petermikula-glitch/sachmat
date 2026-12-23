<script lang="ts">
  // Brána „Po špatném výsledku nejdřív krátký rozbor“: před další partií dvě krátké pozice (z právě dohrané
  // partie, z Mých chyb, případně obecné úlohy). Po vyřešení (nebo ukázaném řešení) se partie začne sama.
  // Stav brány drží obrazovka partie a ukládá ho (sachmat.tiltGate), takže obnovení stránky bránu neobejde.
  import PuzzleRunner from './PuzzleRunner.svelte';
  import { findPuzzles, type Puzzle } from '../content/puzzles';
  import type { GateState } from '../lib/tilt';

  type Item = NonNullable<GateState['open']>['items'][number];

  let {
    items,
    solved,
    reason,
    onprogress,
    ondone,
    onskip,
    onclose,
  }: {
    items: Item[];
    /** kolik pozic je hotových */
    solved: number;
    /** proč se brána otevřela (první věta) */
    reason: string;
    onprogress: (solved: number) => void;
    ondone: () => void;
    onskip: () => void;
    onclose: () => void;
  } = $props();

  const idx = $derived(Math.min(solved, items.length - 1));
  const item = $derived(items[idx]);
  const last = $derived(idx >= items.length - 1);

  /** obecné úlohy se načítají podle id (sady úloh jsou v samostatných souborech) */
  let loaded = $state<Record<string, Puzzle>>({});
  let loadFailed = $state(false);
  $effect(() => {
    const ids = items.filter((i) => i.kind === 'puzzle').map((i) => (i as { id: string }).id);
    if (!ids.length) return;
    findPuzzles(ids)
      .then((r) => {
        loaded = Object.fromEntries(r.found);
        if (r.missing.length) loadFailed = true;
      })
      .catch(() => (loadFailed = true));
  });

  const puzzle = $derived.by((): Puzzle | null => {
    if (!item) return null;
    if (item.kind === 'puzzle') return loaded[item.id] ?? null;
    const p = item.pos;
    return { id: p.id, fen: p.fen, moves: [p.best], rating: 0, tags: [], source: 'vlastni' };
  });

  const note = $derived.by(() => {
    if (!item || item.kind !== 'pos') return 'Úloha na pozornost.';
    const p = item.pos;
    const where = p.from === 'game' ? 'Pozice z partie, kterou jsi právě dohrál.' : 'Pozice z Mých chyb.';
    return p.playedSan ? `${where} Zahrál jsi tu ${p.playedSan} – najdi lepší tah.` : where;
  });

  function next() {
    if (last) ondone();
    else onprogress(solved + 1);
  }
</script>

<section class="gate" aria-labelledby="gate-title">
  <div class="intro">
    <div class="head">
      <h2 id="gate-title">Nejdřív krátký rozbor</h2>
      <button class="link close" onclick={onclose}>Zpět k partii</button>
    </div>
    <p class="lead">{reason} Než začneš další partii: projdi si {items.length === 1 ? 'jednu pozici' : `${items.length} pozice`} – pak se partie spustí sama.</p>
  </div>
  {#if puzzle}
    {#key `${idx}:${puzzle.id}`}
      <PuzzleRunner {puzzle} explain={false} onresult={() => {}} onnext={next} nextLabel={last ? 'Začít partii ▶' : 'Další pozice →'}>
        {#snippet header()}
          <p class="muted small step">Pozice {idx + 1} z {items.length} · {note}</p>
        {/snippet}
      </PuzzleRunner>
    {/key}
  {:else if loadFailed}
    <p>Úlohu se nepodařilo načíst.</p>
    <button class="primary" onclick={next}>{last ? 'Začít partii ▶' : 'Další pozice →'}</button>
  {:else}
    <p class="muted">Načítám úlohu…</p>
  {/if}
  <p class="skip"><button class="link" onclick={onskip}>Přesto hrát hned</button></p>
</section>

<style>
  .gate {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .intro {
    padding: 0.7rem 0.9rem;
    border-radius: var(--radius);
    border: 1px solid color-mix(in srgb, var(--warn) 55%, transparent);
    background: color-mix(in srgb, var(--warn) 10%, var(--panel));
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .head h2 {
    margin: 0;
    font-size: var(--fs-md);
  }
  .lead {
    margin: 0.3rem 0 0;
    line-height: 1.4;
  }
  .step {
    margin: 0;
  }
  .skip {
    margin: 0.2rem 0 0;
    text-align: center;
    font-size: var(--fs-sm);
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
