<script module lang="ts">
  import { NO_FILTER, PAGE_SIZE, type ListFilter } from '../lib/archiveList';
  import Illustration from '../components/Illustration.svelte';

  // Filtr, hledání a počet zobrazených partií přežijí otevření partie a návrat do seznamu.
  const view = $state<ListFilter & { shown: number }>({ ...NO_FILTER, shown: PAGE_SIZE });
</script>

<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import Face from '../components/Face.svelte';
  import { faceFromOpponent } from '../lib/faces';
  // Moje partie: archiv posledních dohraných partií. Seznam (filtr, hledání, po stránkách) + prohlížení partie s rozborem.
  import Board from '../components/Board.svelte';
  import EvalGraph from '../components/EvalGraph.svelte';
  import GameReport from '../components/GameReport.svelte';
  import { lostOnTime } from '../lib/verdict';
  import WalkPanel from '../components/WalkPanel.svelte';
  import ShareGame from '../components/ShareGame.svelte';
  import CoachText from '../components/CoachText.svelte';
  import HumanShare from '../components/HumanShare.svelte';
  import AiCoach from '../components/AiCoach.svelte';
  import { gameContext } from '../lib/aicoach';
  import { archive, archiveSync, hydrate, removeArchived, MAX_ARCHIVE, type ArchivedGame } from '../lib/archive.svelte';
  import { kindLabel, filterGames, byPlayed, isFiltered, gamesWord, type KindFilter, type ResultFilter } from '../lib/archiveList';
  import { syncEnabled } from '../lib/sync';
  import { CLASS_ICON, CLASS_LABEL } from '../lib/coach';
  import { pending, go } from '../lib/store.svelte';
  import { isTyping } from '../lib/device';
  import { editorLink, openingCut } from '../lib/repcustom';

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  let { id }: { id?: string } = $props();

  const game = $derived<ArchivedGame | undefined>(id ? archive.find((g) => g.id === id) : undefined);
  const h = $derived(game ? hydrate(game) : null);

  let ply = $state(0);
  let walk = $state(false);
  let flipped = $state(false);
  // nová partie → na konec zápisu
  $effect(() => {
    ply = h ? h.sans.length : 0;
    walk = false;
    flipped = false;
  });

  const orientation = $derived<'white' | 'black'>((game?.myColor === 'b') !== flipped ? 'black' : 'white');
  const review = $derived(h && ply > 0 ? h.reviews[ply - 1] : null);
  const shapes = $derived.by(() => {
    if (!review) return [];
    const out: { orig: string; dest: string; brush: string }[] = review.arrows.map((a) => ({ orig: a.orig, dest: a.dest, brush: a.brush }));
    if ((review.cls === 'good' || review.cls === 'ok') && review.bestUci && !out.some((x) => x.brush === 'green'))
      out.push({ orig: review.bestUci.slice(0, 2), dest: review.bestUci.slice(2, 4), brush: 'green' });
    return out;
  });
  const marks = $derived(
    h ? h.reviews.flatMap((r, i) => (r && (r.cls === 'blunder' || r.cls === 'mistake') ? [{ ply: i + 1, kind: r.cls as 'blunder' | 'mistake' }] : [])) : [],
  );
  const pairs = $derived.by(() => {
    const out: { no: number; w?: number; b?: number }[] = [];
    h?.sans.forEach((_, i) => {
      if (i % 2 === 0) out.push({ no: i / 2 + 1, w: i });
      else out[out.length - 1].b = i;
    });
    return out;
  });

  const setPly = (p: number) => (ply = Math.max(0, Math.min(h?.sans.length ?? 0, p)));
  function show(p: number) {
    setPly(p);
    document.querySelector('.board-col')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function onKey(e: KeyboardEvent) {
    if (!game || isTyping(e)) return;
    if (e.key === 'ArrowLeft') setPly(ply - 1);
    else if (e.key === 'ArrowRight') setPly(ply + 1);
    else if (e.key === 'Home') setPly(0);
    else if (e.key === 'End') setPly(h?.sans.length ?? 0);
    else return;
    e.preventDefault();
  }

  function playFromHere() {
    if (!h) return;
    pending.fen = h.fens[ply];
    pending.title = 'Pozice z tvé partie';
    pending.lines = ['Zkus to tentokrát zahrát lépe. Před tahem: šachy, braní, hrozby.'];
    go('/hra');
  }
  function remove() {
    if (!game || !confirm('Odstranit tuto partii z archivu?')) return;
    removeArchived(game.id);
    go('/partie');
  }

  const fmt = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return `${day}. ${m}. ${y}`;
  };
  const kind = (g: ArchivedGame) => kindLabel(g);
  /** soupeř i s ratingem, když ho partie nese (import z Lichess / Chess.com) */
  const opp = (g: ArchivedGame) => (g.oppRating ? `${g.opponent} (${g.oppRating})` : g.opponent);

  // ---------- seznam: filtr, hledání, stránky ----------
  /** od kolika partií má filtr smysl */
  const FILTER_FROM = 6;
  const sorted = $derived(byPlayed(archive));
  const matches = $derived(filterGames(sorted, view));
  const filtered = $derived(isFiltered(view));
  const page = $derived(matches.slice(0, view.shown));
  function setFilter(patch: Partial<{ result: ResultFilter; kind: KindFilter; query: string }>) {
    Object.assign(view, patch);
    view.shown = PAGE_SIZE;
  }
  /** jen část archivu se vejde do synchronizace mezi zařízeními – hráč to má vědět */
  const syncNote = $derived(archive.length > archiveSync.count && syncEnabled());

  function aiGameContext() {
    if (!game || !h) return '';
    return gameContext({
      startFen: game.startFen,
      moves: game.moves,
      myColor: game.myColor,
      reviews: h.reviews,
      result: game.result,
      opponent: `${opp(game)} – ${kind(game)}`,
    });
  }
  const outcomeLabel = { win: 'Výhra', loss: 'Prohra', draw: 'Remíza' } as const;
  const pgnResult = (g: ArchivedGame) => (g.outcome === 'draw' ? '1/2-1/2' : (g.outcome === 'win') === (g.myColor === 'w') ? '1-0' : '0-1');
</script>

<svelte:window onkeydown={onKey} />

{#if !game || !h}
  <a class="back" href="#/hra">← Hra</a>
  <section class="narrow cols">
    <h1>Moje partie</h1>
    {#if id}<p class="muted">Tahle partie už v archivu není.</p>{/if}
    <p class="muted">
      Posledních {MAX_ARCHIVE} partií – proti počítači, online i těch hraných jinde. Ke každé se můžeš vrátit, projít si ji s trenérem a
      zkusit znovu místa, kde jsi chyboval.
    </p>
    <p>
      <a href="#/trenink/import/vlastni">+ Zadat vlastní partii</a> <span class="muted small">(turnaj, partie u šachovnice)</span>
      · <a href="#/trenink/import">Načíst z Lichess / Chess.com</a>
    </p>
    {#if !archive.length}
      <div class="card empty">
        <Illustration name="prazdne-archiv" size={104} alt="Prázdný stolek se zavřeným zápisníkem partií a tužkou" />
        <span>
          <p>Zatím tu nic není. Partie se sem uloží sama, jakmile ji dohraješ (aspoň 5 tahů) – nebo sem zadej partii hranou jinde.</p>
          <a class="button primary" href="#/hra">Zahrát partii</a>
        </span>
      </div>
    {:else}
      {#if archive.length >= FILTER_FROM}
        <form class="filters" role="search" onsubmit={(e) => e.preventDefault()}>
          <input
            type="search"
            value={view.query}
            oninput={(e) => setFilter({ query: e.currentTarget.value })}
            placeholder="Hledat zahájení nebo soupeře"
            aria-label="Hledat v partiích"
            autocomplete="off"
            enterkeyhint="search"
          />
          <label>
            <span class="muted small">Výsledek</span>
            <select value={view.result} onchange={(e) => setFilter({ result: e.currentTarget.value as ResultFilter })}>
              <option value="vse">všechny</option>
              <option value="win">výhry</option>
              <option value="draw">remízy</option>
              <option value="loss">prohry</option>
            </select>
          </label>
          <label>
            <span class="muted small">Druh partie</span>
            <select value={view.kind} onchange={(e) => setFilter({ kind: e.currentTarget.value as KindFilter })}>
              <option value="vse">všechny</option>
              <option value="trener">s trenérem</option>
              <option value="naostro">naostro</option>
              <option value="online">online</option>
              <option value="import">import</option>
              <option value="vlastni">vlastní</option>
            </select>
          </label>
        </form>
        <p class="muted small count" role="status">
          {#if filtered}
            Nalezeno {gamesWord(matches.length)} z {archive.length}.
            <button class="link" onclick={() => setFilter({ result: 'vse', kind: 'vse', query: '' })}>Zrušit filtr</button>
          {:else}
            V archivu je {gamesWord(archive.length)}.
          {/if}
        </p>
      {/if}
      {#if !matches.length}
        <p class="card">Žádná partie neodpovídá hledání.</p>
      {/if}
      <ul class="list">
        {#each page as g (g.id)}
          <li>
            <a class="card item" href="#/partie/{g.id}">
              <span class="res {g.outcome}" aria-hidden="true">{g.outcome === 'win' ? '1' : g.outcome === 'loss' ? '0' : '½'}</span>
              {#if faceFromOpponent(g.opponent)}<Face name={faceFromOpponent(g.opponent)!} size={36} />{/if}
              <span class="txt">
                <strong>{outcomeLabel[g.outcome]} · {opp(g)}</strong>
                <span class="muted small">
                  {fmt(g.date)} · {kind(g)} · {Math.ceil(g.moves.length / 2)} tahů{g.opening ? ` · ${g.opening.split(':')[0]}` : ''}
                </span>
                {#if g.accuracy !== null}
                  <span class="small">
                    přesnost {g.accuracy} %{#if g.blunders}{' '}· <span class="bl">{g.blunders}× hrubá chyba</span>{/if}{#if g.mistakes}{' '}· {g.mistakes}× chyba{/if}
                  </span>
                {/if}
              </span>
              <span class="go" aria-hidden="true">→</span>
            </a>
          </li>
        {/each}
      </ul>
      {#if matches.length > view.shown}
        <button class="more" onclick={() => (view.shown += PAGE_SIZE)}>
          Zobrazit další ({Math.min(PAGE_SIZE, matches.length - view.shown)} z {matches.length - view.shown})
        </button>
      {/if}
      {#if syncNote}
        <p class="muted small">
          Mezi zařízeními se přenáší {archiveSync.count} nejnovějších partií – víc se jich do synchronizace nevejde. Starší partie zůstávají
          v zařízení, kde se rozebraly.
        </p>
      {/if}
    {/if}
  </section>
{:else}
  <a class="back" href="#/partie">← Moje partie</a>
  <section class="trainer">
    <div class="board-col">
      <Board fen={h.fens[ply]} {orientation} lastMove={h.lasts[ply]} {shapes} onswipe={(d) => setPly(ply + d)} />
      <div class="toolbar">
        <button onclick={() => (flipped = !flipped)}>⇅ Otočit</button>
        <button onclick={() => setPly(0)} aria-label="Na začátek"><Icon name="skipStart" size={18} /></button>
        <button onclick={() => setPly(ply - 1)} aria-label="Tah zpět">◀</button>
        <button onclick={() => setPly(ply + 1)} aria-label="Tah vpřed">▶</button>
        <button onclick={() => setPly(h.sans.length)} aria-label="Na konec"><Icon name="skipEnd" size={18} /></button>
      </div>
      <div class="moves" role="list" aria-label="Zápis partie">
        {#each pairs as pair}
          <div class="pair" role="listitem">
            <span class="no">{pair.no}.</span>
            {#each [pair.w, pair.b] as i}
              {#if i !== undefined}
                {@const r = h.reviews[i]}
                <button class="mv {r ? r.cls : ''}" class:only={r?.only} class:active={ply === i + 1} onclick={() => setPly(i + 1)}>
                  {h.sans[i]}{#if r && r.cls !== 'ok'}<sup>{r.only ? '!' : CLASS_ICON[r.cls]}</sup>{/if}
                </button>
              {/if}
            {/each}
          </div>
        {/each}
      </div>
    </div>
    <div class="side">
      <div class="card head">
        <strong>{game.result}</strong>
        <span class="muted small">
          {fmt(game.date)} · {opp(game)} · {kind(game)}{game.opening ? ` · ${game.opening}` : ''}{#if game.url}{' '}· <a href={game.url} target="_blank" rel="noopener">otevřít originál</a>{/if}
        </span>
      </div>
      {#if walk}
        <WalkPanel
          reviews={h.reviews}
          sans={h.sans}
          {ply}
          myColor={game.myColor}
          startFen={game.startFen}
          evals={game.evals}
          onply={setPly}
          onclose={() => (walk = false)}
          onplayhere={playFromHere}
        />
      {:else}
        {#if review}
          <article class="card msg {review.cls === 'best' || review.cls === 'good' ? 'good' : review.cls === 'ok' ? '' : 'warn'}">
            <h3>{review.san} – {review.only ? 'Skvělý tah!' : CLASS_LABEL[review.cls]}</h3>
            {#each review.lines as l}<CoachText text={l} />{/each}
            <HumanShare startFen={game.startFen} moves={game.moves} {ply} {review} />
          </article>
        {/if}
        <GameReport reviews={h.reviews} times={game?.times} gameId={game.id} outcome={game.outcome} onTime={lostOnTime(game.result)} onwalk={() => ((walk = true), setPly(0))} onpick={show} />
      {/if}
      {#if game.evals?.length}
        <EvalGraph values={game.evals} current={ply} {marks} onselect={setPly} />
      {/if}
      <!-- AI trenér jako po dohrané partii (zobrazí se jen s přístupovým kódem) -->
      <AiCoach
        kind="game"
        title="Rozbor partie s AI trenérem"
        context={aiGameContext}
        resetKey={game.id}
        suggestions={['Shrň mi partii', 'Co byl můj hlavní problém?', 'Na co se zaměřit v tréninku?']}
      />
      <div class="row">
        <button onclick={playFromHere}>♟ Zahrát si tuto pozici</button>
        <ShareGame
          game={() => ({
            startFen: game.startFen,
            moves: game.moves,
            white: game.myColor === 'w' ? 'Já' : game.opponent,
            black: game.myColor === 'b' ? 'Já' : game.opponent,
            result: pgnResult(game),
            event: `Šachmat – ${kind(game)}`,
          })}
        />
        {#if game.startFen === START && game.moves.length >= 4}
          <a class="button" href={editorLink({ uci: game.moves.slice(0, 24), side: game.myColor, len: openingCut(game.myColor, game.moves.length), from: 'partie' })}>
            <Icon name="book" size={18} /> Uložit zahájení do repertoáru
          </a>
        {/if}
        <button class="link danger" onclick={remove}>Odstranit z archivu</button>
      </div>
    </div>
  </section>
{/if}

<style>
  .empty {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .empty p {
    margin: 0 0 0.6rem;
  }
  .filters {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-bottom: 0.4rem;
  }
  .filters input {
    grid-column: 1 / -1;
    min-width: 0;
    width: 100%;
  }
  .filters label {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
  }
  .filters select {
    min-width: 0;
    width: 100%;
  }
  .count {
    margin: 0 0 0.6rem;
  }
  .more {
    display: block;
    width: 100%;
    margin-top: 0.6rem;
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    /* sloupec se smí zúžit pod šířku obsahu (dlouhé jméno soupeře, větší písmo) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    text-decoration: none;
    color: inherit;
  }
  .res {
    flex: none;
    width: 2.4rem;
    height: 2.4rem;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-weight: 800;
    background: var(--panel-2);
  }
  .res.win {
    background: color-mix(in srgb, var(--good) 22%, var(--panel));
  }
  .res.loss {
    background: color-mix(in srgb, var(--bad) 18%, var(--panel));
  }
  .txt {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    overflow-wrap: anywhere;
    gap: 0.1rem;
  }
  .bl {
    color: var(--bad);
  }
  .go {
    color: var(--accent);
  }
  .side {
    display: grid;
    gap: 0.75rem;
    align-content: start;
    min-width: 0;
  }
  .head {
    display: grid;
    gap: 0.15rem;
  }
  .toolbar {
    display: grid;
    grid-template-columns: 2fr repeat(4, 1fr);
    gap: 0.35rem;
    margin-top: 0.5rem;
  }
  .toolbar button {
    min-block-size: 44px;
    padding-inline: 0.3rem;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    max-height: 9.5rem;
    overflow-y: auto;
    padding: 0.5rem;
    margin-top: 0.5rem;
    background: var(--panel);
    border-radius: var(--radius);
  }
  .pair {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }
  .no {
    color: var(--muted);
    font-size: var(--fs-sm);
    min-width: 1.6rem;
  }
  .mv {
    background: none;
    border: 0;
    padding: 0.15rem 0.45rem;
    min-block-size: 40px;
    min-inline-size: 0;
    color: var(--text);
    font: inherit;
    border-radius: 4px;
    box-shadow: none;
  }
  .mv.active {
    background: var(--accent);
    color: var(--bg);
  }
  .mv sup {
    font-size: 0.7em;
    margin-left: 1px;
  }
  .mv.blunder sup {
    color: var(--bad);
  }
  .mv.mistake sup {
    color: var(--warn);
  }
  .mv.inaccuracy sup {
    color: var(--c-yellow);
  }
  .mv.best sup,
  .mv.good sup {
    color: var(--good);
  }
  .mv.only sup {
    color: var(--c-blue);
    font-weight: 800;
    font-size: 0.85em;
  }
  .mv.active sup {
    color: inherit;
  }
  .msg h3 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  .msg.good {
    border-left: 4px solid var(--good);
  }
  .msg.warn {
    border-left: 4px solid var(--bad);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .link.danger {
    background: none;
    border: 0;
    box-shadow: none;
    color: var(--bad);
    text-decoration: underline;
    margin-left: auto;
  }
</style>
