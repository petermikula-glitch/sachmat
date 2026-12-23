<script lang="ts">
  import { recordUse } from '../lib/usage.svelte';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { TYPICAL, type TypicalPosition } from '../content/typical';
  import { pending, go, persist } from '../lib/store.svelte';

  const THEMES: Record<TypicalPosition['theme'], string> = {
    iqp: 'Izolovaný dámský pěšec',
    'opposite-castling': 'Opačné rošády',
    'king-attack': 'Útok na krále',
    minority: 'Minoritní útok',
    space: 'Prostorová převaha',
    endgame: 'Koncovky',
    other: 'Další',
  };
  const groups = $derived(
    (Object.keys(THEMES) as TypicalPosition['theme'][])
      .map((t) => ({ t, label: THEMES[t], items: TYPICAL.filter((p) => p.theme === t) }))
      .filter((g) => g.items.length),
  );
  let sel = $state<TypicalPosition | null>(null);

  /** pozice, které už sis zahrál s trenérem */
  let done = $state<string[]>(
    (() => {
      try {
        const v = JSON.parse(localStorage.getItem('sachmat.typicalDone') ?? '[]');
        return Array.isArray(v) ? v : [];
      } catch {
        return [];
      }
    })(),
  );

  function play(p: TypicalPosition) {
    if (!done.includes(p.id)) {
      done = [...done, p.id];
      persist('sachmat.typicalDone', done);
      recordUse('typicke');
    }
    pending.fen = p.fen;
    pending.title = `Plán: ${p.title}`;
    pending.lines = [...p.plan.map((x, i) => `${i + 1}. ${x}`), `Pozor: ${p.tip}`];
    go('/hra');
  }
</script>

<section class="typical">
  <a class="back" href="#/trenink">← Trénink</a>
  <h1>Typické pozice</h1>
  <p class="muted">
    Pozice, které se v partiích opakují. Přečti si plán, pak si pozici zahraj proti trenérovi a zkus plán provést.
    Trenér ti plán připomene v partii.
    {#if done.length}Zahráno {done.filter((d) => TYPICAL.some((p) => p.id === d)).length} z {TYPICAL.length}.{/if}
  </p>
  {#if sel}
    <div class="detail">
      <div class="b">
        <Board fen={sel.fen} orientation={sel.side === 'w' ? 'white' : 'black'} />
      </div>
      <div class="card">
        <h2>{sel.title}</h2>
        <p class="muted small">{THEMES[sel.theme]} · hraješ za {sel.side === 'w' ? 'bílého' : 'černého'} · {'★'.repeat(sel.level)}</p>
        <h3>Plán</h3>
        <ol>
          {#each sel.plan as x}<li><CoachText tag="span" text={x} /></li>{/each}
        </ol>
        <aside class="tip"><strong>Pozor:</strong> <CoachText tag="span" text={sel.tip} /></aside>
        <div class="row">
          <button class="primary" onclick={() => play(sel!)}>Zahrát s trenérem</button>
          <button onclick={() => (sel = null)}>Zpět na seznam</button>
        </div>
      </div>
    </div>
  {:else}
    {#each groups as g}
      <h2 class="grp">{g.label}</h2>
      <div class="grid">
        {#each g.items as p}
          <button class="card item" onclick={() => (sel = p)}>
            <span class="mini"><Board fen={p.fen} orientation={p.side === 'w' ? 'white' : 'black'} coordinates={false} /></span>
            <span><strong>{p.title}</strong><span class="muted small">{'★'.repeat(p.level)} · za {p.side === 'w' ? 'bílého' : 'černého'}{#if done.includes(p.id)}{' · '}<span class="ok">✓ zahráno</span>{/if}</span></span>
          </button>
        {/each}
      </div>
    {/each}
  {/if}
</section>

<style>
  .ok {
    color: var(--good);
  }
  .typical {
    max-width: 60rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  h1 {
    margin: 0;
  }
  .grp {
    font-size: var(--fs-base);
    color: var(--muted);
    margin: 1rem 0 0.2rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.5rem;
  }
  .item {
    display: flex;
    gap: 0.7rem;
    align-items: center;
    text-align: left;
    white-space: normal;
    color: inherit;
  }
  .item > span:last-child {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
  }
  .mini {
    width: 84px;
    flex: none;
    pointer-events: none;
  }
  .detail {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 800px) {
    .detail {
      grid-template-columns: minmax(0, 1fr) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .tip {
    background: rgba(116, 192, 252, 0.12);
    border-left: 4px solid var(--c-blue);
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius);
  }
  .row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    margin-top: 0.6rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
  h2 {
    margin: 0 0 0.2rem;
  }
  h3 {
    margin: 0.6rem 0 0.2rem;
    font-size: var(--fs-base);
  }
</style>
