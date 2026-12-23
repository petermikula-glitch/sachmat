<script lang="ts">
  import { recordUse } from '../lib/usage.svelte';
  import { onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { FAMOUS_GAMES } from '../content/games';
  import { engine } from '../lib/engine';
  import { cz, winPct } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { bumpDay } from '../lib/store.svelte';
  import { guessStats, recordGuess, guessPoints } from '../lib/drills.svelte';
  import { getResume, setResume, clearResume, agoText } from '../lib/resume.svelte';

  let { id }: { id?: string } = $props();
  const game = $derived(FAMOUS_GAMES.find((g) => g.id === id));

  const line = $derived.by(() => {
    const c = new Chess();
    const fens = [c.fen()];
    const moves: { san: string; from: string; to: string; uci: string }[] = [];
    for (const m of game?.moves ?? []) {
      const mv = c.move(m);
      fens.push(c.fen());
      moves.push({ san: mv.san, from: mv.from, to: mv.to, uci: mv.from + mv.to + (mv.promotion ?? '') });
    }
    return { fens, moves };
  });

  let side = $state<'w' | 'b' | null>(null);
  let skipOpening = $state(true);
  let ply = $state(0);
  let phase = $state<'guess' | 'judging' | 'feedback' | 'done'>('guess');
  let feedback = $state<{ guess: string; guessFrom: string; guessTo: string; points: number; text: string } | null>(null);
  let points = $state(0);
  let max = $state(0);
  let exact = $state(0);
  let counted = $state(0);

  const fen = $derived(line.fens[ply] ?? new Chess().fen());
  const orientation = $derived<'white' | 'black'>(side === 'b' ? 'black' : 'white');
  const master = $derived(line.moves[ply]);
  const note = $derived(game && phase === 'feedback' ? game.notes[ply] : undefined);
  const shapes = $derived.by(() => {
    if (phase !== 'feedback' || !feedback || !master) return [];
    const s = [{ orig: master.from, dest: master.to, brush: 'green' }];
    if (feedback.guessFrom + feedback.guessTo !== master.from + master.to)
      s.push({ orig: feedback.guessFrom, dest: feedback.guessTo, brush: feedback.points >= 2 ? 'blue' : feedback.points === 1 ? 'yellow' : 'red' });
    return s;
  });
  const lastMove = $derived.by<[string, string] | null>(() => {
    const m = line.moves[ply - 1];
    return m ? [m.from, m.to] : null;
  });
  const moveNo = $derived(`${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`);

  // rozehrané hádání se ukládá po každém tahu
  interface Saved {
    side: 'w' | 'b';
    ply: number;
    points: number;
    max: number;
    exact: number;
    counted: number;
  }
  const rkey = $derived(game ? `guess:${game.id}` : '');
  const saved = $derived(rkey ? getResume<Saved>(rkey) : null);
  function saveProg() {
    if (side && rkey && phase !== 'done') setResume(rkey, { side, ply, points, max, exact, counted });
  }
  function resumeSaved() {
    const sv = saved;
    if (!sv || sv.ply >= line.moves.length) return clearResume(rkey);
    side = sv.side;
    points = sv.points;
    max = sv.max;
    exact = sv.exact;
    counted = sv.counted;
    feedback = null;
    phase = 'guess';
    ply = sv.ply;
    advanceToMine();
  }

  function begin(s: 'w' | 'b') {
    clearResume(rkey);
    side = s;
    points = max = exact = counted = 0;
    feedback = null;
    phase = 'guess';
    // přeskočit prvních 5 tahů zahájení
    let start = skipOpening ? Math.min(10, line.moves.length - 2) : 0;
    if (start < 0) start = 0;
    ply = start;
    advanceToMine();
  }

  /** Dohraje tahy soupeře, dokud není na tahu hráčova strana. */
  function advanceToMine() {
    while (ply < line.moves.length && line.fens[ply].split(' ')[1] !== side) ply++;
    if (ply >= line.moves.length) finish();
  }

  function finish() {
    phase = 'done';
    clearResume(rkey);
    if (game && counted) {
      recordGuess(game.id, { points, max, exact, moves: counted });
      bumpDay('reading');
      recordUse('hadej');
    }
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (phase !== 'guess' || !master) return;
    const c = new Chess(fen);
    let mv;
    try {
      mv = c.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return;
    }
    const uci = mv.from + mv.to + (mv.promotion ?? '');
    max += 3;
    counted++;
    if (uci === master.uci) {
      sound.good();
      points += 3;
      exact++;
      feedback = { guess: cz(mv.san), guessFrom: from, guessTo: to, points: 3, text: `Přesně! Mistr zahrál ${cz(master.san)}. +3 body.` };
      phase = 'feedback';
      return;
    }
    phase = 'judging';
    const atPly = ply;
    let loss: number | null = null;
    try {
      const [g, m] = await Promise.all([
        engine.analyse(c.fen(), { depth: 12, movetime: 700 }),
        engine.analyse(line.fens[ply + 1], { depth: 12, movetime: 700 }),
      ]);
      if (ply !== atPly) return;
      const gs = g.lines[0]?.score;
      const ms = m.lines[0]?.score;
      const me = side!;
      if (c.isCheckmate()) loss = 0;
      else if (gs && ms) loss = Math.max(0, winPct(ms, me) - winPct(gs, me));
    } catch (err) {
      if ((err as Error).message === 'zrušeno') return;
    }
    const p = guessPoints(false, loss);
    points += p;
    p >= 2 ? sound.good() : p === 1 ? sound.move() : sound.warn();
    const verdict =
      p === 2 ? 'Skoro stejně dobrý tah jako mistrův. +2 body.' : p === 1 ? 'Hratelné, ale mistrův tah je lepší. +1 bod.' : loss === null ? 'Nepodařilo se ověřit motorem. 0 bodů.' : 'Tenhle tah pozici zhoršuje. 0 bodů.';
    feedback = { guess: cz(mv.san), guessFrom: from, guessTo: to, points: p, text: `Tvůj tah ${cz(mv.san)}, mistr zahrál ${cz(master.san)}. ${verdict}` };
    phase = 'feedback';
  }

  function cont() {
    feedback = null;
    ply++;
    phase = 'guess';
    advanceToMine();
    saveProg();
  }

  function giveUp() {
    if (counted) finish();
    else {
      side = null;
      phase = 'guess';
    }
  }

  const percent = $derived(max ? Math.round((points / max) * 100) : 0);
  onDestroy(() => engine.cancelAll());
</script>

{#if !game}
  <a class="back" href="#/knizka/partie">← Slavné partie</a>
  <section class="narrow">
    <h1>Hádej tah</h1>
    <p>
      Hraj za jednoho z mistrů a u každého jeho tahu tipni, co zahrál. Za přesnou shodu jsou 3 body, za stejně dobrý tah
      podle motoru 2 body, za hratelný 1 bod. Nejlepší cvičení na „myšlení jako silný hráč“.
    </p>
    <ul class="list">
      {#each FAMOUS_GAMES as g}
        {@const r = guessStats[g.id]}
        <li>
          <a class="card item" href="#/trenink/hadej/{g.id}">
            <strong>{g.title}</strong>
            <span class="muted small">{g.white} – {g.black}, {g.year} · {'★'.repeat(g.level)}{r ? ` · nejlépe ${Math.round((r.points / Math.max(1, r.max)) * 100)} %` : ''}</span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{:else if !side}
  <a class="back" href="#/trenink/hadej">← Hádej tah</a>
  <section class="narrow">
    <h1>{game.title}</h1>
    <p class="muted">{game.white} – {game.black} · {game.event} {game.year}</p>
    <div class="card"><CoachText text={game.lead} /></div>
    {#if saved}
      <div class="card">
        <strong>Máš rozehrané hádání</strong>
        <p class="muted small">Tah {Math.floor(saved.ply / 2) + 1} z {Math.ceil(line.moves.length / 2)} · {saved.points} / {saved.max} bodů · {agoText(saved.t)}</p>
        <div class="row"><button class="primary" onclick={resumeSaved}>Pokračovat</button></div>
      </div>
    {/if}
    <p>{saved ? 'Nebo začni znovu – za koho budeš hádat?' : 'Za koho budeš hádat?'}</p>
    <div class="row">
      <button class="primary" onclick={() => begin(game.orientation === 'black' ? 'b' : 'w')}>
        Za {game.orientation === 'black' ? game.black : game.white} (doporučeno)
      </button>
      <button onclick={() => begin(game.orientation === 'black' ? 'w' : 'b')}>
        Za {game.orientation === 'black' ? game.white : game.black}
      </button>
    </div>
    <label class="check"><input type="checkbox" bind:checked={skipOpening} /> Přeskočit prvních 5 tahů zahájení</label>
    {#if guessStats[game.id]}
      <p class="muted small">Tvůj nejlepší výsledek: {guessStats[game.id].points} / {guessStats[game.id].max} bodů.</p>
    {/if}
  </section>
{:else}
  <a class="back" href="#/trenink/hadej/{game.id}" onclick={() => { engine.cancelAll(); side = null; }}>← {game.title}</a>
  <section class="trainer">
    <div class="board-col">
      <Board {fen} {orientation} movable={phase === 'guess' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <p class="score"><strong>{points}</strong> / {max} bodů · přesně {exact} z {counted}</p>
        {#if phase === 'done'}
          <h2>Konec partie ({game.result.replace('1/2', '½')})</h2>
          <p>Získal jsi {points} z {max} bodů ({percent} %), přesně trefeno {exact} tahů z {counted}.</p>
          <p class="muted small">
            {percent >= 70 ? 'Výborně – přemýšlíš jako mistr.' : percent >= 45 ? 'Dobrá práce. Zkus partii za čas znovu.' : 'Hádat tahy mistrů je těžké – každá partie tě něco naučí.'}
          </p>
          <aside class="idea"><strong>Poučení:</strong> <CoachText tag="span" text={game.lesson} /></aside>
          <div class="row">
            <a class="button primary" href="#/knizka/partie/{game.id}">Projít s komentářem</a>
            <button onclick={() => (side = null)}>Znovu</button>
          </div>
        {:else if phase === 'guess'}
          <h2>{moveNo} Co zahraješ?</h2>
          <p class="muted small">Zahraj tah na šachovnici za {side === 'w' ? game.white : game.black}.</p>
          <div class="row"><button class="link" onclick={giveUp}>Ukončit</button></div>
        {:else if phase === 'judging'}
          <p class="muted">Porovnávám s motorem…</p>
        {:else if feedback}
          <p class={feedback.points >= 2 ? 'good-text' : feedback.points === 1 ? '' : 'bad-text'}><strong>{feedback.text}</strong></p>
          {#if note}<div class="note"><CoachText text={note} /></div>{/if}
          <div class="row"><button class="primary" onclick={cont}>Pokračovat →</button></div>
        {/if}
      </div>
    </div>
  </section>
{/if}

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .item {
    display: grid;
    text-decoration: none;
    color: inherit;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .score {
    margin: 0 0 0.4rem;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  .note {
    border-left: 3px solid var(--accent);
    padding-left: 0.6rem;
    margin-top: 0.4rem;
  }
  .idea {
    margin-top: 0.5rem;
  }
</style>
