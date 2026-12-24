<script lang="ts">
  // Stavový řádek pod šachovnicí v partii s počítačem: výsledek, kdo je na tahu, co se právě počítá,
  // poslední hodnocený tah, hodnocení pozice a název zahájení.
  import { CLASS_ICON, type MoveReview } from '../lib/coach';
  import EvalChip from './EvalChip.svelte';
  import type { Score } from '../lib/engine';
  import type { Opening } from '../lib/openings';

  let {
    result,
    viewPly,
    answering,
    busy,
    myTurn,
    myColor,
    live,
    reviews,
    score,
    trail,
    opening,
    onlive,
    onshow,
  }: {
    result: string | null;
    /** prohlížený půltah (null = aktuální pozice) */
    viewPly: number | null;
    /** hráč má odpovědět trenérovi („Proč tento tah?“) */
    answering: boolean;
    busy: 'none' | 'coach' | 'engine';
    myTurn: boolean;
    myColor: 'w' | 'b';
    /** rozehraná partie naostro: bez hodnocení tahů */
    live: boolean;
    reviews: (MoveReview | null)[];
    /** hodnocení pozice (jen když je zapnutý ukazatel) */
    score: Score | undefined;
    /** šance bílého po každém půltahu až po zobrazenou pozici – malý graf průběhu u hodnocení */
    trail?: (number | null)[];
    opening: Opening | null;
    /** zpět do aktuální pozice */
    onlive: () => void;
    /** ukázat pozici po daném půltahu */
    onshow: (ply: number) => void;
  } = $props();

  /** poslední hodnocený vlastní tah – krátce ve stavovém řádku */
  const lastVerdict = $derived.by(() => {
    for (let i = reviews.length - 1; i >= 0; i--) {
      const r = reviews[i];
      if (r) return r;
    }
    return null;
  });
</script>

<div class="status" aria-live="polite">
  {#if result}
    <strong class="result">{result}</strong>
  {:else if viewPly !== null}
    Prohlížíš tah {viewPly}. <button class="link" onclick={onlive}>Zpět do hry</button>
  {:else if answering}
    Odpověz trenérovi pod šachovnicí.
  {:else if busy === 'coach'}
    <span class="dot"></span> Trenér se dívá na tah…
  {:else if busy === 'engine'}
    <span class="dot"></span> Soupeř přemýšlí…
  {:else if myTurn}
    <span class="turn">Jsi na tahu ({myColor === 'w' ? 'bílý' : 'černý'}).</span>
    {#if live}<span class="real-chip" title="Bez nápověd a hodnocení – rozbor po partii">naostro</span>{/if}
    {#if lastVerdict && lastVerdict.cls !== 'ok' && !live}
      <button class="verdict {lastVerdict.cls}" onclick={() => onshow(lastVerdict.ply)} title="Ukázat tah">
        {lastVerdict.san}<sup>{lastVerdict.only ? '!' : CLASS_ICON[lastVerdict.cls]}</sup>
      </button>
    {/if}
  {/if}
  {#if score}
    <!-- bez grafu, když je v řádku výsledek partie nebo hodnocení posledního tahu – jinak by se nevešel -->
    <EvalChip {score} {myColor} {trail} compact={!!result || (!!lastVerdict && lastVerdict.cls !== 'ok' && !live && viewPly === null)} />
  {/if}
  {#if opening}<span class="opening" title="{opening.eco} {opening.name}">{opening.name}</span>{/if}
</div>

<style>
  .status {
    /* nic v řádku nesmí roztáhnout stránku do strany */
    overflow-x: clip;
    min-width: 0;
    min-height: 2rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem 0;
  }
  /* dlouhý výsledek se vedle hodnocení zkrátí, nezalomí řádek */
  .result {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: var(--accent);
    animation: blink 1s infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0.2;
    }
  }
  .real-chip {
    font-size: var(--fs-xs);
    font-weight: 700;
    padding: 0.05rem 0.5rem;
    border-radius: 99px;
    background: var(--accent);
    color: var(--on-accent, #fff);
  }
  .turn {
    white-space: nowrap;
  }
  .verdict {
    white-space: nowrap;
    background: none;
    border: 0;
    padding: 0 0.3rem;
    min-block-size: 28px;
    font-weight: 600;
    color: var(--text);
  }
  .verdict sup {
    font-size: 0.75em;
  }
  .verdict.blunder sup {
    color: var(--bad);
  }
  .verdict.mistake sup {
    color: var(--warn);
  }
  .verdict.inaccuracy sup {
    color: #e0b000;
  }
  .verdict.best sup,
  .verdict.good sup {
    color: #40a050;
  }
  /* úzký displej (telefon na výšku) */
  @container game (max-width: 620px) {
    .status {
      min-height: 1.8rem;
      padding-top: 0;
    }
  }
  /* telefon na šířku: řádek je vedle šachovnice */
  @media (orientation: landscape) and (max-height: 560px) {
    .status {
      padding-top: 0;
    }
  }
  .opening {
    font-size: var(--fs-xs);
    color: var(--muted);
    margin-left: auto;
    /* dlouhý název zahájení se zkrátí „…“ a nikdy nerozšíří řádek */
    /* název zahájení ustupuje jako první: stav partie a hodnocení jsou důležitější */
    flex: 0 60 auto;
    min-width: 0;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
