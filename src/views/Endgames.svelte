<script lang="ts">
  import { onDestroy } from 'svelte';
  import { keepAwake } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { engine } from '../lib/engine';
  import { cz, parseUci, tryMove, winPct } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { ENDGAMES, type Endgame } from '../content/endgames';
  import { endgameProgress, recordEndgame } from '../lib/training.svelte';

  let { id }: { id?: string } = $props();

  const eg = $derived<Endgame | undefined>(ENDGAMES.find((e) => e.id === id));

  let fens = $state<string[]>([]);
  let lastMoves = $state<([string, string] | null)[]>([]);
  let status = $state<'play' | 'thinking' | 'won' | 'lost'>('play');
  let message = $state('');
  let warning = $state('');
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let hints = $state(0);
  let recorded = false;

  const fen = $derived(fens[fens.length - 1] ?? eg?.fen ?? '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const lastMove = $derived(lastMoves[lastMoves.length - 1] ?? null);
  const myColor = $derived(eg ? (eg.fen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(myColor === 'w' ? 'white' : 'black');
  const myMoves = $derived(Math.floor((fens.length - 1 + 1) / 2));
  const LEVEL = ['', 'základ', 'pokročilé', 'mistrovské'];

  function reset() {
    if (!eg) return;
    engine.cancelAll();
    fens = [eg.fen];
    lastMoves = [null];
    status = 'play';
    message = '';
    warning = '';
    shapes = [];
    hints = 0;
    recorded = false;
  }

  $effect(() => {
    void id;
    reset();
  });

  function end(won: boolean, text: string) {
    status = won ? 'won' : 'lost';
    message = text;
    warning = '';
    won ? sound.good() : sound.warn();
    if (!recorded && eg) {
      recorded = true;
      recordEndgame(eg.id, won, myMoves);
    }
  }

  /** Vrací true, když je úloha rozhodnutá. */
  function judge(c: Chess, promotedNow: boolean, scoreForMe: number | null): boolean {
    if (!eg) return true;
    if (c.isCheckmate()) {
      const iWon = c.turn() !== myColor;
      if (eg.goal === 'draw') end(false, 'Mat – tentokrát to neprošlo. Zkus to znovu.');
      else end(iWon, iWon ? `Mat! Zvládnuto za ${myMoves} tahů.` : 'Dostal jsi mat.');
      return true;
    }
    if (c.isDraw() || c.isStalemate()) {
      const why = c.isStalemate() ? 'pat' : c.isInsufficientMaterial() ? 'nedostatek materiálu' : 'remíza';
      if (eg.goal === 'draw') end(true, `Remíza (${why}) – ubránil ses!`);
      else end(false, `Remíza (${why}). ${c.isStalemate() ? 'Pozor na pat – soupeřův král musí mít kam táhnout.' : ''}`);
      return true;
    }
    if (eg.goal === 'promote' && promotedNow && scoreForMe !== null && scoreForMe >= 90) {
      end(true, 'Pěšec se proměnil a výhra je jistá. Výborně!');
      return true;
    }
    if (eg.goal === 'draw') {
      if (scoreForMe !== null && scoreForMe <= 8) {
        end(false, 'Pozice je teď prohraná. Podívej se na myšlenku úlohy a zkus to znovu.');
        return true;
      }
      if (myMoves >= eg.moves) {
        end(true, `Vydržel jsi ${eg.moves} tahů a pozice je pořád remízová. Ubráněno!`);
        return true;
      }
    } else if (myMoves >= eg.moves && c.turn() !== myColor) {
      end(false, `Limit ${eg.moves} tahů vypršel. Zkus to rychleji – podívej se na myšlenku úlohy.`);
      return true;
    }
    return false;
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !eg) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    shapes = [];
    fens = [...fens, r.chess.fen()];
    lastMoves = [...lastMoves, [from, to]];
    r.move.captured ? sound.capture() : sound.move();
    if (judge(r.chess, false, null)) return;
    status = 'thinking';
    const base = fens.length;
    try {
      const a = await engine.analyse(r.chess.fen(), { depth: 16, movetime: 900 });
      if (fens.length !== base) return;
      const line = a.lines[0];
      const score = line ? winPct(line.score, myColor) : 50;
      const promotedNow = !!r.move.promotion;
      if (judge(r.chess, promotedNow, score)) return;
      if (eg.goal !== 'draw' && score < 75) warning = 'Pozor, výhra utekla – vrať tah a zkus jinou cestu.';
      else if (eg.goal === 'draw' && score < 25) warning = 'Pozor, pozice se kazí – zvaž vrácení tahu.';
      else warning = '';
      if (!a.bestmove) return;
      const e = tryMove(r.chess.fen(), a.bestmove)!;
      fens = [...fens, e.chess.fen()];
      const m = parseUci(a.bestmove);
      lastMoves = [...lastMoves, [m.from, m.to]];
      e.move.captured ? sound.capture() : sound.move();
      status = 'play';
      judge(e.chess, false, null);
    } catch (err) {
      if ((err as Error).message !== 'zrušeno') console.error(err);
      status = 'play';
    }
  }

  function undo() {
    if (status === 'thinking' || fens.length < 3) return;
    engine.cancelAll();
    fens = fens.slice(0, -2);
    lastMoves = lastMoves.slice(0, -2);
    status = 'play';
    message = '';
    warning = '';
    shapes = [];
  }

  async function hint() {
    if (status !== 'play') return;
    hints++;
    const f = fen;
    const a = await engine.analyse(f, { depth: 16, movetime: 900 }).catch(() => null);
    if (!a?.bestmove || fen !== f) return;
    const m = parseUci(a.bestmove);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  const sanList = $derived.by(() => {
    if (!eg) return [];
    const c = new Chess(eg.fen);
    const out: string[] = [];
    for (let i = 1; i < fens.length; i++) {
      const moves = c.moves({ verbose: true });
      const next = moves.find((m) => {
        const t = new Chess(c.fen());
        t.move(m);
        return t.fen() === fens[i];
      });
      if (!next) break;
      out.push(cz(c.move(next).san));
    }
    return out;
  });

  onDestroy(() => engine.cancelAll());

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

{#if !eg}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <h1>Koncovky</h1>
    <p>
      Koncovky se nedají jen přečíst – musí se umět zahrát. Tady je dohráváš proti Stockfishi v plné síle. Když se
      pozice pokazí, upozorním tě a můžeš vrátit tah.
    </p>
    <ul class="list">
      {#each ENDGAMES as e}
        {@const p = endgameProgress[e.id]}
        <li>
          <a class="card item" href="#/trenink/koncovky/{e.id}">
            <span class="state" class:done={p?.solved}>{p?.solved ? '✓' : e.goal === 'draw' ? '🛡' : '♔'}</span>
            <span class="txt">
              <strong>{e.title}</strong>
              <span class="muted small">{e.goal === 'draw' ? 'udrž remízu' : e.goal === 'mate' ? 'dej mat' : 'proměň pěšce'} · {LEVEL[e.level]}{p ? ` · pokusů ${p.tries}` : ''}{p?.bestMoves ? ` · nejlépe ${p.bestMoves} tahů` : ''}</span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
    <p class="muted small">Teorii najdeš v knížce v kapitole <a href="#/knizka/koncovky">Koncovky</a>.</p>
  </section>
{:else}
  <a class="back" href="#/trenink/koncovky">← Koncovky</a>
  <section class="trainer">
    <div class="board-col">
      <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <h2>{eg.title}</h2>
        <CoachText text={eg.intro} />
        <p class="muted small">
          {eg.goal === 'draw' ? `Vydrž ${eg.moves} tahů` : `Limit ${eg.moves} tahů`} · tvoje tahy: {myMoves}
          {#if hints} · nápověd: {hints}{/if}
        </p>
        {#if status === 'thinking'}<p class="muted">Soupeř přemýšlí…</p>{/if}
        {#if warning}<p class="warn">{warning}</p>{/if}
        {#if message}<p class={status === 'won' ? 'good-text' : 'bad-text'}><strong>{message}</strong></p>{/if}
        <div class="row">
          {#if status === 'won' || status === 'lost'}
            <button class="primary" onclick={reset}>Znovu</button>
          {:else}
            <button onclick={hint} disabled={status !== 'play'}>💡 Nápověda</button>
            <button onclick={undo} disabled={status !== 'play' || fens.length < 3}>↶ Zpět</button>
            <button class="link" onclick={reset}>Začít znovu</button>
          {/if}
        </div>
      </div>
      <details class="card" open={status === 'lost'}>
        <summary>Myšlenka úlohy</summary>
        <ul>
          {#each eg.idea as t}<CoachText tag="li" text={t} />{/each}
        </ul>
      </details>
      {#if sanList.length}
        <p class="muted small moves">{sanList.map((s, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ${s}` : s)).join(' ')}</p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .narrow {
    max-width: 40rem;
    margin: 0 auto;
    display: grid;
    gap: 0.75rem;
  }
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.4rem;
    font-size: 1.2rem;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
  .item {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    text-decoration: none;
    color: inherit;
  }
  .txt {
    display: grid;
  }
  .state {
    font-size: 1.4rem;
    width: 2rem;
    text-align: center;
  }
  .state.done {
    color: var(--good);
  }
  .warn {
    color: var(--warn);
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  details ul {
    padding-left: 1.2rem;
    margin-bottom: 0;
  }
  details :global(li + li) {
    margin-top: 0.35rem;
  }
</style>
