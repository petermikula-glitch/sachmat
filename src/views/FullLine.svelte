<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { keepAwake, haptic } from '../lib/device';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { THEME, mainTheme } from '../content/themes';
  import { parseUci, sanOf, tryMove } from '../lib/chessutil';
  import { lineTokens } from '../lib/balance';
  import { formatMs } from '../lib/drillutil';
  import { sound } from '../lib/sound';
  import { stats, bumpDay } from '../lib/store.svelte';
  import { fullLineStats, saveFullLine } from '../lib/linedrills.svelte';
  import {
    FULLLINE_MAX_INPUT,
    FULLLINE_ROUNDS,
    FULLLINE_SEEN,
    addFullLineRound,
    checkLine,
    fullLineAdvice,
    lineFens,
    pickLineTasks,
    pushMove,
    summarizeLines,
    type LineCheck,
    type LineResult,
    type LineTask,
  } from '../lib/fullline';

  // Cvičení propočtu „Varianta naráz“: běžná úloha potvrdí každý tah zvlášť. Tady hráč zadá na šachovnici
  // celou variantu – své tahy i odpovědi soupeře – a teprve po „Hotovo“ se dozví, jestli ji viděl až do konce.

  type Phase = 'loading' | 'intro' | 'enter' | 'checked' | 'summary';
  type Shape = { orig: string; dest?: string; brush?: string };

  const REPLAY_MS = 700;

  let puzzles: Puzzle[] = [];
  let tasks = $state<LineTask[]>([]);
  let idx = $state(0);
  let phase = $state<Phase>('loading');
  let fen = $state('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<Shape[]>([]);
  /** varianta, kterou hráč zadal (UCI) */
  let entered = $state<string[]>([]);
  let check = $state<LineCheck | null>(null);
  let results = $state<LineResult[]>([]);
  let error = $state('');
  let newBest = $state(false);
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // přehrávání řešení
  let fens: string[] = [];
  let step = $state(0);
  let playing = $state(false);
  let replay: ReturnType<typeof setInterval> | null = null;

  const task = $derived<LineTask | null>(tasks[idx] ?? null);
  const me = $derived(task ? (task.fen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(me === 'w' ? 'white' : 'black');
  const preSan = $derived(task?.pre && task.origin ? sanOf(task.origin, task.pre) : '');
  const enteredTokens = $derived(task ? (lineTokens(task.fen, entered) ?? []) : []);
  const solutionTokens = $derived(task ? (lineTokens(task.fen, task.moves) ?? []) : []);
  /** dá se ještě táhnout? (partie neskončila a varianta není plná) */
  const canAdd = $derived.by(() => {
    if (phase !== 'enter' || entered.length >= FULLLINE_MAX_INPUT) return false;
    try {
      return !new Chess(fen).isGameOver();
    } catch {
      return false;
    }
  });
  // zadávají se tahy obou stran: táhnout smí vždy ta, která je v pozici na tahu
  const movable = $derived<'white' | 'black' | 'none'>(canAdd ? (fen.split(' ')[1] === 'b' ? 'black' : 'white') : 'none');
  const perfect = $derived(results.filter((r) => r.check.ok).length);
  const summary = $derived(summarizeLines(results));
  const theme = $derived.by(() => {
    const t = task ? mainTheme(task.tags) : undefined;
    return t ? THEME[t] : null;
  });
  const dec = (x: number) => x.toFixed(1).replace('.', ',');
  const pair = (u: string | undefined | null): [string, string] | null => (u ? [u.slice(0, 2), u.slice(2, 4)] : null);

  function arrow(uci: string, brush: string): Shape {
    const m = parseUci(uci);
    return { orig: m.from, dest: m.to, brush };
  }

  // ---------- kolo ----------

  async function begin() {
    error = '';
    phase = 'loading';
    puzzles = await loadPuzzles();
    startRound();
  }

  function startRound() {
    stopReplay();
    clearTimeout(timer);
    results = [];
    newBest = false;
    tasks = pickLineTasks(puzzles, stats.puzzleRating, FULLLINE_ROUNDS, Math.random, new Set(fullLineStats.seen));
    if (!tasks.length) {
      error = 'Nepodařilo se připravit úlohy. Zkus to znovu, až budeš online.';
      return;
    }
    startTask(0);
  }

  function startTask(i: number) {
    stopReplay();
    clearTimeout(timer);
    idx = i;
    const t = tasks[i];
    entered = [];
    check = null;
    shapes = [];
    step = 0;
    fens = lineFens(t.fen, t.moves) ?? [t.fen];
    if (t.pre && t.origin) {
      // nejdřív chvíli pozice před tahem soupeře, pak jeho tah
      fen = t.origin;
      lastMove = null;
      phase = 'intro';
      timer = setTimeout(() => {
        fen = t.fen;
        lastMove = pair(t.pre);
        sound.move();
        phase = 'enter';
        shownAt = performance.now();
      }, 600);
    } else {
      fen = t.fen;
      lastMove = null;
      phase = 'enter';
      shownAt = performance.now();
    }
  }

  // ---------- zadávání varianty ----------

  /** Deska ukáže pozici na konci zadané varianty. */
  function syncBoard() {
    if (!task) return;
    const f = lineFens(task.fen, entered) ?? [task.fen];
    fen = f[f.length - 1];
    lastMove = pair(entered[entered.length - 1] ?? task.pre);
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (phase !== 'enter' || !task) return;
    const uci = from + to + (promotion ?? '');
    const next = pushMove(task.fen, entered, uci);
    if (!next) return;
    const capture = tryMove(fen, uci)?.move.captured;
    entered = next;
    syncBoard();
    capture ? sound.capture() : sound.move();
  }

  function undo() {
    if (phase !== 'enter' || !entered.length) return;
    entered = entered.slice(0, -1);
    syncBoard();
  }

  function clearLine() {
    if (phase !== 'enter') return;
    entered = [];
    syncBoard();
  }

  // ---------- kontrola ----------

  function submit() {
    if (phase !== 'enter' || !task) return;
    const c = checkLine(task.fen, task.moves, entered);
    check = c;
    results = [...results, { check: c, ms: performance.now() - shownAt }];
    saveFullLine({ ...fullLineStats, seen: [...fullLineStats.seen.filter((id) => id !== task.id), task.id].slice(-FULLLINE_SEEN) });
    if (c.ok) sound.good();
    else {
      sound.warn();
      haptic('warn');
    }
    phase = 'checked';
    // deska ukáže místo, kde se varianta rozešla s řešením (u správné zůstane na konci)
    if (!c.otherMate) showStep(c.ok ? c.total : c.matched);
  }

  function stopReplay() {
    if (replay) clearInterval(replay);
    replay = null;
    playing = false;
  }
  /** Ukáže pozici po `i` tazích řešení; v místě chyby šipkami zadaný (červeně) a správný tah (zeleně). */
  function showStep(i: number) {
    if (!task) return;
    step = Math.max(0, Math.min(task.moves.length, i));
    fen = fens[step] ?? task.fen;
    lastMove = pair(step > 0 ? task.moves[step - 1] : task.pre);
    const c = check;
    if (c && !c.ok && step === c.matched && step < task.moves.length) {
      shapes = [...(c.status === 'diverged' && c.played ? [arrow(c.played, 'red')] : []), arrow(task.moves[step], 'green')];
    } else shapes = [];
  }
  function playLine() {
    stopReplay();
    if (!task) return;
    const total = task.moves.length;
    showStep(0);
    playing = true;
    replay = setInterval(() => {
      showStep(step + 1);
      if (step >= total) stopReplay();
    }, REPLAY_MS);
  }
  function stepLine(d: -1 | 1) {
    stopReplay();
    showStep(step + d);
  }

  function next() {
    if (phase !== 'checked') return;
    if (idx + 1 < tasks.length) startTask(idx + 1);
    else finish();
  }

  function finish() {
    stopReplay();
    phase = 'summary';
    const r = addFullLineRound(fullLineStats, summarizeLines(results));
    // první dokončené kolo je rekord vždycky – tím se nechlubíme
    newBest = r.newBest && fullLineStats.sessions > 0;
    saveFullLine(r.stats);
    bumpDay('drills');
  }

  onMount(() => void begin());
  onDestroy(() => {
    stopReplay();
    clearTimeout(timer);
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

<a class="back" href="#/trenink/propocet">← Propočet</a>
<section class="trainer">
  <div class="board-col">
    <Board {fen} {orientation} {movable} {lastMove} {shapes} onmove={onMove} />
  </div>
  <div class="side">
    <div class="card">
      <div class="top">
        <span class="chip">Úloha {Math.min(idx + 1, tasks.length || FULLLINE_ROUNDS)}/{tasks.length || FULLLINE_ROUNDS}</span>
        <span class="chip">Celé správně {perfect}</span>
        {#if fullLineStats.best}<span class="chip">Rekord {fullLineStats.best}</span>{/if}
      </div>
      {#if error}
        <p class="bad-text">{error}</p>
        <button onclick={begin}>Zkusit znovu</button>
      {:else if phase === 'loading'}
        <h2>Varianta naráz</h2>
        <p>Připravuji úlohy…</p>
      {:else if phase === 'summary'}
        <h2>Celá varianta správně: {summary.perfect} z {summary.total}</h2>
        <p>{fullLineAdvice(summary)}</p>
        <ul class="sum">
          <li>
            Průměrná hloubka propočtu: <strong>{dec(summary.avgDepth)} tahu</strong>
            (řešení měla průměrně {dec(summary.avgLength)} tahu; počítají se tvoje tahy, které seděly v řadě od začátku)
          </li>
          {#if summary.short}<li>Nedopočítané varianty: <strong>{summary.short}</strong></li>{/if}
          <li>Průměrný čas na úlohu: <strong>{formatMs(summary.avgMs)}</strong></li>
        </ul>
        <p class="muted small">
          {newBest ? 'Nový osobní rekord! ' : ''}Nejlepší kolo: {fullLineStats.best} z {FULLLINE_ROUNDS}. Odehraná kola: {fullLineStats.sessions},
          celkem {fullLineStats.perfect} z {fullLineStats.total} variant správně až do konce.
        </p>
        <button class="primary wide" onclick={startRound}>Další kolo</button>
        <a class="button" href="#/trenink/propocet">Jiné cvičení</a>
      {:else if task && phase === 'intro'}
        <h2>Sleduj soupeřův tah…</h2>
        <p class="muted">Hraješ {me === 'w' ? 'bílými' : 'černými'}.</p>
      {:else if task && phase === 'enter'}
        <h2>Zadej celou variantu</h2>
        <p>
          Hraješ <strong>{me === 'w' ? 'bílými' : 'černými'}</strong>{#if preSan}, soupeř zahrál <strong>{preSan}</strong>{/if}.
          Najdi kombinaci a zahraj ji celou – své tahy i odpovědi soupeře.
        </p>
        <p class="moves line" aria-label="Zadaná varianta">
          {#each enteredTokens as t}
            <span class="ply">
              {#if t.num}<span class="num">{t.num}</span>{/if}
              <span>{t.san}</span>
            </span>
          {:else}
            <span class="muted empty">Zatím žádný tah.</span>
          {/each}
        </p>
        <p class="muted small">
          {#if canAdd}
            Teď zadáváš: <strong>{entered.length % 2 === 0 ? 'svůj tah' : 'odpověď soupeře'}</strong>.
          {:else}
            Dál už zadávat nejde – variantu zkontroluj, nebo se vrať o tah.
          {/if}
        </p>
        <div class="choices">
          <button disabled={!entered.length} onclick={undo}>← Zpět o tah</button>
          <button disabled={!entered.length} onclick={clearLine}>Začít znovu</button>
        </div>
        <button class="primary wide" disabled={!entered.length} onclick={submit}>Hotovo – zkontrolovat</button>
        {#if !entered.length}<button class="link" onclick={submit}>Nevím – ukázat řešení</button>{/if}
        <p class="muted small note">
          Nejdřív si všechno propočítej v hlavě, teprve pak sáhni na figury. Nic ti nepotvrdím, dokud nedáš Hotovo.
        </p>
      {:else if task && check}
        {#if check.ok}
          <p class="good-text"><strong>✓ Celá varianta správně.</strong></p>
          {#if check.otherMate}<p>Matuješ jinak než řešení – mat je mat, platí to.</p>{/if}
        {:else if check.status === 'short'}
          <p class="bad-text"><strong>Varianta není dopočítaná do konce.</strong></p>
          <p>
            {#if !entered.length}
              Žádný tah jsi nezadal. Projdi si řešení tah po tahu.
            {:else}
              Co jsi zadal, sedí – jenže řešení pokračuje dál (zelená šipka). Propočet končí, až když se pozice uklidní.
            {/if}
          </p>
        {:else if check.at === 0}
          <p class="bad-text"><strong>Hned první tah je jinak.</strong></p>
          <p>Zahrál jsi {enteredTokens[0]?.san} (červená šipka), správně bylo {solutionTokens[0]?.san} (zelená).</p>
        {:else if check.side === 'opponent'}
          <p class="bad-text"><strong>Soupeř se brání jinak, než jsi počítal.</strong></p>
          <p>
            Čekal jsi {enteredTokens[check.matched]?.san} (červená šipka), jenže houževnatější je
            {solutionTokens[check.matched]?.san} (zelená). Hledej vždy soupeřovu nejlepší obranu.
          </p>
        {:else}
          <p class="bad-text"><strong>Začátek sedí, pak se varianta rozchází.</strong></p>
          <p>
            Zahrál jsi {enteredTokens[check.matched]?.san} (červená šipka), správně bylo
            {solutionTokens[check.matched]?.san} (zelená).
          </p>
        {/if}
        <p class="muted small">Shoda s řešením: {check.matched} / {check.total} tahů (tvoje i soupeřovy).</p>
        {#if entered.length && !check.ok}
          <p class="cmp">
            <span class="muted small">Tvoje varianta</span>
            <span class="moves line">
              {#each enteredTokens as t, i}
                <span class="ply" class:off={i > check.matched}>
                  {#if t.num}<span class="num">{t.num}</span>{/if}
                  <span class:wrong={check.status === 'diverged' && i === check.at}>{t.san}</span>
                </span>
              {/each}
            </span>
          </p>
        {/if}
        <p class="cmp">
          <span class="muted small">Řešení</span>
          <span class="moves line">
            {#each solutionTokens as t, i}
              <span class="ply">
                {#if t.num}<span class="num">{t.num}</span>{/if}
                <span class:cur={i === step - 1}>{t.san}</span>
              </span>
            {/each}
          </span>
        </p>
        <div class="replay">
          <button onclick={() => stepLine(-1)} disabled={step === 0} aria-label="O tah zpět">‹</button>
          <button onclick={playLine} disabled={playing}>{playing ? 'Přehrávám…' : '▶ Přehrát'}</button>
          <button onclick={() => stepLine(1)} disabled={step >= task.moves.length} aria-label="O tah dál">›</button>
          <span class="muted small">tah {step} / {task.moves.length}</span>
        </div>
        {#if theme}<p class="muted small"><strong>{theme.name}{theme.tip ? ':' : ''}</strong> {theme.tip ?? ''}</p>{/if}
        <button class="primary wide" onclick={next}>{idx + 1 >= tasks.length ? 'Výsledek' : 'Další úloha'}</button>
      {/if}
    </div>
    <p class="muted small">
      Běžná úloha ti potvrdí každý tah zvlášť. V partii ti nikdo nic nepotvrdí – musíš vidět celou variantu dřív, než sáhneš
      na figuru. Úlohy jsou z databáze Lichess (CC0), vybrané podle tvého ratingu úloh.
    </p>
  </div>
</section>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.6rem;
  }
  h2 {
    margin: 0.3rem 0 0.5rem;
    font-size: 1.2rem;
  }
  p {
    margin: 0 0 0.6rem;
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  .choices button,
  .wide {
    min-height: 48px;
  }
  .wide {
    width: 100%;
    font-size: 1.05rem;
    padding: 0.7rem;
  }
  .sum {
    margin: 0 0 0.6rem;
    padding-left: 1.2rem;
  }
  .moves {
    font-size: 1.2rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    min-height: 1.8rem;
  }
  .empty {
    font-size: 1rem;
    font-weight: 400;
  }
  .ply {
    white-space: nowrap;
  }
  .ply.off {
    opacity: 0.55;
  }
  .num {
    color: var(--muted);
    font-weight: 600;
  }
  .cur {
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .wrong {
    color: var(--bad);
    text-decoration: line-through;
  }
  .cmp {
    display: grid;
    gap: 0.1rem;
  }
  .replay {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0 0 0.6rem;
  }
  .replay button:first-child,
  .replay button:nth-child(3) {
    min-width: 2.9rem;
    font-size: 1.3rem;
    line-height: 1;
  }
  a.button {
    margin-top: 0.5rem;
  }
  .note {
    margin: 0.6rem 0 0;
  }
</style>
