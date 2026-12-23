<script lang="ts">
  import Illustration from '../components/Illustration.svelte';
  // První kroky: jedna figura na šachovnici a úkol „dojdi na hvězdy“ / „seber soupeřovy figury“.
  // Pro úplné začátečníky – učí, jak se která figura pohybuje a jak bere (lib/firstSteps).
  import { untrack } from 'svelte';
  import Board from '../components/Board.svelte';
  import type { Square } from 'chess.js';
  import { persist, bumpDay, go, settings, saveSettings } from '../lib/store.svelte';
  import { kv } from '../lib/kv';
  import { sound } from '../lib/sound';
  import RulePlay from '../components/RulePlay.svelte';
  import { RULE_UNITS, SPECIAL_UNITS, NOTATION_UNITS, RULE_TASKS, examTasks, unitOfTask, EXAM_SIZE, EXAM_PASS, type RuleTask } from '../lib/firstRules';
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
  /** úloha na pravidla (šach, mat, pat) – druhá část prvních kroků */
  const rule = $derived(id ? RULE_TASKS.find((t) => t.id === id) : undefined);
  const ALL_RULE_UNITS = [...RULE_UNITS, ...SPECIAL_UNITS, ...NOTATION_UNITS];
  const ruleUnit = $derived(rule ? ALL_RULE_UNITS.find((u) => u.tasks.includes(rule)) : undefined);
  let ruleDone = $state(false);
  $effect.pre(() => {
    void id;
    ruleDone = false;
  });
  /** všechny úlohy za sebou: nejdřív tahy figur, potom pravidla */
  const ORDER = [...STEP_TASKS.map((t) => t.id), ...RULE_TASKS.map((t) => t.id)];
  const nextId = $derived(id ? ORDER[ORDER.indexOf(id) + 1] : undefined);
  const next = $derived(nextId ? { id: nextId } : undefined);
  const firstOpen = $derived(ORDER.find((x) => !(progress[x] > 0)));
  const allDone = $derived(!firstOpen);
  const titleOf = (x: string) => STEP_UNITS.find((u) => u.tasks.some((t) => t.id === x))?.title ?? ALL_RULE_UNITS.find((u) => u.tasks.some((t) => t.id === x))?.title ?? '';
  const textOf = (x: string) => STEP_TASKS.find((t) => t.id === x)?.text ?? RULE_TASKS.find((t) => t.id === x)?.text ?? '';

  // ---- závěrečná zkouška: 15 úloh napříč okruhy, počítají se odpovědi napoprvé ----
  let exam = $state.raw<RuleTask[]>([]);
  let examRun = $state(0);
  let examK = $state(0);
  let examOk = $state(0);
  let examAnswered = $state(false);
  let examDone = $state(false);
  let examMissed = $state<string[]>([]);
  function startExam() {
    exam = examTasks();
    examRun++;
    examK = 0;
    examOk = 0;
    examAnswered = false;
    examDone = false;
    examMissed = [];
  }
  $effect.pre(() => {
    if (id === 'zkouska' && !exam.length) untrack(startExam);
  });
  function onExam(firstTry: boolean) {
    examAnswered = true;
    if (firstTry) examOk++;
    else {
      const u = unitOfTask(exam[examK].id)?.title;
      if (u && !examMissed.includes(u)) examMissed = [...examMissed, u];
    }
  }
  function examNext() {
    examAnswered = false;
    if (examK + 1 < EXAM_SIZE) {
      examK++;
      return;
    }
    examDone = true;
    // nejlepší výsledek zkoušky se ukládá k postupu Prvních kroků (klíč „zkouska“ = počet napoprvé)
    if ((progress.zkouska ?? 0) < examOk) {
      progress = { ...progress, zkouska: examOk };
      persist('sachmat.firstSteps', progress);
    }
    if (examOk >= EXAM_PASS) bumpDay('drills');
  }

  function onRule(firstTry: boolean) {
    if (!rule) return;
    ruleDone = true;
    const r = firstTry ? 3 : 1;
    if ((progress[rule.id] ?? 0) < r) {
      progress = { ...progress, [rule.id]: r };
      persist('sachmat.firstSteps', progress);
    }
    if (!counted && ruleUnit && ruleUnit.tasks.every((t) => (progress[t.id] ?? 0) > 0)) {
      counted = true;
      bumpDay('drills');
    }
  }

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

  /** první partie: s trenérem, proti nejslabšímu soupeři stylu „Počítač“, se Strážcem i u obyčejných chyb */
  function firstGame() {
    settings.level = 0;
    settings.opponentStyle = 'engine';
    settings.guard = 'mistake';
    saveSettings();
    // partie ukáže živý seznam tří zásad zahájení (components/OpeningChecklist)
    localStorage.setItem('sachmat.firstGame', '1');
    go('/hra?rezim=trener');
  }

  const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const PIECE_WORD = { r: 'věží', b: 'střelcem', q: 'dámou', n: 'jezdcem', k: 'králem', p: 'pěšcem' } as const;
</script>

{#if id === 'zkouska'}
  <a class="back" href="#/prvni-kroky">← První kroky</a>
  {#if examDone}
    <div class="card exam-result" data-testid="exam-result">
      <h1>{examOk >= EXAM_PASS ? 'Zkouška splněna! 🎉' : 'Ještě to chce doladit'}</h1>
      <p><strong>{examOk} z {EXAM_SIZE}</strong> napoprvé. Ke splnění je potřeba {EXAM_PASS}.</p>
      {#if examMissed.length}
        <p>Zopakuj si: {examMissed.join(', ')}.</p>
      {/if}
      <div class="row">
        {#if examOk >= EXAM_PASS}
          <button class="primary" onclick={firstGame}>Zahrát první partii</button>
        {/if}
        <button class:primary={examOk < EXAM_PASS} onclick={startExam}>Zkusit znovu</button>
        <a class="button" href="#/prvni-kroky">Zpět na přehled</a>
      </div>
    </div>
  {:else if exam[examK]}
    <p class="muted small" data-testid="exam-progress">Závěrečná zkouška · úloha {examK + 1} z {EXAM_SIZE} · napoprvé zatím {examOk}</p>
    {#key examRun + ':' + examK}
      <RulePlay task={exam[examK]} ondone={onExam} />
    {/key}
    {#if examAnswered}
      <div class="row after"><button class="primary" onclick={examNext}>{examK + 1 < EXAM_SIZE ? 'Další úloha →' : 'Vyhodnotit zkoušku'}</button></div>
    {/if}
  {/if}
{:else if rule && ruleUnit}
  <a class="back" href="#/prvni-kroky">← První kroky</a>
  <p class="muted small">{ruleUnit.title} · úloha {ruleUnit.tasks.indexOf(rule) + 1} z {ruleUnit.tasks.length} · <span>{ruleUnit.rule}</span></p>
  {#key rule.id}
    <RulePlay task={rule} ondone={onRule} />
  {/key}
  {#if ruleDone}
    <div class="row after">
      {#if next}
        <a class="button primary" href="#/prvni-kroky/{next.id}">Další úloha →</a>
      {:else}
        <a class="button primary" href="#/prvni-kroky">Hotovo – zpět na přehled</a>
      {/if}
    </div>
  {/if}
{:else if task && unit}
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
        <strong>První kroky máš za sebou. 🎉</strong>
        <p class="small">Znáš tahy figur i pravidla. Teď si zahraj první partii s trenérem – tři zásady na ni najdeš dole.</p>
        <div class="row">
          <button class="primary" onclick={firstGame}>Zahrát první partii</button>
          <a class="button" href="#/ulohy?filtr=mat1">Úlohy: mat jedním tahem</a>
        </div>
      </div>
    {:else}
      <a class="card cta" href="#/prvni-kroky/{firstOpen}" data-testid="steps-next">
        <strong>{Object.keys(progress).length ? 'Pokračovat' : 'Začít'}: {titleOf(firstOpen!)}</strong>
        <span class="muted small">{textOf(firstOpen!)}</span>
      </a>
    {/if}
    <div class="scene"><Illustration name="kroky-figury" size={120} decorative eager /></div>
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
    {#each [{ title: 'Šach, mat a pat', units: RULE_UNITS, art: 'kroky-pravidla' as const }, { title: 'Zvláštní tahy a hodnota figur', units: SPECIAL_UNITS, art: 'kroky-zvlastni' as const }, { title: 'Šachovnice, zápis a remízy', units: NOTATION_UNITS, art: 'kroky-zapis' as const }] as part (part.title)}
    <h2>{part.title}</h2>
    <div class="scene"><Illustration name={part.art} size={110} decorative /></div>
    <ul class="units">
      {#each part.units as u (u.id)}
        {@const done = u.tasks.filter((t) => (progress[t.id] ?? 0) > 0).length}
        <li class="card">
          <div class="uh">
            <strong>{done === u.tasks.length ? '✓ ' : ''}{u.title}</strong>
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
    {/each}
    <h2>Závěrečná zkouška</h2>
    <div class="card" data-testid="exam-card">
      {#if (progress.zkouska ?? 0) >= EXAM_PASS}<div class="scene"><Illustration name="kroky-diplom" size={120} alt="Svinutý diplom se zlatou pečetí" /></div>{/if}
      <p>{EXAM_SIZE} úloh ze všeho, co ses tu naučil: šach a mat, zvláštní tahy, hodnota figur, názvy polí a zápis. Ke splnění je potřeba {EXAM_PASS} napoprvé.</p>
      {#if progress.zkouska}<p class="muted small">Tvůj nejlepší výsledek: {progress.zkouska} z {EXAM_SIZE}{progress.zkouska >= EXAM_PASS ? ' – splněno ✓' : ''}.</p>{/if}
      <a class="button" class:primary={allDone && (progress.zkouska ?? 0) < EXAM_PASS} href="#/prvni-kroky/zkouska">Spustit zkoušku</a>
    </div>

    <h2>První partie</h2>
    <div class="card first-game" data-testid="first-game">
      <p>Až budeš vědět, jak figury chodí, zahraj si partii s trenérem proti nejslabšímu soupeři. Stačí se držet tří zásad:</p>
      <ol>
        <li><strong>Pěšcem do středu.</strong> Začni tahem e4 nebo d4.</li>
        <li><strong>Vyveď jezdce a střelce.</strong> Každou figurou táhni v zahájení jen jednou.</li>
        <li><strong>Udělej rošádu.</strong> Král bude v bezpečí a věž se zapojí do hry.</li>
      </ol>
      <p class="muted small">Trenér tě zastaví, když budeš chtít nechat figuru zadarmo, a poradí, když si nebudeš vědět rady.</p>
      <button class="primary" onclick={firstGame}>Zahrát první partii</button>
    </div>
  </section>
{/if}

<style>
  .scene {
    display: grid;
    justify-items: center;
    margin-block: 0.2rem 0.5rem;
  }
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
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    align-content: start;
  }
  h1 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-lg);
  }
  .steps {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
  }
  .steps h2 {
    margin: 0.4rem 0 0;
    font-size: var(--fs-md);
  }
  .first-game ol {
    margin: 0.4rem 0;
    padding-left: 1.3rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
  }
  .after {
    margin-top: 0.75rem;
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
    grid-template-columns: minmax(0, 1fr);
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
