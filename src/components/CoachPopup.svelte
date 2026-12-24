<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte';
  import { dock } from '../lib/dock';
  import { onMount } from 'svelte';
  import CoachText from './CoachText.svelte';

  /**
   * Vyskakovací rada trenéra pro telefon a iPad na výšku.
   * Neblokuje šachovnici: umístí se pod ni (nebo vedle ní na šířku), a když pod šachovnicí
   * není místo, zakryje jen její spodní část.
   */
  let {
    kind,
    title,
    lines,
    index = 1,
    total = 1,
    anchor,
    showLabel,
    showing = false,
    onshow,
    onclose,
    actionLabel,
    onaction,
  }: {
    kind: 'coach' | 'tip' | 'warn' | 'info' | 'good';
    title?: string;
    lines: string[];
    index?: number;
    total?: number;
    /** CSS selektor šachovnice, vedle/pod kterou se okno umístí */
    anchor: string;
    showLabel?: string;
    showing?: boolean;
    onshow?: () => void;
    onclose: () => void;
    actionLabel?: string;
    onaction?: () => void;
  } = $props();

  let style = $state('');
  let btn: HTMLButtonElement | undefined = $state();

  let node: HTMLElement | undefined = $state();
  let docked = $state(false);

  function place() {
    const el = document.querySelector(anchor);
    docked = dock(node, el);
    if (docked) {
      style = '';
      return;
    }
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const nav = document.querySelector('nav.bottom') as HTMLElement | null;
    const navRect = nav?.getBoundingClientRect();
    // spodní lišta na telefonu na výšku, na šířku je navigace vlevo
    const bottomGap = navRect && navRect.top > vh / 2 ? vh - navRect.top + 8 : 12;
    if (!el) {
      style = `left:12px;right:12px;bottom:${bottomGap}px;max-height:50dvh`;
      return;
    }
    const r = el.getBoundingClientRect();
    const rightRoom = vw - r.right;
    if (rightRoom >= 250) {
      // vedle šachovnice (telefon na šířku)
      style = `left:${Math.round(r.right + 12)}px;right:max(12px, env(safe-area-inset-right));bottom:${bottomGap}px;max-height:calc(${vh}px - ${bottomGap}px - max(12px, env(safe-area-inset-top)))`;
      return;
    }
    const below = vh - bottomGap - Math.max(r.bottom, 0) - 8;
    const h = below >= 150 ? below : Math.min(Math.round(vh * 0.45), vh - bottomGap - 40);
    style = `left:max(8px, env(safe-area-inset-left));right:max(8px, env(safe-area-inset-right));bottom:${bottomGap}px;max-height:${Math.round(h)}px`;
  }

  onMount(() => {
    place();
    // fokus na tlačítko jen u klávesnice – na dotykovém displeji by vyskočil rámeček
    if (matchMedia('(hover: hover)').matches) btn?.focus({ preventScroll: true });
    const ro = new ResizeObserver(place);
    const el = document.querySelector(anchor);
    if (el) ro.observe(el);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    };
  });

  const ICON: Record<string, IconName> = { warn: 'alert', tip: 'bulb', good: 'check', coach: 'cap', info: 'info' };
</script>

<div class="coach-pop {kind}" class:docked bind:this={node} role="dialog" aria-modal="false" aria-labelledby="coach-pop-title" {style}>
  <div class="head">
    <h3 id="coach-pop-title"><Icon name={ICON[kind] ?? 'cap'} size={20} /> {title ?? 'Trenér'}</h3>
    {#if total > 1}<span class="count">{index}/{total}</span>{/if}
  </div>
  <div class="body">
    {#each lines as l}<CoachText text={l} />{/each}
  </div>
  <div class="row">
    <button class="primary" bind:this={btn} onclick={onclose}>{total > index ? 'Další rada' : 'Rozumím'}</button>
    {#if onaction && actionLabel}
      <button onclick={onaction}>{actionLabel}</button>
    {/if}
    {#if onshow && showLabel}
      <button onclick={onshow} aria-pressed={showing}>{showing ? 'Zpět do hry' : showLabel}</button>
    {/if}
  </div>
</div>

<style>
  .coach-pop {
    position: fixed;
    z-index: 40;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--panel-2);
    border-left: 5px solid var(--accent);
    border-radius: 14px;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
    padding: 0.7rem 0.9rem 0.75rem;
    animation: rise 0.18s ease-out;
    overscroll-behavior: contain;
  }
  /* na širokém displeji je rada součástí sloupce vedle šachovnice (lib/dock) – nic nepřekrývá */
  .docked {
    position: static;
    box-shadow: var(--shadow-sm);
    animation: none;
    max-height: none;
  }
  @keyframes rise {
    from {
      transform: translateY(12px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .coach-pop {
      animation: none;
    }
  }
  .coach-pop.warn {
    border-left-color: var(--bad);
  }
  .coach-pop.good {
    border-left-color: var(--good);
  }
  .coach-pop.tip {
    border-left-color: var(--c-blue);
  }
  .coach-pop.info {
    border-left-color: var(--muted);
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  h3 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
    flex: 1;
  }
  .count {
    color: var(--muted);
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  .body {
    overflow-y: auto;
    min-height: 0;
    flex: 1 1 auto;
  }
  .body :global(p) {
    margin: 0.2rem 0;
    line-height: 1.4;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.55rem;
    flex: none;
  }
  .row button {
    flex: 1;
  }
</style>
