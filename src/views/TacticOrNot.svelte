<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onMount, onDestroy } from 'svelte';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { keepAwake, haptic } from '../lib/device';
  import { engine, type Score } from '../lib/engine';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { loadPositions, type EvalPosition } from '../content/positions';
  import { THEME, mainTheme } from '../content/themes';
  import { cz, formatScore, parseUci, sanOf, tryMove, winPct } from '../lib/chessutil';
  import { lineTokens, type LineToken } from '../lib/balance';
  import { lineFens } from '../lib/fullline';
  import { sound } from '../lib/sound';
  import { stats, bumpDay } from '../lib/store.svelte';
  import { recordDrill } from '../lib/training.svelte';
  import { jetuStats, saveJetu } from '../lib/linedrills.svelte';
  import {
    JETU_ROUNDS,
    addJetuRound,
    classify,
    isCorrect,
    isQuiet,
    isSolutionMove,
    jetuAdvice,
    pickTactics,
    pieceRange,
    planKinds,
    quietOrder,
    remember,
    summarize,
    type JetuAnswer,
    type PositionKind,
    type QuietItem,
    type TacticItem,
    type Verdict,
  } from '../lib/tacticornot';

  // Cvičení pozornosti „Taktika, nebo klid?“: úloha vždycky prozradí, že kombinace existuje – partie ne.
  // Zhruba polovina pozic je z úloh Lichess (hráč má vyhrávající úder), polovina jsou klidné pozice
  // ověřené enginem. Hráč nejdřív rozhodne, co to je, a kombinaci musí doložit prvním tahem.

  type Phase = 'loading' | 'decide' | 'move' | 'result' | 'summary';
  type Shape = { orig: string; dest?: string; brush?: string };
  /** klidná pozice + hodnocení nejlepšího tahu z ověření enginem (bez něj se ověřit nepodařilo) */
  type Quiet = QuietItem & { score?: Score };
  type Item = TacticItem | Quiet;

  const REPLAY_MS = 700;
  /** kolik klidných pozic se nejvýš zkusí ověřit, než se místo ní vezme taktická */
  const QUIET_TRIES = 8;

  let puzzles: Puzzle[] = [];
  let quietPool: EvalPosition[] = [];
  let kinds: PositionKind[] = [];
  let tactics: TacticItem[] = [];
  let quietIdx: number[] = [];
  let upcoming: Promise<Item> | null = null;
  /** číslo kola – výsledky příprav ze starého kola se zahodí */
  let session = 0;
  /** další pozice se právě chystá (pojistka proti dvojímu ťuknutí na „Další pozice“) */
  let pending = false;

  let item = $state<Item | null>(null);
  /** pořadí aktuální pozice (1 = první) */
  let n = $state(0);
  let phase = $state<Phase>('loading');
  let fen = $state('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<Shape[]>([]);
  let answers = $state<JetuAnswer[]>([]);
  let verdict = $state<Verdict | null>(null);
  /** tah, který hráč zahrál jako „první tah kombinace“ */
  let played = $state<{ uci: string; san: string } | null>(null);
  /** dovětek k planému poplachu: co by zahraný tah znamenal (dopočítá engine) */
  let alarmNote = $state('');
  let error = $state('');
  let newBest = $state(false);
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // přehrávání řešení taktické pozice
  let tokens = $state<LineToken[]>([]);
  let fens: string[] = [];
  let step = $state(0);
  let playing = $state(false);
  let replay: ReturnType<typeof setInterval> | null = null;

  const me = $derived(item ? (item.fen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(me === 'w' ? 'white' : 'black');
  const correct = $derived(answers.filter((a) => isCorrect(a.verdict)).length);
  const summary = $derived(summarize(answers));
  const theme = $derived.by(() => {
    if (item?.kind !== 'tactic') return null;
    const t = mainTheme(item.tags);
    return t ? THEME[t] : null;
  });
  const bestSan = $derived(item?.kind === 'quiet' ? sanOf(item.fen, item.best) : '');
  const sec = (ms: number) => (ms / 1000).toFixed(1).replace('.', ',');

  // ---------- příprava pozic ----------

  /** Najde klidnou pozici, kterou engine potvrdí (žádný jediný vyhrávající úder, žádný mat). */
  async function prepareQuiet(): Promise<Quiet | null> {
    for (let attempt = 0; attempt < QUIET_TRIES && quietIdx.length; attempt++) {
      const index = quietIdx.shift()!;
      const q = quietPool[index];
      const turn = q.fen.split(' ')[1] as 'w' | 'b';
      try {
        const a = await engine.analyse(q.fen, { depth: 14, movetime: 1500, multipv: 2 });
        if (isQuiet(a.lines, turn)) return { kind: 'quiet', index, fen: q.fen, best: a.lines[0].pv[0] ?? q.best, score: a.lines[0].score };
      } catch (e) {
        if ((e as Error).message === 'zrušeno') throw e;
        // engine neběží: pozice v sadě jsou předem vybrané jako klidné (hluboká analýza z databáze Lichess)
        return { kind: 'quiet', index, fen: q.fen, best: q.best };
      }
    }
    return null;
  }

  async function prepare(i: number): Promise<Item> {
    if (kinds[i] === 'tactic' && tactics.length) return tactics.shift()!;
    const it = (await prepareQuiet()) ?? tactics.shift();
    if (!it) throw new Error('Nepodařilo se připravit pozici.');
    return it;
  }

  function startRound() {
    stopReplay();
    clearTimeout(timer);
    session++;
    error = '';
    answers = [];
    n = 0;
    newBest = false;
    upcoming = null;
    pending = false;
    kinds = planKinds(JETU_ROUNDS);
    const need = kinds.filter((k) => k === 'tactic').length;
    // dvě navíc do zásoby, kdyby se některou klidnou pozici nepodařilo ověřit
    tactics = pickTactics(puzzles, stats.puzzleRating, need + 2, {
      ...pieceRange(quietPool.map((q) => q.fen)),
      skip: new Set(jetuStats.seenTactics),
    });
    quietIdx = quietOrder(quietPool.length, jetuStats.seenQuiet);
    if (tactics.length < need || !quietPool.length) {
      error = 'Nepodařilo se připravit pozice. Zkus to znovu, až budeš online.';
      return;
    }
    phase = 'loading';
    void nextPosition();
  }

  async function nextPosition() {
    if (pending || phase === 'summary') return;
    stopReplay();
    clearTimeout(timer);
    if (n >= JETU_ROUNDS) return finish();
    const s = session;
    pending = true;
    phase = 'loading';
    verdict = null;
    played = null;
    alarmNote = '';
    shapes = [];
    try {
      const it = await (upcoming ?? prepare(n));
      if (s !== session) return;
      // další pozice se chystá, zatímco hráč přemýšlí
      upcoming = n + 1 < JETU_ROUNDS ? prepare(n + 1) : null;
      upcoming?.catch(() => {});
      item = it;
      n++;
      fen = it.fen;
      // poslední tah se nezvýrazňuje: u klidných pozic žádný není a prozradil by, o jakou pozici jde
      lastMove = null;
      phase = 'decide';
      shownAt = performance.now();
    } catch (e) {
      if (s === session && (e as Error).message !== 'zrušeno') error = 'Nepodařilo se připravit pozici. Zkus to prosím znovu.';
    } finally {
      if (s === session) pending = false;
    }
  }

  // ---------- odpověď ----------

  function claimQuiet() {
    if (phase !== 'decide' || !item) return;
    conclude(classify(item.kind, 'quiet'));
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (phase !== 'move' || !item) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(item.fen, uci);
    if (!r) return;
    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    played = { uci, san: cz(r.move.san) };
    conclude(classify(item.kind, 'tactic', item.kind === 'tactic' && isSolutionMove(item, uci)));
  }

  function conclude(v: Verdict) {
    if (!item) return;
    const it = item;
    const ms = performance.now() - shownAt;
    answers = [...answers, { verdict: v, ms }];
    recordDrill(isCorrect(v), ms);
    saveJetu(
      it.kind === 'tactic'
        ? { ...jetuStats, seenTactics: remember(jetuStats.seenTactics, it.id) }
        : { ...jetuStats, seenQuiet: remember(jetuStats.seenQuiet, it.index) },
    );
    if (isCorrect(v)) sound.good();
    else {
      sound.warn();
      haptic('warn');
    }
    verdict = v;
    phase = 'result';
    if (it.kind === 'tactic') showTactic(it, v);
    else showQuiet(it, v);
  }

  function arrow(uci: string, brush: string): Shape {
    const m = parseUci(uci);
    return { orig: m.from, dest: m.to, brush };
  }

  function showTactic(it: TacticItem, v: Verdict) {
    tokens = lineTokens(it.fen, it.moves) ?? [];
    fens = lineFens(it.fen, it.moves) ?? [it.fen];
    step = 0;
    if (v === 'hit') {
      // jiný mat než v řešení: deska zůstane tak, jak ji hráč zahrál
      if (played && played.uci !== it.moves[0]) return;
      step = 1;
      if (it.moves.length > 1) timer = setTimeout(() => playLine(1), REPLAY_MS);
    } else if (v === 'wrongMove') {
      // chvíli ukážeme zahraný tah, pak se vrátíme a přehrajeme řešení
      timer = setTimeout(() => playLine(0), 900);
    } else {
      showStep(0);
      timer = setTimeout(() => playLine(0), 900);
    }
  }

  function showQuiet(it: Quiet, v: Verdict) {
    if (v === 'calm') {
      shapes = [arrow(it.best, 'green')];
      return;
    }
    const mine = played;
    timer = setTimeout(() => {
      fen = it.fen;
      lastMove = null;
      shapes = mine && mine.uci !== it.best ? [arrow(mine.uci, 'red'), arrow(it.best, 'green')] : [arrow(it.best, 'green')];
    }, 900);
    if (mine) void judgeAlarm(it, mine);
  }

  /** Planý poplach: co by zahraný tah v klidné pozici znamenal? */
  async function judgeAlarm(it: Quiet, mine: { uci: string; san: string }) {
    if (mine.uci === it.best) {
      alarmNote = `Tvůj tah ${mine.san} je dobrý klidný tah – jen to není kombinace, nic jím nevyhraješ.`;
      return;
    }
    const after = tryMove(it.fen, mine.uci);
    if (!it.score || !after) return;
    try {
      const a = await engine.analyse(after.chess.fen(), { depth: 12, movetime: 700 });
      if (item !== it || phase !== 'result' || !a.lines[0]) return;
      const turn = it.fen.split(' ')[1] as 'w' | 'b';
      const drop = winPct(it.score, turn) - winPct(a.lines[0].score, turn);
      const num = (s: Score) => formatScore(s, turn).replace('.', ',').replace('-', '−');
      alarmNote =
        drop >= 12
          ? `Tvůj tah ${mine.san} pozici navíc zhoršuje (hodnocení z ${num(it.score)} na ${num(a.lines[0].score)}). V partii by tě takový „útok“ stál body.`
          : `Tvůj tah ${mine.san} se hrát dá, jen to není kombinace – nic jím nevyhraješ.`;
    } catch {
      /* engine neodpověděl – dovětek prostě nebude */
    }
  }

  // ---------- přehrávání řešení ----------

  function stopReplay() {
    if (replay) clearInterval(replay);
    replay = null;
    playing = false;
  }
  /** Ukáže pozici po `i` tazích řešení (0 = výchozí pozice se šipkami). */
  function showStep(i: number) {
    if (item?.kind !== 'tactic') return;
    step = Math.max(0, Math.min(item.moves.length, i));
    fen = fens[step] ?? item.fen;
    const u = step > 0 ? item.moves[step - 1] : null;
    lastMove = u ? [u.slice(0, 2), u.slice(2, 4)] : null;
    shapes =
      step === 0
        ? [...(played && played.uci !== item.moves[0] ? [arrow(played.uci, 'red')] : []), arrow(item.moves[0], 'green')]
        : [];
  }
  function playLine(from = 0) {
    stopReplay();
    clearTimeout(timer);
    if (item?.kind !== 'tactic') return;
    const total = item.moves.length;
    showStep(from);
    if (step >= total) return;
    playing = true;
    replay = setInterval(() => {
      showStep(step + 1);
      if (step >= total) stopReplay();
    }, REPLAY_MS);
  }
  function stepLine(d: -1 | 1) {
    stopReplay();
    clearTimeout(timer);
    showStep(step + d);
  }

  function finish() {
    phase = 'summary';
    const r = addJetuRound(jetuStats, summarize(answers));
    // první dokončené kolo je rekord vždycky – tím se nechlubíme
    newBest = r.newBest && jetuStats.sessions > 0;
    saveJetu(r.stats);
    bumpDay('drills');
    recordUse('jetu');
  }

  /** Načte úlohy a klidné pozice (při neúspěchu jde zkusit znovu) a spustí kolo. */
  async function begin() {
    error = '';
    phase = 'loading';
    const [p, pos] = await Promise.all([loadPuzzles(), loadPositions()]);
    puzzles = p;
    quietPool = pos.eval;
    startRound();
  }

  onMount(() => void begin());
  onDestroy(() => {
    session++;
    stopReplay();
    clearTimeout(timer);
    engine.cancelAll();
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
  // průběh kola pro lištu dnešního plánu (kolik pozic je hotovo a kolik zbývá)
  $effect(() => {
    reportLive(phase === 'summary' ? JETU_ROUNDS : Math.max(0, n - 1), phase === 'loading' && n === 0 ? 0 : JETU_ROUNDS, 'pozic');
  });
</script>

<a class="back" href="#/trenink">← Trénink</a>
<section class="trainer">
  <div class="board-col">
    <Board {fen} {orientation} movable={phase === 'move' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
  </div>
  <div class="side">
    <div class="card">
      <div class="top">
        <span class="chip">Pozice {Math.min(phase === 'loading' && !error ? n + 1 : Math.max(1, n), JETU_ROUNDS)}/{JETU_ROUNDS}</span>
        <span class="chip">Správně {correct}</span>
        {#if jetuStats.best}<span class="chip">Rekord {jetuStats.best}</span>{/if}
      </div>
      {#if error}
        <p class="bad-text">{error}</p>
        <button onclick={begin}>Zkusit znovu</button>
      {:else if phase === 'loading'}
        <h2>Taktika, nebo klid?</h2>
        <p>Připravuji pozici…</p>
      {:else if phase === 'summary'}
        <h2>Správně {summary.correct} z {summary.total}</h2>
        <p>{jetuAdvice(summary)}</p>
        <ul class="sum">
          <li>Nalezené kombinace: <strong>{summary.hits} z {summary.tactics}</strong></li>
          {#if summary.missed}<li>Přehlédnuté kombinace: <strong>{summary.missed}</strong></li>{/if}
          {#if summary.wrongMove}<li>Špatný první tah: <strong>{summary.wrongMove}</strong></li>{/if}
          <li>Poznané klidné pozice: <strong>{summary.calm} z {summary.quiet}</strong></li>
          {#if summary.falseAlarms}<li>Plané poplachy: <strong>{summary.falseAlarms}</strong></li>{/if}
          <li>Průměrný čas na pozici: <strong>{sec(summary.avgMs)} s</strong></li>
        </ul>
        <p class="muted small">
          {newBest ? 'Nový osobní rekord! ' : ''}Nejlepší kolo: {jetuStats.best} z {JETU_ROUNDS}. Odehraná kola: {jetuStats.sessions},
          celkem {jetuStats.ok} z {jetuStats.total} pozic správně.
        </p>
        <button class="primary wide" onclick={startRound}>Další kolo</button>
      {:else if item && phase === 'decide'}
        <h2>Je tu kombinace, nebo je pozice klidná?</h2>
        <p class="muted">
          Hraješ {me === 'w' ? 'bílými' : 'černými'} a jsi na tahu. Kombinace znamená vynucený zisk materiálu nebo mat.
        </p>
        <div class="choices">
          <button class="primary" onclick={() => (phase = 'move')}>Je tu kombinace</button>
          <button onclick={claimQuiet}>Klidná pozice</button>
        </div>
      {:else if item && phase === 'move'}
        <h2>Ukaž ji – zahraj první tah</h2>
        <p>
          Zahraj na šachovnici první tah kombinace. Teprve potom se dozvíš, jestli tu opravdu něco bylo.
        </p>
        <button class="link" onclick={() => (phase = 'decide')}>← Zpět k rozhodnutí</button>
      {:else if item && verdict}
        {#if verdict === 'hit'}
          <p class="good-text"><strong>✓ Přesně – kombinace tu byla a našel jsi ji.</strong></p>
          {#if item.kind === 'tactic' && played && played.uci !== item.moves[0]}
            <p>Tvůj tah {played.san} dává mat stejně jako tah z řešení.</p>
          {/if}
        {:else if verdict === 'wrongMove'}
          <p class="bad-text"><strong>Kombinace tu je, ale začíná jinak.</strong></p>
          <p>Tvůj tah {played?.san} (červená šipka) nestačí. Podívej se, jak to mělo být:</p>
        {:else if verdict === 'missed'}
          <p class="bad-text"><strong>Tady kombinace byla.</strong></p>
          <p>Přehlédl jsi ji – podívej se, co šlo zahrát:</p>
        {:else if verdict === 'calm'}
          <p class="good-text"><strong>✓ Správně – tady nic nebylo.</strong></p>
          <p>Stačil klidný tah, třeba {bestSan} (zelená šipka).</p>
        {:else}
          <p class="bad-text"><strong>Planý poplach – tady nic nebylo, stačil klidný tah.</strong></p>
          <p>Nejlepší byl {bestSan} (zelená šipka).</p>
          {#if alarmNote}<p>{alarmNote}</p>{/if}
        {/if}
        {#if item.kind === 'tactic'}
          <p class="moves line">
            {#each tokens as t, i}
              <span class="ply">
                {#if t.num}<span class="num">{t.num}</span>{/if}
                <span class:cur={i === step - 1}>{t.san}</span>
              </span>
            {/each}
          </p>
          {#if item.moves.length > 1}
            <div class="replay">
              <button onclick={() => stepLine(-1)} disabled={step === 0} aria-label="O tah zpět">‹</button>
              <button onclick={() => playLine(0)} disabled={playing}>{playing ? 'Přehrávám…' : '▶ Přehrát'}</button>
              <button onclick={() => stepLine(1)} disabled={step >= item.moves.length} aria-label="O tah dál">›</button>
              <span class="muted small">tah {step} / {item.moves.length}</span>
            </div>
          {/if}
          {#if theme}<p class="muted small"><strong>{theme.name}{theme.tip ? ':' : ''}</strong> {theme.tip ?? ''}</p>{/if}
        {/if}
        <button class="primary wide" onclick={nextPosition}>{n >= JETU_ROUNDS ? 'Výsledek' : 'Další pozice'}</button>
      {/if}
    </div>
    <p class="muted small">
      Úloha ti vždycky prozradí, že v pozici něco je. Partie ne. Tady je zhruba polovina pozic z úloh Lichess (CC0) –
      s kombinací – a polovina klidných, ověřených motorem. Trénuješ poznat, kdy se vyplatí počítat a kdy stačí klidný tah.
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
    font-size: var(--fs-md);
  }
  p {
    margin: 0 0 0.6rem;
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .choices button,
  .wide {
    font-size: var(--fs-base);
    min-height: 48px;
    padding: 0.7rem;
  }
  .wide {
    width: 100%;
  }
  .sum {
    margin: 0 0 0.6rem;
    padding-left: 1.2rem;
  }
  .moves {
    font-size: var(--fs-md);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
  }
  .ply {
    white-space: nowrap;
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
    font-size: var(--fs-lg);
    line-height: 1;
  }
</style>
