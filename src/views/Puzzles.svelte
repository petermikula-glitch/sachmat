<script lang="ts">
  import { onMount } from 'svelte';
  import { keepAwake } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { OWN_PUZZLES, loadPuzzles, loadChunk, dailyPuzzle, CHUNKED, PUZZLE_TOTAL_TEXT, type Puzzle } from '../content/puzzles';
  import { FILTERS, THEME, mainTheme, visibleThemes } from '../content/themes';
  import { stats, saveStats, bumpDay, persist, today, route } from '../lib/store.svelte';

  let { daily = false }: { daily?: boolean } = $props();
  // svelte-ignore state_referenced_locally
  let isDaily = $state(daily);
  import { parseUci, tryMove, cz } from '../lib/chessutil';
  import { explainPuzzle } from '../lib/puzzleExplain';
  import { sound } from '../lib/sound';
  import { recordThemes, themeStats } from '../lib/training.svelte';
  import { weakestTheme } from '../lib/plan';

  interface Progress {
    [id: string]: { ok: number; fail: number; due: number };
  }

  let progress: Progress = (() => {
    try {
      return JSON.parse(localStorage.getItem('sachmat.puzzles') ?? '{}');
    } catch {
      return {};
    }
  })();
  let counter = Number(localStorage.getItem('sachmat.puzzleCounter') ?? '0');

  let all = $state<Puzzle[]>(OWN_PUZZLES);
  let loading = $state(true);
  // odkaz z osobního plánu může rovnou vybrat téma: #/ulohy?filtr=vidlicka
  const params = new URLSearchParams(route.path.split('?')[1] ?? '');
  const linkedRaw = params.get('filtr');
  const linked = linkedRaw && FILTERS.some((f) => f.id === linkedRaw) ? linkedRaw : null;
  // krátká série (např. 5 úloh na týdenní slepé místo): #/ulohy?filtr=vidlicka&serie=5
  const seriesLen = Math.min(20, Math.max(0, Number(params.get('serie')) || 0));
  // krátká série je jednorázová – trvale zvolené téma úloh nemění
  if (linked && !seriesLen) localStorage.setItem('sachmat.puzzleFilter', linked);
  let series = $state<{ ok: number; fail: number } | null>(seriesLen && linked ? { ok: 0, fail: 0 } : null);
  const seriesDone = $derived(!!series && series.ok + series.fail >= seriesLen);
  let filterId = $state(linked ?? localStorage.getItem('sachmat.puzzleFilter') ?? 'vse');

  /** nejslabší téma hráče – v mixu dostane víc úloh */
  const weak = weakestTheme(themeStats);

  function pool(): Puzzle[] {
    const f = FILTERS.find((x) => x.id === filterId) ?? FILTERS[0];
    if (!f.themes.length) {
      // mix: zhruba každá třetí úloha z tématu, ve kterém chybuješ nejvíc
      const wf = weak ? FILTERS.find((x) => x.id === weak.id) : null;
      if (wf && Math.random() < 0.35) {
        const w = all.filter((p) => p.tags.some((t) => wf.themes.includes(t)));
        if (w.length > 50) return w;
      }
      return all;
    }
    return all.filter((p) => p.tags.some((t) => f.themes.includes(t)));
  }

  /** Mix bere ze všech sad: rozšířené sady se donačítají na pozadí (nejdřív slabé téma). */
  async function loadMixInBackground() {
    const order = [...CHUNKED].sort((a, b) => (a === weak?.id ? -1 : b === weak?.id ? 1 : Math.random() - 0.5));
    for (const id of order) {
      await loadChunk(id);
      if (filterId !== 'vse') return;
      all = await loadPuzzles('vse');
    }
  }

  /** Výběr další úlohy: nejdřív chybné k zopakování, pak nové poblíž mého ratingu. */
  function nextPuzzle(exclude?: string): Puzzle {
    const list = pool().filter((p) => p.id !== exclude);
    const due = list.filter((p) => progress[p.id]?.fail && progress[p.id].due <= counter);
    if (due.length) return due[0];
    // úvodní vlastní úlohy (s podrobným vysvětlením) mají přednost
    const ownFresh = list.filter((p) => p.source === 'vlastni' && !progress[p.id] && p.rating <= stats.puzzleRating + 150);
    if (ownFresh.length) return ownFresh.sort((a, b) => a.rating - b.rating)[0];
    const fresh = list.filter((p) => !progress[p.id]);
    const src = fresh.length ? fresh : list;
    // náhodně z okna ±150 kolem ratingu; když je prázdné, okno rozšíříme
    for (const w of [150, 300, 600, 5000]) {
      const near = src.filter((p) => Math.abs(p.rating - stats.puzzleRating) <= w);
      if (near.length) return near[Math.floor(Math.random() * near.length)];
    }
    return src[0] ?? OWN_PUZZLES[0];
  }

  let puzzle = $state<Puzzle>(OWN_PUZZLES[0]);
  let step = $state(0);
  let fen = $state(OWN_PUZZLES[0].fen);
  let lastMove = $state<[string, string] | null>(null);
  let status = $state<'intro' | 'play' | 'wrong' | 'solved' | 'failed'>('intro');
  let failedOnce = $state(false);
  let marked = $state<string[]>([]);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let ratingDelta = $state<number | null>(null);
  let preSan = $state('');
  let startFen = $state('');

  const solverColor = $derived(startFen ? (startFen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(solverColor === 'w' ? 'white' : 'black');

  function load(p: Puzzle) {
    hinted = false;
    puzzle = p;
    step = 0;
    status = 'intro';
    failedOnce = false;
    marked = [];
    shapes = [];
    ratingDelta = null;
    preSan = '';
    if (p.pre) {
      const r = tryMove(p.fen, p.pre)!;
      startFen = r.chess.fen();
      fen = p.fen;
      lastMove = null;
      preSan = cz(r.move.san);
      // nejdřív ukážeme pozici, pak soupeř zahraje svůj tah
      setTimeout(() => {
        if (puzzle?.id !== p.id) return;
        fen = startFen;
        const m = parseUci(p.pre!);
        lastMove = [m.from, m.to];
        r.move.captured ? sound.capture() : sound.move();
        status = 'play';
      }, 700);
    } else {
      startFen = p.fen;
      fen = p.fen;
      lastMove = null;
      status = 'play';
    }
  }

  function updateRating(win: boolean) {
    const k = stats.puzzlesSolved + stats.puzzlesFailed < 30 ? 32 : 20;
    const expected = 1 / (1 + Math.pow(10, (puzzle.rating - stats.puzzleRating) / 400));
    const delta = Math.round(k * ((win ? 1 : 0) - expected));
    stats.puzzleRating = Math.max(400, stats.puzzleRating + delta);
    ratingDelta = delta;
  }

  /** taktika dne vyřešená už dřív dnes: dá se zopakovat, ale znovu se nepočítá */
  let noRecord = $state(false);

  function record(win: boolean) {
    if (noRecord) return;
    counter++;
    localStorage.setItem('sachmat.puzzleCounter', String(counter));
    const pr = (progress[puzzle.id] ??= { ok: 0, fail: 0, due: 0 });
    if (win) {
      pr.ok++;
      pr.fail = 0;
      pr.due = counter + 1000;
      stats.puzzlesSolved++;
      stats.puzzleStreak++;
    } else {
      pr.fail++;
      // chybnou úlohu zopakujeme brzy (po 5 dalších)
      pr.due = counter + 5;
      stats.puzzlesFailed++;
      stats.puzzleStreak = 0;
    }
    persist('sachmat.puzzles', progress);
    if (series && !seriesDone) win ? series.ok++ : series.fail++;
    recordThemes(puzzle.tags, win);
    updateRating(win);
    saveStats();
    bumpDay('puzzles');
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' && status !== 'wrong') return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    const expected = puzzle.moves[step];
    const correct = uci === expected || r.chess.isCheckmate() || (step === 0 && puzzle.accept?.includes(uci));

    marked = [];
    shapes = [];
    hinted = false;
    if (!correct) {
      sound.warn();
      status = 'wrong';
      const prev = fen;
      const prevLast = lastMove;
      fen = r.chess.fen();
      lastMove = [from, to];
      setTimeout(() => {
        fen = prev;
        lastMove = prevLast;
      }, 600);
      if (!failedOnce) {
        failedOnce = true;
        record(false);
      }
      return;
    }

    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    status = 'play';
    const altSolved = step === 0 && uci !== expected && !r.chess.isCheckmate();
    step++;
    if (altSolved || step >= puzzle.moves.length || r.chess.isCheckmate()) {
      solved();
      return;
    }
    const reply = puzzle.moves[step];
    const pid = puzzle.id;
    setTimeout(() => {
      if (puzzle?.id !== pid) return;
      const rr = tryMove(fen, reply);
      if (!rr) return;
      fen = rr.chess.fen();
      const m = parseUci(reply);
      lastMove = [m.from, m.to];
      rr.move.captured ? sound.capture() : sound.move();
      step++;
      if (step >= puzzle.moves.length) solved();
    }, 450);
  }

  function solved() {
    status = failedOnce ? 'failed' : 'solved';
    if (isDaily && !stats.dailyDone.includes(today())) {
      stats.dailyDone = [...stats.dailyDone.slice(-60), today()];
      saveStats();
    }
    if (!failedOnce) {
      sound.good();
      record(true);
    }
  }

  // nápověda: zvýrazní figuru, kterou se táhne (další krok je „Ukaž řešení“)
  let hinted = $state(false);
  function showHint() {
    marked = [parseUci(puzzle.moves[step]).from];
    hinted = true;
  }

  /** „Ukaž řešení“ stojí body – první ťuknutí se jen zeptá */
  let askReveal = $state(false);
  let askTimer: ReturnType<typeof setTimeout> | undefined;
  function revealClick() {
    clearTimeout(askTimer);
    if (failedOnce || noRecord || askReveal) {
      askReveal = false;
      showSolution();
    } else {
      askReveal = true;
      askTimer = setTimeout(() => (askReveal = false), 5000);
    }
  }

  function showSolution() {
    if (!failedOnce) {
      failedOnce = true;
      record(false);
    }
    const m = parseUci(puzzle.moves[step]);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  async function changeFilter() {
    localStorage.setItem('sachmat.puzzleFilter', filterId);
    isDaily = false;
    noRecord = false;
    loading = true;
    all = await loadPuzzles(filterId);
    loading = false;
    load(nextPuzzle());
    if (filterId === 'vse') void loadMixInBackground();
  }

  function next() {
    isDaily = false;
    noRecord = false;
    clearTimeout(askTimer);
    askReveal = false;
    load(nextPuzzle(puzzle.id));
  }

  const solutionSan = $derived.by(() => {
    if (!startFen) return '';
    const c = new Chess(startFen);
    const out: string[] = [];
    for (const u of puzzle.moves) {
      try {
        out.push(cz(c.move(parseUci(u)).san));
      } catch {
        break;
      }
    }
    return out.join(' ');
  });

  const explanation = $derived.by(() => {
    if (puzzle.explain) return { title: puzzle.title ?? '', text: puzzle.explain };
    const t = mainTheme(puzzle.tags);
    const mate = puzzle.tags.find((x) => /^mateIn\d$/.test(x));
    const title = [t ? THEME[t].name : null, mate ? THEME[mate].name : null].filter(Boolean).join(' · ');
    return { title: title || 'Taktika', text: t ? (THEME[t].tip ?? '') : '' };
  });

  const done = $derived(status === 'solved' || status === 'failed');
  /** úlohy z Lichess vysvětlené slovy z pozice a řešení (počítá se až po vyřešení) */
  const auto = $derived(done && !puzzle.explain && puzzle.source === 'lichess' ? explainPuzzle(puzzle) : null);

  onMount(async () => {
    if (isDaily) {
      noRecord = stats.dailyDone.includes(today());
      load(await dailyPuzzle(today()));
      all = await loadPuzzles(filterId);
      loading = false;
      return;
    }
    load(nextPuzzle());
    all = await loadPuzzles(filterId);
    loading = false;
    // když hráč ještě nezačal řešit, vybereme úlohu z celé sady
    if (step === 0 && !failedOnce && (filterId !== 'vse' || progress[puzzle.id])) load(nextPuzzle());
    if (filterId === 'vse') void loadMixInBackground();
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

<section class="puzzles">
  <div class="board-col">
    <Board
      {fen}
      {orientation}
      movable={done || status === 'intro' ? 'none' : orientation}
      {lastMove}
      {marked}
      {shapes}
      onmove={onMove}
    />
  </div>
  <div class="side">
    {#if series}
      <div class="card series" class:done={seriesDone} aria-live="polite">
        {#if seriesDone}
          <strong>Série hotová: {series.ok} z {seriesLen} napoprvé správně.</strong>
          <span class="muted small">
            {series.ok >= seriesLen - 1 ? 'Výborně, tohle téma ti jde.' : 'Tohle téma si zaslouží víc pozornosti – zkus další sérii zítra.'}
          </span>
          <button class="link" onclick={() => (series = null)}>Řešit dál bez počítání</button>
        {:else}
          <strong>Série: {series.ok + series.fail + 1}. úloha z {seriesLen}</strong>
          <progress max={seriesLen} value={series.ok + series.fail}></progress>
        {/if}
      </div>
    {/if}
    <label class="filter">
      <span class="muted small">Téma</span>
      <select bind:value={filterId} onchange={changeFilter}>
        {#each FILTERS as f}<option value={f.id}>{f.label}</option>{/each}
      </select>
    </label>
    <div class="card">
      <div class="top">
        <span class="chip"
          >Rating úloh: <strong>{stats.puzzleRating}</strong>
          {#if ratingDelta !== null}<span class:up={ratingDelta >= 0} class:down={ratingDelta < 0}>
              {ratingDelta >= 0 ? '+' : ''}{ratingDelta}</span
            >{/if}</span
        >
        <span class="chip">Série: {stats.puzzleStreak}</span>
      </div>
      {#if isDaily}<p class="daily">Taktika dne · {new Date().toLocaleDateString('cs-CZ')}{noRecord ? ' · dnes už vyřešena, opakování se nepočítá' : ''}</p>{/if}
      {#if status === 'intro' || status === 'play'}
        <h2>Najdi nejlepší tah za {solverColor === 'w' ? 'bílého' : 'černého'}</h2>
        {#if preSan && status === 'play'}
          <p>Soupeř právě zahrál <strong>{preSan}</strong>. Co tím chce? A co teď můžeš ty?</p>
        {/if}
        <p class="muted">Než táhneš: šachy, braní, hrozby. Které figury nikdo nekryje? Propočítej řešení až do konce.</p>
      {:else if status === 'wrong'}
        <h2 class="bad">To není ono</h2>
        <p>Zkus to znovu. Co tvůj tah dovolí soupeři? Neexistuje něco silnějšího – šach, braní, hrozba?</p>
      {:else}
        <h2 class={status === 'solved' ? 'ok' : ''}>{status === 'solved' ? 'Vyřešeno! 🎉' : 'Hotovo'}</h2>
        {#if explanation.title}<h3>{explanation.title}</h3>{/if}
        {#if auto?.concrete}
          <div class="explain">{#each auto.sentences as s}<CoachText text={s} />{/each}</div>
        {:else if explanation.text}<CoachText text={explanation.text} />{/if}
        <p class="muted">Řešení: {solutionSan}</p>
        <div class="chips">
          {#each visibleThemes(puzzle.tags) as t}<span class="chip">{t}</span>{/each}
          <span class="chip">obtížnost {puzzle.rating}</span>
        </div>
        {#if puzzle.source === 'lichess'}
          <p class="small">
            <a href="https://lichess.org/training/{puzzle.id}" target="_blank" rel="noopener">Úloha #{puzzle.id} na Lichess</a>
          </p>
        {/if}
      {/if}
      <div class="row">
        {#if !done}
          {#if !hinted}<button onclick={showHint} disabled={status === 'intro'}>💡 Nápověda</button>{/if}
          <button onclick={revealClick} class:ask={askReveal} disabled={status === 'intro'}>
            {askReveal ? 'Opravdu? Počítá se jako nevyřešená' : 'Ukaž řešení'}
          </button>
        {/if}
        <button class:primary={done} onclick={next}>Další úloha →</button>
      </div>
    </div>
    <p class="muted small">
      {#if loading}Načítám databázi úloh…{:else}Úloh v aplikaci: {PUZZLE_TOTAL_TEXT}.{#if filterId === 'vse' && weak}{' '}Víc úloh dostáváš z tématu, kde chybuješ: {weak.label}.{/if}{/if}
      Vyřešeno: {stats.puzzlesSolved}, nevyřešeno: {stats.puzzlesFailed}. Úlohy, ve kterých chybuješ, se ti vrátí.
      Velká sada úloh pochází z otevřené databáze Lichess (CC0).
    </p>
  </div>
</section>

<style>
  button.ask {
    border-color: var(--bad);
    color: var(--bad);
  }
  .series {
    display: grid;
    gap: 0.3rem;
    padding: 0.6rem 0.9rem;
  }
  .series progress {
    width: 100%;
  }
  .series .link {
    justify-self: start;
    background: none;
    border: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
  }
  .puzzles {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .puzzles {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    gap: 0.75rem;
  }
  .filter {
    display: grid;
    gap: 0.25rem;
  }
  .top {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .daily {
    margin: 0.5rem 0 0;
    color: var(--accent);
    font-weight: 700;
  }
  .up {
    color: var(--good);
    margin-left: 0.3rem;
  }
  .down {
    color: var(--bad);
    margin-left: 0.3rem;
  }
  h2 {
    margin: 0.6rem 0 0.3rem;
    font-size: 1.2rem;
  }
  h3 {
    margin: 0.4rem 0;
    font-size: 1rem;
  }
  .ok {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin: 0.5rem 0;
  }
  .small {
    font-size: 0.85rem;
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .puzzles {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
</style>
