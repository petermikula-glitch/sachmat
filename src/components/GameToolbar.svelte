<script lang="ts">
  import Icon from './Icon.svelte';
  // Lišta pod šachovnicí v partii s počítačem: nápověda, „Co hrozí?“, vrácení tahu (jen s trenérem),
  // otočení šachovnice a listování tahy. Na úzkém displeji (kontejner „game“) je v jednom řádku.
  let {
    real,
    canAsk,
    hintShown,
    threatPulse,
    canUndo,
    onhint,
    onthreat,
    onundo,
    onflip,
    onstep,
  }: {
    /** naostro: bez nápověd a vracení tahů */
    real: boolean;
    /** hráč je na tahu a dívá se na aktuální pozici → smí se ptát trenéra */
    canAsk: boolean;
    /** první stupeň nápovědy už zazněl → další ťuknutí ukáže tah */
    hintShown: boolean;
    /** trenér má připravenou hrozbu – tlačítko „Co hrozí?“ bliká */
    threatPulse: boolean;
    canUndo: boolean;
    onhint: () => void;
    onthreat: () => void;
    onundo: () => void;
    onflip: () => void;
    /** o tah zpět (-1) / vpřed (1) */
    onstep: (d: number) => void;
  } = $props();
</script>

<div class="toolbar" class:real>
  {#if !real}
  <button onclick={() => onhint()} disabled={!canAsk} title="Nápověda (H)"><span class="ti" aria-hidden="true"><Icon name="bulb" size={18} /></span><span class="tl">{hintShown ? 'Ukaž tah' : 'Nápověda'}</span></button>
  <button onclick={() => onthreat()} disabled={!canAsk} class:pulse={threatPulse} title="Co hrozí? (T)"><span class="ti" aria-hidden="true"><Icon name="alert" size={18} /></span><span class="tl">Co hrozí?</span></button>
  <button onclick={() => onundo()} disabled={!canUndo} title="Vrátit tah (U)"><span class="ti" aria-hidden="true">↶</span><span class="tl">Zpět</span></button>
  {/if}
  <button onclick={() => onflip()} title="Otočit šachovnici (F)"><span class="ti" aria-hidden="true">⇅</span><span class="tl">Otočit</span></button>
  <button class="nav" onclick={() => onstep(-1)} aria-label="Předchozí tah">◀</button>
  <button class="nav" onclick={() => onstep(1)} aria-label="Další tah">▶</button>
</div>

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .toolbar button {
    flex: 1 1 auto;
  }
  .pulse {
    border-color: var(--warn);
    box-shadow: 0 0 0 2px var(--warn);
    animation: glow 1.4s infinite;
  }
  @keyframes glow {
    50% {
      box-shadow: 0 0 0 5px color-mix(in srgb, var(--warn) 30%, transparent);
    }
  }
  /* úzký displej (telefon na výšku): lišta v jednom řádku */
  @container game (max-width: 620px) {
    .toolbar {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr)) repeat(2, minmax(0, 0.7fr));
      gap: 0.3rem;
    }
    .toolbar button {
      flex-direction: column;
      gap: 0;
      padding: 0.2rem 0.1rem;
      min-block-size: 48px;
      font-size: var(--fs-xs);
      line-height: 1.15;
    }
    .toolbar.real {
      grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 0.7fr));
    }
    .toolbar .ti {
      font-size: var(--fs-md);
      line-height: 1.2;
    }
    .toolbar .nav {
      font-size: var(--fs-base);
    }
  }
</style>
