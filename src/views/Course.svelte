<script lang="ts">
  import { untrack } from 'svelte';
  import Diagram from '../components/Diagram.svelte';
  import CoachText from '../components/CoachText.svelte';
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import EvalQuiz from '../components/EvalQuiz.svelte';
  import Icon from '../components/Icon.svelte';
  import { LESSONS, LEVELS, type Lesson } from '../content/curriculum';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { loadPositions, pickFresh, type EvalPosition } from '../content/positions';
  import {
    course,
    isUnlocked,
    isSkipped,
    currentLesson,
    startLesson,
    addPractice,
    recordTest,
    courseProgress,
    selectPuzzles,
  } from '../lib/course.svelte';
  import { seeded, evalStats } from '../lib/drills.svelte';
  import { bumpDay } from '../lib/store.svelte';
  import { recordThemes } from '../lib/training.svelte';

  let { id }: { id?: string } = $props();
  const lesson = $derived<Lesson | undefined>(LESSONS.find((l) => l.id === id));
  const lessonIdx = $derived(lesson ? LESSONS.indexOf(lesson) : -1);
  const nextLesson = $derived(lessonIdx >= 0 ? LESSONS[lessonIdx + 1] : undefined);
  const cur = $derived(currentLesson(LESSONS, course));
  const prog = $derived(courseProgress(LESSONS, course));

  type Phase = 'read' | 'practice' | 'test' | 'result';
  let phase = $state<Phase>('read');
  let puzzles = $state<Puzzle[]>([]);
  let evals = $state<EvalPosition[]>([]);
  let k = $state(0);
  let score = $state(0);
  let loading = $state(false);
  let passed = $state<boolean | null>(null);

  // jen při změně lekce (ne při každé změně stavu kurzu – ten se mění během procvičování)
  $effect(() => {
    const l = lesson;
    untrack(() => {
      phase = 'read';
      puzzles = [];
      evals = [];
      passed = null;
      if (l && isUnlocked(LESSONS, l.id, course)) startLesson(l.id);
    });
  });

  async function practice() {
    if (!lesson || lesson.practice.kind !== 'puzzles') return;
    loading = true;
    const all = await loadPuzzles();
    loading = false;
    const st = course.lessons[lesson.id];
    puzzles = selectPuzzles(all, lesson.practice.themes, lesson.rating, lesson.practice.count, 1000 + (st?.practice ?? 0) * 7 + lessonIdx);
    k = 0;
    score = 0;
    phase = 'practice';
  }

  async function test() {
    if (!lesson) return;
    loading = true;
    const st = course.lessons[lesson.id];
    const seed = 5000 + (st?.tries ?? 0) * 13 + lessonIdx;
    if (lesson.test.kind === 'puzzles') {
      const all = await loadPuzzles();
      // test o něco těžší než procvičování: horní polovina pásma
      const [lo, hi] = lesson.rating;
      puzzles = selectPuzzles(all, lesson.test.themes, [Math.round((lo + hi) / 2) - 50, hi + 50], lesson.test.count, seed);
    } else {
      const pos = await loadPositions();
      evals = pickFresh(pos.eval, new Set(evalStats.seen), lesson.test.count, seeded(seed)).map((x) => x.item);
    }
    loading = false;
    k = 0;
    score = 0;
    passed = null;
    phase = 'test';
  }

  function onPractice(ok: boolean) {
    const p = puzzles[k];
    if (p) recordThemes(p.tags, ok);
    if (ok) score++;
    bumpDay('puzzles');
    if (lesson) addPractice(lesson.id);
  }

  function nextPractice() {
    if (k + 1 < puzzles.length) k++;
    else phase = 'read';
  }

  function onTestPuzzle(ok: boolean) {
    const p = puzzles[k];
    if (p) recordThemes(p.tags, ok);
    if (ok) score++;
  }

  function onTestEval(r: { ok: boolean }) {
    if (r.ok) score++;
  }

  function nextTest() {
    const total = lesson?.test.kind === 'eval' ? evals.length : puzzles.length;
    if (k + 1 < total) {
      k++;
      return;
    }
    if (!lesson) return;
    passed = recordTest(lesson.id, score, lesson.test.pass);
    bumpDay('drills');
    phase = 'result';
  }

  const paragraphs = $derived(lesson ? lesson.text.split(/\n\s*\n/) : []);
  const testTotal = $derived(lesson ? lesson.test.count : 0);
</script>

{#if !lesson}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <h1>Kurz: od pozornosti ke strategii</h1>
    <p>
      {LESSONS.length} lekcí ve {LEVELS.length} úrovních. Každá lekce má výklad s příkladem, procvičování a krátký test – až ho
      splníš, otevře se další lekce. Denní plán vždy navrhne lekci, na které právě jsi.
    </p>
    {#if !course.diagnosis}
      <a class="card cta" href="#/kurz/test">
        <span class="ico"><Icon name="target" size={26} /></span>
        <span><strong>Začni vstupním testem</strong><br /><span class="muted small">15–20 minut. Zjistím, co už umíš, a zařadím tě na správnou úroveň.</span></span>
      </a>
    {:else}
      <p class="small">
        Vstupní test: odhad {course.diagnosis.rating}, začínáš na úrovni {course.diagnosis.level}. Splněno {prog.passed} / {prog.total} lekcí.
        <a href="#/kurz/test">Zopakovat test</a>
      </p>
    {/if}
    {#if cur}
      <a class="card cta" href="#/kurz/{cur.id}">
        <span class="ico"><Icon name="play" size={26} /></span>
        <span><strong>Pokračovat: {cur.title}</strong><br /><span class="muted small">{cur.goal}</span></span>
      </a>
    {/if}
    {#each LEVELS as lv}
      {@const inLevel = LESSONS.filter((l) => l.level === lv.level)}
      {@const passedIn = inLevel.filter((l) => course.lessons[l.id]?.status === 'passed').length}
      <details class="level" open={lv.level === (cur?.level ?? 1)}>
      <summary>
        <h2 class="sec">Úroveň {lv.level}: {lv.title} <span class="muted small">({lv.rating[0]}–{lv.rating[1]})</span></h2>
        <span class="muted small">{passedIn} / {inLevel.length} splněno</span>
      </summary>
      <p class="muted small">{lv.desc}</p>
      <ol class="lessons">
        {#each LESSONS.filter((l) => l.level === lv.level) as l}
          {@const st = course.lessons[l.id]}
          {@const open = isUnlocked(LESSONS, l.id, course)}
          {@const skipped = isSkipped(LESSONS, l.id, course)}
          <li>
            {#if open}
              <a class="card item" class:current={cur?.id === l.id} href="#/kurz/{l.id}">
                <span class="state" class:done={st?.status === 'passed'}>{st?.status === 'passed' ? '✓' : skipped ? '↷' : cur?.id === l.id ? '▶' : '○'}</span>
                <span class="txt"><strong>{LESSONS.indexOf(l) + 1}. {l.title}</strong><span class="muted small">{l.goal}</span></span>
              </a>
            {:else}
              <div class="card item locked" aria-disabled="true">
                <span class="state">🔒</span>
                <span class="txt"><strong>{LESSONS.indexOf(l) + 1}. {l.title}</strong><span class="muted small">Otevře se po splnění předchozí lekce.</span></span>
              </div>
            {/if}
          </li>
        {/each}
      </ol>
      </details>
    {/each}
  </section>
{:else if !isUnlocked(LESSONS, lesson.id, course)}
  <a class="back" href="#/kurz">← Kurz</a>
  <section class="narrow">
    <h1>{lesson.title}</h1>
    <p>Tahle lekce je zatím zamčená. Nejdřív splň test předchozí lekce{cur ? '' : ''}.</p>
    {#if cur}<a class="button primary" href="#/kurz/{cur.id}">Na lekci {cur.title}</a>{/if}
  </section>
{:else if phase === 'practice' && puzzles[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  {#key puzzles[k].id}
    <PuzzleRunner puzzle={puzzles[k]} focus={lesson.practice.kind === 'puzzles' ? lesson.practice.themes : []} onresult={onPractice} onnext={nextPractice} nextLabel={k + 1 < puzzles.length ? 'Další úloha →' : 'Zpět k lekci'}>
      {#snippet header()}
        <p class="muted small">Procvičování · úloha {k + 1} / {puzzles.length} · vyřešeno {score}</p>
      {/snippet}
    </PuzzleRunner>
  {/key}
{:else if phase === 'test' && lesson.test.kind === 'puzzles' && puzzles[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  {#key puzzles[k].id}
    <PuzzleRunner puzzle={puzzles[k]} hints={false} explain={false} onresult={onTestPuzzle} onnext={nextTest} nextLabel={k + 1 < puzzles.length ? 'Další →' : 'Vyhodnotit test'}>
      {#snippet header()}
        <p class="muted small">Test · {k + 1} / {puzzles.length} · ke splnění {lesson.test.pass} správně · bez nápověd</p>
      {/snippet}
    </PuzzleRunner>
  {/key}
{:else if phase === 'test' && lesson.test.kind === 'eval' && evals[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  <p class="muted small">Test · {k + 1} / {evals.length} · ke splnění {lesson.test.pass} dobrých odhadů</p>
  {#key evals[k].fen}
    <EvalQuiz fen={evals[k].fen} cp={evals[k].cp} best={evals[k].best} onresult={onTestEval} onnext={nextTest} nextLabel={k + 1 < evals.length ? 'Další →' : 'Vyhodnotit test'} />
  {/key}
{:else}
  <a class="back" href="#/kurz">← Kurz</a>
  <article class="lesson">
    <p class="muted small">Úroveň {lesson.level} · lekce {lessonIdx + 1} / {LESSONS.length}</p>
    <h1>{lesson.title}</h1>
    <p class="goal"><strong>Cíl:</strong> {lesson.goal}</p>

    {#if phase === 'result'}
      <div class="card result" class:ok={passed}>
        <h2>{passed ? '✓ Test splněn!' : 'Test zatím nesplněn'}</h2>
        <p>Správně {score} z {testTotal} (potřeba {lesson.test.pass}).</p>
        {#if passed}
          {#if nextLesson}
            <div class="row"><a class="button primary" href="#/kurz/{nextLesson.id}">Další lekce: {nextLesson.title} →</a></div>
          {:else}
            <p>Prošel jsi celým kurzem. Gratuluji! 🎉</p>
          {/if}
        {:else}
          <p class="muted small">Projdi si znovu výklad, vyřeš pár úloh v procvičování a zkus test znovu – úlohy budou jiné.</p>
        {/if}
      </div>
    {/if}

    {#each paragraphs as p}<CoachText text={p} />{/each}

    <div class="example">
      <Diagram fen={lesson.example.fen} line={lesson.example.moves} caption={lesson.example.caption} orientation={lesson.example.orientation} play />
    </div>

    <div class="card">
      <h2>Postup v partii</h2>
      <ol class="steps">{#each lesson.steps as s}<CoachText tag="li" text={s} />{/each}</ol>
      {#if lesson.read}<p class="small">Víc v knížce: <a href="#/knizka/{lesson.read.chapter}">{lesson.read.label}</a></p>{/if}
    </div>

    <div class="actions">
      {#if lesson.practice.kind === 'puzzles'}
        <button disabled={loading} onclick={practice}>🧩 Procvičit ({lesson.practice.count} úloh){course.lessons[lesson.id]?.practice ? ` · vyřešeno ${course.lessons[lesson.id].practice}` : ''}</button>
      {:else}
        <a class="button" href={lesson.practice.href}>🧩 {lesson.practice.label}</a>
        <span class="muted small">{lesson.practice.note}</span>
      {/if}
      <button class="primary" disabled={loading} onclick={test}>
        📝 {course.lessons[lesson.id]?.status === 'passed' ? 'Test znovu' : 'Test'} ({lesson.test.count} {lesson.test.kind === 'eval' ? 'pozic' : 'úloh'}, splnit {lesson.test.pass})
      </button>
      {#if loading}<span class="muted small">Načítám…</span>{/if}
    </div>
  </article>
{/if}

<style>
  .sec {
    margin: 0;
    font-size: 1.1rem;
  }
  .level {
    margin-top: 1rem;
  }
  .level > summary {
    cursor: pointer;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
    padding: 0.4rem 0;
    border-bottom: 1px solid color-mix(in srgb, var(--muted) 30%, transparent);
  }
  .level > summary::-webkit-details-marker {
    display: none;
  }
  .level > summary::after {
    content: '▾';
    margin-left: auto;
    color: var(--muted);
  }
  .level[open] > summary::after {
    transform: rotate(180deg);
  }
  .lessons {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0 0;
    display: grid;
    gap: 0.45rem;
  }
  .item {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    text-decoration: none;
    color: inherit;
  }
  .item.current {
    border-color: var(--accent);
  }
  .item.locked {
    opacity: 0.6;
  }
  .txt {
    display: grid;
  }
  .state {
    width: 1.8rem;
    text-align: center;
    font-size: 1.2rem;
    flex: none;
  }
  .state.done {
    color: var(--good);
  }
  .cta {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    text-decoration: none;
    color: inherit;
    border-color: var(--accent);
  }
  .ico {
    color: var(--accent);
    flex: none;
  }
  .lesson {
    max-width: 44rem;
    margin: 0 auto;
    display: grid;
    gap: 0.6rem;
  }
  .lesson h1 {
    margin: 0;
  }
  .goal {
    margin: 0;
  }
  .example {
    max-width: 30rem;
  }
  .steps {
    padding-left: 1.3rem;
    margin: 0.3rem 0;
  }
  .steps :global(li + li) {
    margin-top: 0.3rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .result.ok {
    border-color: var(--good);
  }
  h2 {
    margin: 0 0 0.3rem;
  }
</style>
