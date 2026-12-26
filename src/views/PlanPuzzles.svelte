<script lang="ts">
  import { sendPlanResult, refreshPlanStats } from '../lib/planStats';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { recordPlanFirst } from '../lib/planFirst';
  import { recordUse } from '../lib/usage.svelte';
  import { untrack } from 'svelte';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { PLAN_PUZZLES, PLAN_THEMES } from '../content/plans';
  import { persist, pending, go, bumpDay, today } from '../lib/store.svelte';
  import { parseChoice, pickPlan, planProgress, planQueue, shuffleOptions } from '../lib/planPick';
  import { sound } from '../lib/sound';

  /** téma z adresy (#/trenink/plany/<téma>); bez něj Mix ze všech témat */
  let { theme }: { theme?: string } = $props();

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

  // Mix se míchá podle dne: obnovení stránky pořadí nezmění
  const day = today();
  const choice = $derived(parseChoice(theme));
  // pořadí: nejdřív neřešené, od lehčích; pak chybně řešené
  const queue = $derived(planQueue(PLAN_PUZZLES, choice, day));
  const progress = $derived(planProgress(PLAN_PUZZLES, done));
  const label = (id: string | undefined) => PLAN_THEMES.find((t) => t.id === id)?.label ?? 'Mix';

  let idx = $state(0);
  let picked = $state<number | null>(null);
  /** hráč vybírá téma (seznam témat místo úlohy) */
  let picking = $state(false);
  let sessionCount = 0;

  // po změně tématu začít první neřešenou úlohou z něj
  $effect.pre(() => {
    void choice;
    untrack(() => {
      idx = Math.max(0, pickPlan(queue, done));
      picked = null;
      picking = false;
    });
  });

  const p = $derived(shuffleOptions(queue[idx] ?? queue[0]));
  const here = $derived(progress[choice]);
  const shapes = $derived(picked !== null ? (p.arrows ?? []).map(([o, d]) => ({ orig: o, dest: d, brush: 'green' })) : []);

  function pick(i: number) {
    if (picked !== null) return;
    picked = i;
    const ok = p.options[i].correct;
    ok ? sound.good() : sound.warn();
    // první pokus se zapisuje zvlášť a už se nepřepisuje – z něj se měří strategie (lib/skills)
    if (recordPlanFirst(p.id, ok)) sendPlanResult(p.id, ok, strengthForStats());
    if (!(p.id in done) || done[p.id] === false) {
      done = { ...done, [p.id]: ok };
      persist('sachmat.plans', done);
    }
    if (++sessionCount === 3) bumpDay('drills');
    recordUse('plany');
  }

  function next() {
    picked = null;
    idx = Math.max(0, pickPlan(queue, done, idx));
  }

  function play() {
    pending.fen = p.fen;
    go('/hra');
  }
  /** odhad síly pro statistiku obtížnosti úloh (jen když už nějaký je) */
  function strengthForStats(): number | undefined {
    const e = estimateRating(levelInput());
    return e.confidence > 0 ? e.rating : undefined;
  }
  void refreshPlanStats();
</script>

{#if picking}
  <section class="pick">
    <a class="back" href="#/trenink">← Trénink</a>
    <h1>Vyber nejlepší plán</h1>
    <p class="muted small">Vyber si téma, nebo nech úlohy namíchat ze všech. U každého vidíš, kolik úloh už máš vyřešených.</p>
    <ul class="themes">
      <li>
        <a class="card theme" class:on={choice === 'mix'} href="#/trenink/plany" onclick={() => (picking = false)}>
          <span class="txt"><strong>Mix</strong><span class="muted small">neřešené úlohy ze všech témat, každý den v jiném pořadí</span></span>
          <span class="count" class:all={progress.mix.solved === progress.mix.total}>{progress.mix.solved} / {progress.mix.total}</span>
        </a>
      </li>
      {#each PLAN_THEMES as t}
        {@const pr = progress[t.id]}
        <li>
          <a class="card theme" class:on={choice === t.id} href="#/trenink/plany/{t.id}" onclick={() => (picking = false)}>
            <span class="txt"><strong>{t.label}</strong><span class="muted small">{t.hint}</span></span>
            <span class="count" class:all={pr.solved === pr.total}>{pr.solved === pr.total ? '✓ ' : ''}{pr.solved} / {pr.total}</span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{:else}
  <section class="plans">
    <div class="board-col">
      <Board fen={p.fen} orientation={p.side === 'w' ? 'white' : 'black'} {shapes} />
    </div>
    <div class="side">
      <a class="back" href="#/trenink">← Trénink</a>
      <h1>Vyber nejlepší plán</h1>
      <p class="muted small topic">
        <span>Téma: <strong>{label(choice)}</strong> · vyřešeno {here.solved} z {here.total}</span>
        <button class="link" onclick={() => (picking = true)}>Změnit téma</button>
      </p>
      <p class="muted small meta">
        {'★'.repeat(p.level)} · Hraješ za {p.side === 'w' ? 'bílého' : 'černého'}.{here.solved === here.total ? ' Tady už máš všechno vyřešené – úlohy si opakuješ.' : ''}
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
          {#if choice === 'mix' && p.theme}
            <p class="muted small">Téma úlohy: <a href="#/trenink/plany/{p.theme}">{label(p.theme)}</a></p>
          {/if}
          <div class="row">
            <button class="primary" onclick={next}>Další úloha →</button>
            <button onclick={play}>Zahrát pozici s trenérem</button>
          </div>
        {/if}
      </div>
    </div>
  </section>
{/if}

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
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    align-content: start;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-lg);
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
    font-size: var(--fs-sm);
  }
  .topic {
    display: flex;
    gap: 0.3rem 0.75rem;
    flex-wrap: wrap;
    align-items: baseline;
    margin: 0;
  }
  .meta {
    margin: 0 0 0.2rem;
  }
  .pick {
    max-width: 40rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .themes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .theme {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
    text-decoration: none;
    color: inherit;
  }
  .theme.on {
    outline: 2px solid var(--c-blue);
  }
  .txt {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .count {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .count.all {
    color: var(--good);
    font-weight: 600;
  }
</style>
