<script lang="ts">
  import { onMount } from 'svelte';
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { woodpecker, saveWoodpecker, pickWoodpeckerSet, nextTarget, formatMs, type WoodpeckerCycle } from '../lib/drills.svelte';
  import { stats, bumpDay, today } from '../lib/store.svelte';
  import { recordThemes } from '../lib/training.svelte';
  import { keepAwake } from '../lib/device';

  const SIZES = [50, 100, 200];
  let byId = $state<Map<string, Puzzle>>(new Map());
  let loading = $state(true);
  let solving = $state(false);
  let size = $state(100);
  let confirmReset = $state(false);
  let sessionCount = 0;

  const set = $derived(woodpecker.set);
  const cycle = $derived<WoodpeckerCycle | undefined>(set?.cycles.find((c) => !c.finished));
  const puzzle = $derived(set && cycle ? byId.get(set.ids[cycle.pos]) : undefined);
  const target = $derived(set ? nextTarget(set.cycles) : null);

  onMount(async () => {
    const all = await loadPuzzles();
    byId = new Map(all.map((p) => [p.id, p]));
    loading = false;
  });

  function create() {
    const all = [...byId.values()].filter((p) => p.source !== 'vlastni');
    const rating = stats.puzzleRating;
    const ids = pickWoodpeckerSet(all, rating, size, Date.now() % 100000);
    woodpecker.set = { size: ids.length, ids, rating, cycles: [] };
    saveWoodpecker();
    confirmReset = false;
  }

  function startCycle() {
    if (!set) return;
    set.cycles = [...set.cycles, { started: today(), ms: 0, pos: 0, solved: 0, failed: [] }];
    saveWoodpecker();
    solving = true;
  }

  function onresult(ok: boolean, ms: number) {
    if (!cycle || !puzzle) return;
    cycle.ms += Math.min(ms, 10 * 60_000);
    if (ok) cycle.solved++;
    else cycle.failed = [...cycle.failed, puzzle.id];
    recordThemes(puzzle.tags, ok);
    bumpDay('puzzles');
    if (++sessionCount === 10) bumpDay('drills');
    saveWoodpecker();
  }

  function next() {
    if (!cycle || !set) return;
    cycle.pos++;
    if (cycle.pos >= set.ids.length) {
      cycle.finished = today();
      solving = false;
    }
    saveWoodpecker();
  }

  // přeskočit úlohu, která v databázi chybí (např. po aktualizaci dat)
  $effect(() => {
    if (!loading && solving && cycle && set && !puzzle) next();
  });

  $effect(() => (solving ? keepAwake() : undefined));
</script>

{#if solving && puzzle && cycle && set}
  <a class="back" href="#/trenink/datel" onclick={() => (solving = false)}>← Woodpecker</a>
  {#key puzzle.id}
    <PuzzleRunner {puzzle} {onresult} onnext={next} nextLabel={cycle.pos + 1 >= set.ids.length ? 'Dokončit cyklus →' : 'Další úloha →'}>
      {#snippet header()}
        <p class="muted small">
          Cyklus {set.cycles.length} · úloha {cycle.pos + 1} / {set.ids.length} · čas {formatMs(cycle.ms)}{target
            ? ` · cíl ${formatMs(target)}`
            : ''} · vyřešeno {cycle.solved}
        </p>
        <div class="bar"><span style:width="{(cycle.pos / set.ids.length) * 100}%"></span></div>
      {/snippet}
    </PuzzleRunner>
  {/key}
{:else}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <h1>Woodpecker <span class="muted">(datel)</span></h1>
    <p>
      Metoda velmistrů Smithe a Tikkanena: jedna pevná sada úloh, kterou řešíš pořád dokola – a každý cyklus zhruba za
      polovinu času. Vzory se ti tak „vypálí“ do paměti a v partii je pak uvidíš okamžitě.
    </p>
    {#if loading}
      <p class="muted">Načítám úlohy…</p>
    {:else if !set}
      <div class="card">
        <h2>Vytvoř si sadu</h2>
        <p class="muted small">Úlohy se vyberou kolem tvého ratingu ({stats.puzzleRating}), spíš o něco lehčí – jde o rychlost a jistotu.</p>
        <div class="row">
          {#each SIZES as s}
            <button class:sel={size === s} aria-pressed={size === s} onclick={() => (size = s)}>{s} úloh</button>
          {/each}
        </div>
        <div class="row"><button class="primary" onclick={create}>Vytvořit sadu</button></div>
      </div>
    {:else}
      <div class="card">
        <h2>Tvoje sada: {set.ids.length} úloh (rating ~{set.rating})</h2>
        {#if set.cycles.length}
          <table>
            <thead><tr><th>Cyklus</th><th>Čas</th><th>Vyřešeno</th><th>Stav</th></tr></thead>
            <tbody>
              {#each set.cycles as c, i}
                <tr>
                  <td>{i + 1}.</td>
                  <td>{formatMs(c.ms)}</td>
                  <td>{c.pos ? Math.round((c.solved / c.pos) * 100) : 0} %</td>
                  <td>{c.finished ? '✓ hotovo' : `${c.pos} / ${set.ids.length}`}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        {#if cycle}
          <div class="row"><button class="primary" onclick={() => (solving = true)}>Pokračovat v cyklu {set.cycles.length}</button></div>
        {:else}
          {#if target}<p>Cíl dalšího cyklu: <strong>{formatMs(target)}</strong> (polovina posledního).</p>{/if}
          <div class="row"><button class="primary" onclick={startCycle}>Začít cyklus {set.cycles.length + 1}</button></div>
          {#if set.cycles.length >= 6}<p class="muted small">Šest cyklů je doporučené maximum – můžeš si vytvořit novou sadu.</p>{/if}
        {/if}
      </div>
      <div class="row">
        {#if confirmReset}
          <span>Opravdu zahodit sadu i historii cyklů?</span>
          <button onclick={create}>Ano, nová sada</button>
          <button class="link" onclick={() => (confirmReset = false)}>Ne</button>
        {:else}
          <button class="link" onclick={() => (confirmReset = true)}>Vytvořit novou sadu</button>
        {/if}
      </div>
    {/if}
    <aside class="muted small">
      Rada: první cyklus řeš pečlivě a klidně déle. Mezi cykly si dej pár dní pauzu. Čas se měří jen při řešení, takže
      můžeš kdykoli přestat a pokračovat později.
    </aside>
  </section>
{/if}

<style>
  .sel {
    outline: 2px solid var(--accent);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 0.4rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.4rem;
    border-bottom: 1px solid var(--line);
  }
  .bar {
    height: 6px;
    background: var(--panel-2);
    border-radius: 3px;
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
</style>
