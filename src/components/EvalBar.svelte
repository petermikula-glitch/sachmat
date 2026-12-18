<script lang="ts">
  import type { Score } from '../lib/engine';
  import { winPct, formatScore } from '../lib/chessutil';

  let { score, orientation = 'white' }: { score?: Score; orientation?: 'white' | 'black' } = $props();
  const white = $derived(score ? winPct(score, 'w') : 50);
</script>

<div
  class="bar"
  class:flip={orientation === 'black'}
  role="meter"
  aria-label="Hodnocení pozice"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(white)}
  title={score ? formatScore(score) : ''}
>
  <div class="white" style:height="{white}%"></div>
</div>

<style>
  .bar {
    width: 12px;
    border-radius: 4px;
    background: #403d39;
    overflow: hidden;
    display: flex;
    flex-direction: column-reverse;
  }
  .bar.flip {
    flex-direction: column;
  }
  .white {
    background: #f1efe9;
    transition: height 0.4s ease;
  }
</style>
