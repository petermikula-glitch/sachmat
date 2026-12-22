<script lang="ts">
  import { recordUse } from '../lib/usage.svelte';
  import { plural, ulohy } from '../lib/plural';
  import { onMount } from 'svelte';
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import { loadBasePuzzles, findPuzzles, type Puzzle } from '../content/puzzles';
  import { woodpecker, saveWoodpecker, pickWoodpeckerSet, nextTarget, formatMs, type WoodpeckerCycle } from '../lib/drills.svelte';
  import { stats, bumpDay, today } from '../lib/store.svelte';
  import { recordThemes } from '../lib/training.svelte';
  import { keepAwake } from '../lib/device';

  const SIZES = [50, 100, 200];
  /** úlohy aktuální sady podle id */
  let byId = $state<Map<string, Puzzle>>(new Map());
  /** základní výběr úloh – z něj se tvoří nové sady (je v aplikaci i offline) */
  let basePool: Puzzle[] = [];
  let loading = $state(true);
  /** úlohy sady, které se nepodařilo najít */
  let missing = $state<string[]>([]);
  /** rozšířené sady úloh, které se nepodařilo stáhnout (offline) */
  let failed = $state<string[]>([]);
  let solving = $state(false);
  let size = $state(100);
  let confirmReset = $state(false);
  let createError = $state('');
  let sessionCount = 0;

  const set = $derived(woodpecker.set);
  const cycle = $derived<WoodpeckerCycle | undefined>(set?.cycles.find((c) => !c.finished));
  const puzzle = $derived(set && cycle ? byId.get(set.ids[cycle.pos]) : undefined);
  const target = $derived(set ? nextTarget(set.cycles) : null);
  /** sada je celá k dispozici – jen tehdy se dá řešit (žádná úloha se potichu nepřeskakuje) */
  const ready = $derived(!loading && !missing.length);

  /** Dohledá úlohy sady; starší sady mohou potřebovat rozšířené sady úloh, které se teprve stáhnou. */
  async function resolveSet() {
    const s = woodpecker.set;
    if (!s) {
      missing = [];
      failed = [];
      return;
    }
    loading = true;
    try {
      const r = await findPuzzles($state.snapshot(s.ids), s.chunks ? $state.snapshot(s.chunks) : []);
      byId = r.found;
      missing = r.missing;
      failed = r.failed;
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    basePool = await loadBasePuzzles();
    await resolveSet();
    loading = false;
  });

  function create() {
    // jen ze základního výběru: sada pak funguje vždy stejně, i bez připojení
    const all = basePool.filter((p) => p.source !== 'vlastni');
    if (!all.length) {
      createError = 'Databázi úloh se nepodařilo načíst. Zkus to znovu, až budeš připojený.';
      void loadBasePuzzles().then((list) => (basePool = list));
      return;
    }
    createError = '';
    const rating = stats.puzzleRating;
    const ids = pickWoodpeckerSet(all, rating, size, Date.now() % 100000);
    woodpecker.set = { size: ids.length, ids, chunks: [], rating, cycles: [] };
    saveWoodpecker();
    confirmReset = false;
    solving = false;
    const idSet = new Set(ids);
    byId = new Map(all.filter((p) => idSet.has(p.id)).map((p) => [p.id, p]));
    missing = [];
    failed = [];
  }

  function startCycle() {
    if (!set || !ready) return;
    set.cycles = [...set.cycles, { started: today(), ms: 0, pos: 0, solved: 0, failed: [] }];
    saveWoodpecker();
    solving = true;
  }

  function onresult(ok: boolean, ms: number) {
    if (!cycle || !puzzle) return;
    // úloha na této pozici už je započítaná (hráč po vyřešení odešel dřív, než ťukl na Další) → nepočítat znovu
    const c = cycle as typeof cycle & { counted?: number };
    if (c.counted === cycle.pos) return;
    c.counted = cycle.pos;
    cycle.ms += Math.min(ms, 10 * 60_000);
    if (ok) cycle.solved++;
    else cycle.failed = [...cycle.failed, puzzle.id];
    // do úspěšnosti v tématech jen první průchod sadou – v dalších kolech hráč řešení zná
    if (set && set.cycles.length <= 1) recordThemes(puzzle.tags, ok);
    bumpDay('puzzles');
    recordUse('datel');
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

  /**
   * Úlohy, které už v databázi opravdu nejsou (všechny sady se načetly a úloha v nich není),
   * může hráč ze sady vyřadit – výslovně, nikdy se nepřeskakují samy.
   */
  function dropMissing() {
    const s = woodpecker.set;
    if (!s || failed.length || !missing.length) return;
    const gone = new Set(missing);
    const goneBefore = (pos: number) => s.ids.slice(0, pos).filter((id) => gone.has(id)).length;
    for (const c of s.cycles) {
      if (c.finished) continue;
      c.pos -= goneBefore(c.pos);
    }
    s.ids = s.ids.filter((id) => !gone.has(id));
    s.size = s.ids.length;
    for (const c of s.cycles) if (!c.finished && c.pos >= s.ids.length && c.pos > 0) c.finished = today();
    saveWoodpecker();
    missing = [];
  }

  // úloha není k dispozici (nemělo by nastat – řešení se spouští jen s úplnou sadou): zpět na přehled, nic se nepřeskakuje
  $effect(() => {
    if (!loading && solving && cycle && set && !puzzle) solving = false;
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
        {#if createError}<p class="muted small" role="alert">{createError}</p>{/if}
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
        {#if missing.length}
          <div class="warn" role="alert">
            {#if failed.length}
              <p>
                <strong>Sadu teď nejde načíst celou.</strong> {missing.length === 1 ? 'Jedna úloha je' : `${missing.length} ${plural(missing.length, 'úloha je', 'úlohy jsou', 'úloh je')}`} v rozšířené
                databázi, která v tomto zařízení ještě není stažená. Připoj se k internetu a zkus to znovu – cyklus počká,
                žádná úloha se nepřeskočí.
              </p>
              <div class="row"><button onclick={resolveSet}>Zkusit znovu</button></div>
            {:else}
              <p>
                <strong>{missing.length === 1 ? 'Jedna úloha ze sady' : `${missing.length} ${ulohy(missing.length)} ze sady`} už v databázi {plural(missing.length, 'není', 'nejsou', 'není')}</strong>
                (změnila se po aktualizaci aplikace). Můžeš pokračovat bez {missing.length === 1 ? 'ní' : 'nich'}, nebo si vytvořit novou sadu.
              </p>
              <div class="row"><button onclick={dropMissing}>Pokračovat bez {missing.length === 1 ? 'ní' : 'nich'}</button></div>
            {/if}
          </div>
        {:else if cycle}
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
      {#if createError}<p class="muted small" role="alert">{createError}</p>{/if}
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
  .warn {
    margin-top: 0.6rem;
    padding: 0.6rem 0.8rem;
    border-left: 4px solid var(--bad);
    background: var(--panel-2);
    border-radius: 8px;
  }
  .warn p {
    margin: 0;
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
