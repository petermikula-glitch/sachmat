<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onMount } from 'svelte';
  import Board from '../components/Board.svelte';
  import { keepAwake } from '../lib/device';
  import { loadBasePuzzles } from '../content/puzzles';
  import { sound } from '../lib/sound';
  import { stats, bumpDay } from '../lib/store.svelte';
  import { remember } from '../lib/tacticornot';
  import { lineEndStats, saveLineEnd } from '../lib/linedrills.svelte';
  import {
    LINEEND_ROUNDS,
    LINEEND_SEEN,
    addLineEndRound,
    lineEndAdvice,
    pickLineEndTasks,
    summarizeLineEnd,
    type LineEndResult,
    type LineEndSummary,
    type LineEndTask,
    type QuestionId,
  } from '../lib/lineend';

  // Cvičení propočtu „Jak to skončí?“: hráč přečte vynucenou variantu, přehraje si ji v hlavě
  // a odpoví na otázky o konečné pozici. Šachovnici s koncem varianty uvidí až po odpovědích.

  type Phase = 'loading' | 'ask' | 'reveal' | 'summary';

  let phase = $state<Phase>('loading');
  let tasks = $state<LineEndTask[]>([]);
  let idx = $state(0);
  let chosen = $state<Partial<Record<QuestionId, string>>>({});
  let step = $state(0);
  let results = $state<LineEndResult[]>([]);
  let summary = $state<LineEndSummary | null>(null);
  let newBest = $state(false);
  let error = $state('');

  const task = $derived<LineEndTask | null>(tasks[idx] ?? null);
  const solver = $derived(task ? (task.fen.split(' ')[1] === 'b' ? 'b' : 'w') : 'w');
  const orientation = $derived<'white' | 'black'>(solver === 'w' ? 'white' : 'black');
  const fen = $derived(task ? (phase === 'reveal' ? task.fens[step] : task.fen) : '8/8/8/8/8/8/8/8 w - - 0 1');
  const lastMove = $derived.by<[string, string] | null>(() => {
    if (!task) return null;
    const u = phase === 'reveal' && step > 0 ? task.moves[step - 1] : task.pre;
    return u ? [u.slice(0, 2), u.slice(2, 4)] : null;
  });
  const allAnswered = $derived(!!task && task.questions.every((q) => chosen[q.id] !== undefined));
  const lineOk = $derived(!!task && task.questions.every((q) => chosen[q.id] === q.correct));

  async function start() {
    error = '';
    phase = 'loading';
    const all = await loadBasePuzzles();
    tasks = pickLineEndTasks(all, stats.puzzleRating, LINEEND_ROUNDS, Math.random, new Set(lineEndStats.seen));
    if (!tasks.length) {
      error = 'Nepodařilo se připravit varianty. Zkus to znovu, až budeš online.';
      return;
    }
    results = [];
    summary = null;
    newBest = false;
    startLine(0);
  }

  function startLine(i: number) {
    idx = i;
    chosen = {};
    step = 0;
    phase = 'ask';
  }

  function pick(q: QuestionId, id: string) {
    if (phase !== 'ask') return;
    chosen = { ...chosen, [q]: id };
  }

  function check() {
    if (!task || !allAnswered) return;
    const answers: LineEndResult['answers'] = {};
    for (const q of task.questions) answers[q.id] = chosen[q.id] === q.correct;
    results = [...results, { answers }];
    step = task.fens.length - 1;
    phase = 'reveal';
    if (lineOk) sound.good();
    else sound.warn();
  }

  function next() {
    if (idx + 1 < tasks.length) startLine(idx + 1);
    else finish();
  }

  function finish() {
    phase = 'summary';
    const s = summarizeLineEnd(results);
    summary = s;
    const r = addLineEndRound(lineEndStats, s, new Date().toISOString());
    let seen = r.stats.seen;
    for (const t of tasks) seen = remember(seen, t.id, LINEEND_SEEN);
    saveLineEnd({ ...r.stats, seen });
    newBest = r.newBest;
    bumpDay('drills');
    recordUse('konec');
  }

  onMount(() => {
    start().catch((e) => (error = (e as Error).message));
  });
  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
  // průběh kola pro lištu dnešního plánu (kolik pozic je hotovo a kolik zbývá)
  $effect(() => {
    reportLive(phase === 'summary' ? tasks.length : idx, phase === 'loading' ? 0 : tasks.length, 'variant');
  });
</script>

<a class="back" href="#/trenink/propocet">← Propočet</a>
<section class="lineend" data-task={task?.id} data-phase={phase}>
  <h1>Jak to skončí?</h1>
  {#if phase !== 'summary'}
    <p class="muted intro">
      Trénuješ vidět konec varianty v hlavě. Přečti tahy, přehraj si je jen v představách a odpověz, jak vypadá pozice na
      konci. Figurami nehýbej – konečnou pozici uvidíš až po odpovědích.
    </p>
  {/if}
  {#if error}
    <p class="bad-text">{error}</p>
    <button onclick={start}>Zkusit znovu</button>
  {:else if phase === 'loading'}
    <p>Připravuji varianty…</p>
  {:else if phase === 'summary' && summary}
    <div class="card">
      <h2>Celá varianta správně: {summary.perfect} z {summary.lines}</h2>
      <p>Správné odpovědi: {summary.correct} z {summary.questions}.</p>
      <ul class="kinds">
        <li>Materiál: {summary.byKind.material.ok} z {summary.byKind.material.n}</li>
        <li>Šach a mat: {summary.byKind.end.ok} z {summary.byKind.end.n}</li>
        {#if summary.byKind.hang.n}<li>Co visí: {summary.byKind.hang.ok} z {summary.byKind.hang.n}</li>{/if}
      </ul>
      <p>{lineEndAdvice(summary)}</p>
      <p class="muted small">
        {newBest ? 'Nový osobní rekord! ' : ''}{lineEndStats.best ? `Rekord: ${lineEndStats.best} z ${LINEEND_ROUNDS}. ` : ''}Dokončená kola:
        {lineEndStats.sessions}.
      </p>
      <button class="primary wide" onclick={start}>Znovu</button>
    </div>
  {:else if task}
    <div class="trainer">
      <div class="board-col">
        <div class="top">
          <span class="chip">Varianta {idx + 1}/{tasks.length}</span>
          <span class="chip turn">{phase === 'reveal' ? (step === task.fens.length - 1 ? 'Konečná pozice' : `Po ${step}. půltahu`) : 'Výchozí pozice'}</span>
        </div>
        <Board {fen} {orientation} movable="none" {lastMove} />
      </div>
      <div class="side">
        <div class="card">
          <p class="who">Na tahu je <strong>{solver === 'w' ? 'bílý' : 'černý'}</strong>. Varianta:</p>
          <p class="line" aria-label="Varianta">
            {#each task.tokens as t, i}
              <span class="ply">
                {#if t.num}<span class="num">{t.num}</span>{/if}
                <span class:cur={phase === 'reveal' && i === step - 1}>{t.san}</span>
              </span>
            {/each}
          </p>
          {#if phase === 'reveal'}
            <div class="replay">
              <button onclick={() => (step = 0)} disabled={step === 0} aria-label="Na začátek">«</button>
              <button onclick={() => (step = Math.max(0, step - 1))} disabled={step === 0} aria-label="O tah zpět">‹</button>
              <button onclick={() => (step = Math.min(task.fens.length - 1, step + 1))} disabled={step >= task.fens.length - 1} aria-label="O tah dál">›</button>
              <button onclick={() => (step = task.fens.length - 1)} disabled={step >= task.fens.length - 1} aria-label="Na konec">»</button>
            </div>
          {/if}
        </div>
        {#each task.questions as q, qi (q.id)}
          {@const mine = chosen[q.id]}
          <fieldset class="card q" data-q={q.id}>
            <legend>{qi + 1}. {q.text}</legend>
            {#if q.hint && phase === 'ask'}<p class="muted small hint">{q.hint}</p>{/if}
            <div class="opts" class:three={q.options.length === 3}>
              {#each q.options as o (o.id)}
                <button
                  class="opt"
                  class:on={mine === o.id && phase === 'ask'}
                  class:right={phase === 'reveal' && o.id === q.correct}
                  class:wrong={phase === 'reveal' && o.id === mine && o.id !== q.correct}
                  aria-pressed={mine === o.id}
                  disabled={phase !== 'ask'}
                  onclick={() => pick(q.id, o.id)}>{o.label}</button
                >
              {/each}
            </div>
            {#if phase === 'reveal'}
              <p class={mine === q.correct ? 'good-text' : 'bad-text'}>{mine === q.correct ? '✓ ' : '✗ '}{q.explain}</p>
            {/if}
          </fieldset>
        {/each}
        {#if phase === 'ask'}
          <button class="primary wide" disabled={!allAnswered} onclick={check}>
            {allAnswered ? 'Ukázat konec varianty' : 'Odpověz na všechny otázky'}
          </button>
        {:else}
          <p class={lineOk ? 'good-text' : 'bad-text'}>
            <strong>{lineOk ? 'Konec varianty jsi viděl přesně.' : 'Na šachovnici je teď konečná pozice – porovnej ji se svou představou.'}</strong>
          </p>
          <button class="primary wide" onclick={next}>{idx + 1 >= tasks.length ? 'Výsledek' : 'Další varianta'}</button>
        {/if}
      </div>
    </div>
  {/if}
  <p class="muted small foot">Varianty jsou řešení úloh z databáze Lichess (CC0).</p>
</section>

<style>
  h1 {
    font-size: var(--fs-lg);
    margin: 0.2rem 0 0.4rem;
  }
  h2 {
    font-size: var(--fs-md);
    margin: 0.2rem 0 0.5rem;
  }
  .intro {
    margin: 0 0 0.75rem;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.4rem;
  }
  p {
    margin: 0 0 0.5rem;
  }
  .who {
    margin-bottom: 0.3rem;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.6rem;
    font-size: var(--fs-md);
    font-weight: 600;
    margin: 0 0 0.3rem;
  }
  .ply {
    white-space: nowrap;
  }
  .num {
    color: var(--muted);
    font-weight: 400;
    margin-right: 0.2rem;
  }
  .cur {
    background: color-mix(in srgb, var(--accent) 30%, transparent);
    border-radius: 4px;
    padding: 0 0.15rem;
  }
  .replay {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  .replay button {
    min-width: 2.9rem;
    min-height: 44px;
    font-size: var(--fs-lg);
    line-height: 1;
  }
  .q {
    margin: 0;
    min-width: 0;
  }
  legend {
    float: left;
    width: 100%;
    padding: 0;
    font-weight: 600;
    margin-bottom: 0.4rem;
  }
  .hint {
    clear: both;
    margin: 0 0 0.4rem;
  }
  .opts {
    clear: both;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }
  .opts.three {
    grid-template-columns: 1fr;
  }
  .opt {
    min-height: 44px;
    padding: 0.45rem 0.6rem;
    line-height: 1.25;
  }
  .opt:disabled {
    opacity: 1;
  }
  .opt.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 22%, var(--panel));
  }
  .opt.right {
    border-color: var(--good);
    background: color-mix(in srgb, var(--good) 16%, var(--panel));
  }
  .opt.wrong {
    border-color: var(--bad);
    background: color-mix(in srgb, var(--bad) 16%, var(--panel));
  }
  .kinds {
    margin: 0 0 0.6rem;
    padding-left: 1.2rem;
  }
  .wide {
    width: 100%;
    min-height: 48px;
    font-size: var(--fs-base);
  }
  .foot {
    margin-top: 1rem;
  }
</style>
