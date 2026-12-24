<script lang="ts" module>
  // Mat se oslaví jednou: návrat k závěrečné pozici (procházení tahů, návrat na obrazovku) už nic nespouští.
  const celebrated = new Set<string>();
</script>

<script lang="ts">
  // Oslava matu nad šachovnicí: kruhy kolem matovaného krále, zlaté jiskry (při výhře) a cedulka „Mat!“.
  // Spouští se jen ve chvíli, kdy mat padne jedním tahem před očima hráče – ne při otevření dohrané partie.
  // Nic neblokuje: celá vrstva propouští dotyky a po třech vteřinách zmizí.
  import Icon from './Icon.svelte';
  import { mateInfo, oneMoveApart, squareXY, type EndBanner } from '../lib/mate';

  let {
    fen,
    orientation,
    myColor,
    active,
    ending,
  }: {
    fen: string;
    orientation: 'white' | 'black';
    /** barva hráče; null = divák */
    myColor: 'w' | 'b' | null;
    /** je vidět živá pozice partie (ne starší tah při procházení ani zkoušený tah) */
    active: boolean;
    /**
     * Konec partie, který není mat (remíza, čas, vzdání): null = partie běží, undefined = neví se (načítá se).
     * Cedulka se ukáže jen při přechodu z běžící partie do skončené – ne při otevření dohrané.
     */
    ending?: EndBanner | null;
  } = $props();

  type Show = { x: number; y: number; burst: boolean; tone: EndBanner['tone']; title: string; sub: string };
  let show = $state<Show | null>(null);
  /** poslední pozice, která nebyla mat – z ní musí mat vzniknout jedním tahem */
  let other: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** jiskry: úhel, vzdálenost (v % šířky šachovnice), zpoždění a tvar – pevně dané, ať oslava vypadá vždy stejně */
  const SPARKS = Array.from({ length: 24 }, (_, i) => ({
    a: i * 15 + (i % 2 ? 5 : -4),
    d: 22 + ((i * 7) % 5) * 6.5,
    delay: (i % 4) * 50,
    kind: i % 3,
  }));

  $effect(() => {
    const now = fen;
    const on = active;
    const m = mateInfo(now);
    if (!m) {
      other = now;
      return;
    }
    // zkoušený tah nebo starší pozice: oslava počká, až bude mat na živé šachovnici
    if (!on) return;
    const key = now.split(' ')[0];
    if (celebrated.has(key) || !other || !oneMoveApart(other, now)) return;
    celebrated.add(key);
    const { x, y } = squareXY(m.king, orientation);
    const tone = myColor === null ? 'neutral' : m.loser === myColor ? 'loss' : 'win';
    show = {
      x,
      y,
      burst: true,
      tone,
      title: tone === 'loss' ? 'Mat' : 'Mat!',
      sub: tone === 'win' ? 'Vyhrál jsi' : tone === 'loss' ? 'Tentokrát vyhrál soupeř' : m.loser === 'w' ? 'Vyhrál černý' : 'Vyhrál bílý',
    };
    clearTimeout(timer);
    timer = setTimeout(() => (show = null), 3400);
  });

  // ostatní konce partie: jen cedulka, bez kruhů a jisker
  let sawRunning = false;
  $effect(() => {
    const e = ending;
    if (e === null) {
      sawRunning = true;
      return;
    }
    if (e === undefined || !sawRunning || !active) return;
    sawRunning = false;
    // mat má vlastní oslavu výš
    if (mateInfo(fen)) return;
    show = { x: 0, y: 7, burst: false, tone: e.tone, title: e.title, sub: e.sub };
    clearTimeout(timer);
    timer = setTimeout(() => (show = null), 3400);
  });

  $effect(() => () => clearTimeout(timer));
</script>

{#if show}
  <!-- čtečce obrazovky výsledek oznamuje stav partie pod šachovnicí -->
  <div class="mate {show.tone}" aria-hidden="true" data-testid="mate-celebration">
    {#if show.burst}
    <div class="at" style="left: {(show.x + 0.5) * 12.5}%; top: {(show.y + 0.5) * 12.5}%">
        <span class="flash"></span>
        <span class="ring"></span>
        <span class="ring two"></span>
        {#if show.tone !== 'loss'}
          {#each SPARKS as s, i (i)}
            <span class="spark k{s.kind}" style="--a: {s.a}deg; --d: {s.d}cqw; --delay: {s.delay}ms"></span>
          {/each}
        {/if}
      </div>
    {/if}
    <!-- cedulka je na opačné polovině, než stojí matovaný král – matová pozice zůstává vidět -->
    <div class="banner" class:low={show.y < 4} data-testid="mate-banner">
      <span class="ic"><Icon name={show.tone === 'draw' ? 'scale' : show.tone === 'loss' && !show.burst ? 'flag' : 'crown'} size={26} /></span>
      <span class="txt"><strong>{show.title}</strong>{#if show.sub}<span>{show.sub}</span>{/if}</span>
    </div>
  </div>
{/if}

<style>
  .mate {
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: none;
    overflow: hidden;
    border-radius: 4px;
    --glow: 233 192 122;
    animation: mate-out 0.4s 3s ease-in forwards;
  }
  .mate.loss {
    --glow: 255 120 120;
  }
  .at {
    position: absolute;
    inline-size: 0;
    block-size: 0;
  }
  .at > span {
    position: absolute;
    left: 0;
    top: 0;
  }
  /* záblesk na poli krále */
  .flash {
    inline-size: 26cqw;
    block-size: 26cqw;
    margin: -13cqw 0 0 -13cqw;
    border-radius: 50%;
    background: radial-gradient(circle, rgb(var(--glow) / 0.75), rgb(var(--glow) / 0) 65%);
    animation: mate-flash 1.1s ease-out both;
  }
  /* kruhy, které se od krále rozbíhají */
  .ring {
    inline-size: 12.5cqw;
    block-size: 12.5cqw;
    margin: -6.25cqw 0 0 -6.25cqw;
    border-radius: 50%;
    border: 1.1cqw solid rgb(var(--glow) / 0.95);
    box-shadow: 0 0 2cqw rgb(var(--glow) / 0.6);
    animation: mate-ring 1.2s ease-out both;
  }
  .ring.two {
    animation-delay: 0.28s;
  }
  /* jiskry: kosočtverce, čtverečky a tečky ve zlaté a krémové */
  .spark {
    inline-size: 3.2cqw;
    block-size: 3.2cqw;
    margin: -1.6cqw 0 0 -1.6cqw;
    background: #f2b53c;
    /* tenký tmavý obrys, ať jsou jiskry vidět i na světlých polích */
    box-shadow: 0 0 0 0.3cqw rgb(70 40 0 / 0.45);
    transform: rotate(var(--a)) translateY(0) rotate(45deg);
    animation: mate-spark 1.3s var(--delay) cubic-bezier(0.15, 0.7, 0.3, 1) both;
  }
  .spark.k1 {
    background: #fff6dd;
    border-radius: 50%;
    inline-size: 2.4cqw;
    block-size: 2.4cqw;
  }
  .spark.k2 {
    background: #d98a1e;
    inline-size: 1.8cqw;
    block-size: 4.4cqw;
    border-radius: 1cqw;
  }
  .banner {
    position: absolute;
    left: 50%;
    top: 18%;
    translate: -50% -50%;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 1.1rem 0.6rem 0.9rem;
    border-radius: 999px;
    max-inline-size: 92%;
    box-shadow:
      0 10px 30px rgb(0 0 0 / 0.35),
      0 0 0 1px rgb(0 0 0 / 0.12);
    animation: mate-pop 0.5s 0.12s cubic-bezier(0.2, 1.5, 0.4, 1) both;
  }
  .banner.low {
    top: 82%;
  }
  .win .banner,
  .neutral .banner {
    background: linear-gradient(180deg, #f3d08c, #d9a648);
    color: #2a1d05;
  }
  .loss .banner,
  .draw .banner {
    background: var(--panel);
    color: var(--text);
    box-shadow:
      0 10px 30px rgb(0 0 0 / 0.35),
      0 0 0 1px var(--line);
    animation-name: mate-drop;
    animation-timing-function: ease-out;
  }
  .ic {
    display: grid;
  }
  .loss .ic,
  .draw .ic {
    color: var(--muted);
  }
  .txt {
    display: grid;
    line-height: 1.1;
  }
  .txt strong {
    white-space: nowrap;
    font-family: var(--font-display);
    font-size: clamp(1.35rem, 7cqw, 1.9rem);
    font-weight: 700;
  }
  .txt span {
    font-size: var(--fs-sm);
    font-weight: 600;
    opacity: 0.85;
  }
  @keyframes mate-flash {
    0% {
      opacity: 0;
      transform: scale(0.4);
    }
    25% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: scale(1.6);
    }
  }
  @keyframes mate-ring {
    0% {
      opacity: 0.95;
      transform: scale(0.6);
    }
    100% {
      opacity: 0;
      transform: scale(4.2);
    }
  }
  @keyframes mate-spark {
    0% {
      opacity: 1;
      transform: rotate(var(--a)) translateY(0) rotate(45deg) scale(0.4);
    }
    70% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: rotate(var(--a)) translateY(calc(var(--d) * -1)) rotate(225deg) scale(1);
    }
  }
  @keyframes mate-pop {
    0% {
      opacity: 0;
      scale: 0.6;
    }
    100% {
      opacity: 1;
      scale: 1;
    }
  }
  @keyframes mate-drop {
    0% {
      opacity: 0;
      transform: translateY(-0.6rem);
    }
    100% {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes mate-out {
    to {
      opacity: 0;
    }
  }
  /* omezený pohyb: jen cedulka, bez jisker a kruhů (globální pravidlo animace vypíná, cedulku schová časovač) */
  @media (prefers-reduced-motion: reduce) {
    .at {
      display: none;
    }
  }
</style>
