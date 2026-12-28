<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onDestroy } from 'svelte';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { keepAwake, haptic } from '../lib/device';
  import { loadBasePuzzles } from '../content/puzzles';
  import { sound } from '../lib/sound';
  import { bumpDay } from '../lib/store.svelte';
  import { recordDrill } from '../lib/training.svelte';
  import { remember } from '../lib/tacticornot';
  import { scanStats, saveScan } from '../lib/linedrills.svelte';
  import {
    SCAN_MODES,
    SCAN_ROUNDS,
    SCAN_SEEN,
    SCAN_TIMES,
    addScanRound,
    bestKey,
    gradeScan,
    isPerfect,
    parseKey,
    pickScanTasks,
    scanAdvice,
    scanLines,
    summarizeScan,
    tappable,
    type ScanLine,
    type ScanMode,
    type ScanResult,
    type ScanSummary,
    type ScanTask,
  } from '../lib/scan';

  // Cvičení pozornosti „Rychlý sken“: pozice je vidět jen pár sekund a hráč za tu dobu najde
  // nekryté figury, nebo figury, které můžou dát šach či něco sebrat. Návyk „rozhlédni se, než táhneš“.

  type Phase = 'setup' | 'loading' | 'scan' | 'result' | 'summary';
  type Shape = { orig: string; dest?: string; brush?: string };

  const initial = parseKey(scanStats.last);
  let mode = $state<ScanMode>(initial.mode);
  let sec = $state<number>(initial.sec);
  let phase = $state<Phase>('setup');
  let tasks = $state<ScanTask[]>([]);
  let idx = $state(0);
  let taps = $state<Square[]>([]);
  let shapes = $state<Shape[]>([]);
  let lines = $state<ScanLine[]>([]);
  let result = $state<ScanResult | null>(null);
  let results = $state<ScanResult[]>([]);
  let summary = $state<ScanSummary | null>(null);
  let newBest = $state(false);
  let error = $state('');
  /** zbývající čas v ms */
  let left = $state(0);
  let timedOut = $state(false);
  let deadline = 0;
  let startedAt = 0;
  let ticker: ReturnType<typeof setInterval> | undefined;

  const task = $derived<ScanTask | null>(tasks[idx] ?? null);
  const fen = $derived(task?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1');
  const turn = $derived(fen.split(' ')[1] === 'b' ? 'b' : 'w');
  const orientation = $derived<'white' | 'black'>(turn === 'w' ? 'white' : 'black');
  const modeInfo = $derived(SCAN_MODES.find((m) => m.id === mode)!);
  const best = $derived(scanStats.best[bestKey(mode, sec)] ?? 0);
  const leftSec = $derived(Math.ceil(left / 1000));

  async function start() {
    error = '';
    phase = 'loading';
    const all = await loadBasePuzzles();
    tasks = pickScanTasks(all, mode, SCAN_ROUNDS, Math.random, new Set(scanStats.seen));
    if (!tasks.length) {
      error = 'Nepodařilo se připravit pozice. Zkus to znovu, až budeš online.';
      phase = 'setup';
      return;
    }
    results = [];
    summary = null;
    newBest = false;
    startPosition(0);
  }

  function startPosition(i: number) {
    idx = i;
    taps = [];
    shapes = [];
    lines = [];
    result = null;
    timedOut = false;
    phase = 'scan';
    startedAt = performance.now();
    deadline = startedAt + sec * 1000;
    left = sec * 1000;
    clearInterval(ticker);
    ticker = setInterval(tick, 100);
  }

  function tick() {
    left = Math.max(0, deadline - performance.now());
    if (left <= 0) {
      timedOut = true;
      finishPosition();
    }
  }

  function tap(sq: Square) {
    if (phase !== 'scan' || !task || !tappable(task.fen, mode, sq)) return;
    taps = taps.includes(sq) ? taps.filter((s) => s !== sq) : [...taps, sq];
    haptic('light');
  }

  function finishPosition() {
    if (phase !== 'scan' || !task) return;
    clearInterval(ticker);
    const r = gradeScan(task.answers, taps);
    result = r;
    results = [...results, r];
    lines = scanLines(task.fen, mode, r);
    // zelený kroužek = našel jsi, oranžový = přehlédnuté, červený = omyl
    shapes = [
      ...r.found.map((sq) => ({ orig: sq, brush: 'green' })),
      ...r.missed.map((sq) => ({ orig: sq, brush: 'yellow' })),
      ...r.wrong.map((sq) => ({ orig: sq, brush: 'red' })),
    ];
    const ok = isPerfect(r);
    if (ok) sound.good();
    else sound.warn();
    recordDrill(ok, performance.now() - startedAt);
    phase = 'result';
  }

  function next() {
    if (idx + 1 < tasks.length) startPosition(idx + 1);
    else finish();
  }

  function finish() {
    phase = 'summary';
    shapes = [];
    taps = [];
    const s = summarizeScan(results);
    summary = s;
    const r = addScanRound(scanStats, mode, sec, s, new Date().toISOString());
    let seen = r.stats.seen;
    for (const t of tasks) seen = remember(seen, t.id, SCAN_SEEN);
    saveScan({ ...r.stats, seen });
    newBest = r.newBest;
    bumpDay('drills');
    recordUse('sken');
  }

  function choose(m: ScanMode, s: number) {
    mode = m;
    sec = s;
    saveScan({ ...scanStats, last: bestKey(m, s) });
  }

  onDestroy(() => clearInterval(ticker));
  // během tréninku nezhasínat displej
  $effect(() => keepAwake());

  const STATUS_MARK = { found: '✓', missed: '✗', wrong: '!' } as const;
  // průběh kola pro lištu dnešního plánu (kolik pozic je hotovo a kolik zbývá)
  $effect(() => {
    reportLive(phase === 'summary' ? tasks.length : idx, phase === 'setup' || phase === 'loading' ? 0 : tasks.length, 'pozic');
  });
</script>

<a class="back" href="#/trenink">← Trénink</a>
<section class="scan" data-fen={phase === 'scan' || phase === 'result' ? fen : undefined} data-phase={phase}>
  {#if phase === 'setup' || phase === 'loading'}
    <h1>Rychlý sken</h1>
    <p class="muted intro">
      Pozice je vidět jen pár sekund. Za tu dobu na šachovnici najdi všechno, co se hledá – stejně jako by ses měl rozhlédnout
      před každým tahem v partii. Kolo má {SCAN_ROUNDS} pozic.
    </p>
    <div class="card">
      <h2>Co hledat</h2>
      <div class="modes" role="radiogroup" aria-label="Co hledat">
        {#each SCAN_MODES as m}
          <button class="mode" class:on={mode === m.id} role="radio" aria-checked={mode === m.id} onclick={() => choose(m.id, sec)}>
            <strong>{m.title}</strong>
            <span class="muted small">{m.text}</span>
          </button>
        {/each}
      </div>
      <h2>Čas na pozici</h2>
      <div class="times" role="radiogroup" aria-label="Čas na pozici">
        {#each SCAN_TIMES as t}
          <button class:on={sec === t} role="radio" aria-checked={sec === t} onclick={() => choose(mode, t)}>{t} s</button>
        {/each}
      </div>
      {#if best}<p class="muted small">Rekord v tomto nastavení: {best} z {SCAN_ROUNDS} pozic bez chyby.</p>{/if}
      {#if error}<p class="bad-text">{error}</p>{/if}
      <button class="primary wide" disabled={phase === 'loading'} onclick={start}>
        {phase === 'loading' ? 'Připravuji pozice…' : 'Začít'}
      </button>
    </div>
    <details class="card help">
      <summary>Jak se počítá</summary>
      {#if mode === 'nekryte'}
        <p>
          Hledáš jezdce, střelce, věže a dámy <strong>obou barev</strong>. Figura je krytá, když na její pole míří aspoň jedna
          figura stejné barvy – i král nebo figura, která je zrovna svázaná. Nekrytá figura ještě nemusí viset, ale právě na
          ni míří většina taktických ran.
        </p>
      {:else}
        <p>
          Hledáš figury <strong>strany na tahu</strong> (i pěšce a krále), které mají povolený tah s braním nebo se šachem.
          Svázaná figura, která táhnout nesmí, se nepočítá. Když je strana na tahu v šachu, platí jen tahy, které šach řeší.
        </p>
      {/if}
      <p class="muted small">Pozice jsou z databáze úloh Lichess (CC0), vždy po tahu soupeře.</p>
    </details>
  {:else if phase === 'summary' && summary}
    <h1>Rychlý sken</h1>
    <div class="card">
      <h2>Bez chyby {summary.perfect} z {summary.positions} pozic</h2>
      <p>Našel jsi {summary.found} z {summary.answers}, omylem označeno {summary.wrong}.</p>
      <p>{scanAdvice(summary, mode)}</p>
      <p class="muted small">
        {newBest ? 'Nový osobní rekord! ' : ''}{best ? `${modeInfo.title}, ${sec} s: rekord ${best} z ${SCAN_ROUNDS}. ` : ''}Dokončená
        kola: {scanStats.sessions}.
      </p>
      <div class="choices">
        <button class="primary" onclick={start}>Znovu</button>
        <button onclick={() => (phase = 'setup')}>Změnit nastavení</button>
      </div>
    </div>
  {:else if task}
    <div class="trainer">
      <div class="board-col">
        <div class="top">
          <span class="chip">Pozice {idx + 1}/{tasks.length}</span>
          <span class="chip">{modeInfo.title}</span>
          <span class="chip turn">Na tahu {turn === 'w' ? 'bílý' : 'černý'}</span>
        </div>
        <div class="timer" class:low={phase === 'scan' && left <= 3000}>
          <div class="bar" style="width: {phase === 'scan' ? (left / (sec * 1000)) * 100 : 0}%"></div>
          <span class="secs" role="timer" aria-live="off">{phase === 'scan' ? `${leftSec} s` : timedOut ? 'Čas vypršel' : 'Hotovo'}</span>
        </div>
        <Board {fen} {orientation} movable="none" {shapes} marked={taps} onselect={tap} />
      </div>
      <div class="side">
        <div class="card">
          {#if phase === 'scan'}
            <p class="task">
              {mode === 'nekryte'
                ? 'Ťukni na všechny nekryté figury (obě barvy, bez králů a pěšců).'
                : `Ťukni na figury ${turn === 'w' ? 'bílého' : 'černého'}, které můžou dát šach nebo něco sebrat.`}
            </p>
            <button class="primary wide" onclick={finishPosition}>Hotovo{taps.length ? ` (${taps.length})` : ''}</button>
          {:else if result}
            <p class={isPerfect(result) ? 'good-text' : 'bad-text'}>
              <strong>
                {isPerfect(result)
                  ? `Přesně – všechno sedí (${result.found.length} z ${task.answers.length}).`
                  : `Našel jsi ${result.found.length} z ${task.answers.length}${result.wrong.length ? `, omylem ${result.wrong.length}` : ''}.`}
              </strong>
            </p>
            <ul class="lines">
              {#each lines as l}
                <li class={l.status}><span class="mark" aria-hidden="true">{STATUS_MARK[l.status]}</span> {l.text}</li>
              {/each}
            </ul>
            <p class="muted small">Zelený kroužek = našel jsi, oranžový = přehlédnuté, červený = omyl.</p>
            <button class="primary wide" onclick={next}>{idx + 1 >= tasks.length ? 'Výsledek' : 'Další pozice'}</button>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</section>

<style>
  h1 {
    font-size: var(--fs-lg);
    margin: 0.2rem 0 0.5rem;
  }
  h2 {
    font-size: var(--fs-base);
    margin: 0.2rem 0 0.5rem;
  }
  .intro {
    margin: 0 0 0.75rem;
  }
  .card + .card {
    margin-top: 0.75rem;
  }
  .modes {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin-bottom: 0.9rem;
  }
  .mode {
    display: grid;
    gap: 0.2rem;
    text-align: start;
    padding: 0.7rem 0.8rem;
    min-height: 48px;
  }
  .times {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .times button {
    min-height: 48px;
    font-size: var(--fs-base);
  }
  button.on {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
    background: color-mix(in srgb, var(--accent) 20%, var(--panel));
  }
  /* na zvýrazněném podkladu je šedý popisek málo čitelný */
  button.on .muted {
    color: var(--text);
  }
  .wide {
    width: 100%;
    min-height: 48px;
    font-size: var(--fs-base);
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .choices button {
    min-height: 48px;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.4rem;
  }
  .timer {
    position: relative;
    height: 1.6rem;
    border-radius: 8px;
    background: color-mix(in srgb, var(--muted) 20%, transparent);
    overflow: hidden;
    margin-bottom: 0.4rem;
  }
  .bar {
    position: absolute;
    inset: 0 auto 0 0;
    background: color-mix(in srgb, var(--accent) 70%, transparent);
    transition: width 0.1s linear;
  }
  .timer.low .bar {
    background: color-mix(in srgb, var(--bad) 75%, transparent);
  }
  .secs {
    position: relative;
    display: block;
    text-align: center;
    line-height: 1.6rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .task {
    margin: 0 0 0.6rem;
  }
  p {
    margin: 0 0 0.6rem;
  }
  .lines {
    list-style: none;
    padding: 0;
    margin: 0 0 0.6rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .lines li {
    line-height: 1.35;
  }
  .mark {
    display: inline-block;
    width: 1.2rem;
    font-weight: 700;
  }
  .found .mark {
    color: var(--good);
  }
  .missed .mark {
    color: var(--warn);
  }
  .wrong .mark {
    color: var(--bad);
  }
  .help summary {
    cursor: pointer;
    font-weight: 600;
    min-height: 44px;
    display: flex;
    align-items: center;
  }
  .help p {
    margin: 0.4rem 0 0;
  }
</style>
