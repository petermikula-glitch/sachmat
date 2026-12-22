<script lang="ts">
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import { plural, count } from '../lib/plural';
  import EvalQuiz from '../components/EvalQuiz.svelte';
  import { loadBasePuzzles, type Puzzle } from '../content/puzzles';
  import { loadPositions, type EvalPosition } from '../content/positions';
  import { LEVELS } from '../content/curriculum';
  import { AREAS, course, saveCourse, diagnose, weakestAreas, type Area, type Diagnosis } from '../lib/course.svelte';
  import { cycle, proposeCycle, beginProposedCycle, closeCycleWithTest } from '../lib/teacher.svelte';
  import { addDiagnosis, diagHistoryOf, compareDiagnoses, daysSinceDiagnosis, RETEST_DAYS, drawDiagnostic, diagUsedOf, markDiagnosticUsed, DIAG_EVALS, DIAG_MINUTES } from '../lib/courseutil';
  import MiniChart from '../components/MiniChart.svelte';
  import { stats, today } from '../lib/store.svelte';
  import { setRatedStart } from '../lib/ratedLog.svelte';
  import { getResume, setResume, clearResume, agoText } from '../lib/resume.svelte';

  /** `index` = pořadí pozice v sadě (podle něj se pozná, že už v testu byla) */
  type Item = { kind: 'puzzle'; area: Area; puzzle: Puzzle } | { kind: 'eval'; pos: EvalPosition; index?: number };

  let items = $state<Item[]>([]);
  let i = $state(0);
  let loading = $state(false);
  let error = $state('');
  let results: { area: Area; rating: number; ok: boolean }[] = [];
  let evalOk = 0;
  let evalN = 0;
  let result = $state<Diagnosis | null>(null);
  /** měsíční plán: shrnutí uzavřeného cyklu po kontrolním testu */
  let cycleDone = $state<string | null>(null);
  let cycleStarted = $state(false);

  // rozdělaný test se ukládá po každé otázce (trvá asi čtvrt hodiny)
  interface Saved {
    items: Item[];
    i: number;
    results: { area: Area; rating: number; ok: boolean }[];
    evalOk: number;
    evalN: number;
  }
  const RKEY = 'diagnostic';
  const saved = $derived(getResume<Saved>(RKEY));
  function saveProg(nextI: number) {
    if (!items.length) return;
    setResume(RKEY, { items: $state.snapshot(items), i: nextI, results, evalOk, evalN });
    // co hráč v testu už viděl (zodpovězené a právě zobrazená položka), další test nepoužije
    const shown = items.slice(0, nextI + 1);
    markDiagnosticUsed(
      course,
      shown.flatMap((it) => (it.kind === 'puzzle' ? [it.puzzle.id] : [])),
      shown.flatMap((it) => (it.kind === 'eval' && typeof it.index === 'number' ? [it.index] : [])),
    );
    saveCourse();
  }

  /** úlohy, které hráč zná z tréninku (obrazovka Úlohy) – do testu nepatří */
  function trainedIds(): string[] {
    try {
      return Object.keys(JSON.parse(localStorage.getItem('sachmat.puzzles') ?? '{}'));
    } catch {
      return [];
    }
  }
  function resumeSaved() {
    const sv = saved;
    if (!sv?.items?.length) return;
    results = [...sv.results];
    evalOk = sv.evalOk;
    evalN = sv.evalN;
    result = null;
    items = sv.items;
    if (sv.i >= sv.items.length) {
      i = sv.items.length - 1;
      next();
    } else i = sv.i;
  }

  const cur = $derived(items[i]);
  const levelInfo = $derived(result ? LEVELS.find((l) => l.level === result!.level) : undefined);

  async function start() {
    loading = true;
    error = '';
    // jen základní výběr úloh (je i offline): sada pak nezávisí na tom, co je zrovna dotažené navíc
    const [all, pos] = await Promise.all([loadBasePuzzles(), loadPositions()]);
    loading = false;
    // každý test je jiný: losuje se podle počtu dokončených testů a bez položek z dřívějších testů.
    // Starší data si použité položky neukládala – doplní se (všechny tehdejší testy byly stejná sada).
    const used = diagUsedOf(course, all, pos.eval.length);
    const draw = drawDiagnostic({ ...$state.snapshot(course), diagUsed: used }, all, pos.eval.length, trainedIds());
    const ps = draw.puzzles;
    if (ps.length < 12) {
      error = 'Úlohy se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.';
      return;
    }
    course.diagUsed ??= used;
    items = [
      ...ps.map((p) => ({ kind: 'puzzle' as const, area: p.area, puzzle: p.puzzle })),
      ...draw.evals.map((index) => ({ kind: 'eval' as const, pos: pos.eval[index], index })),
    ];
    i = 0;
    results = [];
    evalOk = evalN = 0;
    result = null;
    saveProg(0);
  }

  function onPuzzle(ok: boolean) {
    const it = cur;
    if (it?.kind !== 'puzzle') return;
    results.push({ area: it.area, rating: it.puzzle.rating, ok });
    saveProg(i + 1);
  }

  function onEval(r: { ok: boolean }) {
    evalN++;
    if (r.ok) evalOk++;
    saveProg(i + 1);
  }

  function next() {
    if (i + 1 < items.length) {
      i++;
      return;
    }
    clearResume(RKEY);
    const d = diagnose(results, evalOk, evalN, today());
    result = d;
    addDiagnosis(course, d);
    course.active = d.date;
    saveCourse();
    cycleDone = closeCycleWithTest()?.verdict ?? null;
    cycleStarted = false;
    // nováček bez historie úloh: rating úloh nastavíme podle diagnostiky
    if (stats.puzzlesSolved + stats.puzzlesFailed < 30) {
      setRatedStart('puzzle', d.rating);
    }
    items = [];
  }

  const areaLabel = (a: Area) => AREAS.find((x) => x.id === a)?.label ?? a;

  /** všechny dokončené testy a porovnání posledních dvou */
  const hist = $derived(diagHistoryOf(course));
  const change = $derived(hist.length >= 2 ? compareDiagnoses(hist.at(-2)!, hist.at(-1)!, AREAS) : []);
  const since = $derived(daysSinceDiagnosis(course, today()));
  const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
</script>

{#if cur}
  <a class="back" href="#/kurz" onclick={() => (items = [])}>← Kurz</a>
  {#if cur.kind === 'puzzle'}
    {#key cur.puzzle.id}
      <PuzzleRunner puzzle={cur.puzzle} hints={false} explain={false} oneTry onresult={onPuzzle} onnext={next} nextLabel="Další →">
        {#snippet header()}
          <p class="muted small">Vstupní test · {i + 1} / {items.length} · bez nápověd, jeden pokus. Klidně přemýšlej.</p>
        {/snippet}
      </PuzzleRunner>
    {/key}
  {:else}
    <p class="muted small">Vstupní test · {i + 1} / {items.length} · hodnocení pozice</p>
    {#key cur.pos.fen}
      <EvalQuiz fen={cur.pos.fen} cp={cur.pos.cp} best={cur.pos.best} onresult={onEval} onnext={next} nextLabel={i + 1 >= items.length ? 'Vyhodnotit test →' : 'Další →'} />
    {/key}
  {/if}
{:else}
  <a class="back" href="#/kurz">← Kurz</a>
  <section class="narrow">
    <h1>Vstupní diagnostika</h1>
    {#if result}
      <div class="card">
        <h2>Odhad tvé síly: {result.rating}</h2>
        <p>
          Doporučuji začít na úrovni <strong>{result.level}{levelInfo ? ` – ${levelInfo.title}` : ''}</strong>. Lekce
          před ní jsou otevřené pro případ, že si chceš něco zopakovat.
        </p>
        <ul class="areas">
          {#each AREAS as a}
            {@const r = result.areas[a.id]}
            {#if r}
              <li>
                <span>{a.label}</span>
                <span class="dots" aria-label="{r.ok} z {r.n}">{#each Array(r.n) as _, k}<span class:on={k < r.ok}></span>{/each}</span>
              </li>
            {/if}
          {/each}
          {#if result.eval.n}
            <li>
              <span>Hodnocení pozice</span>
              <span class="dots" aria-label="{result.eval.ok} z {result.eval.n}">{#each Array(result.eval.n) as _, k}<span class:on={k < result.eval.ok}></span>{/each}</span>
            </li>
          {/if}
        </ul>
        {#if hist.length >= 2}
          {@const prev = hist.at(-2)!}
          <h3>Proti testu z {fmtDay(prev.date)}</h3>
          <p>
            Odhad síly {prev.rating} → <strong>{result.rating}</strong>
            {result.rating > prev.rating ? `(+${result.rating - prev.rating})` : result.rating < prev.rating ? `(${result.rating - prev.rating})` : '(stejně)'}.
          </p>
          <ul class="cmp">
            {#each change as c}
              <li>
                <span>{c.label}</span>
                <span class="chg">
                  <span class="muted">{c.before} %</span>
                  <span aria-hidden="true">→</span>
                  <strong>{c.now} %</strong>
                  <span class="arrow" class:up={c.dir === 1} class:down={c.dir === -1}>{c.dir === 1 ? '▲' : c.dir === -1 ? '▼' : '●'}</span>
                </span>
              </li>
            {/each}
          </ul>
          <p class="muted small">Každá oblast má jen tři úlohy, takže jeden test je hrubý obrázek. Vypovídá směr přes víc testů.</p>
        {/if}
        {#if hist.length >= 3}
          <h3>Odhad síly v testech</h3>
          <MiniChart values={hist.map((h) => h.rating)} labels={hist.map((h) => fmtDay(h.date))} title="Odhad síly ve vstupních testech" />
        {/if}
        {#if weakestAreas(result).length}
          <p class="muted small">Nejvíc ti zatím chybí: {weakestAreas(result).map((a) => areaLabel(a).split(' (')[0].toLowerCase()).join(', ')}. Na tyhle oblasti se zaměří i denní plán.</p>
        {/if}
        {#if cycleDone}
          <div class="cycle-box">
            <strong>Měsíční plán je uzavřený</strong>
            <p class="small">{cycleDone}</p>
          </div>
        {/if}
        {#if cycleStarted && cycle.current}
          <div class="cycle-box">
            <strong>Měsíční plán: {cycle.current.label}</strong>
            <p class="small">{cycle.current.why} Čtyři týdny bude denní plán dávat úlohy hlavně na tohle; na konci kontrolní test ukáže, jestli to zabralo.</p>
          </div>
        {:else if !cycle.current || cycle.current.closed}
          {@const p = proposeCycle()}
          {#if p}
            <div class="cycle-box">
              <strong>Chceš měsíc trénovat jedno zaměření?</strong>
              <p class="small">Návrh: <strong>{p.label}</strong>. {p.why} Čtyři týdny s jasným cílem a na konci kontrolní test.</p>
              <button class="primary" onclick={() => (cycleStarted = beginProposedCycle())}>Začít měsíční plán</button>
            </div>
          {/if}
        {/if}
        <div class="row"><a class="button primary" href="#/kurz">Pokračovat do kurzu →</a></div>
      </div>
    {:else}
      <p>
        Test na asi {DIAG_MINUTES} minut ukáže, kde jsi silný a kde ti to ještě uniká: {AREAS.length} oblastí taktiky po třech
        úlohách od lehké po těžší a k tomu {DIAG_EVALS} pozic k ohodnocení. Podle výsledku tě zařadím do kurzu a nastavím obtížnost úloh.
      </p>
      <p class="muted small">
        Nápovědy jsou vypnuté a každá úloha má jen jeden pokus – jde o poctivý obrázek, ne o body. Po chybě jdeš rovnou dál.
        {#if course.diagnosis}Úlohy i pozice jsou pokaždé jiné než minule.{/if}
      </p>
      {#if course.diagnosis}
        <p class="small">
          Poslední test {new Date(course.diagnosis.date).toLocaleDateString('cs-CZ')}: odhad {course.diagnosis.rating}, úroveň {course.diagnosis.level}.
          {#if since !== null && since >= RETEST_DAYS}
            <strong>{plural(Math.floor(since / 7), 'Uplynul', 'Uplynuly', 'Uplynulo')} {count(Math.floor(since / 7), 'týden', 'týdny', 'týdnů')} – je čas na kontrolní test,</strong> ať vidíš, co se za tu dobu změnilo.
          {:else if since !== null}
            Kontrolní test má smysl po čtyřech týdnech (za {count(RETEST_DAYS - since, 'den', 'dny', 'dní')}).
          {/if}
        </p>
        {#if hist.length >= 2}
          <MiniChart values={hist.map((h) => h.rating)} labels={hist.map((h) => fmtDay(h.date))} title="Odhad síly ve vstupních testech" />
        {/if}
      {/if}
      {#if saved}
        <div class="card">
          <strong>Máš rozdělaný test</strong>
          <p class="muted small">Otázka {Math.min(saved.i + 1, saved.items.length)} z {saved.items.length} · {agoText(saved.t)}. Odpovědi, které už máš, zůstaly uložené.</p>
          <div class="row">
            <button class="primary" onclick={resumeSaved}>Pokračovat v testu</button>
            <button disabled={loading} onclick={start}>Začít znovu</button>
          </div>
        </div>
      {:else}
        <div class="row">
          <button class="primary" disabled={loading} onclick={start}>{loading ? 'Načítám…' : course.diagnosis ? 'Udělat test znovu' : 'Začít test'}</button>
        </div>
      {/if}
      {#if error}<p class="bad-text">{error}</p>{/if}
    {/if}
  </section>
{/if}

<style>
  .cycle-box {
    margin: 0.8rem 0;
    padding: 0.7rem 0.8rem;
    border-radius: 0.7rem;
    border: 1px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .cycle-box p {
    margin: 0.3rem 0 0.5rem;
    line-height: 1.4;
  }
  .areas {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0;
    display: grid;
    gap: 0.4rem;
  }
  .areas li {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    align-items: center;
  }
  .dots {
    display: inline-flex;
    gap: 4px;
    flex: none;
  }
  .dots span {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--panel-2);
    border: 1px solid var(--line);
  }
  .dots span.on {
    background: var(--good);
    border-color: var(--good);
  }
  .cmp {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0;
    display: grid;
    gap: 0.35rem;
  }
  .cmp li {
    display: flex;
    justify-content: space-between;
    gap: 0.8rem;
  }
  .chg {
    display: inline-flex;
    gap: 0.4rem;
    align-items: baseline;
    white-space: nowrap;
  }
  .arrow.up {
    color: var(--good);
  }
  .arrow.down {
    color: var(--bad);
  }
</style>
