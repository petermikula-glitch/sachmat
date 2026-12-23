<script lang="ts">
  // Zadání vlastní partie (turnaj, partie u šachovnice, jiný web): vložený zápis nebo tahy zahrané
  // na šachovnici. Rozbor a ukládání dělá stejný postup jako u importu z Lichess (lib/importReview.ts),
  // navíc se partie uloží do archivu Moje partie. Rozpracované zadání přežije odchod z obrazovky.
  import { onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from './Board.svelte';
  import { engine, ENGINE_UNAVAILABLE } from '../lib/engine';
  import { settings, today } from '../lib/store.svelte';
  import { archive, gameId } from '../lib/archive.svelte';
  import { openingOf } from '../lib/openings';
  import { reviewOutsideGame } from '../lib/importReview';
  import { sound } from '../lib/sound';
  import { parseGameText, replay, numbered, outcomeOf, finalOutcome, readDraft, isEmptyDraft, EMPTY_DRAFT, START_FEN, type Outcome, type OwnDraft } from '../lib/owngame';

  const KEY = 'sachmat.ownGameDraft';
  const MIN_PLIES = 10;

  function loadDraft(): OwnDraft {
    try {
      return readDraft(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      return readDraft(null);
    }
  }
  const initial = loadDraft();
  let draft = $state<OwnDraft>(initial);
  // Koncept se ukládá při každé změně (jen když se opravdu změnil). Hotový se přepíše prázdným, ne smaže,
  // aby se po synchronizaci nevrátil z jiného zařízení; `at` říká, která verze je novější.
  let lastSaved = JSON.stringify(initial);
  $effect(() => {
    const json = JSON.stringify($state.snapshot(draft));
    if (json === lastSaved) return;
    lastSaved = json;
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(json), at: Date.now() }));
    } catch {
      /* plné úložiště – koncept se jen neuloží */
    }
  });

  const parsed = $derived(parseGameText(draft.text));
  const textMode = $derived(draft.mode === 'text');
  const startFen = $derived(textMode ? parsed.startFen : START_FEN);
  const moves = $derived(textMode ? parsed.moves : draft.moves);
  const line = $derived(replay(startFen, moves));
  const lastFen = $derived(line.fens[line.fens.length - 1]);
  const turn = $derived<'white' | 'black'>(lastFen.split(' ')[1] === 'b' ? 'black' : 'white');
  const fullMoves = $derived(Math.ceil(moves.length / 2));
  const tahu = (n: number) => `${n} ${n === 1 ? 'tah' : n >= 2 && n <= 4 ? 'tahy' : 'tahů'}`;

  // ---------- údaje o partii (předvyplněné ze zápisu, dokud je hráč nezmění) ----------
  /** barva podle jména v hlavičce PGN a jména v profilu */
  const guessed = $derived.by<'w' | 'b' | null>(() => {
    const me = (settings.playerName ?? '').trim().toLowerCase();
    if (!textMode || me.length < 3) return null;
    const w = parsed.white.toLowerCase().includes(me);
    const b = parsed.black.toLowerCase().includes(me);
    return w === b ? null : w ? 'w' : 'b';
  });
  const color = $derived(draft.color ?? guessed);
  /** mat nebo pat na šachovnici rozhoduje sám */
  const forced = $derived(color && moves.length ? finalOutcome(startFen, moves, color) : null);
  const outcome = $derived<Outcome | null>(forced ?? draft.outcome ?? (textMode && color ? outcomeOf(parsed.result, color) : null));
  const opponent = $derived(draft.opponent ?? (textMode && color ? (color === 'w' ? parsed.black : parsed.white) : ''));
  const date = $derived(draft.date ?? (textMode && parsed.date && parsed.date <= today() ? parsed.date : today()));

  const id = $derived(`vl-${gameId(startFen, moves)}`);
  const known = $derived(moves.length >= MIN_PLIES && archive.some((g) => g.id === id));
  const missing = $derived.by(() => {
    const m: string[] = [];
    if (textMode && parsed.error) m.push('oprav zápis (viz hláška nahoře)');
    else if (moves.length < MIN_PLIES) m.push(`zadej aspoň ${MIN_PLIES / 2} tahů partie`);
    if (!color) m.push('vyber, jakými figurami jsi hrál');
    if (!outcome) m.push('vyber výsledek');
    return m;
  });

  // ---------- přepínání způsobu zadání ----------
  function setMode(mode: 'text' | 'board') {
    if (mode === draft.mode) return;
    if (mode === 'board' && !draft.moves.length && parsed.moves.length && parsed.startFen === START_FEN) toBoard();
    else if (mode === 'text' && !draft.text.trim() && draft.moves.length) draft.text = numbered(replay(START_FEN, draft.moves).sans);
    draft.mode = mode;
  }
  /** přečtené tahy přenese na šachovnici (i s tím, co se poznalo z hlaviček) */
  function toBoard() {
    if (draft.moves.length && draft.moves.join(' ') !== parsed.moves.join(' ') && !confirm('Na šachovnici už máš zadané jiné tahy. Přepsat je tahy ze zápisu?')) return;
    const c = color;
    if (c && !draft.color) draft.color = c;
    if (c && !draft.outcome) draft.outcome = outcomeOf(parsed.result, c);
    if (draft.opponent === null && opponent) draft.opponent = opponent;
    if (!draft.date && parsed.date) draft.date = date;
    draft.moves = [...parsed.moves];
    draft.mode = 'board';
  }

  // ---------- tahy na šachovnici ----------
  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    const c = new Chess(lastFen);
    let mv;
    try {
      mv = c.move({ from, to, promotion });
    } catch {
      return;
    }
    draft.moves.push(mv.from + mv.to + (mv.promotion ?? ''));
    mv.captured ? sound.capture() : sound.move();
  }
  function undo() {
    draft.moves.pop();
  }
  function clearBoard() {
    if (draft.moves.length > 4 && !confirm('Smazat všechny zadané tahy?')) return;
    draft.moves = [];
  }

  // ---------- rozbor ----------
  let progress = $state<[number, number] | null>(null);
  let error = $state('');
  let done = $state<{ id: string; acc: number | null; blunders: number; mistakes: number; saved: number; stored: boolean } | null>(null);
  let signal = { cancelled: false };

  async function analyse() {
    if (missing.length || !color || !outcome || progress) return;
    const g = { id, startFen, moves: [...moves], color, outcome, opp: opponent.trim(), date, fens: line.fens };
    error = '';
    progress = [0, 1];
    const sig = (signal = { cancelled: false });
    try {
      const op = g.startFen === START_FEN ? await openingOf(g.fens) : null;
      const res = await reviewOutsideGame(
        {
          key: `vlastni-${g.id}`,
          startFen: g.startFen,
          moves: g.moves,
          myColor: g.color,
          outcome: g.outcome,
          label: g.opp ? `vlastní partie proti ${g.opp}` : 'vlastní partie',
          from: g.opp ? `vlastní partie proti ${g.opp}` : 'vlastní partie',
          date: g.date,
          archive: { id: g.id, opponent: g.opp || 'Soupeř neuveden', opening: op?.name },
        },
        (d, t) => {
          if (!sig.cancelled) progress = [d, t];
        },
        sig,
      );
      if (sig.cancelled) return;
      const mine = res.reviews.filter((r) => !!r);
      done = {
        id: g.id,
        acc: mine.length ? Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length) : null,
        blunders: mine.filter((r) => r.cls === 'blunder').length,
        mistakes: mine.filter((r) => r.cls === 'mistake').length,
        saved: res.saved,
        stored: archive.some((a) => a.id === g.id),
      };
      // hotovo → koncept už není potřeba
      draft = { ...EMPTY_DRAFT, moves: [], mode: draft.mode };
    } catch (e) {
      const msg = (e as Error).message;
      if (msg !== 'zrušeno' && !sig.cancelled)
        error = msg === ENGINE_UNAVAILABLE ? 'Šachový motor se nepodařilo spustit. Zkus to za chvíli znovu – zadaná partie zůstává uložená.' : 'Rozbor se nepovedl. Zkus to znovu – zadaná partie zůstává uložená.';
    }
    if (signal === sig) progress = null;
  }
  function cancel() {
    signal.cancelled = true;
    engine.cancelAll();
    progress = null;
  }
  onDestroy(() => {
    if (!progress) return;
    signal.cancelled = true;
    engine.cancelAll();
  });
</script>

{#snippet details()}
  <div class="card form">
    <fieldset>
      <legend>Hrál jsem</legend>
      <div class="opts">
        <label><input type="radio" name="own-color" checked={color === 'w'} onchange={() => (draft.color = 'w')} /> bílými{textMode && parsed.white ? ` (${parsed.white})` : ''}</label>
        <label><input type="radio" name="own-color" checked={color === 'b'} onchange={() => (draft.color = 'b')} /> černými{textMode && parsed.black ? ` (${parsed.black})` : ''}</label>
      </div>
    </fieldset>
    <fieldset disabled={!!forced}>
      <legend>Výsledek</legend>
      <div class="opts">
        <label><input type="radio" name="own-outcome" checked={outcome === 'win'} onchange={() => (draft.outcome = 'win')} /> výhra</label>
        <label><input type="radio" name="own-outcome" checked={outcome === 'draw'} onchange={() => (draft.outcome = 'draw')} /> remíza</label>
        <label><input type="radio" name="own-outcome" checked={outcome === 'loss'} onchange={() => (draft.outcome = 'loss')} /> prohra</label>
      </div>
      {#if forced}<p class="muted small">Výsledek plyne z konečné pozice.</p>{/if}
    </fieldset>
    <label class="field">
      <span>Soupeř <span class="muted">(nepovinné)</span></span>
      <input value={opponent} oninput={(e) => (draft.opponent = e.currentTarget.value)} maxlength="60" placeholder="Jméno soupeře" autocomplete="off" />
    </label>
    <label class="field">
      <span>Datum partie</span>
      <input type="date" value={date} max={today()} onchange={(e) => (draft.date = e.currentTarget.value || null)} />
    </label>
    {#if known}<p class="muted small">Tuhle partii už v <a href="#/partie/{id}">Mých partiích</a> máš. Nový rozbor ji jen přepíše.</p>{/if}
    {#if error}<p class="bad-text" role="alert">{error}</p>{/if}
    <button class="primary" disabled={missing.length > 0} onclick={analyse}>Rozebrat partii</button>
    {#if missing.length}<p class="muted small">Ještě chybí: {missing.join(', ')}.</p>{/if}
  </div>
{/snippet}

<section class="narrow">
  <h1>Zadat vlastní partii</h1>
  {#if done}
    <div class="card" role="status">
      <h2>Partie je rozebraná ✓</h2>
      {#if done.acc !== null}
        <p>Přesnost <strong>{done.acc} %</strong> · hrubé chyby {done.blunders} · chyby {done.mistakes}</p>
      {/if}
      {#if done.saved}
        <p class="good-text small">{done.saved} {done.saved === 1 ? 'pozice se uložila' : done.saved < 5 ? 'pozice se uložily' : 'pozic se uložilo'} do <a href="#/trenink/chyby">Mých chyb</a>.</p>
      {/if}
      <p class="muted small">Partii najdeš v Mých partiích – s hodnocením tahů, klíčovými momenty a průchodem s trenérem.</p>
      <div class="row">
        {#if done.stored}<a class="button primary" href="#/partie/{done.id}">Projít partii s trenérem</a>{/if}
        <button onclick={() => (done = null)}>Zadat další partii</button>
      </div>
    </div>
  {:else if progress}
    <div class="card" role="status">
      <p>Trenér rozebírá partii… {progress[0]}/{progress[1]}</p>
      <progress max={progress[1]} value={progress[0]}></progress>
      <p class="muted small">Zabere to asi půl minuty až minutu. Nech aplikaci otevřenou.</p>
      <button onclick={cancel}>Zrušit rozbor</button>
    </div>
  {:else}
    <p>
      Hrál jsi turnaj, partii u šachovnice nebo na jiném webu? Zadej ji sem. Trenér ji rozebere, chyby uloží do
      <a href="#/trenink/chyby">Mých chyb</a> a partii najdeš v <a href="#/partie">Mých partiích</a>.
    </p>
    <div class="opts" role="radiogroup" aria-label="Způsob zadání">
      <label><input type="radio" name="own-mode" checked={textMode} onchange={() => setMode('text')} /> Vložit zápis</label>
      <label><input type="radio" name="own-mode" checked={!textMode} onchange={() => setMode('board')} /> Zahrát na šachovnici</label>
    </div>
    {#if textMode}
      <textarea
        bind:value={draft.text}
        rows="7"
        aria-label="Zápis partie"
        placeholder={'1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.0-0 Jf6 …'}
        autocapitalize="off"
        autocomplete="off"
        spellcheck="false"
      ></textarea>
      {#if parsed.error}
        <div class="card err" role="alert">
          <p class="bad-text">{parsed.error.message}</p>
          {#if parsed.moves.length}
            <p class="muted small">Před ním je všechno v pořádku ({tahu(fullMoves)}): …{numbered(line.sans.slice(-4), line.fens[Math.max(0, line.sans.length - 4)])}</p>
            {#if parsed.startFen === START_FEN}
              <button onclick={toBoard}>Pokračovat od tohoto místa na šachovnici</button>
            {/if}
          {/if}
        </div>
      {:else if parsed.moves.length}
        <p class="good-text small" role="status">
          ✓ Přečteno {tahu(fullMoves)}, končí {numbered(line.sans.slice(-1), line.fens[line.sans.length - 1])}.
          {#if parsed.more}V textu je víc partií – beru první.{/if}
        </p>
      {:else}
        <p class="muted small">
          Vlož PGN, nebo jen opiš tahy z partiáře. Písmena figur můžou být česky (K D V S J) i anglicky (K Q R B N), rošáda 0-0. Čísla
          tahů, komentáře a výsledek nevadí.
        </p>
      {/if}
      {@render details()}
    {/if}
  {/if}
</section>
{#if !done && !progress && !textMode}
  <section class="trainer">
    <div class="board-col">
      <Board fen={lastFen} orientation={color === 'b' ? 'black' : 'white'} movable={turn} lastMove={line.lasts[line.lasts.length - 1]} onmove={onMove} />
      <div class="tools">
        <button onclick={undo} disabled={!draft.moves.length}>↶ Zpět o tah</button>
        <button class="link" onclick={clearBoard} disabled={!draft.moves.length}>Smazat vše</button>
      </div>
    </div>
    <div class="side">
      <div class="card">
        <p class="muted small">Zahraj tahy za bílého i černého tak, jak šly v partii. Šachovnice dovolí jen možné tahy.</p>
        <p class="moves" aria-label="Zadané tahy">{numbered(line.sans) || 'Zatím žádný tah – na tahu je bílý.'}</p>
        {#if moves.length}<p class="muted small">{tahu(fullMoves)} · na tahu je {turn === 'white' ? 'bílý' : 'černý'}</p>{/if}
      </div>
      {@render details()}
    </div>
  </section>
{/if}

<style>
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  textarea {
    width: 100%;
    resize: vertical;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    line-height: 1.5;
  }
  .opts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .opts label {
    background: var(--panel-2);
    padding: 0 0.8rem;
    border-radius: 999px;
    gap: 0.35rem;
  }
  .opts label:has(input:checked) {
    outline: 2px solid var(--accent);
  }
  .form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  legend,
  .field > span {
    padding: 0;
    font-weight: 600;
    margin-bottom: 0.3rem;
  }
  .field {
    display: grid;
    gap: 0.1rem;
  }
  .field input {
    width: 100%;
  }
  .err {
    border-left: 4px solid var(--bad);
    display: grid;
    gap: 0.4rem;
    justify-items: start;
  }
  .err p,
  .form p {
    margin: 0;
  }
  .trainer {
    margin-top: 0.75rem;
  }
  .tools {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    margin-top: 0.5rem;
  }
  .moves {
    font-weight: 600;
    margin: 0.3rem 0;
    overflow-wrap: anywhere;
  }
  progress {
    width: 100%;
  }
</style>
