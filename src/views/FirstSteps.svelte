<script lang="ts">
  // První kroky: jedna figura na šachovnici a úkol „dojdi na hvězdy“ / „seber soupeřovy figury“.
  // Pro úplné začátečníky – učí, jak se která figura pohybuje a jak bere (lib/firstSteps).
  import Board from '../components/Board.svelte';
  import type { Square } from 'chess.js';
  import { persist, bumpDay, go } from '../lib/store.svelte';
  import { kv } from '../lib/kv';
  import { sound } from '../lib/sound';
  import { STEP_UNITS, STEP_TASKS, nextStep, pieceNow, startState, stepDone, stepFen, stepMove, stepMoves, stepRating, unitDone, type StepProgress, type StepTask } from '../lib/firstSteps';

  /** id úlohy z adresy (#/prvni-kroky/<id>); bez něj přehled */
  let { id }: { id?: string } = $props();

  let progress = $state<StepProgress>(
    (() => {
      try {
        return JSON.parse(kv.getItem('sachmat.firstSteps') ?? '{}');
      } catch {
        return {};
      }
    })(),
  );

  const task = $derived(id ? STEP_TASKS.find((t) => t.id === id) : undefined);
  const unit = $derived(task ? STEP_UNITS.find((u) => u.tasks.includes(task)) : undefined);
  let s = $state(startState(STEP_TASKS[0]));
  let wrong = $state(false);
  let rating = $state<1 | 2 | 3 | null>(null);
  let counted = false;

  $effect.pre(() => {
    if (!task) return;
    s = startState(task);
    wrong = false;
    rating = null;
  });

  const enemySet = $derived(new Set(Object.keys(s.enemies)));
  /** kam figura teď může – jako nápověda se ukazuje u první úlohy každé figury a po špatném ťuknutí */
  const legal = $derived(task ? stepMoves(pieceNow(task, s), s.at, enemySet) : []);
  const showLegal = $derived(!!task && rating === null && (wrong || unit?.tasks[0] === task));
  const shapes = $derived(showLegal ? legal.map((sq) => ({ orig: sq, brush: 'green' })) : []);
  const next = $derived(task ? STEP_TASKS[STEP_TASKS.indexOf(task) + 1] : undefined);
  const allDone = $derived(nextStep(progress) === null);

  function tap(sq: Square) {
    if (!task || rating !== null) return;
    if (sq === s.at) return;
    const n = stepMove(task, s, sq);
    if (!n) {
      wrong = true;
      sound.warn();
      return;
    }
    wrong = false;
    const took = sq in s.enemies;
    s = n;
    took ? sound.capture() : sound.move();
    if (stepDone(s)) finish(task);
  }

  function finish(t: StepTask) {
    rating = stepRating(t, s.moves);
    sound.good();
    if ((progress[t.id] ?? 0) < rating) {
      progress = { ...progress, [t.id]: rating };
      persist('sachmat.firstSteps', progress);
    }
    // jedna dokončená jednotka (figura) se počítá jako cvičení dne
    if (!counted && unit && unitDone(unit, progress)) {
      counted = true;
      bumpDay('drills');
    }
  }

  function retry() {
    if (!task) return;
    s = startState(task);
    wrong = false;
    rating = null;
  }

  const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const PIECE_WORD = { r: 'věží', b: 'střelcem', q: 'dámou', n: 'jezdcem', k: 'králem', p: 'pěšcem' } as const;
</script>

{#if task && unit}
  <section class="steps-play">
    <div class="board-col">
      <Board fen={stepFen(task, s)} marked={s.stars} {shapes} coordinates onselect={tap} />
    </div>
    <div class="side">
      <a class="back" href="#/prvni-kroky">← První kroky</a>
      <p class="muted small">{unit.title} · úloha {unit.tasks.indexOf(task) + 1} z {unit.tasks.length}</p>
      <div class="card">
        {#if rating === null}
          <h1>{task.text}</h1>
          <p class="muted">{unit.rule}</p>
          <p class="small" aria-live="polite" data-testid="step-status">
            {#if wrong}
              <strong class="bad">Sem {PIECE_WORD[pieceNow(task, s)]} nemůžeš.</strong> Zelené kroužky ukazují, kam to jde.
            {:else}
              Ťukni na pole, kam chceš táhnout. Tahů: {s.moves}.
            {/if}
          </p>
          {#if s.promoted}<p class="small"><strong>Pěšec se proměnil v dámu.</strong></p>{/if}
        {:else}
          <h1 data-testid="step-done">Hotovo! <span class="rating" aria-label="{rating} ze 3 hvězdiček">{stars(rating)}</span></h1>
          <p>
            {s.moves === task.best ? `Na ${s.moves === 1 ? 'jeden tah' : `${s.moves} tahy`} – líp to nejde.` : `Zvládl jsi to na ${s.moves} tahů; jde to na ${task.best}.`}
          </p>
          <div class="row">
            {#if next}
              <a class="button primary" href="#/prvni-kroky/{next.id}">Další úloha →</a>
            {:else}
              <a class="button primary" href="#/prvni-kroky">Hotovo – zpět na přehled</a>
            {/if}
            {#if rating < 3}<button onclick={retry}>Zkusit znovu</button>{/if}
          </div>
        {/if}
      </div>
      {#if rating === null && s.moves > 0}<button class="link" onclick={retry}>Začít úlohu znovu</button>{/if}
    </div>
  </section>
{:else}
  <section class="narrow steps">
    <a class="back" href="#/trenink">← Trénink</a>
    <h1>První kroky</h1>
    <p class="muted">
      Pro ty, kdo šachy teprve poznávají. Jedna figura na šachovnici a jednoduchý úkol: dojdi na hvězdu, seber soupeřovu figuru. Za pár minut víš,
      jak se která figura pohybuje.
    </p>
    {#if allDone}
      <div class="card" data-testid="steps-all">
        <strong>Umíš táhnout všemi figurami. 🎉</strong>
        <p class="small">Teď si zkus mat jedním tahem nebo první partii s trenérem proti nejslabšímu soupeři.</p>
        <div class="row">
          <a class="button primary" href="#/ulohy?filtr=mat1">Mat jedním tahem</a>
          <button onclick={() => go('/hra?rezim=trener')}>První partie</button>
        </div>
      </div>
    {:else}
      {@const n = nextStep(progress)!}
      <a class="card cta" href="#/prvni-kroky/{n.id}" data-testid="steps-next">
        <strong>{Object.keys(progress).length ? 'Pokračovat' : 'Začít'}: {STEP_UNITS.find((u) => u.tasks.includes(n))?.title}</strong>
        <span class="muted small">{n.text}</span>
      </a>
    {/if}
    <ul class="units">
      {#each STEP_UNITS as u (u.piece)}
        {@const done = u.tasks.filter((t) => (progress[t.id] ?? 0) > 0).length}
        <li class="card">
          <div class="uh">
            <strong>{unitDone(u, progress) ? '✓ ' : ''}{u.title}</strong>
            <span class="muted small">{done} / {u.tasks.length}</span>
          </div>
          <p class="muted small">{u.rule}</p>
          <div class="tasks">
            {#each u.tasks as t, i (t.id)}
              <a class="chip" class:done={(progress[t.id] ?? 0) > 0} href="#/prvni-kroky/{t.id}" aria-label="{u.title}, úloha {i + 1}">
                {i + 1}{#if progress[t.id]}<span class="rating small"> {stars(progress[t.id])}</span>{/if}
              </a>
            {/each}
          </div>
        </li>
      {/each}
    </ul>
    <p class="muted small">Šach, mat, rošáda a další pravidla přijdou v dalších krocích.</p>
  </section>
{/if}

<style>
  .steps-play {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .steps-play {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    gap: 0.4rem;
    align-content: start;
  }
  h1 {
    margin: 0 0 0.3rem;
    font-size: 1.3rem;
  }
  .steps {
    display: grid;
    gap: 0.8rem;
  }
  .cta {
    display: grid;
    gap: 0.2rem;
    text-decoration: none;
    color: inherit;
    border-color: var(--accent);
  }
  .units {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.6rem;
  }
  .uh {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .tasks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .tasks .chip {
    min-width: 2.75rem;
    min-block-size: 44px;
    display: inline-grid;
    grid-auto-flow: column;
    place-items: center;
    text-decoration: none;
    color: inherit;
  }
  .tasks .chip.done {
    border-color: var(--good);
  }
  .rating {
    color: var(--accent);
    letter-spacing: 0.05em;
  }
  .bad {
    color: var(--bad);
  }
</style>
