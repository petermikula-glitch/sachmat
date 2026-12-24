<script lang="ts">
  import Icon from './Icon.svelte';
  // Znovupoužitelné řešení jedné úlohy (Woodpecker, lekce kurzu, vstupní test).
  // Rodič dostane výsledek přes onresult (jen jednou za úlohu) a sám rozhodne, co dál.
  import { Chess, type Square } from 'chess.js';
  import type { Snippet } from 'svelte';
  import Board from './Board.svelte';
  import type { Puzzle } from '../content/puzzles';
  import { THEME, mainTheme } from '../content/themes';
  import { parseUci, tryMove, cz } from '../lib/chessutil';
  import { explainPuzzle } from '../lib/puzzleExplain';
  import CoachText from './CoachText.svelte';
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
    /** jeden pokus (vstupní test): po chybě nebo „Nevím“ jde hráč rovnou dál, úlohu dořešit nemusí */
    oneTry?: boolean;
  }
  let { puzzle, hints = true, explain = true, onresult, onnext, nextLabel = 'Další úloha →', header, focus = [], oneTry = false }: Props = $props();

  let step = $state(0);
  let fen = $state('');
  let startFen = $state('');
  let lastMove = $state<[string, string] | null>(null);
  let status = $state<'intro' | 'play' | 'wrong' | 'solved' | 'failed'>('intro');
  let failed = $state(false);
  /** jeden pokus: hráč úlohu vzdal tlačítkem „Nevím“ (ne špatným tahem) */
  let gaveUp = $state(false);
  let shapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);
  /** nápověda: zvýrazněná figura, kterou se táhne */
  let marked = $state<string[]>([]);
  let started = 0;
  let reported = false;
  let preSan = $state('');

  // jen pro automatické testy ve vývojovém režimu: aktuální řešení úlohy
  if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__sachmatPuzzle = () => ({ moves: puzzle.moves, step, status });

  const solver = $derived((startFen || puzzle.fen).split(' ')[1] as 'w' | 'b');
  const orientation = $derived<'white' | 'black'>(solver === 'w' ? 'white' : 'black');
  const done = $derived(status === 'solved' || status === 'failed');
  /** jeden pokus je vyčerpaný: šachovnice se zamkne a nabídne se pokračování */
  const spent = $derived(oneTry && failed && !done);

  function report(ok: boolean) {
    if (reported) return;
    reported = true;
    onresult(ok, Math.max(0, performance.now() - started));
  }

  $effect(() => {
    const p = puzzle;
    step = 0;
    revealing = false;
    status = 'intro';
    failed = false;
    gaveUp = false;
    shapes = [];
    marked = [];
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
    if ((status !== 'play' && status !== 'wrong') || spent) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    const expected = puzzle.moves[step];
    const correct = uci === expected || r.chess.isCheckmate() || (step === 0 && puzzle.accept?.includes(uci));
    shapes = [];
    marked = [];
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

  /** řešení se právě přehrává (šachovnice je zamčená) */
  let revealing = $state(false);

  /** „Ukaž řešení“: úloha se počítá jako nevyřešená a zbytek řešení se přehraje sám, tah po tahu. */
  async function showSolution() {
    if (revealing) return;
    fail();
    marked = [];
    revealing = true;
    const pid = puzzle.id;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    while (step < puzzle.moves.length) {
      const uci = puzzle.moves[step];
      const m = parseUci(uci);
      shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
      await wait(650);
      if (puzzle.id !== pid) return;
      const r = tryMove(fen, uci);
      if (!r) break;
      fen = r.chess.fen();
      lastMove = [m.from, m.to];
      shapes = [];
      r.move.captured ? sound.capture() : sound.move();
      step++;
      await wait(350);
      if (puzzle.id !== pid) return;
    }
    revealing = false;
    finish();
  }

  /** Jeden pokus: „Nevím“ – úloha je nevyřešená a hráč může hned dál. */
  function giveUp() {
    gaveUp = true;
    fail();
    status = 'wrong';
  }

  function startHint() {
    fail();
    marked = [parseUci(puzzle.moves[step]).from];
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

  /** vysvětlení úlohy z Lichess slovy – počítá se až po vyřešení */
  const auto = $derived(done && explain && puzzle.source === 'lichess' ? explainPuzzle(puzzle) : null);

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
      movable={done || revealing || spent || status === 'intro' ? 'none' : orientation}
      {lastMove}
      {marked}
      {shapes}
      onmove={onMove}
    />
  </div>
  <div class="side">
    {@render header?.()}
    <div class="card">
      {#if status === 'intro' || status === 'play'}
        <h2>Najdi nejlepší tah za {solver === 'w' ? 'bílého' : 'černého'}</h2>
        {#if preSan && status === 'play'}<p>Soupeř zahrál <strong>{preSan}</strong>.</p>{/if}
      {:else if status === 'wrong' && oneTry}
        <h2 class:bad-text={!gaveUp}>{gaveUp ? 'Přeskočeno' : 'To není ono'}</h2>
        <p>Úloha se počítá jako nevyřešená. Můžeš jít rovnou dál.</p>
      {:else if status === 'wrong'}
        <h2 class="bad-text">To není ono</h2>
        <p>Úloha se počítá jako nevyřešená, ale dořeš ji – najdi správný tah.</p>
      {:else if status === 'solved'}
        <h2 class="good-text">✓ Vyřešeno</h2>
      {:else}
        <h2>Řešení dokončeno</h2>
      {/if}
      {#if done && explain}
        <p class="small">Řešení: <strong>{solutionSan}</strong></p>
        {#if auto?.concrete}
          <div class="explain">{#each auto.sentences as s}<CoachText text={s} />{/each}</div>
        {:else if theme}<p class="muted small"><strong>{theme.name}:</strong> {theme.tip ?? ''}</p>{/if}
      {/if}
      <div class="row">
        {#if done}
          {#if onnext}<button class="primary" onclick={onnext}>{nextLabel}</button>{/if}
        {:else if spent}
          {#if onnext}<button class="primary" onclick={onnext}>Pokračovat →</button>{/if}
          <button class="link" onclick={showSolution} disabled={revealing}>{revealing ? 'Přehrávám řešení…' : 'Ukázat řešení'}</button>
        {:else if oneTry}
          <button class="link" onclick={giveUp} disabled={status === 'intro'}>Nevím – přeskočit</button>
        {:else}
          {#if hints && !marked.length}<button onclick={startHint} disabled={status === 'intro'}><Icon name="bulb" size={18} /> Nápověda</button>{/if}
          <button class="link" onclick={showSolution} disabled={status === 'intro' || revealing}>{revealing ? 'Přehrávám řešení…' : hints ? 'Ukaž řešení' : 'Nevím – ukaž řešení a pokračuj'}</button>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  .explain :global(.coach-text) {
    margin: 0.3rem 0;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
</style>
