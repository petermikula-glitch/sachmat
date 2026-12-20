<script lang="ts">
  // Pod zápisem partie s počítačem: AI trenér (k pozici, po delší partii k celé partii) a sdílení partie (PGN, Lichess).
  import AiCoach from './AiCoach.svelte';
  import ShareGame from './ShareGame.svelte';
  import { LEVELS } from '../lib/engine';
  import { pgnResult } from '../lib/pgn';
  import { positionContext, gameContext } from '../lib/aicoach';
  import { pgnOpponent, type SavedGame } from '../lib/game';
  import type { MoveReview } from '../lib/coach';

  let {
    game,
    ply,
    fen,
    viewReview,
    live,
    gameNo,
  }: {
    game: SavedGame;
    /** zobrazená pozice (počet odehraných půltahů) a její FEN */
    ply: number;
    fen: string;
    /** rozbor tahu, na který se hráč dívá */
    viewReview: MoveReview | null | undefined;
    /** rozehraná partie naostro: bez AI trenéra */
    live: boolean;
    /** pořadí partie od otevření obrazovky – s novou partií začíná rozhovor znovu */
    gameNo: number;
  } = $props();

  /** kontext pro AI trenéra: pozice, na kterou se hráč právě dívá */
  function aiPositionContext() {
    const lastMine = [...game.reviews.slice(0, ply)].reverse().find((r) => r) ?? null;
    return positionContext({
      fen,
      myColor: game.myColor,
      startFen: game.startFen,
      moves: game.moves.slice(0, ply),
      lastReview: viewReview ?? lastMine,
      note: `Soupeř: počítač, síla ${LEVELS[game.level]?.label ?? ''}.${game.result ? ` Partie skončila: ${game.result}.` : ''}`,
    });
  }
  function aiGameContext() {
    return gameContext({
      startFen: game.startFen,
      moves: game.moves,
      myColor: game.myColor,
      reviews: game.reviews,
      result: game.result,
      opponent: `počítač (${LEVELS[game.level]?.label ?? ''})`,
    });
  }
</script>

{#if live}
  <!-- naostro: bez AI trenéra během partie -->
{:else if game.result && game.moves.length >= 10}
  <AiCoach
    kind="game"
    title="Rozbor partie s AI trenérem"
    context={aiGameContext}
    resetKey={`g${gameNo}`}
    suggestions={['Shrň mi partii', 'Co byl můj hlavní problém?', 'Na co se zaměřit v tréninku?']}
  />
{:else}
  <AiCoach
    context={aiPositionContext}
    resetKey={`p${gameNo}`}
    suggestions={['Jaký je tady plán?', 'Co hrozí?', 'Ohodnoť můj poslední tah']}
  />
{/if}

{#if game.moves.length >= 2}
  <ShareGame
    game={() => ({
      startFen: game.startFen,
      moves: game.moves,
      white: game.myColor === 'w' ? 'Já' : pgnOpponent(game),
      black: game.myColor === 'b' ? 'Já' : pgnOpponent(game),
      result: pgnResult(game.result, game.myColor),
      event: game.mode === 'real' ? 'Partie naostro' : 'Partie s trenérem',
    })}
  />
{/if}
