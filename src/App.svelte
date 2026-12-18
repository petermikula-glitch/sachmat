<script lang="ts">
  import { route } from './lib/store.svelte';
  import { updateState } from './lib/pwa.svelte';
  import Home from './views/Home.svelte';
  import Game from './views/Game.svelte';
  import Puzzles from './views/Puzzles.svelte';
  import Book from './views/Book.svelte';
  import Settings from './views/Settings.svelte';
  import Online from './views/Online.svelte';

  const parts = $derived(route.path.split('/').filter(Boolean));
  const section = $derived(parts[0] ?? '');

  const NAV = [
    { href: '#/', key: '', label: 'Domů', icon: '⌂' },
    { href: '#/hra', key: 'hra', label: 'Hra', icon: '♞' },
    { href: '#/online', key: 'online', label: 'Online', icon: '👥' },
    { href: '#/ulohy', key: 'ulohy', label: 'Úlohy', icon: '⚡' },
    { href: '#/knizka', key: 'knizka', label: 'Knížka', icon: '📖' },
    { href: '#/nastaveni', key: 'nastaveni', label: 'Nastavení', icon: '⚙' },
  ];
</script>

<div class="shell">
  <main>
    {#if updateState.justUpdated}
      <div class="toast" role="status">
        {updateState.justUpdated}
        <button class="link" onclick={() => (updateState.justUpdated = '')}>OK</button>
      </div>
    {/if}
    {#key section}
      {#if section === 'hra'}
        <Game />
      {:else if section === 'ulohy'}
        <Puzzles />
      {:else if section === 'knizka'}
        {#key parts[1]}<Book id={parts[1]} />{/key}
      {:else if section === 'online'}
        {#key parts[1]}<Online id={parts[1]} />{/key}
      {:else if section === 'nastaveni'}
        <Settings />
      {:else}
        <Home />
      {/if}
    {/key}
  </main>
  <nav class="bottom" aria-label="Navigace">
    {#each NAV as n}
      <a href={n.href} class:active={section === n.key} aria-current={section === n.key ? 'page' : undefined}>
        <span class="i" aria-hidden="true">{n.icon}</span>
        <span>{n.label}</span>
      </a>
    {/each}
  </nav>
</div>
