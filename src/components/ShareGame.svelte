<script lang="ts">
  import Icon from './Icon.svelte';
  import { toPgn, lichessAnalysisUrl, type PgnGame } from '../lib/pgn';

  let { game }: { game: () => PgnGame } = $props();
  let msg = $state('');

  async function share() {
    const g = game();
    const pgn = toPgn(g);
    msg = '';
    const name = `${g.white}-${g.black}`.replace(/[^\p{L}\p{N}-]+/gu, '_');
    try {
      const file = new File([pgn], `${name}.pgn`, { type: 'application/x-chess-pgn' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Šachová partie' });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: 'Šachová partie', text: pgn });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(pgn);
      msg = 'PGN zkopírováno do schránky.';
    } catch {
      msg = 'Sdílení se nepovedlo.';
    }
  }
</script>

<div class="share">
  <button onclick={share}><Icon name="share" size={18} /> Sdílet partii (PGN)</button>
  <a class="button" href={lichessAnalysisUrl(game())} target="_blank" rel="noopener"><Icon name="external" size={18} /> Rozbor na Lichess</a>
  {#if msg}<span class="muted small" role="status">{msg}</span>{/if}
</div>

<style>
  .share {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
</style>
