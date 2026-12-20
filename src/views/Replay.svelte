<script lang="ts">
  // „Přehraj si zlom znovu“: pozice před hráčovou chybou z archivované partie, proti soupeři stejné síly,
  // který hraje jako člověk (Maia, je-li v zařízení, jinak „lidský“ soupeř). Logika v lib/replay.ts.
  import { onDestroy, untrack } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { keepAwake } from '../lib/device';
  import { engine, LEVELS } from '../lib/engine';
  import { opponentMove } from '../lib/opponent';
  import { cz, parseUci, tryMove } from '../lib/chessutil';
  import { CLASS_LABEL } from '../lib/coach';
  import { sound } from '../lib/sound';
  import { settings } from '../lib/store.svelte';
  import { archive, hydrate } from '../lib/archive.svelte';
  import { scoreFor } from '../lib/winband';
  import { judgeMove, judgeOver, momentLabel, replayBadge, replayKey, replayLevel, replaySpec, type ReplayEnd, type ReplaySpec } from '../lib/replay';
  import { replays, recordReplay } from '../lib/replays.svelte';

  let { id, ply }: { id?: string; ply?: number } = $props();

  const game = $derived(id ? archive.find((g) => g.id === id) : undefined);
  /** moment z partie: pozice před chybným tahem, rozbor tahu a tahy partie do té chvíle */
  const moment = $derived.by(() => {
    if (!game || !ply || ply < 1) return null;
    const h = hydrate(game);
    const review = h.reviews[ply - 1];
    const fen = h.fens[ply - 1];
    if (!review || !fen || fen.split(' ')[1] !== game.myColor) return null;
    return { review, fen, prefix: game.moves.slice(0, ply - 1), label: momentLabel(fen, review.san) };
  });
  const key = $derived(id && ply ? replayKey(id, ply) : '');
  const rec = $derived(key ? replays[key] : undefined);

  const myColor = $derived(game?.myColor ?? 'w');
  const orientation = $derived<'white' | 'black'>(myColor === 'w' ? 'white' : 'black');
  const level = $derived(game ? replayLevel(game, LEVELS.map((l) => l.rating), settings.level) : settings.level);

  let spec = $state<ReplaySpec | null>(null);
  /** styl soupeře: Maia jen když je v zařízení (nic se nestahuje), jinak „lidský“ soupeř */
  let style = $state<'maia' | 'human'>('human');
  let fens = $state<string[]>([]);
  let ucis = $state<string[]>([]);
  let lastMoves = $state<([string, string] | null)[]>([null]);
  let status = $state<'prep' | 'play' | 'thinking' | 'won' | 'lost' | 'error'>('prep');
  let message = $state('');
  let warning = $state('');
  let note = $state('');
  /** číslo pokusu: výsledek výpočtu z předchozího pokusu se zahodí */
  let run = 0;
  let recorded = false;

  const fen = $derived(fens[fens.length - 1] ?? moment?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1');
  const lastMove = $derived(lastMoves[lastMoves.length - 1] ?? null);
  const myMoves = $derived(Math.ceil(ucis.length / 2));
  const over = $derived(status === 'won' || status === 'lost');

  /** zápis odehraných tahů s čísly podle výchozí pozice */
  const moveText = $derived.by(() => {
    if (!moment) return '';
    const c = new Chess(moment.fen);
    const out: string[] = [];
    let n = Number(moment.fen.split(' ')[5]) || 1;
    for (const [i, u] of ucis.entries()) {
      let m;
      try {
        m = c.move(parseUci(u));
      } catch {
        break;
      }
      if (m.color === 'w') out.push(`${n}. ${cz(m.san)}`);
      else out.push(i === 0 ? `${n}… ${cz(m.san)}` : cz(m.san));
      if (m.color === 'b') n++;
    }
    return out.join(' ');
  });

  async function prepare() {
    const m = moment;
    if (!m) return;
    const my = ++run;
    status = 'prep';
    spec = null;
    try {
      const maia = await import('../lib/maia').then((x) => x.maiaLocal()).catch(() => false);
      if (my !== run) return;
      style = maia ? 'maia' : 'human';
      const a = await engine.analyse(m.fen, { depth: 16, movetime: 900 });
      if (my !== run) return;
      spec = replaySpec(scoreFor(a, myColor) ?? 50);
      restart();
    } catch (err) {
      if (my !== run) return;
      if ((err as Error).message !== 'zrušeno') console.error(err);
      status = 'error';
    }
  }

  function restart() {
    if (!moment) return;
    engine.cancelAll();
    run++;
    fens = [moment.fen];
    ucis = [];
    lastMoves = [null];
    status = spec ? 'play' : 'prep';
    message = '';
    warning = '';
    recorded = false;
  }

  $effect(() => {
    void key;
    untrack(() => void prepare());
  });

  /** pozice po tazích cvičení i s historií (opakování tahů) */
  function board(): Chess {
    const c = new Chess(moment!.fen);
    for (const u of ucis) c.move(parseUci(u));
    return c;
  }

  function overOnBoard(c: Chess): ReplayEnd | null {
    if (!spec) return null;
    if (c.isCheckmate()) return judgeOver(spec, { mate: c.turn() === myColor ? 'them' : 'me' });
    if (c.isDraw()) {
      const why = c.isStalemate() ? 'pat' : c.isInsufficientMaterial() ? 'nedostatek materiálu' : c.isThreefoldRepetition() ? 'opakování pozice' : 'pravidlo 50 tahů';
      return judgeOver(spec, { drawWhy: why });
    }
    return null;
  }

  function finish(end: ReplayEnd) {
    status = end.won ? 'won' : 'lost';
    message = end.text;
    warning = '';
    end.won ? sound.good() : sound.warn();
    if (!recorded && key) {
      recorded = true;
      recordReplay(key, end.won);
    }
  }

  function push(uci: string, c: Chess) {
    const last = c.history({ verbose: true }).at(-1)!;
    fens = [...fens, c.fen()];
    ucis = [...ucis, uci];
    lastMoves = [...lastMoves, [last.from, last.to]];
    if (c.inCheck()) sound.check();
    else if (last.captured) sound.capture();
    else sound.move();
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !spec || !moment || !game) return;
    const uci = from + to + (promotion ?? '');
    if (!tryMove(fen, uci)) return;
    const c = board();
    c.move(parseUci(uci));
    push(uci, c);
    const san = cz(c.history().at(-1)!);
    const end = overOnBoard(c);
    if (end) return finish(end);
    const my = run;
    status = 'thinking';
    try {
      const a = await engine.analyse(c.fen(), { depth: 14, movetime: 900 });
      if (my !== run) return;
      const j = judgeMove(spec, scoreFor(a, myColor) ?? 50, myMoves, san);
      if (j.end) return finish(j.end);
      warning = j.warn ?? '';
      const reply = await opponentMove({ style, level, startFen: game.startFen, moves: [...moment.prefix, ...ucis] }, c.fen(), (n) => (note = n));
      if (my !== run) return;
      if (!reply.bestmove) {
        status = 'play';
        return;
      }
      c.move(parseUci(reply.bestmove));
      push(reply.bestmove, c);
      const end2 = overOnBoard(c);
      if (end2) return finish(end2);
      status = 'play';
    } catch (err) {
      if (my !== run) return;
      if ((err as Error).message !== 'zrušeno') console.error(err);
      status = 'play';
    }
  }

  const bestText = $derived.by(() => {
    const r = moment?.review;
    if (!r?.bestSan) return '';
    return r.bestLine.length > 1 ? `${r.bestSan} (${r.bestLine.join(' ')})` : r.bestSan;
  });

  onDestroy(() => {
    run++;
    engine.cancelAll();
  });
  $effect(() => keepAwake());
</script>

<a class="back" href="#/partie/{id ?? ''}">← Zpět na partii</a>
{#if !game || !moment}
  <section class="narrow">
    <h1>Přehraj si zlom znovu</h1>
    <p>Tenhle moment jsem nenašel – partie už možná v Mých partiích není, nebo v ní chybí rozbor.</p>
    <p><a href="#/partie">Moje partie</a></p>
  </section>
{:else}
  <section class="trainer replay">
    <div class="board-col">
      <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <p class="muted small kicker">Zlom z partie · {moment.label}{rec?.tries ? ` · ${replayBadge(rec)}` : ''}</p>
        {#if status === 'prep'}
          <h2>Přehraj si zlom znovu</h2>
          <p class="muted">Trenér posuzuje výchozí pozici…</p>
        {:else if status === 'error' || !spec}
          <h2>Přehraj si zlom znovu</h2>
          <p class="bad-text">Šachový motor se nepodařilo spustit. Zkontroluj připojení a zkus to znovu.</p>
          <button class="primary" onclick={prepare}>Zkusit znovu</button>
        {:else}
          <h2>{spec.title}</h2>
          <p>{spec.task}</p>
          <p class="muted small">
            Soupeř: {style === 'maia' ? 'Maia' : 'lidský soupeř'} · {LEVELS[level]?.label} ({LEVELS[level]?.elo}) · tvoje tahy: {myMoves} / {spec.moves}
          </p>
          {#if status === 'thinking'}<p class="muted">Soupeř přemýšlí…</p>{/if}
          {#if note}<p class="muted small">{note}</p>{/if}
          {#if warning}<p class="warn">{warning}</p>{/if}
          {#if message}<p class={status === 'won' ? 'good-text' : 'bad-text'} role="status"><strong>{message}</strong></p>{/if}
          <div class="row">
            {#if over}
              <button class="primary" onclick={restart}>Zkusit znovu</button>
            {:else}
              <button class="link" onclick={restart} disabled={ucis.length === 0}>Začít znovu</button>
            {/if}
          </div>
        {/if}
      </div>
      {#if over}
        <div class="card reflect">
          <h3>Pro zamyšlení</h3>
          <p>
            V partii jsi tu zahrál <strong>{moment.label}</strong> – {CLASS_LABEL[moment.review.cls].toLowerCase()}.
            {#if bestText}Trenér doporučoval <strong>{bestText}</strong>.{/if}
          </p>
          <p class="muted small">Čím se tvoje dnešní pokračování liší? Co jsi v partii přehlédl?</p>
        </div>
      {/if}
      {#if moveText}<p class="muted small moves">{moveText}</p>{/if}
    </div>
  </section>
{/if}

<style>
  .narrow {
    max-width: 40rem;
    margin: 0 auto;
  }
  h2 {
    margin: 0 0 0.4rem;
    font-size: 1.2rem;
  }
  h3 {
    margin: 0 0 0.3rem;
    font-size: 1.05rem;
  }
  .kicker {
    margin: 0 0 0.3rem;
  }
  .warn {
    color: var(--warn);
  }
  .reflect p {
    margin: 0.3rem 0;
  }
</style>
