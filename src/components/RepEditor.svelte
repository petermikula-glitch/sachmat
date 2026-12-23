<script lang="ts">
  // Editor vlastní varianty zahájení: tahy se zahrají na šachovnici za obě strany, hráč vybere
  // svou barvu a jméno a variantu uloží do „Mých variant“. Umí se otevřít s předvyplněnými tahy
  // (odpověď na soupeřův tah z přehledu odchylek, zahájení z partie v archivu) – viz editorLink.
  import { onDestroy, onMount } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from './Board.svelte';
  import { engine } from '../lib/engine';
  import { route, go } from '../lib/store.svelte';
  import { cz, formatScore, parseUci } from '../lib/chessutil';
  import { openingOf } from '../lib/openings';
  import { sound } from '../lib/sound';
  import { readEditorQuery, lineProblem, MAX_PLIES } from '../lib/repcustom';
  import { customRep, addCustomLine, repFlash } from '../lib/repcustom.svelte';

  const pre = readEditorQuery(route.path);
  /** všechny známé tahy (SAN); do varianty patří prvních `len` */
  let moves = $state<string[]>(pre.moves);
  let len = $state(pre.len);
  let side = $state<'w' | 'b' | null>(pre.side);
  /** null = hráč jméno nepsal, nabídne se název zahájení */
  let nameInput = $state<string | null>(null);
  let note = $state('');
  let book = $state('');

  const all = $derived.by(() => {
    const c = new Chess();
    const fens = [c.fen()];
    const sans: string[] = [];
    const lasts: ([string, string] | null)[] = [null];
    for (const s of moves) {
      const m = c.move(s);
      sans.push(cz(m.san));
      lasts.push([m.from, m.to]);
      fens.push(c.fen());
    }
    return { fens, sans, lasts };
  });
  const fen = $derived(all.fens[len]);
  const turn = $derived<'w' | 'b'>(fen.split(' ')[1] === 'b' ? 'b' : 'w');
  const kept = $derived(moves.slice(0, len));
  const myTurn = $derived(side !== null && turn === side && len < MAX_PLIES);
  const problem = $derived(lineProblem(side, kept, customRep.lines));
  const label = (i: number) => `${i % 2 === 0 ? `${i / 2 + 1}.` : ''}${all.sans[i]}`;
  /** soupeřův tah, na který hráč hledá odpověď */
  const oppMove = pre.from === 'odchylka' && pre.moves.length ? `${Math.ceil(pre.moves.length / 2)}${pre.moves.length % 2 ? '.' : '…'}${cz(pre.moves[pre.moves.length - 1])}` : '';

  // název zahájení pro pozice ve variantě
  $effect(() => {
    const fens = all.fens.slice(0, len + 1);
    let stale = false;
    void openingOf(fens).then((o) => {
      if (!stale) book = o?.name ?? '';
    });
    return () => (stale = true);
  });
  const name = $derived(nameInput ?? book);

  function setLen(n: number) {
    len = Math.max(0, Math.min(moves.length, n));
  }
  function playSan(san: string, captured: boolean) {
    moves = [...kept, san];
    len = moves.length;
    captured ? sound.capture() : sound.move();
  }
  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (len >= MAX_PLIES) return;
    try {
      const mv = new Chess(fen).move({ from, to, promotion });
      playSan(mv.san, !!mv.captured);
    } catch {
      /* neplatný tah – šachovnice ho nepustí */
    }
  }
  function restart() {
    if (len > 6 && !confirm('Smazat zadané tahy a začít od začátku?')) return;
    moves = [];
    len = 0;
  }

  // ---------- návrh trenéra (engine) ----------
  let hint = $state<{ fen: string; uci: string; san: string; score: string } | null>(null);
  let thinkingFen = $state('');
  let failedFen = $state('');
  const hintNow = $derived(hint && hint.fen === fen ? hint : null);
  const thinking = $derived(thinkingFen === fen);

  async function suggest() {
    const f = fen;
    const me = turn;
    thinkingFen = f;
    failedFen = '';
    try {
      const a = await engine.analyse(f, { depth: 14, movetime: 1200 });
      if (!a.bestmove) throw new Error('bez tahu');
      const mv = new Chess(f).move(parseUci(a.bestmove));
      hint = { fen: f, uci: a.bestmove, san: `${f.split(' ')[5]}${me === 'w' ? '.' : '…'}${cz(mv.san)}`, score: formatScore(a.lines[0]?.score, me).replace('.', ',') };
    } catch {
      failedFen = f;
    }
    if (thinkingFen === f) thinkingFen = '';
  }
  function accept() {
    if (!hintNow) return;
    const { from, to, promotion } = parseUci(hintNow.uci);
    onMove(from, to, promotion as 'q' | 'r' | 'b' | 'n' | undefined);
  }
  // odpověď na soupeřův tah: trenér navrhne hned
  onMount(() => {
    if (pre.from === 'odchylka' && myTurn) void suggest();
  });
  onDestroy(() => {
    if (thinkingFen) engine.cancelAll();
  });

  function save() {
    if (problem || !side) return;
    const line = addCustomLine({ name, side, moves: kept, note });
    repFlash.text = `Varianta „${line.name}“ je uložená v Mých variantách. První opakování je na řadě hned.`;
    go('/trenink/repertoar');
  }
</script>

<section class="trainer">
  <div class="board-col">
    <Board
      {fen}
      orientation={side === 'b' ? 'black' : 'white'}
      movable={len >= MAX_PLIES ? 'none' : turn === 'w' ? 'white' : 'black'}
      lastMove={all.lasts[len]}
      shapes={hintNow ? [{ orig: hintNow.uci.slice(0, 2), dest: hintNow.uci.slice(2, 4), brush: 'green' }] : []}
      onmove={onMove}
    />
    <div class="tools">
      <button onclick={() => setLen(len - 1)} disabled={len === 0}>↶ Zpět o tah</button>
      <button onclick={() => setLen(len + 1)} disabled={len >= moves.length} aria-label="Tah vpřed">↷</button>
      <button class="link" onclick={restart} disabled={!moves.length}>Začít znovu</button>
    </div>
  </div>
  <div class="side">
    <a class="back" href="#/trenink/repertoar">← Repertoáry</a>
    <h1>{pre.from === 'odchylka' ? 'Odpověď na soupeřův tah' : pre.from === 'partie' ? 'Zahájení z tvé partie' : 'Přidat vlastní variantu'}</h1>
    {#if pre.from === 'odchylka'}
      <p class="muted small">
        Soupeři tě z repertoáru vyvádějí tahem <strong>{oppMove}</strong>. Vyber, co na něj budeš hrát – trenér navrhne tah, ale můžeš zahrát i jiný. Pak variantu ulož.
      </p>
    {:else if pre.from === 'partie'}
      <p class="muted small">
        Tohle jsou první tahy tvé partie. Ťukni na tah, kterým má varianta končit – šedé tahy se neuloží. Chceš-li hrát jinak, zahraj na šachovnici jiný tah.
      </p>
    {:else}
      <p class="muted small">Zahraj na šachovnici tahy za bílého i černého tak, jak má varianta jít. Pak vyber, za koho ji hraješ, a ulož ji.</p>
    {/if}

    <div class="card">
      {#if moves.length}
        <div class="line" role="group" aria-label="Tahy varianty">
          {#each all.sans as _, i}
            <button class="mv" class:cut={i >= len} class:last={i === len - 1} onclick={() => setLen(i + 1)}>{label(i)}</button>
          {/each}
        </div>
        {#if len < moves.length}<p class="muted small">Šedé tahy se neuloží.</p>{/if}
      {:else}
        <p class="muted">Zatím žádný tah – na tahu je bílý.</p>
      {/if}
    </div>

    <div class="card form">
      <fieldset>
        <legend>Variantu hraju</legend>
        <div class="opts">
          <label><input type="radio" name="rep-side" checked={side === 'w'} onchange={() => (side = 'w')} /> bílými</label>
          <label><input type="radio" name="rep-side" checked={side === 'b'} onchange={() => (side = 'b')} /> černými</label>
        </div>
      </fieldset>

      {#if myTurn}
        <div class="hint">
          {#if hintNow}
            <p>Trenér navrhuje <strong>{hintNow.san}</strong> <span class="muted small">(zelená šipka; pozice pak {hintNow.score} z tvého pohledu)</span></p>
            <div class="tools">
              <button class="primary" onclick={accept}>Přijmout návrh</button>
              <span class="muted small">nebo zahraj na šachovnici jiný tah</span>
            </div>
          {:else if thinking}
            <p class="muted" role="status">Trenér hledá nejlepší tah…</p>
          {:else}
            {#if failedFen === fen}<p class="muted small">Návrh se nepodařilo spočítat. Zahraj tah sám, nebo to zkus znovu.</p>{/if}
            <button onclick={suggest}>Co by tu zahrál trenér?</button>
          {/if}
        </div>
      {/if}

      <label class="field">
        <span>Název varianty</span>
        <input value={name} oninput={(e) => (nameInput = e.currentTarget.value)} maxlength="80" placeholder="Např. Italská – moje odpověď na Jf6" autocomplete="off" />
      </label>
      <label class="field">
        <span>Poznámka <span class="muted">(nepovinná)</span></span>
        <input bind:value={note} maxlength="400" placeholder="Co si chceš u varianty připomenout" autocomplete="off" />
      </label>

      <button class="primary" disabled={!!problem} onclick={save}>Uložit variantu</button>
      {#if problem && (moves.length || side)}<p class="muted small">{problem}</p>{/if}
    </div>
  </div>
</section>

<style>
  h1 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  p {
    margin: 0;
  }
  .side {
    min-width: 0;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    margin-top: 0.5rem;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.2rem;
  }
  .mv {
    background: none;
    border: 0;
    box-shadow: none;
    padding: 0.15rem 0.4rem;
    min-block-size: 40px;
    min-inline-size: 0;
    font: inherit;
    font-weight: 600;
    color: var(--text);
    border-radius: 4px;
  }
  .mv.last {
    background: var(--accent);
    color: var(--bg);
  }
  .mv.cut {
    color: var(--muted);
    font-weight: 400;
    text-decoration: line-through;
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
  .hint {
    border-left: 4px solid var(--good);
    padding-left: 0.7rem;
    display: grid;
    gap: 0.3rem;
    justify-items: start;
  }
  .hint .tools {
    margin-top: 0;
  }
</style>
