<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { untrack } from 'svelte';
  import Diagram from '../components/Diagram.svelte';
  import CoachText from '../components/CoachText.svelte';
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import EvalQuiz from '../components/EvalQuiz.svelte';
  import { stageOfLesson } from '../lib/path';
  import DefendQuiz from '../components/DefendQuiz.svelte';
  import { DEFEND_TASKS, type DefendTask } from '../content/defendTest';
  import PlanQuiz from '../components/PlanQuiz.svelte';
  import { PLAN_PUZZLES, type PlanPuzzle } from '../content/plans';
  import { masterPlansFor, planById } from '../lib/planLike';
  import type { StructureId } from '../lib/structures';
  import Icon from '../components/Icon.svelte';
  import Illustration from '../components/Illustration.svelte';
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
    awaitingConfirm,
    type TestOutcome,
    recordReview,
    courseProgress,
    selectPuzzles,
    DIAG_MINUTES,
  } from '../lib/course.svelte';
  import { plural, pokusy, ulohy } from '../lib/plural';
  import { reviewDueDate, REVIEW_COUNT, REVIEW_PASS, REVIEW_GAPS } from '../lib/teacher';
  import { today } from '../lib/store.svelte';
  import { seeded, evalStats } from '../lib/drills.svelte';
  import { bumpDay } from '../lib/store.svelte';
  import { notePlan } from '../lib/planDay.svelte';
  import { recordThemes } from '../lib/training.svelte';
  import { getResume, setResume, clearResume, agoText } from '../lib/resume.svelte';

  let { id, sub }: { id?: string; sub?: string } = $props();
  const lesson = $derived<Lesson | undefined>(LESSONS.find((l) => l.id === id));
  const lessonIdx = $derived(lesson ? LESSONS.indexOf(lesson) : -1);
  /** stupeň Cesty, do kterého lekce patří (kurz má části, Cesta stupně) */
  const lessonStage = $derived(lesson ? stageOfLesson(lesson.id) : undefined);
  const st0 = $derived(lesson ? course.lessons[lesson.id] : undefined);
  const nextLesson = $derived(lessonIdx >= 0 ? LESSONS[lessonIdx + 1] : undefined);
  const cur = $derived(currentLesson(LESSONS, course));
  const prog = $derived(courseProgress(LESSONS, course));

  type Phase = 'read' | 'practice' | 'test' | 'result' | 'review' | 'reviewResult';
  let phase = $state<Phase>('read');
  let puzzles = $state<Puzzle[]>([]);
  let evals = $state<EvalPosition[]>([]);
  /** test ze strategických úloh „Vyber nejlepší plán“ */
  let plans = $state<PlanPuzzle[]>([]);
  let defs = $state<DefendTask[]>([]);
  let k = $state(0);
  let score = $state(0);
  let loading = $state(false);
  let passed = $state<boolean | null>(null);
  /** výsledek testu: první úspěch (čeká na potvrzení jindy), splněno, nebo nesplněno */
  let outcome = $state<TestOutcome | null>(null);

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

  // ---------- rozdělané procvičování / test: ukládá se po každé úloze ----------
  interface Saved {
    phase: 'practice' | 'test';
    ids: string[];
    evals?: EvalPosition[];
    /** id strategických úloh testu */
    plans?: string[];
    /** id úloh na obranu */
    defs?: string[];
    k: number;
    score: number;
  }
  const rkey = $derived(lesson ? `lesson:${lesson.id}` : '');
  const saved = $derived(rkey ? getResume<Saved>(rkey) : null);
  const savedTotal = $derived(saved ? (saved.defs?.length ?? saved.plans?.length ?? saved.evals?.length ?? saved.ids.length) : 0);

  function saveProg(nextK: number) {
    if (!lesson || (phase !== 'practice' && phase !== 'test')) return;
    setResume(rkey, {
      phase,
      ids: puzzles.map((p) => p.id),
      evals: phase === 'test' && lesson.test.kind === 'eval' ? $state.snapshot(evals) : undefined,
      plans: phase === 'test' && lesson.test.kind === 'plans' ? plans.map((x) => x.id) : undefined,
      defs: phase === 'test' && lesson.test.kind === 'defend' ? defs.map((x) => x.id) : undefined,
      k: nextK,
      score,
    });
  }

  async function resumeSaved() {
    const sv = saved;
    if (!lesson || !sv) return;
    if (sv.defs?.length) {
      defs = sv.defs.map((id) => DEFEND_TASKS.find((x) => x.id === id)).filter((x): x is DefendTask => !!x);
      if (defs.length !== sv.defs.length) {
        clearResume(rkey);
        return;
      }
      puzzles = [];
      evals = [];
      plans = [];
    } else if (sv.plans?.length) {
      plans = sv.plans.map((id) => planById(id)).filter((x): x is PlanPuzzle => !!x);
      if (plans.length !== sv.plans.length) {
        clearResume(rkey);
        return;
      }
      puzzles = [];
      evals = [];
    } else if (sv.evals?.length) {
      evals = sv.evals;
      puzzles = [];
    } else {
      loading = true;
      const all = await loadPuzzles();
      loading = false;
      const byId = new Map(all.map((p) => [p.id, p]));
      const list = sv.ids.map((i) => byId.get(i)).filter((p): p is Puzzle => !!p);
      if (list.length !== sv.ids.length) {
        clearResume(rkey);
        return;
      }
      puzzles = list;
    }
    score = sv.score;
    passed = null;
    phase = sv.phase;
    const total = sv.defs?.length ?? sv.plans?.length ?? sv.evals?.length ?? sv.ids.length;
    if (sv.k >= total) {
      // poslední úloha už byla zodpovězená – rovnou vyhodnotíme
      k = total - 1;
      if (sv.phase === 'test') nextTest();
      else nextPractice();
    } else k = sv.k;
  }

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
    saveProg(0);
  }

  /**
   * Strategické úlohy na témata lekce: nejdřív ty, které hráč ještě neřešil (cvičení „Vyber plán“ si výsledky
   * pamatuje), pak ostatní; pořadí podle semínka – další pokus dostane jiné.
   */
  function pickPlans(themes: string[], count: number, seed: number, structures?: StructureId[]): PlanPuzzle[] {
    let done: Record<string, boolean> = {};
    try {
      done = JSON.parse(localStorage.getItem('sachmat.plans') ?? '{}');
    } catch {
      /* bez výsledků */
    }
    const rnd = seeded(seed);
    // strategické lekce části 4 se zkoušejí na pozicích z velmistrovských partií (podle pěšcové struktury)
    const source = structures?.length ? masterPlansFor(structures) : PLAN_PUZZLES.filter((x) => x.theme && themes.includes(x.theme));
    const pool = source
      .map((x) => ({ x, r: rnd() }))
      .sort((a, b) => Number(a.x.id in done) - Number(b.x.id in done) || a.r - b.r);
    return pool.slice(0, count).map((o) => o.x);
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
    } else if (lesson.test.kind === 'plans') {
      plans = pickPlans(lesson.test.themes, lesson.test.count, seed, lesson.test.structures);
    } else if (lesson.test.kind === 'defend') {
      // pořadí podle semínka – další pokus dostane jiné pozice; půl střední hra, půl koncovka
      const rnd = seeded(seed);
      const mix = (ph: string) => DEFEND_TASKS.filter((x) => x.phase === ph).map((x) => ({ x, r: rnd() })).sort((a, b) => a.r - b.r).map((o) => o.x);
      const [mid, end] = [mix('stredni'), mix('koncovka')];
      const half = Math.ceil(lesson.test.count / 2);
      defs = [...mid.slice(0, half), ...end.slice(0, lesson.test.count - half), ...mid.slice(half), ...end.slice(lesson.test.count - half)].slice(0, lesson.test.count);
    } else {
      const pos = await loadPositions();
      evals = pickFresh(pos.eval, new Set(evalStats.seen), lesson.test.count, seeded(seed)).map((x) => x.item);
    }
    loading = false;
    k = 0;
    score = 0;
    passed = null;
    phase = 'test';
    saveProg(0);
  }

  function onPractice(ok: boolean) {
    const p = puzzles[k];
    if (p) recordThemes(p.tags, ok);
    if (ok) score++;
    bumpDay('puzzles');
    recordUse('kurz');
    if (lesson) addPractice(lesson.id);
    saveProg(k + 1);
  }

  function nextPractice() {
    if (k + 1 < puzzles.length) k++;
    else {
      clearResume(rkey);
      phase = 'read';
    }
  }

  // ---- opakování splněné lekce (3, 10 a 30 dní po splnění) ----
  const reviewDue = $derived(lesson ? reviewDueDate(course.lessons[lesson.id]) : null);
  const reviewNow = $derived(!!reviewDue && reviewDue <= today());
  const reviewsDone = $derived(lesson ? (course.lessons[lesson.id]?.reviews?.length ?? 0) : 0);
  let reviewOk = $state<boolean | null>(null);
  /**
   * Hráč přišel z kroku denního plánu „Zopakuj lekci“ a dnes ji ještě neopakoval. Opakování se pak nabídne, i když
   * lekce podle data na řadě není: plán dne se přes den nemění, a když opakování mezitím zapsalo druhé zařízení
   * (nebo se posunul termín), odkaz z plánu jen otevřel výklad – hráč dělal procvičování a krok zůstal nesplněný.
   */
  const reviewedToday = $derived(!!lesson && (!!course.lessons[lesson.id]?.reviews?.includes(today()) || course.lessons[lesson.id]?.reviewFail === today()));
  const reviewAsked = $derived(sub === 'opakovani' && !!lesson && course.lessons[lesson.id]?.status === 'passed' && !reviewedToday);

  /** témata úloh lekce pro opakování; lekce bez úloh (hodnocení pozice) se opakuje odhady pozic */
  function reviewThemes(l: Lesson): string[] | null {
    if (l.test.kind === 'puzzles') return l.test.themes;
    if (l.practice.kind === 'puzzles') return l.practice.themes;
    return null;
  }

  let reviewErr = $state('');
  async function startReview() {
    if (!lesson) return;
    loading = true;
    reviewErr = '';
    const seed = 9000 + reviewsDone * 17 + lessonIdx;
    const themes = reviewThemes(lesson);
    try {
      if (themes) {
        const all = await loadPuzzles();
        puzzles = selectPuzzles(all, themes, lesson.rating, REVIEW_COUNT, seed);
        evals = [];
      } else {
        const pos = await loadPositions();
        evals = pickFresh(pos.eval, new Set(evalStats.seen), REVIEW_COUNT, seeded(seed)).map((x) => x.item);
        puzzles = [];
      }
    } catch {
      puzzles = [];
      evals = [];
    } finally {
      loading = false;
    }
    if (!puzzles.length && !evals.length) {
      // bez připojení se úlohy nenačetly (nebo žádné nejsou) – zůstat u výkladu s vysvětlením
      reviewErr = 'Úlohy k opakování se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.';
      phase = 'read';
      return;
    }
    k = 0;
    score = 0;
    reviewOk = null;
    phase = 'review';
  }

  function onReviewPuzzle(ok: boolean) {
    const p = puzzles[k];
    if (p) recordThemes(p.tags, ok);
    if (ok) score++;
    bumpDay('puzzles');
    recordUse('kurz');
  }

  function nextReview() {
    const total = puzzles.length || evals.length;
    if (k + 1 < total) {
      k++;
      return;
    }
    if (!lesson) return;
    reviewOk = recordReview(lesson.id, score, total);
    bumpDay('drills');
    recordUse('kurz');
    phase = 'reviewResult';
  }

  // odkaz z denního plánu (#/kurz/<lekce>/opakovani) rovnou spustí opakování
  let autoReview = false;
  $effect(() => {
    if (sub === 'opakovani' && lesson && (reviewNow || reviewAsked) && !autoReview && phase === 'read') {
      autoReview = true;
      void startReview();
    }
  });

  function onTestPuzzle(ok: boolean) {
    const p = puzzles[k];
    if (p) recordThemes(p.tags, ok);
    if (ok) score++;
    saveProg(k + 1);
  }

  function onTestEval(r: { ok: boolean }) {
    if (r.ok) score++;
    saveProg(k + 1);
  }

  function nextTest() {
    const total = lesson?.test.kind === 'eval' ? evals.length : lesson?.test.kind === 'plans' ? plans.length : lesson?.test.kind === 'defend' ? defs.length : puzzles.length;
    if (k + 1 < total) {
      k++;
      return;
    }
    if (!lesson) return;
    clearResume(rkey);
    outcome = recordTest(lesson.id, score, lesson.test.pass);
    // krok plánu „Lekce: …“ je splněný dokončeným testem této lekce (ať dopadl jakkoli)
    notePlan(`lekce:${lesson.id}`);
    passed = outcome !== 'fail';
    bumpDay('drills');
    recordUse('kurz');
    phase = 'result';
  }

  /** odstavce výkladu; odstavec z řádků „1. …“ se vykreslí jako číslovaný seznam */
  const paragraphs = $derived(
    (lesson ? lesson.text.split(/\n\s*\n/) : []).map((p) => {
      const lines = p.split('\n').map((l) => l.trim()).filter(Boolean);
      const list = lines.length > 1 && lines.every((l) => /^\d+\.\s/.test(l));
      return list ? { list: lines.map((l) => l.replace(/^\d+\.\s+/, '')) } : { text: p };
    }),
  );
  const testTotal = $derived(lesson ? lesson.test.count : 0);
  const fmtDate = (d: string) => {
    const [, m, day] = d.split('-').map(Number);
    return `${day}. ${m}.`;
  };
  // průběh procvičování, testu a opakování pro lištu dnešního plánu
  $effect(() => {
    const running = phase === 'practice' || phase === 'test' || phase === 'review';
    reportLive(k, running ? puzzles.length || plans.length || evals.length || defs.length : 0, 'úloh');
  });
</script>

{#if !lesson}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow cols">
    <h1>Kurz: od pozornosti ke strategii</h1>
    <p>
      {LESSONS.length} lekcí ve {LEVELS.length} stupních. Každá lekce má výklad s příkladem, procvičování a krátký test – až ho
      splníš, otevře se další lekce. Denní plán vždy navrhne lekci, na které právě jsi.
    </p>
    <p class="muted small">Čísla u stupňů jsou odhad síly ze vstupního testu, ne turnajový rating.</p>
    {#if !course.diagnosis}
      <a class="card cta" href="#/kurz/test">
        <span class="ico"><Icon name="target" size={26} /></span>
        <span><strong>Začni vstupním testem</strong><br /><span class="muted small">Asi {DIAG_MINUTES} minut. Zjistím, co už umíš, a zařadím tě na správný stupeň.</span></span>
      </a>
    {:else}
      <p class="small">
        Vstupní test: odhad {course.diagnosis.rating}, začínáš na stupni {course.diagnosis.level}. Splněno {prog.passed} / {prog.total} lekcí.
        <a href="#/kurz/test">Zopakovat test</a>
      </p>
    {/if}
    {#each awaitingConfirm(LESSONS, course, today()).slice(0, 1) as c (c.id)}
      <a class="card cta confirm" href="#/kurz/{c.id}" data-testid="confirm-cta">
        <span class="ico"><Icon name="check" size={26} /></span>
        <span><strong>Potvrď lekci: {c.title}</strong><br /><span class="muted small">Jeden test už máš úspěšně za sebou. Druhým úspěchem dnes lekci dokončíš.</span></span>
      </a>
    {/each}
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
        <!-- obálka úrovně jen doprovází nadpis (čtečka ji přeskočí) -->
        <span class="lv-art"><Illustration name={`kurz-${lv.level}`} size={72} decorative /></span>
        <span class="lv-txt">
          <h2 class="sec">Část {lv.level}: {lv.title}</h2>
          <span class="muted small">{passedIn} / {inLevel.length} splněno · pro hráče se silou {lv.rating[0]}–{lv.rating[1]}</span>
        </span>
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
                <span class="txt">
                  <strong>{LESSONS.indexOf(l) + 1}. {l.title}</strong>
                  <span class="muted small">{l.goal}</span>
                  {#if st?.tries || st?.practice || getResume(`lesson:${l.id}`)}
                    <span class="meta small">
                      {#if st?.tries}test {st.best ?? 0}/{l.test.count}{st.tries > 1 ? ` · ${st.tries} ${pokusy(st.tries)}` : ''}{/if}
                      {#if st?.passedAt}{' '}· splněno {fmtDate(st.passedAt)}{/if}
                      {#if st?.firstOk && st.status !== 'passed'}{' '}· <strong class="due">{st.firstOk < today() ? 'potvrď test (2. úspěch)' : '1 ze 2 úspěchů – potvrď jindy'}</strong>{/if}
                      {#if (reviewDueDate(st) ?? '9999') <= today()}{' '}· <strong class="due">opakování na řadě</strong>{/if}
                      {#if !st?.tries && st?.practice}{plural(st.practice, 'procvičena', 'procvičeny', 'procvičeno')} {st.practice} {ulohy(st.practice)}{/if}
                      {#if getResume(`lesson:${l.id}`)}{' '}· <em>rozdělaný {getResume<Saved>(`lesson:${l.id}`)?.phase === 'test' ? 'test' : 'trénink'}</em>{/if}
                    </span>
                  {/if}
                </span>
              </a>
            {:else}
              <div class="card item locked" aria-disabled="true">
                <span class="state"><Icon name="lock" size={18} /></span>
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
{:else if phase === 'review' && puzzles[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  {#key puzzles[k].id}
    <PuzzleRunner puzzle={puzzles[k]} hints={false} focus={reviewThemes(lesson) ?? []} onresult={onReviewPuzzle} onnext={nextReview} nextLabel={k + 1 < puzzles.length ? 'Další →' : 'Vyhodnotit'}>
      {#snippet header()}
        <p class="muted small">Opakování lekce · {k + 1} / {puzzles.length} · bez nápověd</p>
      {/snippet}
    </PuzzleRunner>
  {/key}
{:else if phase === 'review' && evals[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  <p class="muted small">Opakování lekce · {k + 1} / {evals.length}</p>
  {#key evals[k].fen}
    <EvalQuiz fen={evals[k].fen} cp={evals[k].cp} best={evals[k].best} onresult={(r) => (r.ok && score++)} onnext={nextReview} nextLabel={k + 1 < evals.length ? 'Další →' : 'Vyhodnotit'} />
  {/key}
{:else if phase === 'test' && lesson.test.kind === 'defend' && defs[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  <p class="muted small" data-testid="defend-test">Test · {k + 1} / {defs.length} · ke splnění {lesson.test.pass} udržených pozic</p>
  {#key defs[k].id}
    <DefendQuiz task={defs[k]} onresult={(ok) => onTestEval({ ok })} onnext={nextTest} nextLabel={k + 1 < defs.length ? 'Další →' : 'Vyhodnotit test'} />
  {/key}
{:else if phase === 'test' && lesson.test.kind === 'plans' && plans[k]}
  <a class="back" href="#/kurz/{lesson.id}" onclick={() => (phase = 'read')}>← {lesson.title}</a>
  <p class="muted small" data-testid="plan-test">Test · {k + 1} / {plans.length} · ke splnění {lesson.test.pass} správných plánů</p>
  {#key plans[k].id}
    <PlanQuiz puzzle={plans[k]} onresult={(ok) => onTestEval({ ok })} onnext={nextTest} nextLabel={k + 1 < plans.length ? 'Další →' : 'Vyhodnotit test'} />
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
    <p class="muted small" data-testid="lesson-place">
      Část {lesson.level} · lekce {lessonIdx + 1} / {LESSONS.length}{#if lessonStage}{' · '}<a href="#/cesta">Cesta: stupeň {lessonStage.n} – {lessonStage.title}</a>{/if}
    </p>
    <h1>{lesson.title}</h1>
    <p class="goal"><strong>Cíl:</strong> {lesson.goal}</p>

    {#if phase === 'result'}
      <div class="card result" class:ok={passed}>
        <h2>{outcome === 'first' ? '✓ První úspěch!' : passed ? '✓ Lekce splněna!' : 'Test zatím nesplněn'}</h2>
        <p>Správně {score} z {testTotal} (potřeba {lesson.test.pass}).</p>
        {#if outcome === 'first'}
          <p data-testid="first-ok">
            Lekci dokončíš <strong>druhým úspěšným testem v jiný den</strong> – ať je jisté, že to umíš, a ne že to jednou vyšlo. Další lekce je otevřená už teď.
          </p>
        {/if}
        {#if passed}
          {#if nextLesson}
            <div class="row"><a class="button primary" href="#/kurz/{nextLesson.id}">Další lekce: {nextLesson.title} →</a></div>
          {:else}
            <p>Máš za sebou celý kurz. Gratuluji! 🎉</p>
          {/if}
        {:else}
          <p class="muted small">Projdi si znovu výklad, vyřeš pár úloh v procvičování a zkus test znovu – úlohy budou jiné.</p>
        {/if}
      </div>
    {/if}

    {#if phase === 'reviewResult'}
      <div class="card result" class:ok={reviewOk}>
        <h2>{reviewOk ? '✓ Pořád to umíš' : 'Tohle už trochu uteklo'}</h2>
        <p>Správně {score} z {puzzles.length || evals.length}.</p>
        <p class="muted small">
          {#if reviewOk}
            {reviewDue ? `Další opakování ${new Date(reviewDue + 'T12:00:00').toLocaleDateString('cs-CZ')}.` : 'Lekci máš upevněnou – opakování jsou hotová.'}
          {:else}
            Projdi si znovu výklad níže. Za tři dny ti lekci připomenu znovu.
          {/if}
        </p>
      </div>
    {:else if st0?.status === 'passed' && (reviewNow || reviewAsked) && phase === 'read'}
      <div class="card review-due">
        <strong>Čas lekci zopakovat</strong>
        <span class="muted small">
          {REVIEW_COUNT} krátké úlohy bez nápověd ({REVIEW_PASS} správně stačí). Opakování po 3, 10 a 30 dnech ti pomůže lekci nezapomenout – máš za sebou {reviewsDone} z {REVIEW_GAPS.length}.
        </span>
        <div class="row"><button class="primary" disabled={loading} onclick={startReview}>{loading ? 'Načítám…' : 'Zopakovat'}</button></div>
        {#if reviewErr}<p class="small bad" role="alert">{reviewErr}</p>{/if}
      </div>
    {/if}

    {#if saved && phase === 'read'}
      <div class="card resume">
        <strong>Máš rozdělan{saved.phase === 'test' ? 'ý test' : 'é procvičování'}</strong>
        <span class="muted small">
          {saved.k >= savedTotal ? 'Zbývá jen vyhodnotit' : `Úloha ${saved.k + 1} z ${savedTotal}`} · správně {saved.score} · {agoText(saved.t)}
        </span>
        <div class="row">
          <button class="primary" disabled={loading} onclick={resumeSaved}>Pokračovat</button>
          <button onclick={() => clearResume(rkey)}>Zahodit</button>
        </div>
      </div>
    {/if}

    {#each paragraphs as p}
      {#if p.list}
        <ol class="steps textlist">{#each p.list as li}<CoachText tag="li" text={li} />{/each}</ol>
      {:else}
        <CoachText text={p.text ?? ''} />
      {/if}
    {/each}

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
        <button disabled={loading} onclick={practice}><Icon name="puzzle" size={18} /> Procvičit ({lesson.practice.count} úloh){course.lessons[lesson.id]?.practice ? ` · vyřešeno ${course.lessons[lesson.id].practice}` : ''}</button>
      {:else}
        <a class="button" href={lesson.practice.href}><Icon name="puzzle" size={18} /> {lesson.practice.label}</a>
        <span class="muted small">{lesson.practice.note}</span>
      {/if}
      <button class="primary" disabled={loading} onclick={test}>
        <Icon name="edit" size={18} /> {course.lessons[lesson.id]?.status === 'passed' ? 'Test znovu' : 'Test'} ({lesson.test.count} {lesson.test.kind === 'eval' || lesson.test.kind === 'defend' ? 'pozic' : lesson.test.kind === 'plans' ? 'plánů' : 'úloh'}, splnit {lesson.test.pass})
      </button>
      {#if loading}<span class="muted small">Načítám…</span>{/if}
    </div>
  </article>
{/if}

<style>
  .resume {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
    border-left: 4px solid var(--accent);
  }
  .resume .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .meta {
    color: var(--accent);
  }
  .textlist {
    margin: 0.2rem 0 0.8rem;
  }
  .sec {
    margin: 0;
    font-size: var(--fs-md);
  }
  .level {
    margin-top: 1rem;
  }
  .level > summary {
    cursor: pointer;
    list-style: none;
    display: flex;
    align-items: center;
    gap: 0.2rem 0.75rem;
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
  /* pevná šířka sloupce s obálkou: nadpisy všech tří úrovní začínají pod sebou */
  .lv-art {
    flex: none;
    width: 8rem;
    height: 72px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .lv-txt {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
    min-width: 0;
  }
  .level[open] > summary::after {
    transform: rotate(180deg);
  }
  .lessons {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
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
    grid-template-columns: minmax(0, 1fr);
  }
  .state {
    width: 1.8rem;
    text-align: center;
    font-size: var(--fs-md);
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
    grid-template-columns: minmax(0, 1fr);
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
  .review-due {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
    border-color: var(--accent);
    margin: 0.6rem 0;
  }
  .due {
    color: var(--accent);
  }
</style>
