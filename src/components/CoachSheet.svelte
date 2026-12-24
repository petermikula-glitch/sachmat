<script lang="ts">
  import Icon from './Icon.svelte';
  // Panel s úkolem od trenéra (otázka, navádění). Na rozdíl od dialogu neblokuje šachovnici:
  // drží se pod ní (nebo vedle ní na šířku), aby šlo ťukat na pole.
  import { onMount, type Snippet } from 'svelte';
  import { dock } from '../lib/dock';

  let { title, anchor, children }: { title: string; anchor: string; children: Snippet } = $props();
  let style = $state('');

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
    const bottomGap = navRect && navRect.top > vh / 2 ? vh - navRect.top + 8 : 12;
    if (!el) {
      style = `left:12px;right:12px;bottom:${bottomGap}px;max-height:50dvh`;
      return;
    }
    const r = el.getBoundingClientRect();
    if (vw - r.right >= 250) {
      style = `left:${Math.round(r.right + 12)}px;right:max(12px, env(safe-area-inset-right));bottom:${bottomGap}px;max-width:460px;max-height:calc(${vh}px - ${bottomGap}px - max(12px, env(safe-area-inset-top)))`;
      return;
    }
    const below = vh - bottomGap - Math.max(r.bottom, 0) - 8;
    const h = below >= 170 ? below : Math.min(Math.round(vh * 0.42), vh - bottomGap - 40);
    style = `left:max(8px, env(safe-area-inset-left));right:max(8px, env(safe-area-inset-right));bottom:${bottomGap}px;max-height:${Math.round(h)}px`;
  }

  onMount(() => {
    place();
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
</script>

<div class="coach-sheet" class:docked bind:this={node} role="region" aria-label={title} {style}>
  <h3><Icon name="cap" size={18} /> {title}</h3>
  <div class="body">{@render children()}</div>
</div>

<style>
  .coach-sheet {
    position: fixed;
    z-index: 41;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--panel-2);
    border-left: 5px solid var(--accent-2);
    border-radius: 14px;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
    padding: 0.65rem 0.85rem 0.75rem;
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
    .coach-sheet {
      animation: none;
    }
  }
  h3 {
    margin: 0 0 0.35rem;
    font-size: var(--fs-base);
  }
  .body {
    overflow-y: auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
  }
  .body :global(p) {
    margin: 0;
    line-height: 1.4;
  }
</style>
