<script lang="ts">
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { PLAN_PUZZLES } from '../content/plans';
  import { persist, pending, go, bumpDay } from '../lib/store.svelte';
  import { sound } from '../lib/sound';

  // výsledky: id → true (napoprvé správně) / false
  let done = $state<Record<string, boolean>>(
    (() => {
      try {
        return JSON.parse(localStorage.getItem('sachmat.plans') ?? '{}');
      } catch {
        return {};
      }
    })(),
  );

  // pořadí: nejdřív neřešené, od lehčích; pak chybně řešené
  function firstIndex() {
    const i = PLAN_PUZZLES.findIndex((p) => !(p.id in done));
    return i >= 0 ? i : Math.max(0, PLAN_PUZZLES.findIndex((p) => done[p.id] === false));
  }
  let idx = $state(firstIndex());
  let picked = $state<number | null>(null);
  let sessionCount = 0;

  const p = $derived(PLAN_PUZZLES[idx]);
  const solvedCount = $derived(Object.values(done).filter(Boolean).length);
  const shapes = $derived(picked !== null ? (p.arrows ?? []).map(([o, d]) => ({ orig: o, dest: d, brush: 'green' })) : []);

  function pick(i: number) {
    if (picked !== null) return;
    picked = i;
    const ok = p.options[i].correct;
    ok ? sound.good() : sound.warn();
    if (!(p.id in done) || done[p.id] === false) {
      done = { ...done, [p.id]: ok };
      persist('sachmat.plans', done);
    }
    if (++sessionCount === 3) bumpDay('drills');
  }

  function next() {
    picked = null;
    const order = PLAN_PUZZLES.map((_, i) => (idx + 1 + i) % PLAN_PUZZLES.length);
    idx = order.find((i) => !(PLAN_PUZZLES[i].id in done)) ?? order.find((i) => done[PLAN_PUZZLES[i].id] === false) ?? order[0];
  }

  function play() {
    pending.fen = p.fen;
    go('/hra');
  }
</script>

<section class="plans">
  <div class="board-col">
    <Board fen={p.fen} orientation={p.side === 'w' ? 'white' : 'black'} {shapes} />
  </div>
  <div class="side">
    <a class="back" href="#/trenink">← Trénink</a>
    <h1>Vyber nejlepší plán</h1>
    <p class="muted small">
      Úloha {idx + 1} / {PLAN_PUZZLES.length} · {'★'.repeat(p.level)} · správně napoprvé {solvedCount}. Hraješ za
      {p.side === 'w' ? 'bílého' : 'černého'}.
    </p>
    <div class="card">
      <h2>{p.title}</h2>
      <CoachText text={p.question} />
      <div class="opts">
        {#each p.options as o, i}
          <button
            class="opt"
            class:right={picked !== null && o.correct}
            class:wrong={picked === i && !o.correct}
            disabled={picked !== null}
            onclick={() => pick(i)}
          >
            <span>{o.text}</span>
            {#if picked !== null}<span class="why"><CoachText tag="span" text={o.why} /></span>{/if}
          </button>
        {/each}
      </div>
      {#if picked !== null}
        <p class={p.options[picked].correct ? 'good' : 'bad'}>
          {p.options[picked].correct ? '✓ Přesně tak.' : '✗ Tenhle plán tu nefunguje nejlépe.'}
        </p>
        <aside class="idea"><strong>Co si zapamatovat:</strong> <CoachText tag="span" text={p.idea} /></aside>
        <div class="row">
          <button class="primary" onclick={next}>Další úloha →</button>
          <button onclick={play}>Zahrát pozici s trenérem</button>
        </div>
      {/if}
    </div>
  </div>
</section>

<style>
  .plans {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .plans {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .plans {
      grid-template-columns: min(var(--board-max), 55%) minmax(0, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    gap: 0.4rem;
    align-content: start;
  }
  h1 {
    margin: 0;
    font-size: 1.35rem;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.1rem;
  }
  .opts {
    display: grid;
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
    font-size: 0.88rem;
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
    font-size: 0.85rem;
  }
</style>
