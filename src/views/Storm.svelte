<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onDestroy } from 'svelte';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { stats, saveStats, bumpDay } from '../lib/store.svelte';
  import { parseUci, tryMove } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { haptic, keepAwake } from '../lib/device';

  // Bouřka úloh: 3 minuty, úlohy od lehkých po těžké. Chyba = −10 s.
  const TOTAL = 180_000;
  const PENALTY = 10_000;

  let phase = $state<'ready' | 'run' | 'over'>('ready');
  let pool: Puzzle[] = [];
  let used = new Set<string>();
  let puzzle = $state<Puzzle | null>(null);
  let fen = $state('8/8/8/8/8/8/8/8 w - - 0 1');
  let step = 0;
  let lastMove = $state<[string, string] | null>(null);
  let solved = $state(0);
  let errors = $state(0);
  let combo = $state(0);
  let bestCombo = $state(0);
  let left = $state(TOTAL);
  let endAt = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let flash = $state<'ok' | 'bad' | null>(null);
  let newRecord = $state(false);
  let orientation = $state<'white' | 'black'>('white');

  async function start() {
    const all = await loadPuzzles();
    // krátké úlohy (max. 2 tahy řešitele), ať to odsýpá
    pool = all.filter((p) => p.source === 'lichess' && p.moves.length <= 4);
    used = new Set();
    solved = 0;
    errors = 0;
    combo = 0;
    bestCombo = 0;
    newRecord = false;
    left = TOTAL;
    endAt = Date.now() + TOTAL;
    phase = 'run';
    nextPuzzle();
    timer = setInterval(tick, 100);
  }

  function tick() {
    left = Math.max(0, endAt - Date.now());
    if (left <= 0) finish();
  }

  function finish() {
    if (timer) clearInterval(timer);
    timer = null;
    phase = 'over';
    if (solved > stats.stormBest) {
      stats.stormBest = solved;
      newRecord = solved > 0;
    }
    saveStats();
    if (solved) bumpDay('puzzles', solved);
    recordUse('bourka');
  }

  /** Obtížnost roste s počtem vyřešených úloh: 700 → ~2000. */
  function nextPuzzle() {
    const target = 700 + solved * 45;
    let near: Puzzle[] = [];
    for (const w of [60, 120, 250, 600]) {
      near = pool.filter((p) => !used.has(p.id) && Math.abs(p.rating - target) <= w);
      if (near.length) break;
    }
    const p = near[Math.floor(Math.random() * near.length)] ?? pool[0];
    used.add(p.id);
    puzzle = p;
    step = 0;
    const r = tryMove(p.fen, p.pre!);
    if (!r) return nextPuzzle();
    fen = r.chess.fen();
    const m = parseUci(p.pre!);
    lastMove = [m.from, m.to];
    orientation = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (phase !== 'run' || !puzzle) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    const ok = uci === puzzle.moves[step] || r.chess.isCheckmate();
    if (!ok) {
      sound.warn();
      haptic('warn');
      errors++;
      combo = 0;
      endAt -= PENALTY;
      flashIt('bad');
      tick();
      if (phase === 'run') nextPuzzle();
      return;
    }
    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    step++;
    if (step >= puzzle.moves.length || r.chess.isCheckmate()) {
      solved++;
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      // za sérii 5 správných bonus 3 s
      if (combo % 5 === 0) endAt += 3000;
      flashIt('ok');
      setTimeout(() => phase === 'run' && nextPuzzle(), 250);
      return;
    }
    const reply = puzzle.moves[step];
    const p = puzzle;
    setTimeout(() => {
      if (puzzle !== p || phase !== 'run') return;
      const rr = tryMove(fen, reply);
      if (!rr) return;
      fen = rr.chess.fen();
      const m = parseUci(reply);
      lastMove = [m.from, m.to];
      sound.move();
      step++;
    }, 250);
  }

  function flashIt(k: 'ok' | 'bad') {
    flash = k;
    setTimeout(() => (flash = null), 350);
  }

  const clock = $derived(`${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`);

  $effect(() => keepAwake());
  onDestroy(() => timer && clearInterval(timer));
  // průběh kola pro lištu dnešního plánu (uplynulý čas)
  $effect(() => {
    reportLive(Math.round((TOTAL - left) / 1000), phase === 'run' ? TOTAL / 1000 : 0, 's');
  });
</script>

<section class="storm">
  <div class="board-col" class:ok={flash === 'ok'} class:bad={flash === 'bad'}>
    <Board {fen} {orientation} movable={phase === 'run' ? orientation : 'none'} {lastMove} onmove={onMove} />
  </div>
  <div class="side">
    <h1>Bouřka úloh</h1>
    {#if phase === 'ready'}
      <div class="card">
        <p>
          <strong>3 minuty, co nejvíc úloh.</strong> Začínají lehké a postupně přituhuje. Za chybu ztratíš 10 sekund, za
          každých 5 správných v řadě získáš 3 sekundy.
        </p>
        <p class="muted">Tvůj rekord: <strong>{stats.stormBest}</strong></p>
        <button class="primary big" onclick={start}>Spustit</button>
      </div>
    {:else if phase === 'run'}
      <div class="hud">
        <span class="time" class:low={left < 20000}>{clock}</span>
        <span class="score">{solved}</span>
        <span class="muted">série {combo}</span>
      </div>
      <p class="muted">Najdi nejlepší tah za {orientation === 'white' ? 'bílého' : 'černého'}.</p>
      <button class="link" onclick={finish}>Ukončit</button>
    {:else}
      <div class="card">
        <h2>{newRecord ? 'Nový rekord! 🏆' : 'Konec'}</h2>
        <p class="result"><strong>{solved}</strong> vyřešených úloh</p>
        <p class="muted">Chyby: {errors} · nejdelší série: {bestCombo} · rekord: {stats.stormBest}</p>
        <p class="muted small">
          Rychlost je fajn, ale v partii vyhrává přesnost. Když děláš hodně chyb, zpomal – čas za chybu tě stojí víc, než
          chvilka přemýšlení.
        </p>
        <button class="primary" onclick={start}>Znovu</button>
        <a class="button" href="#/trenink">Zpět na trénink</a>
      </div>
    {/if}
  </div>
</section>

<style>
  .storm {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .storm {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(260px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .storm {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
  .board-col {
    border-radius: 6px;
    transition: box-shadow 0.2s;
  }
  .board-col.ok {
    box-shadow: 0 0 0 4px var(--good);
  }
  .board-col.bad {
    box-shadow: 0 0 0 4px var(--bad);
  }
  h1 {
    margin: 0.2rem 0;
  }
  .hud {
    display: flex;
    align-items: baseline;
    gap: 1rem;
  }
  .time {
    font-size: var(--fs-2xl);
    font-variant-numeric: tabular-nums;
    font-weight: 700;
  }
  .time.low {
    color: var(--bad);
  }
  .score {
    font-size: var(--fs-2xl);
    font-weight: 700;
    color: var(--accent);
  }
  .result {
    font-size: var(--fs-lg);
  }
  .big {
    font-size: var(--fs-md);
    padding: 0.7rem 1.4rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
