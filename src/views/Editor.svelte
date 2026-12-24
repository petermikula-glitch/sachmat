<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { onDestroy } from 'svelte';
  import { Chess, validateFen } from 'chess.js';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { engine, type Analysis } from '../lib/engine';
  import { pvToSan, formatScore } from '../lib/chessutil';
  import { pending, go, settings } from '../lib/store.svelte';

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const EMPTY = '8/8/8/8/8/8/8/8';

  let placement = $state(localStorage.getItem('sachmat.editor') ?? START);
  let turn = $state<'w' | 'b'>('w');
  let orientation = $state<'white' | 'black'>('white');
  /** vybraná figura z palety (např. 'wN'), 'x' = guma, null = přesouvání */
  let tool = $state<string | null>(null);
  let fenInput = $state('');
  let analysis = $state<Analysis | null>(null);
  let analysing = $state(false);
  let error = $state('');

  const PALETTE = ['K', 'Q', 'R', 'B', 'N', 'P'];
  const ROLE: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

  // ---------- rozestavení jako mapa pole → znak FEN ----------
  function toMap(p: string): Map<string, string> {
    const m = new Map<string, string>();
    p.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else m.set('abcdefgh'[f++] + (8 - i), ch);
      }
    });
    return m;
  }
  function fromMap(m: Map<string, string>): string {
    const rows: string[] = [];
    for (let r = 8; r >= 1; r--) {
      let row = '';
      let empty = 0;
      for (const f of 'abcdefgh') {
        const ch = m.get(f + r);
        if (ch) {
          if (empty) row += empty;
          empty = 0;
          row += ch;
        } else empty++;
      }
      rows.push(row + (empty ? empty : ''));
    }
    return rows.join('/');
  }

  /** Rošády odvodíme z postavení krále a věží na výchozích polích. */
  function castling(m: Map<string, string>): string {
    let c = '';
    if (m.get('e1') === 'K') {
      if (m.get('h1') === 'R') c += 'K';
      if (m.get('a1') === 'R') c += 'Q';
    }
    if (m.get('e8') === 'k') {
      if (m.get('h8') === 'r') c += 'k';
      if (m.get('a8') === 'r') c += 'q';
    }
    return c || '-';
  }

  const fen = $derived(`${placement} ${turn} ${castling(toMap(placement))} - 0 1`);
  const validity = $derived.by(() => {
    const v = validateFen(fen);
    if (!v.ok) return 'Neplatná pozice: chybí král, je jich víc, nebo pěšec stojí na první/poslední řadě.';
    try {
      const c = new Chess(fen);
      // strana, která není na tahu, nesmí být v šachu
      const other = new Chess(fen.replace(/ [wb] /, ` ${turn === 'w' ? 'b' : 'w'} `));
      if (other.inCheck()) return 'Strana, která není na tahu, nesmí být v šachu.';
      if (c.isCheckmate()) return 'mat';
      if (c.isStalemate()) return 'pat';
      return '';
    } catch {
      return 'Neplatná pozice.';
    }
  });
  const playable = $derived(validity === '');

  $effect(() => {
    localStorage.setItem('sachmat.editor', placement);
    analysis = null;
  });

  function onChange(p: string) {
    placement = p;
  }

  function onSelect(sq: Square) {
    if (!tool) return;
    const m = toMap(placement);
    if (tool === 'x') m.delete(sq);
    else {
      const ch = tool[0] === 'w' ? tool[1] : tool[1].toLowerCase();
      // stejná figura na stejném poli = smazat (rychlá oprava)
      if (m.get(sq) === ch) m.delete(sq);
      else m.set(sq, ch);
    }
    placement = fromMap(m);
  }

  function loadFen() {
    error = '';
    const t = fenInput.trim();
    if (!t) return;
    const parts = t.split(/\s+/);
    const full = parts.length >= 2 ? t : `${t} w - - 0 1`;
    const v = validateFen(full);
    if (!v.ok && parts.length > 1) {
      error = 'Tenhle zápis FEN se nedá načíst.';
      return;
    }
    placement = parts[0];
    if (parts[1] === 'b' || parts[1] === 'w') turn = parts[1];
    fenInput = '';
  }

  async function analyse() {
    if (!playable) return;
    analysing = true;
    analysis = null;
    try {
      analysis = await engine.analyse(fen, { depth: 18, movetime: 4000, multipv: 3 });
    } catch {
      /* zrušeno */
    }
    analysing = false;
  }

  function play() {
    pending.fen = fen;
    go('/hra');
  }

  async function copyFen() {
    try {
      await navigator.clipboard.writeText(fen);
    } catch {
      fenInput = fen;
    }
  }

  const shapes = $derived(
    analysis?.lines[0]?.pv[0]
      ? [{ orig: analysis.lines[0].pv[0].slice(0, 2), dest: analysis.lines[0].pv[0].slice(2, 4), brush: 'green' }]
      : [],
  );

  onDestroy(() => engine.cancelAll());
</script>

<section class="editor">
  <div class="board-col">
    <div class="palette">
      {#each ['w', 'b'] as c}
        <div class="prow">
          {#each PALETTE as p}
            <button
              class="pp"
              class:on={tool === c + p}
              aria-label="{c === 'w' ? 'bílý' : 'černý'} {ROLE[p]}"
              onclick={() => (tool = tool === c + p ? null : c + p)}
            >
              <span class="board-wrap cg-wrap mini" data-pieces={settings.pieceSet}><piece class="{ROLE[p]} {c === 'w' ? 'white' : 'black'}"></piece></span>
            </button>
          {/each}
        </div>
      {/each}
    </div>
    <Board
      fen={`${placement} ${turn} - - 0 1`}
      {orientation}
      editable={true}
      shapes={shapes}
      onchange={onChange}
      onselect={onSelect}
    />
    <div class="tools">
      <button class:on={tool === null} onclick={() => (tool = null)}><Icon name="move" size={18} /> Přesouvat</button>
      <button class:on={tool === 'x'} onclick={() => (tool = 'x')}><Icon name="eraser" size={18} /> Guma</button>
      <span class="muted small">
        {tool && tool !== 'x' ? 'Ťukni na pole, kam figuru postavit.' : tool === 'x' ? 'Ťukni na figuru, kterou smazat.' : 'Figury přetahuj; tažením mimo desku je smažeš.'}
      </span>
    </div>
  </div>
  <div class="side">
    <h1>Editor pozice</h1>
    <div class="card">
      <div class="row">
        <span>Na tahu:</span>
        <button class:on={turn === 'w'} onclick={() => (turn = 'w')}>Bílý</button>
        <button class:on={turn === 'b'} onclick={() => (turn = 'b')}>Černý</button>
      </div>
      <div class="row">
        <button onclick={() => (placement = START)}>Výchozí postavení</button>
        <button onclick={() => (placement = EMPTY)}>Prázdná deska</button>
        <button onclick={() => (orientation = orientation === 'white' ? 'black' : 'white')}>Otočit</button>
      </div>
      {#if validity && validity !== 'mat' && validity !== 'pat'}<p class="bad">{validity}</p>{/if}
      {#if validity === 'mat'}<p class="muted">V této pozici je mat.</p>{/if}
      {#if validity === 'pat'}<p class="muted">V této pozici je pat.</p>{/if}
      <div class="row">
        <button class="primary" disabled={!playable || analysing} onclick={analyse}>
          {analysing ? 'Počítám…' : 'Analyzovat'}
        </button>
        <button disabled={!playable} onclick={play}>Zahrát s trenérem</button>
      </div>
      {#if analysis}
        <ol class="lines">
          {#each analysis.lines as l}
            <li><strong>{formatScore(l.score, 'w')}</strong> {pvToSan(fen, l.pv, 8).join(' ')}</li>
          {/each}
        </ol>
        <p class="muted small">Hodnocení z pohledu bílého (+1 ≈ o pěšce lépe). Hloubka {analysis.lines[0]?.depth ?? 0}.</p>
      {/if}
    </div>
    <div class="card">
      <label class="field">
        FEN
        <input bind:value={fenInput} placeholder={fen} spellcheck="false" autocapitalize="off" />
      </label>
      <div class="row">
        <button onclick={loadFen} disabled={!fenInput.trim()}>Načíst</button>
        <button onclick={copyFen}>Zkopírovat FEN</button>
      </div>
      {#if error}<p class="bad">{error}</p>{/if}
    </div>
  </div>
</section>

<style>
  .editor {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .editor {
      grid-template-columns: minmax(0, min(70vh, 58%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .board-col {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .palette {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
  }
  .prow {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 0.25rem;
  }
  .pp {
    padding: 0;
    aspect-ratio: 1.3;
    background: var(--panel-2);
    position: relative;
    min-height: 0;
  }
  .pp.on {
    outline: 3px solid var(--accent);
  }
  .mini {
    position: absolute;
    inset: 8%;
    display: block;
  }
  .mini piece {
    position: absolute;
    inset: 0;
    width: auto;
    height: auto;
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center;
  }
  .tools,
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
    margin: 0.3rem 0;
  }
  .on {
    outline: 2px solid var(--accent);
  }
  h1 {
    margin: 0.2rem 0;
  }
  .lines {
    padding-left: 1.2rem;
  }
  .lines li {
    margin: 0.3rem 0;
  }
  .bad {
    color: var(--bad);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .field {
    display: grid;
    gap: 0.25rem;
  }
  .field input {
    font-family: ui-monospace, monospace;
    font-size: var(--fs-sm);
  }
</style>
