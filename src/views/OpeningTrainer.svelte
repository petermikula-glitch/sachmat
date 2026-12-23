<script lang="ts">
  import { recordUse } from '../lib/usage.svelte';
  import { count } from '../lib/plural';
  import { untrack } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { REPERTOIRES, type RepLine } from '../content/repertoire';
  import { persist, today, bumpDay, route } from '../lib/store.svelte';
  import { cz } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { openingLog } from '../lib/openingLog.svelte';
  import { archive } from '../lib/archive.svelte';
  import { repertoireDeviations, type OpeningGame } from '../lib/repdev';
  import RepEditor from '../components/RepEditor.svelte';
  import LevelBook from '../components/LevelBook.svelte';
  import { CUSTOM_REP_ID, activeRepertoires, customRepertoire, dropCards, editorLink } from '../lib/repcustom';
  import { customRep, renameCustomLine, removeCustomLine, repFlash } from '../lib/repcustom.svelte';

  let { id }: { id?: string } = $props();

  // ---------- moje varianty (pátý repertoár, úložiště sachmat.repCustom) ----------
  const custom = $derived(customRepertoire(customRep.lines));
  const variant = (n: number) => count(n, 'varianta', 'varianty', 'variant');
  const lineText = (moves: string[]) => moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.` : '') + cz(m)).join(' ');
  const shortDate = (d: string) => {
    const [, m, day] = d.split('-').map(Number);
    return `${day}. ${m}.`;
  };
  let editing = $state<string | null>(null);
  let editName = $state('');
  function startRename(lineId: string, name: string) {
    editing = lineId;
    editName = name;
  }
  function saveRename() {
    if (editing && editName.trim()) renameCustomLine(editing, editName);
    editing = null;
  }
  function removeCustom(lineId: string, name: string) {
    if (!confirm(`Smazat variantu „${name}“? Smaže se i její postup v opakování.`)) return;
    removeCustomLine(lineId);
    const { [lineId]: _gone, ...rest } = cards;
    cards = rest;
    persist('sachmat.rep', cards);
  }
  // hláška po uložení varianty se ukáže jednou
  const flash = repFlash.text;
  repFlash.text = '';

  // ---------- repertoár z vlastních partií ----------
  const ownGames = $derived.by(() => {
    const seen = new Map<string, OpeningGame>();
    const all: OpeningGame[] = [
      ...openingLog,
      ...archive.filter((g) => g.startFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).map((g) => ({ d: g.date, c: g.myColor, m: g.moves.slice(0, 16) })),
    ];
    for (const g of all) seen.set(`${g.c}|${g.m.join(' ')}|${g.d}`, g);
    return [...seen.values()];
  });
  // porovnáváme jen s repertoáry, které se hráč opravdu učí (jinak se všemi)
  // … a vždy s vlastními variantami: partie podle nich není odchylka
  const activeReps = $derived.by(() => activeRepertoires(REPERTOIRES, custom, cards));
  const devs = $derived(repertoireDeviations(ownGames, activeReps));
  const mine = $derived(devs.filter((d) => d.who === 'me').slice(0, 5));
  const theirs = $derived(devs.filter((d) => d.who === 'opp' && d.count >= 2).slice(0, 3));
  const rep = $derived(id === CUSTOM_REP_ID ? custom : REPERTOIRES.find((r) => r.id === id));

  // ---------- „Co hrají hráči tvé úrovně“ (#/trenink/repertoar/<id>?uroven) a trénink jedné varianty (?varianta=<id>) ----------
  const query = $derived(new URLSearchParams(route.path.split('?')[1] ?? ''));
  const levelView = $derived(query.has('uroven'));
  const wantLine = $derived(query.get('varianta'));
  /** pokrytí odpovědí: repertoáry, které se učíš, a Moje varianty */
  const coverLines = $derived(activeReps.flatMap((r) => r.lines));

  // ---------- opakování s rozestupy (Leitnerovy krabičky) ----------
  interface Card {
    box: number;
    due: string;
  }
  const INTERVAL = [0, 1, 3, 7, 14, 30, 60];
  let cards = $state<Record<string, Card>>(
    (() => {
      try {
        const all: Record<string, Card> = JSON.parse(localStorage.getItem('sachmat.rep') ?? '{}');
        // postup smazané vlastní varianty se mohl vrátit z jiného zařízení – uklidíme ho
        const kept = dropCards(all, customRep.removed);
        if (kept !== all) persist('sachmat.rep', kept);
        return kept;
      } catch {
        return {};
      }
    })(),
  );
  function addDays(d: string, n: number) {
    const x = new Date(d + 'T12:00:00');
    x.setDate(x.getDate() + n);
    return x.toISOString().slice(0, 10);
  }
  const isDue = (l: RepLine) => !cards[l.id] || cards[l.id].due <= today();
  const learned = (lines: RepLine[]) => lines.filter((l) => (cards[l.id]?.box ?? 0) >= 2).length;
  const dueCount = (lines: RepLine[]) => lines.filter(isDue).length;

  function grade(l: RepLine, ok: boolean) {
    const c = cards[l.id] ?? { box: 0, due: today() };
    const box = ok ? Math.min(INTERVAL.length - 1, c.box + 1) : 1;
    cards = { ...cards, [l.id]: { box, due: addDays(today(), ok ? INTERVAL[box] : 0) } };
    persist('sachmat.rep', cards);
  }

  // ---------- průchod variantou ----------
  let line = $state<RepLine | null>(null);
  let ply = $state(0);
  let fen = $state(new Chess().fen());
  let lastMove = $state<[string, string] | null>(null);
  let mistakes = $state(0);
  let wrongNow = $state(false);
  let comment = $state('');
  let finished = $state(false);
  let sessionDone = $state(0);
  let isNew = $state(false);

  // vlastní varianty můžou být za obě barvy, proto rozhoduje barva varianty
  const myColor = $derived(line?.side ?? rep?.side ?? 'w');
  const myTurnPly = (p: number) => (p % 2 === 0 ? 'w' : 'b') === myColor;
  const hint = $derived.by(() => {
    if (!line || finished || ply >= line.moves.length || !myTurnPly(ply)) return [];
    if (!isNew && !wrongNow) return [];
    try {
      const mv = new Chess(fen).move(line.moves[ply]);
      return [{ orig: mv.from, dest: mv.to, brush: wrongNow ? 'red' : 'green' }];
    } catch {
      return [];
    }
  });

  /** varianta vybraná odkazem (?varianta=…) – zahraje se jednou, pak běží opakování podle plánu */
  let forced: string | null = null;

  function nextLine() {
    if (!rep) return;
    const due = rep.lines.filter(isDue);
    // nejdřív opakování, pak nové
    const reviews = due.filter((l) => cards[l.id]);
    const pickFrom = reviews.length ? reviews : due;
    const pick = forced ? rep.lines.find((l) => l.id === forced) : undefined;
    forced = null;
    line = pick ?? pickFrom[0] ?? null;
    if (!line) return;
    isNew = !cards[line.id];
    ply = 0;
    mistakes = 0;
    wrongNow = false;
    finished = false;
    comment = '';
    fen = new Chess().fen();
    lastMove = null;
    autoPlay();
  }

  function play(san: string) {
    const c = new Chess(fen);
    const mv = c.move(san);
    fen = c.fen();
    lastMove = [mv.from, mv.to];
    mv.captured ? sound.capture() : sound.move();
    comment = line!.comments[ply] ?? '';
    ply++;
  }

  function autoPlay() {
    if (!line) return;
    if (ply >= line.moves.length) return done();
    if (!myTurnPly(ply)) {
      const l = line;
      setTimeout(() => {
        if (line !== l) return;
        play(l.moves[ply]);
        if (ply >= l.moves.length) done();
      }, 500);
    }
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!line || finished || !myTurnPly(ply)) return;
    const c = new Chess(fen);
    let mv;
    try {
      mv = c.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return;
    }
    const want = new Chess(fen).move(line.moves[ply]);
    if (mv.san !== want.san) {
      sound.warn();
      if (!wrongNow) mistakes++;
      wrongNow = true;
      comment = `V repertoáru tu hraješ **${cz(want.san)}** (šipka). Zahraj ho.`;
      // chybný tah ukážeme a deska se vrátí
      const keep = fen;
      fen = c.fen();
      setTimeout(() => (fen = keep), 500);
      return;
    }
    wrongNow = false;
    play(want.san);
    autoPlay();
  }

  function done() {
    if (!line || finished) return;
    finished = true;
    const ok = mistakes === 0;
    grade(line, ok);
    sessionDone++;
    recordUse('repertoar');
    if (sessionDone === 3) bumpDay('drills');
    if (ok) sound.good();
  }

  // jen při změně repertoáru (nebo odkazu na jednu variantu) – nextLine sám čte i mění stav, proto untrack
  $effect(() => {
    forced = wantLine;
    if (rep) untrack(nextLine);
  });

  const movesText = $derived.by(() => {
    if (!line) return '';
    const c = new Chess();
    return line.moves
      .slice(0, ply)
      .map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.` : '') + cz(c.move(m).san))
      .join(' ');
  });
</script>

{#if id === 'nova'}
  <!-- jiné předvyplnění v adrese = nový editor -->
  {#key route.path}<RepEditor />{/key}
{:else if !rep}
  <section class="list">
    <a class="back" href="#/trenink">← Trénink</a>
    <h1>Trenažér zahájení</h1>
    <p class="muted">
      Vyber si repertoár a opakuj ho po kouskách. Variantu, kterou zahraješ bez chyby, uvidíš znovu za pár dní; tu, ve
      které chybuješ, hned zítra. Ke každému tahu se dozvíš, <em>proč</em> se hraje.
    </p>
    {#each REPERTOIRES as r}
      <a class="card item" href="#/trenink/repertoar/{r.id}">
        <strong>{r.name}</strong>
        <span class="muted small">{r.description}</span>
        <span class="meta">
          {variant(r.lines.length)} · naučeno {learned(r.lines)} · na řadě {dueCount(r.lines)}
        </span>
      </a>
    {/each}

    <h2 class="own">Co hrají hráči tvé úrovně</h2>
    <p class="muted small">
      Jaké odpovědi na tvůj repertoár opravdu přicházejí v partiích hráčů tvé síly, které v repertoáru nemáš a na jaké
      pasti soupeři často skočí.
    </p>
    <div class="level-links">
      {#each activeReps as r (r.id)}
        {#if r.lines.length}<a class="button" href="#/trenink/repertoar/{r.id}?uroven">{r.name}</a>{/if}
      {/each}
    </div>

    <h2 class="own">Moje varianty</h2>
    {#if flash}<p class="card good-text" role="status">{flash}</p>{/if}
    {#if custom.lines.length}
      <a class="card item" href="#/trenink/repertoar/{CUSTOM_REP_ID}">
        <strong>{custom.name}</strong>
        <span class="muted small">{custom.description}</span>
        <span class="meta">
          {variant(custom.lines.length)} · naučeno {learned(custom.lines)} · na řadě {dueCount(custom.lines)}
        </span>
      </a>
    {:else}
      <p class="muted small">
        Hraješ něco, co v repertoárech výše není? Přidej si vlastní variantu – zahraješ ji na šachovnici a trenažér ti ji bude opakovat stejně jako ostatní.
      </p>
    {/if}
    <a class="button add" href="#/trenink/repertoar/nova">+ Přidat vlastní variantu</a>
    {#if customRep.lines.length}
      <details class="manage" open={customRep.lines.length <= 4}>
        <summary>Spravovat moje varianty ({customRep.lines.length})</summary>
        <ul class="devs">
          {#each customRep.lines as l (l.id)}
            <li class="card plain custom">
              {#if editing === l.id}
                <form
                  class="rename"
                  onsubmit={(e) => {
                    e.preventDefault();
                    saveRename();
                  }}
                >
                  <input bind:value={editName} maxlength="80" aria-label="Název varianty" />
                  <button class="primary" disabled={!editName.trim()}>Uložit</button>
                  <button type="button" onclick={() => (editing = null)}>Zrušit</button>
                </form>
              {:else}
                <strong>{l.name}</strong>
              {/if}
              <span class="small">{l.side === 'w' ? 'bílými' : 'černými'} · {lineText(l.moves)}</span>
              {#if l.note}<span class="muted small">{l.note}</span>{/if}
              <span class="muted small">
                {!cards[l.id] ? 'nová – ještě jsi ji netrénoval' : cards[l.id].due <= today() ? 'opakování je na řadě' : `další opakování ${shortDate(cards[l.id].due)}`}
              </span>
              {#if editing !== l.id}
                <span class="acts">
                  <button class="link" onclick={() => startRename(l.id, l.name)}>Přejmenovat</button>
                  <button class="link danger" onclick={() => removeCustom(l.id, l.name)}>Smazat</button>
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}

    <h2 class="own">Z tvých partií</h2>
    {#if !ownGames.length}
      <p class="muted small">Až dohraješ pár partií (proti počítači, online nebo rozebraných z Lichess / Chess.com), ukážu ti tady, kde repertoár nejčastěji opouštíš.</p>
    {:else if !mine.length && !theirs.length}
      <p class="muted small">V {ownGames.length} {ownGames.length === 1 ? 'partii' : 'partiích'} jsem nenašel místo, kde bys naučený repertoár opustil. Buď ho držíš, nebo hraješ jiná zahájení.</p>
    {:else}
      {#if mine.length}
        <p class="muted small">Kde jsi repertoár opustil ty (z {ownGames.length} partií):</p>
        <ul class="devs">
          {#each mine as d}
            <li class="card">
              <a href="#/trenink/repertoar/{d.rep}">
                <strong>{d.count}× · {d.opening}</strong>
                <span>Po {d.path || 'prvním tahu'} jsi zahrál <strong>{d.moveNo}{d.played}</strong>, repertoár říká <strong>{d.expected.join(' nebo ')}</strong>.</span>
                <span class="meta">Zopakovat variantu →</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
      {#if theirs.length}
        <p class="muted small">Čím tě z repertoáru nejčastěji vyvádějí soupeři:</p>
        <ul class="devs">
          {#each theirs as d}
            <li class="card plain">
              <strong>{d.count}× · {d.opening}</strong>
              <span>Po {d.path} přišlo <strong>{d.moveNo}{d.played}</strong> – tenhle tah v repertoáru nemáš (čekal jsi {d.expected.join(' nebo ')}).</span>
              <a class="button answer" href={editorLink({ uci: d.uci, side: d.side, from: 'odchylka' })}>Přidat odpověď do repertoáru</a>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{:else if levelView}
  <section class="list">
    <a class="back" href="#/trenink/repertoar/{rep.id}">← {rep.name}</a>
    <h1>Co hrají hráči tvé úrovně</h1>
    <p class="muted">
      Kde v repertoáru „{rep.name}“ mají soupeři na výběr, co z toho opravdu hrají a jak se ti pak daří. Odpovědi, které
      v repertoáru nemáš, si můžeš rovnou přidat.
    </p>
    {#if rep.lines.length}
      <LevelBook {rep} cover={coverLines} />
    {:else}
      <p class="muted small">Zatím tu nemáš žádnou variantu.</p>
    {/if}
  </section>
{:else}
  <section class="trainer-op">
    <div class="board-col">
      <Board
        {fen}
        orientation={myColor === 'w' ? 'white' : 'black'}
        movable={line && !finished && myTurnPly(ply) ? (myColor === 'w' ? 'white' : 'black') : 'none'}
        {lastMove}
        shapes={hint}
        onmove={onMove}
      />
    </div>
    <div class="side">
      <a class="back" href="#/trenink/repertoar">← Repertoáry</a>
      <h1>{rep.name}</h1>
      {#if rep.lines.length}<a class="level-link small" href="#/trenink/repertoar/{rep.id}?uroven">Co hrají hráči tvé úrovně →</a>{/if}
      {#if !rep.lines.length}
        <div class="card">
          <h2>Zatím tu nic není</h2>
          <p>Vlastní variantu si přidáš na šachovnici – a trenažér ti ji pak bude opakovat.</p>
          <a class="button primary" href="#/trenink/repertoar/nova">+ Přidat vlastní variantu</a>
        </div>
      {:else if !line}
        <div class="card">
          <h2>Na dnes hotovo ✓</h2>
          <p>Všechny varianty, které byly na řadě, máš zopakované. Další přijdou podle plánu opakování.</p>
          <p class="muted small">Naučeno {learned(rep.lines)} z {rep.lines.length} variant.</p>
        </div>
      {:else}
        <p class="muted small">
          {line.opening} · {isNew ? 'nová varianta – hraj podle šipek' : 'opakování – zahraj ji zpaměti'} · na řadě
          {dueCount(rep.lines)}
        </p>
        <p class="moves">{movesText || 'Výchozí postavení'}</p>
        {#if comment}<div class="card note"><CoachText text={comment} /></div>{/if}
        {#if finished}
          <div class="card">
            <h2>{mistakes === 0 ? 'Bez chyby ✓' : `Hotovo (${count(mistakes, 'chyba', 'chyby', 'chyb')})`}</h2>
            <p class="muted small">
              {mistakes === 0
                ? `Variantu uvidíš znovu za ${count(INTERVAL[cards[line.id]?.box ?? 1], 'den', 'dny', 'dní')}.`
                : 'Variantu zopakuješ zítra.'}
            </p>
            <button class="primary" onclick={nextLine}>Další varianta →</button>
          </div>
        {:else if myTurnPly(ply)}
          <p><strong>Tvůj tah.</strong></p>
        {/if}
      {/if}
    </div>
  </section>
{/if}

<style>
  .level-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .level-link {
    justify-self: start;
  }
  .own {
    margin: 1.2rem 0 0.2rem;
    font-size: var(--fs-md);
  }
  .devs {
    list-style: none;
    padding: 0;
    margin: 0.3rem 0 0.8rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .devs a,
  .devs .plain {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
    text-decoration: none;
    color: inherit;
  }
  .devs .meta {
    color: var(--accent);
    font-weight: 600;
  }
  .devs .answer,
  .add {
    justify-self: start;
  }
  .devs .answer {
    margin-top: 0.3rem;
  }
  .manage summary {
    cursor: pointer;
    padding: 0.7rem 0;
    color: var(--accent);
  }
  .custom .small {
    overflow-wrap: anywhere;
  }
  .acts {
    display: flex;
    gap: 1.2rem;
  }
  .acts .danger {
    color: var(--bad);
  }
  .rename {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .rename input {
    flex: 1;
    min-width: 8rem;
  }
  .list {
    max-width: 46rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .item {
    display: grid;
    gap: 0.25rem;
    color: inherit;
    text-decoration: none;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--accent);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .trainer-op {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .trainer-op {
      grid-template-columns: minmax(0, min(78vh, 60%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .trainer-op {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    align-content: start;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  .moves {
    font-weight: 600;
    margin: 0;
  }
  .note {
    border-left: 4px solid var(--accent);
  }
</style>
