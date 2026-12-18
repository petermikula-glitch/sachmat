<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chessground } from 'chessground';
  import type { Api } from 'chessground/api';
  import type { Key } from 'chessground/types';
  import type { DrawShape } from 'chessground/draw';
  import { Chess, type Square } from 'chess.js';
  import 'chessground/assets/chessground.base.css';
  import 'chessground/assets/chessground.brown.css';
  import 'chessground/assets/chessground.cburnett.css';

  interface Props {
    fen: string;
    orientation?: 'white' | 'black';
    /** kdo smí táhnout: barva, nebo nikdo */
    movable?: 'white' | 'black' | 'none';
    lastMove?: [string, string] | null;
    shapes?: { orig: string; dest?: string; brush?: string }[];
    marked?: string[];
    coordinates?: boolean;
    onmove?: (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => void;
  }

  let {
    fen,
    orientation = 'white',
    movable = 'none',
    lastMove = null,
    shapes = [],
    marked = [],
    coordinates = true,
    onmove,
  }: Props = $props();

  let el: HTMLDivElement;
  let cg: Api | null = null;
  let promo = $state<{ from: Square; to: Square; color: 'w' | 'b' } | null>(null);

  function dests(f: string): Map<Key, Key[]> {
    const chess = new Chess(f);
    const map = new Map<Key, Key[]>();
    for (const m of chess.moves({ verbose: true })) {
      const arr = map.get(m.from as Key) ?? [];
      arr.push(m.to as Key);
      map.set(m.from as Key, arr);
    }
    return map;
  }

  function config() {
    const chess = new Chess(fen);
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    const canMove = movable !== 'none' && movable === turn;
    return {
      fen,
      orientation,
      turnColor: turn as 'white' | 'black',
      check: chess.inCheck() ? (turn as 'white' | 'black') : false,
      lastMove: (lastMove ?? undefined) as Key[] | undefined,
      coordinates,
      movable: {
        free: false,
        color: canMove ? (movable as 'white' | 'black') : undefined,
        dests: canMove ? dests(fen) : new Map(),
        showDests: true,
      },
      highlight: {
        lastMove: true,
        check: true,
        custom: new Map(marked.map((s) => [s as Key, 'marked'])),
      },
      drawable: { autoShapes: shapes as DrawShape[] },
    };
  }

  function handleMove(orig: Key, dest: Key) {
    const chess = new Chess(fen);
    const piece = chess.get(orig as Square);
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

  onMount(() => {
    cg = Chessground(el, {
      ...config(),
      animation: { enabled: true, duration: 180 },
      premovable: { enabled: false },
      draggable: { enabled: true, showGhost: true },
      blockTouchScroll: true,
      movable: { ...config().movable, events: { after: handleMove } },
    });
  });

  onDestroy(() => cg?.destroy());

  $effect(() => {
    // znovu nastavit při každé změně vstupů
    void [fen, orientation, movable, lastMove, shapes, marked];
    if (!cg) return;
    const c = config();
    cg.set({ ...c, movable: { ...c.movable, events: { after: handleMove } } });
    cg.setAutoShapes(shapes as DrawShape[]);
  });

  const PIECES = [
    ['q', 'Dáma'],
    ['r', 'Věž'],
    ['b', 'Střelec'],
    ['n', 'Jezdec'],
  ] as const;
  const roleName = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const;
</script>

<div class="board-wrap">
  <div class="cg-wrap" bind:this={el}></div>
  {#if promo}
    <div class="promo" role="dialog" aria-label="Proměna pěšce">
      <p>Proměnit pěšce na:</p>
      <div class="promo-choices">
        {#each PIECES as [p, label]}
          <button class="promo-btn cg-wrap" onclick={() => choosePromo(p)} aria-label={label}>
            <piece class="{roleName[p]} {promo.color === 'w' ? 'white' : 'black'}"></piece>
          </button>
        {/each}
      </div>
      <button class="link" onclick={cancelPromo}>Zrušit</button>
    </div>
  {/if}
</div>

<style>
  .board-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
  }
  .cg-wrap {
    width: 100%;
    height: 100%;
  }
  :global(cg-board square.marked) {
    background: radial-gradient(circle, rgba(255, 200, 0, 0.55) 0%, rgba(255, 200, 0, 0.25) 60%, transparent 70%);
  }
  .promo {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.72);
    display: grid;
    place-content: center;
    gap: 0.75rem;
    text-align: center;
    z-index: 10;
    color: #fff;
  }
  .promo-choices {
    display: flex;
    gap: 0.5rem;
  }
  .promo-btn {
    width: 64px;
    height: 64px;
    background: #f0d9b5;
    border-radius: 8px;
    position: relative;
    padding: 0;
  }
  .promo-btn :global(piece) {
    position: absolute;
    inset: 4px;
    width: auto;
    height: auto;
    background-size: cover;
  }
</style>
