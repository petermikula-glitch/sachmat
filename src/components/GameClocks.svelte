<script lang="ts">
  // Hodiny partie naostro: zbývající čas soupeře a hráče; zvýrazní, komu čas běží, a docházející čas.
  import { fmtClock } from '../lib/game';

  let {
    myMs,
    oppMs,
    myTurn,
    over,
  }: {
    /** zbývající čas hráče a soupeře (ms) */
    myMs: number;
    oppMs: number;
    myTurn: boolean;
    /** partie skončila – nikomu čas neběží */
    over: boolean;
  } = $props();
</script>

<div class="clocks" aria-label="Hodiny">
  <span class="clock" class:run={!over && !myTurn}>Soupeř <strong>{fmtClock(oppMs)}</strong></span>
  <span class="clock" class:run={!over && myTurn} class:low={myMs < 30_000 && !over}>Ty <strong>{fmtClock(myMs)}</strong></span>
</div>

<style>
  .clocks {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.3rem 0.25rem 0;
  }
  .clock {
    display: inline-flex;
    align-items: baseline;
    gap: 0.4rem;
    padding: 0.15rem 0.7rem;
    border-radius: 99px;
    background: var(--panel-2);
    color: var(--muted);
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  .clock strong {
    font-size: var(--fs-base);
    color: var(--text);
  }
  .clock.run {
    outline: 2px solid var(--accent);
  }
  .clock.low strong {
    color: var(--bad);
  }
</style>
