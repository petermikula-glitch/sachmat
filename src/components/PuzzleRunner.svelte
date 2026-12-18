<script lang="ts">
  // Znovupoužitelné řešení jedné úlohy (Woodpecker, lekce kurzu, vstupní test).
  // Rodič dostane výsledek přes onresult (jen jednou za úlohu) a sám rozhodne, co dál.
  import { Chess, type Square } from 'chess.js';
  import type { Snippet } from 'svelte';
  import Board from './Board.svelte';
  import SocraticPanel from './SocraticPanel.svelte';
  import type { Puzzle } from '../content/puzzles';
  import { THEME, mainTheme } from '../content/themes';
  import { parseUci, tryMove, cz } from '../lib/chessutil';
  import { sound } from '../lib/sound';

  interface Props {
    puzzle: Puzzle;
    /** povolit sokratovskou nápovědu (napovězená úloha se počítá jako nevyřešená) */
    hints?: boolean;
    /** ukazovat po vyřešení téma a řešení */
    explain?: boolean;
    onresult: (ok: boolean, ms: number) => void;
    onnext?: () => void;
    nextLabel?: string;
    header?: Snippet;
    /** témata, která se mají v popisu upřednostnit (např. téma lekce) */
    focus?: string[];
  }
  let { puzzle, hints = true, explain = true, onresult, onnext, nextLabel = 'Další úloha →', header, focus = [] }: Props = $props();

  let step = $state(0);
  let fen = $state('');
  let startFen = $state('');
  let lastMove = $state<[string, string] | null>(null);
  let status = $state<'intro' | 'play' | 'wrong' | 'solved' | 'failed'>('intro');
  let failed = $state(false);
  let shapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);
  let socratic = $state(false);
  let picked = $state<string[]>([]);
  let sShapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);
  let started = 0;
  let reported = false;
  let preSan = $state('');

  // jen pro automatické testy ve vývojovém režimu: aktuální řešení úlohy
  if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__sachmatPuzzle = () => ({ moves: puzzle.moves, step, status });

  const solver = $derived((startFen || puzzle.fen).split(' ')[1] as 'w' | 'b');
  const orientation = $derived<'white' | 'black'>(solver === 'w' ? 'white' : 'black');
  const done = $derived(status === 'solved' || status === 'failed');

  function report(ok: boolean) {
    if (reported) return;
    reported = true;
    onresult(ok, Math.max(0, performance.now() - started));
  }

  $effect(() => {
    const p = puzzle;
    step = 0;
    status = 'intro';
    failed = false;
    shapes = [];
    socratic = false;
    picked = [];
    sShapes = [];
    reported = false;
    preSan = '';
    if (p.pre) {
      const r = tryMove(p.fen, p.pre)!;
      fen = p.fen;
      startFen = r.chess.fen();
      lastMove = null;
      preSan = cz(r.move.san);
      setTimeout(() => {
        if (puzzle.id !== p.id) return;
        fen = startFen;
        const m = parseUci(p.pre!);
        lastMove = [m.from, m.to];
        r.move.captured ? sound.capture() : sound.move();
        status = 'play';
        started = performance.now();
      }, 600);
    } else {
      fen = startFen = p.fen;
      lastMove = null;
      status = 'play';
      started = performance.now();
    }
  });

  function fail() {
    if (!failed) {
      failed = true;
      report(false);
    }
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' && status !== 'wrong') return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    const expected = puzzle.moves[step];
    const correct = uci === expected || r.chess.isCheckmate() || (step === 0 && puzzle.accept?.includes(uci));
    shapes = [];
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
      fail();
      return;
    }
    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    status = 'play';
    const alt = step === 0 && uci !== expected && !r.chess.isCheckmate();
    step++;
    if (alt || step >= puzzle.moves.length || r.chess.isCheckmate()) return finish();
    const reply = puzzle.moves[step];
    const pid = puzzle.id;
    setTimeout(() => {
      if (puzzle.id !== pid) return;
      const rr = tryMove(fen, reply);
      if (!rr) return;
      fen = rr.chess.fen();
      const m = parseUci(reply);
      lastMove = [m.from, m.to];
      rr.move.captured ? sound.capture() : sound.move();
      step++;
      if (step >= puzzle.moves.length) finish();
    }, 400);
  }

  function finish() {
    status = failed ? 'failed' : 'solved';
    if (!failed) {
      sound.good();
      report(true);
    }
  }

  function showSolution() {
    fail();
    socratic = false;
    const m = parseUci(puzzle.moves[step]);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  function startHint() {
    fail();
    picked = [];
    sShapes = [];
    socratic = true;
  }

  function tap(sq: string) {
    if (socratic) picked = picked.includes(sq) ? picked.filter((x) => x !== sq) : [...picked, sq];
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

  const theme = $derived.by(() => {
    const t = puzzle.tags.find((x) => focus.includes(x) && THEME[x]) ?? mainTheme(puzzle.tags);
    return t ? THEME[t] : null;
  });
</script>

<section class="trainer">
  <div class="board-col">
    <Board
      {fen}
      {orientation}
      movable={done || status === 'intro' || socratic ? 'none' : orientation}
      {lastMove}
      marked={socratic ? picked : []}
      shapes={socratic ? sShapes : shapes}
      onmove={onMove}
      onselect={tap}
    />
  </div>
  <div class="side">
    {@render header?.()}
    <div class="card">
      {#if status === 'intro' || status === 'play'}
        <h2>Najdi nejlepší tah za {solver === 'w' ? 'bílého' : 'černého'}</h2>
        {#if preSan && status === 'play'}<p>Soupeř zahrál <strong>{preSan}</strong>.</p>{/if}
      {:else if status === 'wrong'}
        <h2 class="bad-text">To není ono</h2>
        <p>Úloha se počítá jako nevyřešená, ale dořeš ji – najdi správný tah.</p>
      {:else if status === 'solved'}
        <h2 class="good-text">✓ Vyřešeno</h2>
      {:else}
        <h2>Řešení dokončeno</h2>
      {/if}
      {#if socratic && !done}
        <SocraticPanel
          fen={fen}
          best={puzzle.moves[step]}
          bind:picked
          bind:shapes={sShapes}
          plain
          onclose={() => (socratic = false)}
          onreveal={() => showSolution()}
        />
      {/if}
      {#if done && explain}
        <p class="small">Řešení: <strong>{solutionSan}</strong></p>
        {#if theme}<p class="muted small"><strong>{theme.name}:</strong> {theme.tip ?? ''}</p>{/if}
      {/if}
      <div class="row">
        {#if done}
          {#if onnext}<button class="primary" onclick={onnext}>{nextLabel}</button>{/if}
        {:else if !socratic}
          {#if hints}<button onclick={startHint} disabled={status === 'intro'}>🤔 Naveď mě</button>{/if}
          <button class="link" onclick={showSolution} disabled={status === 'intro'}>Ukaž řešení</button>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.15rem;
  }
</style>
