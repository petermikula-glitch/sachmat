<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { Key } from '@lichess-org/chessground/types';
  import type { DrawShape } from '@lichess-org/chessground/draw';
  import { Chess, type Square } from 'chess.js';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import '@lichess-org/chessground/assets/chessground.brown.css';
  import '@lichess-org/chessground/assets/chessground.cburnett.css';
  import '../board-themes.css';
  import { settings } from '../lib/store.svelte';
  import { boardFocus } from '../lib/boardFocus.svelte';
  import MateCelebration from './MateCelebration.svelte';
  import type { EndBanner } from '../lib/mate';

  interface Props {
    fen: string;
    orientation?: 'white' | 'black';
    /** kdo smí táhnout: barva, nebo nikdo */
    movable?: 'white' | 'black' | 'none';
    lastMove?: [string, string] | null;
    shapes?: { orig: string; dest?: string; brush?: string }[];
    marked?: string[];
    coordinates?: boolean;
    /** povolit předtah, když je na tahu soupeř */
    premove?: boolean;
    /** editor pozice: figury se dají volně přesouvat a odhodit mimo desku */
    editable?: boolean;
    /** skrýt figury (cvičení „naslepo“) */
    hidePieces?: boolean;
    /** partie: když padne mat, oslaví se nad šachovnicí (myColor = barva hráče, null = divák) */
    celebrate?: { myColor: 'w' | 'b' | null; active: boolean; ending?: EndBanner | null };
    onmove?: (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => void;
    /** švihnutí prstem po desce: -1 = zpět (doprava), 1 = vpřed (doleva) */
    onswipe?: (dir: -1 | 1) => void;
    /** klepnutí na pole (cvičení, editor) */
    onselect?: (sq: Square) => void;
    /** editor: změna rozestavení (část FEN s figurami) */
    onchange?: (placement: string) => void;
    /** přístup k API chessground (editor) */
    onready?: (api: Api) => void;
  }

  let {
    fen,
    orientation = 'white',
    movable = 'none',
    lastMove = null,
    shapes = [],
    marked = [],
    coordinates = true,
    premove = false,
    editable = false,
    hidePieces = false,
    celebrate,
    onmove,
    onswipe,
    onselect,
    onchange,
    onready,
  }: Props = $props();

  let el: HTMLDivElement;
  let cg: Api | null = null;
  let promo = $state<{ from: Square; to: Square; color: 'w' | 'b' } | null>(null);

  function dests(f: string): Map<Key, Key[]> {
    const map = new Map<Key, Key[]>();
    let chess: Chess;
    try {
      chess = new Chess(f);
    } catch {
      return map;
    }
    for (const m of chess.moves({ verbose: true })) {
      const arr = map.get(m.from as Key) ?? [];
      arr.push(m.to as Key);
      map.set(m.from as Key, arr);
    }
    return map;
  }

  function turnOf(f: string): 'white' | 'black' {
    return f.split(' ')[1] === 'b' ? 'black' : 'white';
  }

  function config() {
    if (editable) {
      return {
        fen,
        orientation,
        coordinates,
        coordinatesOnSquares: false,
        lastMove: undefined,
        check: false,
        movable: { free: true, color: 'both' as const, dests: new Map(), showDests: false },
        premovable: { enabled: false },
        draggable: { enabled: true, showGhost: true, deleteOnDropOff: true },
        highlight: { lastMove: false, check: false, custom: new Map<Key, string>() },
        drawable: { autoShapes: shapes as DrawShape[] },
      };
    }
    let inCheck = false;
    try {
      inCheck = new Chess(fen).inCheck();
    } catch {
      /* neplatná pozice */
    }
    const turn = turnOf(fen);
    const mine = movable !== 'none' && movable === turn;
    const pre = premove && movable !== 'none' && movable !== turn;
    return {
      fen,
      orientation,
      turnColor: turn,
      check: inCheck ? turn : false,
      lastMove: (lastMove ?? undefined) as Key[] | undefined,
      coordinates,
      coordinatesOnSquares: false,
      movable: {
        free: false,
        color: mine || pre ? (movable as 'white' | 'black') : undefined,
        dests: mine ? dests(fen) : new Map(),
        // naslepo neprozrazujeme, kam figury můžou
        showDests: !hidePieces,
      },
      premovable: { enabled: pre || (premove && mine), showDests: true, castle: true },
      // táhne se jen ťuknutím na figuru a pak na cílové pole (tažení prstem vypnuté)
      draggable: { enabled: false },
      highlight: {
        lastMove: true,
        check: true,
        custom: new Map<Key, string>([
          ...marked.map((s) => [s as Key, 'marked'] as [Key, string]),
          // pole, na které uživatel klepl v textu trenéra
          ...boardFocus.squares.map((s) => [s as Key, 'focus'] as [Key, string]),
        ]),
      },
      drawable: { autoShapes: shapes as DrawShape[] },
    };
  }

  function handleMove(orig: Key, dest: Key) {
    if (editable) return;
    let piece;
    try {
      piece = new Chess(fen).get(orig as Square);
    } catch {
      return;
    }
    if (piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1')) {
      promo = { from: orig as Square, to: dest as Square, color: piece.color };
      return;
    }
    onmove?.(orig as Square, dest as Square);
  }

  function choosePromo(p: 'q' | 'r' | 'b' | 'n') {
    if (!promo) return;
    const { from, to } = promo;
    promo = null;
    onmove?.(from, to, p);
  }

  function cancelPromo() {
    promo = null;
    cg?.set(config());
  }

  function events() {
    return {
      select: (k: Key) => onselect?.(k as Square),
      change: () => {
        if (editable && cg) onchange?.(cg.getFen());
      },
    };
  }

  onMount(() => {
    cg = Chessground(el, {
      ...config(),
      animation: { enabled: true, duration: 180 },
      blockTouchScroll: true,
      movable: { ...config().movable, events: { after: handleMove } },
      events: events(),
    });
    onready?.(cg);
  });

  onDestroy(() => cg?.destroy());

  $effect(() => {
    // znovu nastavit při každé změně vstupů
    void [fen, orientation, movable, lastMove, shapes, marked, boardFocus.n, boardFocus.squares, premove, editable, hidePieces];
    if (!cg) return;
    const c = config();
    if (editable && cg.getFen() === fen.split(' ')[0]) {
      // editor: neresetovat desku, kterou uživatel právě upravuje
      cg.set({ orientation });
      return;
    }
    const flipped = cg.state.orientation !== orientation;
    cg.set({ ...c, movable: { ...c.movable, events: { after: handleMove } } });
    cg.setAutoShapes(shapes as DrawShape[]);
    // Otočení šachovnice vymění její vnitřní prvky. Překreslení naplánované ještě před otočením pak
    // nakreslí šipky do starých (zahozených) prvků a knihovna je považuje za hotové – na nové desce chybí.
    // Proto po otočení desku rovnou překreslíme celou i se šipkami.
    if (flipped) cg.redrawAll();
    // předtah se zahraje, jakmile jsme na tahu
    if (premove && movable !== 'none' && movable === turnOf(fen)) {
      queueMicrotask(() => cg?.playPremove());
    }
  });

  // ---------- švihnutí prstem: listování tahy ----------
  let touch: { x: number; y: number; t: number; piece: boolean } | null = null;
  function onTouchStart(e: TouchEvent) {
    if (!onswipe || e.touches.length !== 1 || !cg) return (touch = null);
    const t = e.touches[0];
    const key = cg.getKeyAtDomPos([t.clientX, t.clientY]);
    touch = { x: t.clientX, y: t.clientY, t: Date.now(), piece: !!(key && cg.state.pieces.get(key)) };
  }
  function onTouchEnd(e: TouchEvent) {
    if (!touch || !onswipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    const fast = Date.now() - touch.t < 600;
    // tah figurou není švihnutí
    if (!touch.piece && fast && Math.abs(dx) > 50 && Math.abs(dy) < Math.abs(dx) * 0.6) {
      onswipe(dx > 0 ? -1 : 1);
    }
    touch = null;
  }

  const PIECES = [
    ['q', 'Dáma'],
    ['r', 'Věž'],
    ['b', 'Střelec'],
    ['n', 'Jezdec'],
  ] as const;
  const roleName = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="board-wrap"
  class:coords-out={coordinates}
  class:hide-pieces={hidePieces}
  data-board={settings.boardTheme}
  data-pieces={settings.pieceSet}
  ontouchstart={onTouchStart}
  ontouchend={onTouchEnd}
>
  <div class="cg-wrap" bind:this={el}></div>
  {#if celebrate}
    <!-- vrstva přesně nad poli šachovnice (souřadnice kolem desky do ní nepatří) -->
    <div class="over"><MateCelebration {fen} {orientation} myColor={celebrate.myColor} active={celebrate.active} ending={celebrate.ending} /></div>
  {/if}
  {#if promo}
    <div class="promo" role="dialog" aria-label="Proměna pěšce">
      <p>Proměnit pěšce na:</p>
      <div class="promo-choices">
        {#each PIECES as [p, label]}
          <button class="promo-btn cg-wrap" onclick={() => choosePromo(p)} aria-label={label}>
            <piece class="{roleName[p]} {promo.color === 'w' ? 'white' : 'black'}"></piece>
            <span>{label}</span>
          </button>
        {/each}
      </div>
      <button class="cancel" onclick={cancelPromo}>Zrušit</button>
    </div>
  {/if}
</div>

<style>
  .board-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    container-type: inline-size;
  }
  .over {
    position: absolute;
    inset: 0;
    pointer-events: none;
    container-type: inline-size;
  }
  .board-wrap.coords-out > .over {
    inset: 0 0 var(--cpad) var(--cpad);
  }
  /* Souřadnice vně šachovnice: vlevo čísla řad, dole písmena sloupců.
     Nepřekrývají figury a jsou čitelné na všech barvách šachovnice. */
  .board-wrap.coords-out {
    padding: 0 0 var(--cpad) var(--cpad);
  }
  /* souřadnice jsou mimo plochu desky – nesmí se oříznout */
  .board-wrap.coords-out > :global(.cg-wrap) {
    overflow: visible;
  }
  .board-wrap.coords-out :global(cg-board) {
    border-radius: 4px;
    overflow: hidden;
  }
  .board-wrap :global(.cg-wrap coords) {
    opacity: 1;
    font-family: system-ui, -apple-system, sans-serif;
    font-weight: 700;
    font-size: clamp(12px, 3.4vw, 15px);
    line-height: 1;
    color: var(--text);
    text-shadow: none;
    text-transform: none;
  }
  .board-wrap :global(.cg-wrap coords coord) {
    display: flex;
    align-items: center;
    justify-content: center;
    transform: none;
    padding: 0;
    color: inherit;
  }
  .board-wrap :global(.cg-wrap coords.ranks) {
    left: calc(-1 * var(--cpad));
    top: 0;
    width: var(--cpad);
    height: 100%;
  }
  .board-wrap :global(.cg-wrap coords.files) {
    left: 0;
    bottom: calc(-1 * var(--cpad));
    width: 100%;
    height: var(--cpad);
  }
  /* pole ukázané z textu trenéra */
  :global(cg-board square.focus) {
    box-shadow: inset 0 0 0 4px #1c7ed6;
    background: rgb(28 126 214 / 0.35);
    animation: sqpulse 0.9s ease-in-out 3;
  }
  @keyframes sqpulse {
    50% {
      background: rgb(28 126 214 / 0.6);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    :global(cg-board square.focus) {
      animation: none;
    }
  }
  /* Deska je čtvercová podle vlastní šířky. Výška 100 % se v Safari na iPhonu
     počítala včetně okraje pro souřadnice a chessground pak desku protáhl
     (pole nesouhlasila s figurami). */
  .board-wrap > .cg-wrap {
    width: 100%;
    height: auto;
    aspect-ratio: 1;
  }
  /* Zvýraznění v barvách aplikace: výchozí žlutozelená (poslední tah) a zelená (vybrané pole, kam lze táhnout)
     se k teplé paletě nehodily. Jantarová drží pohromadě s označenými poli i se zlatými prvky rozhraní. */
  .board-wrap :global(cg-board square.last-move) {
    background-color: rgb(236 172 58 / 0.44);
  }
  .board-wrap :global(cg-board square.selected) {
    background-color: rgb(196 122 22 / 0.52);
  }
  .board-wrap :global(cg-board square.move-dest) {
    background: radial-gradient(rgb(74 46 10 / 0.42) 22%, rgb(0 0 0 / 0) 0);
  }
  .board-wrap :global(cg-board square.oc.move-dest) {
    background: radial-gradient(transparent 0%, transparent 79%, rgb(74 46 10 / 0.4) 80%);
  }
  .board-wrap :global(cg-board square.move-dest:hover) {
    background: rgb(196 122 22 / 0.3);
  }
  /* Tmavý vzhled: světlá šachovnice byla zdaleka nejjasnější věc na obrazovce. Průsvitná vrstva ztlumí pole
     (i jejich zvýraznění), figury zůstávají nad ní v plné barvě. */
  :global(:root[data-theme='dark']) .board-wrap :global(cg-board)::after {
    content: '';
    position: absolute;
    inset: 0;
    background: rgb(24 17 6 / 0.2);
    pointer-events: none;
  }
  :global(cg-board square.marked) {
    background: radial-gradient(circle, rgba(255, 200, 0, 0.55) 0%, rgba(255, 200, 0, 0.25) 60%, transparent 70%);
  }
  .hide-pieces :global(piece) {
    visibility: hidden;
  }
  .promo {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.75);
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 3cqw;
    text-align: center;
    z-index: 10;
    color: #fff;
    font-size: clamp(14px, 4cqw, 20px);
  }
  .promo p {
    margin: 0;
    font-weight: 700;
  }
  .promo-choices {
    display: grid;
    grid-template-columns: repeat(2, auto);
    gap: 3cqw;
  }
  .promo-btn {
    width: min(30cqw, 140px);
    height: min(30cqw, 140px);
    background: #f0d9b5;
    border-radius: 12px;
    position: relative;
    padding: 0;
    border: 3px solid transparent;
    color: #2b2116;
  }
  .promo-btn:hover,
  .promo-btn:focus-visible {
    border-color: var(--accent);
  }
  .promo-btn :global(piece) {
    position: absolute;
    inset: 6% 12% 20%;
    width: auto;
    height: auto;
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center;
  }
  .promo-btn span {
    position: absolute;
    inset: auto 0 4% 0;
    font-size: clamp(11px, 3.2cqw, 15px);
    font-weight: 700;
  }
  .cancel {
    background: transparent;
    color: #fff;
    border: 1px solid rgb(255 255 255 / 0.5);
  }
</style>
