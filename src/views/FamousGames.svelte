<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { FAMOUS_GAMES, GAME_THEMES, type GameStop } from '../content/games';
  import { cz } from '../lib/chessutil';
  import { stats, saveStats, bumpDay } from '../lib/store.svelte';
  import { isTyping } from '../lib/device';
  import { sound } from '../lib/sound';

  let { id }: { id?: string } = $props();
  const game = $derived(FAMOUS_GAMES.find((g) => g.id === id));

  const positions = $derived.by(() => {
    if (!game) return { fens: [] as string[], sans: [] as string[], lasts: [] as ([string, string] | null)[] };
    const c = new Chess();
    const fens = [c.fen()];
    const sans: string[] = [];
    const lasts: ([string, string] | null)[] = [null];
    for (const m of game.moves) {
      const mv = c.move(m);
      fens.push(c.fen());
      sans.push(cz(mv.san));
      lasts.push([mv.from, mv.to]);
    }
    return { fens, sans, lasts };
  });

  let ply = $state(0);
  /** zastávky, které už čtenář vyřešil (nebo přeskočil) */
  let answered = $state<Set<number>>(new Set());
  let stopState = $state<'ask' | 'wrong' | 'hint'>('ask');
  let tryFen = $state<string | null>(null);

  const stop = $derived<GameStop | undefined>(game?.stops.find((s) => s.ply === ply && !answered.has(s.ply)));
  const note = $derived(game && ply > 0 ? game.notes[ply - 1] : undefined);
  const moveLabel = $derived(ply > 0 ? `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${positions.sans[ply - 1]}` : 'Výchozí postavení');

  function go(p: number) {
    if (!game) return;
    // přes nevyřešenou zastávku dopředu nepustíme
    const blocking = game.stops.find((s) => s.ply >= ply && s.ply < p && !answered.has(s.ply));
    const target = blocking ? blocking.ply : p;
    ply = Math.max(0, Math.min(game.moves.length, target));
    stopState = 'ask';
    tryFen = null;
    if (ply === game.moves.length && !stats.gamesStudied.includes(game.id)) {
      stats.gamesStudied = [...stats.gamesStudied, game.id];
      saveStats();
      bumpDay('reading');
    }
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!stop || !game) return;
    const c = new Chess(positions.fens[ply]);
    let mv;
    try {
      mv = c.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return;
    }
    const plain = (s: string) => s.replace(/[+#!?]/g, '');
    if (stop.answer.some((a) => plain(a) === plain(mv.san))) {
      sound.good();
      answered = new Set([...answered, stop.ply]);
      go(ply + 1);
    } else {
      sound.warn();
      stopState = 'wrong';
      tryFen = c.fen();
      setTimeout(() => (tryFen = null), 600);
    }
  }

  function reveal() {
    if (!stop) return;
    answered = new Set([...answered, stop.ply]);
    go(ply + 1);
  }

  function onKey(e: KeyboardEvent) {
    if (!game || isTyping(e)) return;
    if (e.key === 'ArrowRight') go(ply + 1);
    else if (e.key === 'ArrowLeft') go(ply - 1);
    else return;
    e.preventDefault();
  }

  const orientation = $derived(game?.orientation ?? 'white');
  const sideToMove = $derived(positions.fens[ply]?.split(' ')[1] === 'w' ? 'white' : 'black');
</script>

<svelte:window onkeydown={onKey} />

{#if !game}
  <section class="list">
    <a class="back" href="#/knizka">← Knížka</a>
    <h1>Slavné partie s komentářem</h1>
    <p class="muted">
      Partie mistrů minulosti, tah po tahu. Na klíčových místech se tě zeptám, co bys zahrál – zkus to vymyslet, než
      půjdeš dál.
    </p>
    {#each FAMOUS_GAMES as g, i}
      {#if g.theme && !FAMOUS_GAMES[i - 1]?.theme}
        <h2 class="group">Vzorové partie podle strategického tématu</h2>
        <p class="muted">Každá partie učí jeden plán nebo jednu pěšcovou strukturu. Sleduj hlavně, proč mistr volí právě tento plán.</p>
      {/if}
      <a class="card item" href="#/knizka/partie/{g.id}">
        {#if g.theme}<span class="theme">{GAME_THEMES[g.theme]}</span>{/if}
        <strong>{g.title}</strong>
        <span>{g.white} – {g.black}, {g.event} {g.year} <span class="muted">({g.result.replace('1/2', '½')})</span></span>
        <span class="muted small">{g.lead}</span>
        <span class="meta">
          {'★'.repeat(g.level)}{'☆'.repeat(3 - g.level)} · {Math.ceil(g.moves.length / 2)} tahů · {g.stops.length} otázky
          {#if stats.gamesStudied.includes(g.id)}<span class="done">✓ prostudováno</span>{/if}
        </span>
      </a>
    {/each}
  </section>
{:else}
  <section class="player">
    <div class="board-col">
      <Board
        fen={tryFen ?? positions.fens[ply]}
        {orientation}
        movable={stop ? sideToMove : 'none'}
        lastMove={positions.lasts[ply]}
        onmove={onMove}
        onswipe={(d) => go(ply + d)}
      />
      <div class="nav">
        <button onclick={() => go(0)} aria-label="Na začátek"><Icon name="skipStart" size={18} /></button>
        <button onclick={() => go(ply - 1)} aria-label="Předchozí tah">◀</button>
        <span class="pos">{moveLabel}</span>
        <button class="primary" onclick={() => go(ply + 1)} disabled={!!stop || ply >= game.moves.length} aria-label="Další tah">▶</button>
        <button onclick={() => go(game.moves.length)} disabled={!!stop} aria-label="Na konec"><Icon name="skipEnd" size={18} /></button>
      </div>
    </div>
    <div class="side">
      <a class="back" href="#/knizka/partie">← Slavné partie</a>
      <h1>{game.title}</h1>
      <p class="muted">{game.white} – {game.black} · {game.event} {game.year} · <a href="#/trenink/hadej/{game.id}"><Icon name="target" size={18} /> Hádej tah</a></p>
      {#if game.theme}<p class="theme">Téma: {GAME_THEMES[game.theme]}</p>{/if}
      {#if ply === 0}
        <div class="card"><CoachText text={game.lead} /></div>
      {/if}
      {#if stop}
        <div class="card ask">
          <h2>Co bys teď zahrál?</h2>
          <CoachText text={stop.question} />
          {#if stopState === 'wrong'}<p class="bad">Tohle v partii nepřišlo – zkus to ještě jednou.</p>{/if}
          {#if stopState === 'hint' && stop.hint}<p class="muted"><CoachText tag="span" text={stop.hint} /></p>{/if}
          <div class="row">
            {#if stop.hint && stopState !== 'hint'}<button onclick={() => (stopState = 'hint')}><Icon name="bulb" size={18} /> Nápověda</button>{/if}
            <button onclick={reveal}>Ukázat tah</button>
          </div>
        </div>
      {:else if note}
        <div class="card note">
          <h3>{moveLabel}</h3>
          <CoachText text={note} />
        </div>
      {/if}
      {#if ply === game.moves.length}
        <div class="card end">
          <h2>Konec partie ({game.result.replace('1/2', '½')})</h2>
          <CoachText text={game.lesson} />
        </div>
      {/if}
      <div class="moves" aria-label="Zápis partie">
        {#each positions.sans as s, i}
          {#if i % 2 === 0}<span class="no">{i / 2 + 1}.</span>{/if}
          <button class="mv" class:on={ply === i + 1} class:noted={!!game.notes[i]} onclick={() => go(i + 1)}>{s}</button>
        {/each}
      </div>
    </div>
  </section>
{/if}

<style>
  .list {
    max-width: 46rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .item {
    display: grid;
    gap: 0.2rem;
    color: inherit;
    text-decoration: none;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--accent);
  }
  .done {
    color: var(--good);
    margin-left: 0.5rem;
  }
  .group {
    margin: 0.8rem 0 0;
    font-size: var(--fs-md);
  }
  .theme {
    justify-self: start;
    margin: 0;
    padding: 0.05rem 0.5rem;
    border: 1px solid var(--accent);
    border-radius: 999px;
    color: var(--accent);
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .player {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .player {
      grid-template-columns: minmax(0, min(78vh, 60%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .player {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
  .nav {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    margin-top: 0.4rem;
  }
  .pos {
    flex: 1;
    text-align: center;
    font-weight: 600;
  }
  .side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
    align-content: start;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  h2,
  h3 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  .ask {
    border-left: 4px solid var(--accent);
  }
  .bad {
    color: var(--bad);
  }
  .row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.3rem;
    font-size: var(--fs-sm);
    max-height: 30vh;
    overflow-y: auto;
  }
  .no {
    color: var(--muted);
    align-self: center;
  }
  .mv {
    padding: 0.1rem 0.3rem;
    min-height: 0;
    background: transparent;
    border: 0;
    color: inherit;
  }
  .mv.noted {
    text-decoration: underline dotted var(--accent);
  }
  .mv.on {
    background: var(--accent);
    color: var(--bg);
    border-radius: 4px;
  }
</style>
