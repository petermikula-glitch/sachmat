<script lang="ts">
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { PUZZLES, type Puzzle } from '../content/puzzles';
  import { stats, saveStats, bumpDay, persist } from '../lib/store.svelte';
  import { parseUci, tryMove, cz } from '../lib/chessutil';
  import { sound } from '../lib/sound';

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

  /** Výběr další úlohy: nejdřív ty, které se mají zopakovat, pak nové podle ratingu. */
  function nextPuzzle(exclude?: string): Puzzle {
    const due = PUZZLES.filter((p) => progress[p.id]?.fail && progress[p.id].due <= counter && p.id !== exclude);
    if (due.length) return due[0];
    const fresh = PUZZLES.filter((p) => !progress[p.id] && p.id !== exclude).sort(
      (a, b) => Math.abs(a.rating - stats.puzzleRating) - Math.abs(b.rating - stats.puzzleRating),
    );
    if (fresh.length) return fresh[0];
    // vše vyřešeno – náhodné opakování
    const pool = PUZZLES.filter((p) => p.id !== exclude);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const first = nextPuzzle();
  let puzzle = $state<Puzzle>(first);
  let step = $state(0);
  let fen = $state(first.fen);
  let lastMove = $state<[string, string] | null>(null);
  let status = $state<'play' | 'wrong' | 'solved' | 'failed'>('play');
  let failedOnce = $state(false);
  let marked = $state<string[]>([]);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let ratingDelta = $state<number | null>(null);

  const solverColor = $derived(puzzle.fen.split(' ')[1] as 'w' | 'b');
  const orientation = $derived<'white' | 'black'>(solverColor === 'w' ? 'white' : 'black');

  function load(p: Puzzle) {
    puzzle = p;
    step = 0;
    fen = p.fen;
    lastMove = null;
    status = 'play';
    failedOnce = false;
    marked = [];
    shapes = [];
    ratingDelta = null;
  }

  function updateRating(win: boolean) {
    const k = stats.puzzlesSolved + stats.puzzlesFailed < 30 ? 32 : 20;
    const expected = 1 / (1 + Math.pow(10, (puzzle.rating - stats.puzzleRating) / 400));
    const delta = Math.round(k * ((win ? 1 : 0) - expected));
    stats.puzzleRating = Math.max(400, stats.puzzleRating + delta);
    ratingDelta = delta;
  }

  function record(win: boolean) {
    counter++;
    localStorage.setItem('sachmat.puzzleCounter', String(counter));
    const pr = (progress[puzzle.id] ??= { ok: 0, fail: 0, due: 0 });
    if (win) {
      pr.ok++;
      pr.due = counter + 20;
      stats.puzzlesSolved++;
      stats.puzzleStreak++;
    } else {
      pr.fail++;
      // chybnou úlohu zopakujeme brzy (po 3 dalších)
      pr.due = counter + 3;
      stats.puzzlesFailed++;
      stats.puzzleStreak = 0;
    }
    if (win && pr.fail > 0) pr.fail = 0;
    persist('sachmat.puzzles', progress);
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
    const correct =
      uci === expected ||
      (expected.length === 5 && uci === expected.slice(0, 4) + 'q' && expected[4] === 'q') ||
      r.chess.isCheckmate() ||
      (step === 0 && puzzle.accept?.includes(uci));

    marked = [];
    shapes = [];
    if (!correct) {
      sound.warn();
      status = 'wrong';
      // ukážeme tah a vrátíme ho
      const prev = fen;
      fen = r.chess.fen();
      lastMove = [from, to];
      setTimeout(() => {
        fen = prev;
        lastMove = null;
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
    const altSolved = step === 0 && uci !== expected;
    step++;
    if (altSolved || step >= puzzle.moves.length || r.chess.isCheckmate()) {
      solved();
      return;
    }
    // odpověď soupeře
    const reply = puzzle.moves[step];
    setTimeout(() => {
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
    if (!failedOnce) {
      sound.good();
      record(true);
    }
  }

  function showHint() {
    const m = parseUci(puzzle.moves[step]);
    marked = [m.from];
  }

  function showSolution() {
    if (!failedOnce) {
      failedOnce = true;
      record(false);
    }
    const m = parseUci(puzzle.moves[step]);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  const solutionSan = $derived.by(() => {
    const c = new Chess(puzzle.fen);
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

  const done = $derived(status === 'solved' || status === 'failed');
</script>

<section class="puzzles">
  <div class="board-col">
    <Board
      {fen}
      {orientation}
      movable={done ? 'none' : orientation}
      {lastMove}
      {marked}
      {shapes}
      onmove={onMove}
    />
  </div>
  <div class="side">
    <div class="card">
      <div class="top">
        <span class="chip">Rating úloh: <strong>{stats.puzzleRating}</strong>
          {#if ratingDelta !== null}<span class:up={ratingDelta >= 0} class:down={ratingDelta < 0}>
              {ratingDelta >= 0 ? '+' : ''}{ratingDelta}</span
            >{/if}</span
        >
        <span class="chip">Série: {stats.puzzleStreak}</span>
      </div>
      {#if status === 'play'}
        <h2>Najdi nejlepší tah za {solverColor === 'w' ? 'bílého' : 'černého'}</h2>
        <p class="muted">Než táhneš: šachy, braní, hrozby. Které figury nikdo nekryje?</p>
      {:else if status === 'wrong'}
        <h2 class="bad">To není ono</h2>
        <p>Zkus to znovu. Podívej se, co tvůj tah dovolí soupeři – a jestli neexistuje něco silnějšího.</p>
      {:else}
        <h2 class={status === 'solved' ? 'ok' : ''}>{status === 'solved' ? 'Vyřešeno! 🎉' : 'Hotovo'}</h2>
        <h3>{puzzle.title}</h3>
        <p>{puzzle.explain}</p>
        <p class="muted">Řešení: {solutionSan}</p>
        <div class="chips">
          {#each puzzle.themes as t}<span class="chip">{t}</span>{/each}
        </div>
      {/if}
      <div class="row">
        {#if !done}
          <button onclick={showHint}>💡 Nápověda</button>
          <button onclick={showSolution}>Ukaž řešení</button>
        {/if}
        <button class:primary={done} onclick={() => load(nextPuzzle(puzzle.id))}>Další úloha →</button>
      </div>
    </div>
    <p class="muted small">
      Úloh v aplikaci: {PUZZLES.length}. Vyřešeno: {stats.puzzlesSolved}, nevyřešeno: {stats.puzzlesFailed}. Úlohy, ve
      kterých chybuješ, se ti budou vracet.
    </p>
  </div>
</section>

<style>
  .puzzles {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .puzzles {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .top {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .up {
    color: #69db7c;
    margin-left: 0.3rem;
  }
  .down {
    color: #ff8787;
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
    color: #69db7c;
  }
  .bad {
    color: #ff8787;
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
</style>
