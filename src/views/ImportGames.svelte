<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { plural, count, partie } from '../lib/plural';
  import { importState, rememberAccount, saveImportState, fetchRating } from '../lib/importCheck.svelte';
  import { today, settings, saveSettings } from '../lib/store.svelte';
  import { AUTO_MAX_PER_DAY } from '../lib/autoImport';
  import { Chess } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { engine } from '../lib/engine';
  import { reviewOutsideGame } from '../lib/importReview';
  import { CLASS_ICON, CLASS_LABEL, type MoveReview } from '../lib/coach';
  import { history, setPlayedDates } from '../lib/training.svelte';
  import { archive } from '../lib/archive.svelte';
  import { lichessTimes, chesscomTimes } from '../lib/clocktimes';
  import { localDay } from '../lib/played';
  import { tempoStats, tempoSentence } from '../lib/tempo';
  import { openingOf } from '../lib/openings';
  import { replay, START_FEN } from '../lib/owngame';
  import AiCoach from '../components/AiCoach.svelte';
  import OwnGame from '../components/OwnGame.svelte';
  import { gameContext, positionContext } from '../lib/aicoach';

  // Import vlastních partií z Lichess nebo Chess.com (veřejná API, volá se přímo z prohlížeče)
  // a druhá záložka: partie hraná jinde, zadaná zápisem nebo tahy na šachovnici (components/OwnGame.svelte).

  let { tab }: { tab?: string } = $props();
  const own = $derived(tab === 'vlastni');

  import { loadLichess, loadChessCom, reviewImported, archiveId, type Imported, type Platform } from '../lib/importGames';


  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem('sachmat.import') ?? '{}');
    } catch {
      return {};
    }
  })();

  let platform = $state<Platform>(saved.platform ?? 'lichess');
  let user = $state<string>(saved.user ?? '');
  let games = $state<Imported[]>([]);
  let loading = $state(false);
  let error = $state('');
  let selected = $state<Imported | null>(null);
  let reviews = $state<(MoveReview | null)[] | null>(null);
  let progress = $state<[number, number] | null>(null);
  let focus = $state<MoveReview | null>(null);
  let savedCount = $state(0);

  const done = $derived(new Set(history.map((h) => h.key)));


  async function load() {
    const name = user.trim();
    if (!name) return;
    rememberAccount(platform, name);
    // rating z platformy jde do odhadu síly (lib/outsideRating); chyba sítě nevadí, zkusí se při denní kontrole
    void fetchRating(importState).then((r) => r && saveImportState({ rating: r }));
    loading = true;
    error = '';
    games = [];
    try {
      games = platform === 'lichess' ? await loadLichess(name) : await loadChessCom(name);
      if (!games.length) error = 'Nenašel jsem žádné standardní partie.';
      // partie rozebrané ve starší verzi mají v historii den rozboru – teď známe den, kdy se hrály
      setPlayedDates(new Map(games.filter((g) => g.ts > 0).map((g) => [g.key, { date: localDay(g.ts), at: g.end ?? g.ts }])));
      // počet nových partií (karta na úvodní obrazovce) hned odpovídá tomu, co je vidět tady
      saveImportState({ fresh: games.filter(isNew).length, lastCheck: today() });
    } catch (e) {
      error = (e as Error).message.startsWith('Failed') || (e as Error).name === 'TypeError' ? 'Nepodařilo se spojit se serverem. Jsi online?' : (e as Error).message;
    }
    loading = false;
  }

  async function analyse(g: Imported) {
    selected = g;
    reviews = null;
    focus = null;
    savedCount = 0;
    progress = [0, 1];
    try {
      const res = await reviewImported(g, (d, t) => (progress = [d, t]));
      reviews = res.reviews;
      savedCount = res.saved;
      saveImportState({ fresh: Math.max(0, (importState.fresh ?? 0) - 1) });
      const first = reviews.find((r) => r && (r.cls === 'blunder' || r.cls === 'mistake'));
      focus = first ?? null;
    } catch (e) {
      if ((e as Error).message !== 'zrušeno') error = (e as Error).message;
    }
    progress = null;
  }

  function back() {
    batch = null;
    engine.cancelAll();
    selected = null;
    reviews = null;
    progress = null;
  }

  // ---------- nové partie: rozebrat všechny najednou ----------
  const isNew = (g: Imported) => !done.has(g.key) && g.ts >= (importState.since ?? 0);
  const fresh = $derived(games.filter(isNew));
  /** [kolikátá, z kolika] při hromadném rozboru */
  let batch = $state<[number, number] | null>(null);
  let batchMsg = $state('');
  async function analyseNew() {
    const list = fresh.slice(0, 5);
    batchMsg = '';
    let n = 0;
    for (const g of list) {
      batch = [n + 1, list.length];
      await analyse(g);
      if (!batch || error) break;
      n++;
    }
    const stopped = !batch;
    batch = null;
    if (!stopped) {
      selected = null;
      reviews = null;
      batchMsg = `${plural(n, 'Rozebrána', 'Rozebrány', 'Rozebráno')} ${n} ${partie(n)}. Chyby najdeš v Mých chybách, zahájení v přehledu repertoáru, celé partie v Mých partiích.`;
    }
  }

  // účet je zapamatovaný → seznam se načte sám (až na záložce s partiemi z internetu)
  let autoLoaded = false;
  $effect(() => {
    if (own || autoLoaded) return;
    autoLoaded = true;
    untrack(() => {
      if (user.trim()) void load();
    });
  });

  const bad = $derived((reviews ?? []).filter((r): r is MoveReview => !!r && ['blunder', 'mistake', 'inaccuracy'].includes(r.cls)));
  const summary = $derived.by(() => {
    const mine = (reviews ?? []).filter((r): r is MoveReview => !!r);
    if (!mine.length) return null;
    return {
      acc: Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length),
      blund: mine.filter((r) => r.cls === 'blunder').length,
      mist: mine.filter((r) => r.cls === 'mistake').length,
      inacc: mine.filter((r) => r.cls === 'inaccuracy').length,
    };
  });
  /** kolik chyb vzniklo ze spěchu – jen když partie nese údaje hodin */
  const tempoText = $derived(selected && reviews ? tempoSentence(tempoStats(reviews, selected.times)) : null);
  const stored = $derived(selected && reviews ? archive.some((a) => a.id === archiveId(selected!)) : false);
  const moveNo = (r: MoveReview) => `${Math.ceil(r.ply / 2)}.${r.ply % 2 === 0 ? '..' : ''}`;

  onDestroy(() => engine.cancelAll());
</script>

{#if !selected}
  <a class="back" href="#/trenink">← Trénink</a>
  <nav class="tabs" aria-label="Odkud partie je">
    <a href="#/trenink/import" class:active={!own} aria-current={own ? undefined : 'page'}>Z Lichess / Chess.com</a>
    <a href="#/trenink/import/vlastni" class:active={own} aria-current={own ? 'page' : undefined}>Vlastní partie</a>
  </nav>
  {#if own}
    <OwnGame />
  {:else}
  <section class="narrow">
    <h1>Moje partie z internetu</h1>
    <p>
      Hraješ i na Lichess nebo Chess.com? Načti své poslední partie, trenér je rozebere, chyby se uloží do
      <a href="#/trenink/chyby">Mých chyb</a> a celé partie do <a href="#/partie">Mých partií</a>. Nic se nikam neposílá – partie si stáhne přímo tvůj telefon.
    </p>
    <form
      class="card"
      onsubmit={(e) => {
        e.preventDefault();
        load();
      }}
    >
      <div class="seg" role="radiogroup" aria-label="Server">
        <label><input type="radio" bind:group={platform} value="lichess" /> Lichess</label>
        <label><input type="radio" bind:group={platform} value="chesscom" /> Chess.com</label>
      </div>
      <div class="joinrow">
        <input bind:value={user} placeholder="Uživatelské jméno" aria-label="Uživatelské jméno" autocapitalize="off" autocomplete="username" spellcheck="false" />
        <button class="primary" disabled={loading || !user.trim()}>{loading ? 'Načítám…' : 'Načíst'}</button>
      </div>
      {#if error}<p class="bad-text">{error}</p>{/if}
      <label class="check small" data-testid="auto-toggle">
        <input type="checkbox" checked={settings.autoImport !== false} onchange={(e) => ((settings.autoImport = e.currentTarget.checked), saveSettings())} />
        Nové partie rozebírat automaticky (nejvýš {AUTO_MAX_PER_DAY} denně, po otevření aplikace; partie na minutu vynechávám). Rozbor běží na pozadí a přeruší se, když začneš hrát nebo cvičit.
      </label>
    </form>

    {#if batchMsg}<p class="card good-text" role="status">{batchMsg}</p>{/if}
    {#if fresh.length}
      <div class="card newgames">
        <strong>{count(fresh.length, 'nová partie', 'nové partie', 'nových partií')} k rozboru</strong>
        <span class="muted small">Trenér je projde jednu po druhé (každá zabere asi půl minuty) a chyby uloží do Mých chyb.</span>
        <button class="primary" onclick={analyseNew}>Rozebrat {fresh.length > 5 ? 'prvních 5' : fresh.length === 1 ? 'ji' : 'všechny'}</button>
      </div>
    {/if}
    {#if games.length}
      <ul class="games">
        {#each games as g (g.key)}
          <li>
            <button class="card game" onclick={() => analyse(g)}>
              <span>
                <strong>{g.myColor === 'w' ? g.black : g.white}</strong>
                <span class="muted small">{g.date} · {g.speed} · {g.myColor === 'w' ? 'bílými' : 'černými'} · {Math.ceil(g.moves.length / 2)} tahů</span>
              </span>
              <span class="chip" class:win={g.result === 'výhra'} class:loss={g.result === 'prohra'}>{g.result}</span>
              {#if done.has(g.key)}<span class="chip">rozebráno</span>{:else if isNew(g)}<span class="chip new">nová</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
  {/if}
{:else}
  <button class="link back" onclick={back}>← Seznam partií</button>
  {#if batch}<p class="muted small" role="status">Rozebírám nové partie: {batch[0]} z {batch[1]}. Klepnutím na „Seznam partií“ rozbor zastavíš.</p>{/if}
  <section class="trainer">
    <div class="board-col">
      <Board
        fen={focus ? focus.fenBefore : selected.startFen}
        orientation={selected.myColor === 'w' ? 'white' : 'black'}
        shapes={focus ? focus.arrows : []}
      />
    </div>
    <div class="side">
      <div class="card">
        <h2>{selected.white} – {selected.black}</h2>
        <p class="muted small">{selected.date} · {selected.speed} · {selected.result} · <a href={selected.url} target="_blank" rel="noopener">otevřít originál</a></p>
        {#if progress}
          <p>Trenér rozebírá partii… {progress[0]}/{progress[1]}</p>
          <progress max={progress[1]} value={progress[0]}></progress>
        {:else if summary}
          <p>
            Přesnost <strong>{summary.acc} %</strong> · hrubé chyby {summary.blund} · chyby {summary.mist} · nepřesnosti
            {summary.inacc}
          </p>
          {#if tempoText}<p class="small"><Icon name="clock" size={18} /> {tempoText}</p>{/if}
          {#if savedCount}<p class="good-text small">{savedCount} {plural(savedCount, 'pozice se uložila', 'pozice se uložily', 'pozic se uložilo')} do Mých chyb.</p>{/if}
          {#if stored}<p class="small"><a href="#/partie/{archiveId(selected)}">Projít celou partii s trenérem</a> <span class="muted">(je uložená v Mých partiích)</span></p>{/if}
        {/if}
      </div>
      {#if focus}
        <article class="card">
          <h3>{moveNo(focus)} {focus.san} {CLASS_ICON[focus.cls]} – {CLASS_LABEL[focus.cls]}</h3>
          {#each focus.lines as l}<CoachText text={l} />{/each}
        </article>
      {/if}
      {#if bad.length}
        <ul class="bad">
          {#each bad as r}
            <li>
              <button class:active={focus === r} onclick={() => (focus = r)}>
                <span class="cls {r.cls}">{CLASS_ICON[r.cls]}</span>
                {moveNo(r)} {r.san}
                <span class="muted small">– {r.title}</span>
              </button>
            </li>
          {/each}
        </ul>
      {:else if summary}
        <p class="good-text">Bez chyb – výborná partie!</p>
      {/if}
      {#if summary && reviews}
        {@const g = selected}
        {@const rv = reviews}
        <AiCoach
          kind={focus ? 'position' : 'game'}
          title="Zeptej se AI trenéra"
          resetKey={g.key}
          context={() =>
            focus
              ? positionContext({ fen: focus.fenBefore, myColor: g.myColor, lastReview: focus, note: `Pozice před tahem hráče ${focus.san} v jeho partii.` })
              : gameContext({
                  startFen: g.startFen,
                  moves: g.moves,
                  myColor: g.myColor,
                  reviews: rv,
                  result: g.result,
                  opponent: g.myColor === 'w' ? g.black : g.white,
                })}
          suggestions={focus
            ? ['Proč je tenhle tah chyba?', 'Jak jsem to měl poznat?', 'Jaký byl správný plán?']
            : ['Shrň mi partii', 'Kde se partie zlomila?', 'Na co se zaměřit v tréninku?']}
        />
      {/if}
    </div>
  </section>
{/if}

<style>
  .tabs {
    display: flex;
    gap: 0.4rem;
    max-width: 40rem;
    margin: 0 auto 0.75rem;
  }
  .tabs a {
    flex: 1;
    display: grid;
    place-items: center;
    text-align: center;
    min-block-size: 44px;
    padding: 0.3rem 0.6rem;
    border-radius: 999px;
    background: var(--panel-2);
    color: inherit;
    text-decoration: none;
    font-weight: 600;
    line-height: 1.2;
  }
  .tabs a.active {
    background: var(--accent);
    color: var(--bg);
  }
  .newgames {
    display: grid;
    gap: 0.4rem;
    justify-items: start;
    border-left: 4px solid var(--accent);
  }
  .chip.new {
    background: color-mix(in srgb, var(--accent) 25%, var(--panel));
  }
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
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0 0 0.4rem;
    font-size: var(--fs-base);
  }
  form {
    display: grid;
    /* sloupec se smí zúžit pod šířku obsahu – jinak dlouhý výběr nebo pole roztáhne stránku do strany */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .seg label {
    background: var(--panel-2);
    padding: 0 0.8rem;
    border-radius: 999px;
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .joinrow {
    display: flex;
    gap: 0.5rem;
  }
  .joinrow input {
    flex: 1;
    min-width: 0;
    font: inherit;
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .games,
  .bad {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .game {
    width: 100%;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    text-align: left;
    font: inherit;
    color: inherit;
  }
  .game > span:first-child {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1;
  }
  .chip.win {
    color: var(--good);
  }
  .chip.loss {
    color: var(--bad);
  }
  .bad button {
    width: 100%;
    text-align: left;
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
  }
  .bad button.active {
    border-color: var(--accent);
  }
  .cls {
    font-weight: 700;
    min-width: 1.6rem;
  }
  .cls.blunder {
    color: var(--bad);
  }
  .cls.mistake {
    color: var(--warn);
  }
</style>
