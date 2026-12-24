<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { recordUse } from '../lib/usage.svelte';
  // „Plány mistrů“: pozice z mistrovské partie, výběr ze tří plánů a přehrání skutečného pokračování.
  import { untrack } from 'svelte';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { MASTER_PLANS } from '../content/masterPlans';
  import { STRUCTURES } from '../content/structures';
  import { kv } from '../lib/kv';
  import { persist, bumpDay, go } from '../lib/store.svelte';
  import { cz } from '../lib/chessutil';
  import { isTyping } from '../lib/device';
  import { sound } from '../lib/sound';
  import { cleanResults, recordAttempt, parseStructure, planQueue, pickNext, planProgress, planLine, moveLabel, isBookGame } from '../lib/masterPlans';
  import type { StructureId } from '../lib/structures';

  /** struktura z adresy (#/trenink/najdi-plan/<struktura>); bez ní všechny úlohy */
  let { structure }: { structure?: string } = $props();

  const KEY = 'sachmat.masterPlans';
  let results = $state(
    (() => {
      try {
        return cleanResults(JSON.parse(kv.getItem(KEY) ?? '{}'));
      } catch {
        return {};
      }
    })(),
  );

  const filter = $derived(parseStructure(structure));
  const queue = $derived(planQueue(MASTER_PLANS, filter));
  const progress = $derived(planProgress(queue, results));
  /** struktury, ke kterým jsou úlohy (filtr) */
  const groups = $derived(
    [...new Set(MASTER_PLANS.map((p) => p.structure))].map((id) => ({ id, name: STRUCTURES[id].name, n: MASTER_PLANS.filter((p) => p.structure === id).length })),
  );

  let idx = $state(0);
  /** špatně vybrané možnosti v tomto pokusu */
  let wrong = $state<number[]>([]);
  let solved = $state(false);
  /** kolik tahů pokračování je zahráno na desce */
  let step = $state(0);
  let sessionSolved = 0;

  function reset() {
    wrong = [];
    solved = false;
    step = 0;
  }

  // po změně filtru začít první nedořešenou úlohou
  $effect.pre(() => {
    void filter;
    untrack(() => {
      idx = Math.max(0, pickNext(queue, results));
      reset();
    });
  });

  const ex = $derived(queue[idx] ?? queue[0]);
  const line = $derived(planLine(ex));
  const info = $derived(STRUCTURES[ex.structure]);
  const correct = $derived(ex.options.findIndex((o) => o.correct));
  const orientation = $derived<'white' | 'black'>(line.side === 'w' ? 'white' : 'black');
  /** komentář z knížky ke zahranému tahu pokračování */
  const note = $derived(step > 0 && isBookGame(line.game) ? line.game.notes[ex.ply + step - 1] : undefined);

  function pick(i: number) {
    if (solved || wrong.includes(i)) return;
    if (i !== correct) {
      sound.warn();
      wrong = [...wrong, i];
      return;
    }
    sound.good();
    solved = true;
    results = recordAttempt(results, ex.id, wrong.length === 0);
    persist(KEY, results);
    if (++sessionSolved === 3) bumpDay('drills');
    recordUse('najdi-plan');
  }

  function stepTo(n: number) {
    if (!solved) return;
    step = Math.max(0, Math.min(line.sans.length, n));
  }
  /** tah ze zápisu: na malém displeji je šachovnice nahoře, tak ji ukázat */
  function show(n: number) {
    stepTo(n);
    document.querySelector('.mplans .board-col')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /** zápis pokračování po dvojicích „11. Vab1 Jg6“ (číslo se nezalomí od tahu) */
  const pairs = $derived.by(() => {
    const out: { no: string; moves: { i: number; san: string }[] }[] = [];
    line.sans.forEach((san, i) => {
      const ply = ex.ply + i;
      if (i === 0 || ply % 2 === 0) out.push({ no: `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`, moves: [] });
      out[out.length - 1].moves.push({ i, san: cz(san) });
    });
    return out;
  });

  function next() {
    idx = Math.max(0, pickNext(queue, results, idx));
    reset();
  }

  function onKey(e: KeyboardEvent) {
    if (!solved || isTyping(e)) return;
    if (e.key === 'ArrowRight') stepTo(step + 1);
    else if (e.key === 'ArrowLeft') stepTo(step - 1);
    else return;
    e.preventDefault();
  }

  const href = (id: StructureId | null) => (id ? `#/trenink/najdi-plan/${id}` : '#/trenink/najdi-plan');
</script>

<svelte:window onkeydown={onKey} />

<section class="mplans">
  <div class="board-col">
    <Board fen={line.fens[step]} {orientation} lastMove={line.lasts[step]} onswipe={(d) => stepTo(step + d)} />
    {#if solved}
      <div class="nav">
        <button onclick={() => stepTo(0)} disabled={step === 0} aria-label="Na začátek"><Icon name="skipStart" size={18} /></button>
        <button onclick={() => stepTo(step - 1)} disabled={step === 0} aria-label="Předchozí tah">◀</button>
        <span class="pos">{step ? moveLabel(ex.ply + step - 1, cz(line.sans[step - 1])) : 'Pozice z úlohy'}</span>
        <button class="primary" onclick={() => stepTo(step + 1)} disabled={step >= line.sans.length} aria-label="Další tah">▶</button>
        <button onclick={() => stepTo(line.sans.length)} disabled={step >= line.sans.length} aria-label="Na konec"><Icon name="skipEnd" size={18} /></button>
      </div>
      {#if note}
        <div class="note"><CoachText text={note} /></div>
      {/if}
    {/if}
  </div>
  <div class="side">
    <a class="back" href="#/trenink">← Trénink</a>
    <h1>Plány mistrů</h1>
    <p class="muted small">
      Pozice z mistrovské partie. Vyber plán, který mistr opravdu zahrál, a pak se podívej, jak partie pokračovala.
    </p>
    <div class="bar small">
      <label>
        Struktura
        <select value={filter ?? ''} onchange={(e) => go(href(parseStructure(e.currentTarget.value)))}>
          <option value="">všechny ({MASTER_PLANS.length})</option>
          {#each groups as g}
            <option value={g.id}>{g.name} ({g.n})</option>
          {/each}
        </select>
      </label>
      <span class="muted progress">Vyřešeno {progress.done} z {progress.total}{progress.first ? ` · napoprvé ${progress.first}` : ''}</span>
    </div>

    <div class="card">
      <p class="meta muted small">
        {line.game.white} – {line.game.black} · {line.game.event}, {line.game.year} · hraješ za {line.side === 'w' ? 'bílého' : 'černého'}
        · {'★'.repeat(ex.level)}
      </p>
      <h2>{ex.title}</h2>
      <p class="struct small">Struktura: <strong>{info.name}</strong></p>
      <CoachText text={ex.question} />
      <div class="opts">
        {#each ex.options as o, i}
          <button
            class="opt"
            class:right={solved && i === correct}
            class:wrong={wrong.includes(i)}
            disabled={solved || wrong.includes(i)}
            onclick={() => pick(i)}
          >
            <span><CoachText tag="span" text={o.text} /></span>
            {#if wrong.includes(i) || solved}<span class="why"><CoachText tag="span" text={o.why} /></span>{/if}
          </button>
        {/each}
      </div>
      {#if !solved && wrong.length}
        <p class="bad" role="status">✗ Tenhle plán v partii nepřišel – a v této struktuře nefunguje nejlépe. Zkus jiný.</p>
      {/if}
      {#if solved}
        <p class="good" role="status">{wrong.length ? '✓ Teď ano.' : '✓ Přesně tak – tenhle plán mistr zahrál.'}</p>
        <aside class="idea"><strong>Proč právě tenhle plán:</strong> <CoachText tag="span" text={ex.explanation} /></aside>
      {/if}
    </div>

    {#if solved}
      <div class="card cont">
        <h2>Jak partie pokračovala</h2>
        <p class="muted small">
          Projdi si tahy tlačítky pod šachovnicí nebo klepnutím na tah.{isBookGame(line.game) ? ' U některých tahů je komentář z knížky.' : ''}
        </p>
        <div class="moves" aria-label="Pokračování partie">
          {#each pairs as pr}
            <span class="pair">
              <span class="no">{pr.no}</span>
              {#each pr.moves as m}
                <button class="mv" class:on={step === m.i + 1} onclick={() => show(m.i + 1)}>{m.san}</button>
              {/each}
            </span>
          {/each}
        </div>
        {#if step >= line.sans.length}
          {#if isBookGame(line.game)}
            <p class="muted small">
              Tady ukázka končí. Celou partii s komentářem najdeš v knížce: <a href="#/knizka/partie/{line.game.id}">{line.game.title}</a>.
            </p>
          {:else}
            <p class="muted small">Tady ukázka končí. Zápis partie pochází z databáze mistrovských partií Lichess.</p>
          {/if}
        {/if}
      </div>
      <div class="row">
        <button class="primary" onclick={next}>Další úloha →</button>
        <a class="button" href="#/trenink/struktury">Moje typické pozice</a>
      </div>
    {/if}
  </div>
</section>

<style>
  .mplans {
    display: grid;
    /* sloupec se smí zúžit pod šířku obsahu – jinak dlouhý výběr nebo pole roztáhne stránku do strany */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .mplans {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .mplans {
      grid-template-columns: min(var(--board-max), 55%) minmax(0, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
    align-content: start;
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  .small {
    font-size: var(--fs-sm);
  }
  p {
    margin: 0;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.75rem;
    align-items: center;
  }
  .bar label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
    max-width: 100%;
  }
  .bar select {
    min-width: 0;
    max-width: 100%;
    padding: 0.25rem 0.5rem;
    font-size: var(--fs-sm);
  }
  .meta {
    margin-bottom: 0.3rem;
  }
  .struct {
    margin-bottom: 0.4rem;
  }
  .opts {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
    margin: 0.6rem 0;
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
    font-weight: 600;
  }
  .bad {
    color: var(--bad);
    font-weight: 600;
  }
  .idea {
    margin-top: 0.5rem;
    background: rgba(116, 192, 252, 0.12);
    border-left: 4px solid var(--c-blue);
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius);
  }
  .nav {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    justify-content: center;
    margin-top: 0.5rem;
  }
  .pos {
    min-width: 7rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.6rem;
    align-items: baseline;
    margin: 0.4rem 0;
  }
  .pair {
    display: inline-flex;
    gap: 0.25rem;
    align-items: baseline;
    white-space: nowrap;
  }
  .no {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .mv {
    padding: 0.15rem 0.4rem;
    /* kompaktní zápis, na dotykovém displeji ale aspoň 38 px na výšku */
    min-height: max(1.6rem, calc(var(--target-size) - 6px));
    font-size: var(--fs-sm);
  }
  .mv.on {
    outline: 2px solid var(--c-blue);
  }
  .note {
    border-left: 3px solid var(--accent);
    padding: 0.2rem 0 0.2rem 0.6rem;
    margin-top: 0.5rem;
    font-size: var(--fs-base);
  }
  .row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
</style>
