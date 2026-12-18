<script lang="ts">
  import { route } from './lib/store.svelte';
  import { updateState } from './lib/pwa.svelte';
  import Home from './views/Home.svelte';
  import Game from './views/Game.svelte';
  import Puzzles from './views/Puzzles.svelte';
  import Book from './views/Book.svelte';
  import Settings from './views/Settings.svelte';
  import Online from './views/Online.svelte';
  import Training from './views/Training.svelte';
  import Mistakes from './views/Mistakes.svelte';
  import GuardDrill from './views/GuardDrill.svelte';
  import Endgames from './views/Endgames.svelte';
  import Progress from './views/Progress.svelte';
  import ImportGames from './views/ImportGames.svelte';
  import Drills from './views/Drills.svelte';
  import Storm from './views/Storm.svelte';
  import PlanPuzzles from './views/PlanPuzzles.svelte';
  import Typical from './views/Typical.svelte';
  import OpeningTrainer from './views/OpeningTrainer.svelte';
  import Editor from './views/Editor.svelte';
  import FamousGames from './views/FamousGames.svelte';
  import Glossary from './views/Glossary.svelte';
  import Evaluation from './views/Evaluation.svelte';
  import Technique from './views/Technique.svelte';
  import GuessMove from './views/GuessMove.svelte';
  import Woodpecker from './views/Woodpecker.svelte';
  import Course from './views/Course.svelte';
  import Diagnostic from './views/Diagnostic.svelte';
  import OnlineEvent from './views/OnlineEvent.svelte';
  import Onboarding from './components/Onboarding.svelte';
  import Icon, { type IconName } from './components/Icon.svelte';
  import { settings, stats } from './lib/store.svelte';
  import { initTheme } from './lib/theme';

  initTheme();

  const parts = $derived(route.path.split('?')[0].split('/').filter(Boolean));
  const section = $derived(parts[0] ?? '');
  const navKey = $derived(section === 'ulohy' || section === 'pokrok' || section === 'kurz' ? 'trenink' : section);

  const NAV: { href: string; key: string; label: string; icon: IconName }[] = [
    { href: '#/', key: '', label: 'Domů', icon: 'home' },
    { href: '#/hra', key: 'hra', label: 'Hra', icon: 'knight' },
    { href: '#/online', key: 'online', label: 'Online', icon: 'users' },
    { href: '#/trenink', key: 'trenink', label: 'Trénink', icon: 'bolt' },
    { href: '#/knizka', key: 'knizka', label: 'Knížka', icon: 'book' },
    { href: '#/nastaveni', key: 'nastaveni', label: 'Nastavení', icon: 'gear' },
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
        {#key route.path}<Puzzles daily={parts[1] === 'dnes'} />{/key}
      {:else if section === 'trenink'}
        {#if parts[1] === 'chyby'}
          <Mistakes />
        {:else if parts[1] === 'strazce'}
          <GuardDrill />
        {:else if parts[1] === 'koncovky'}
          <Endgames id={parts[2]} />
        {:else if parts[1] === 'import'}
          <ImportGames />
        {:else if parts[1] === 'propocet'}
          {#key parts[2]}<Drills type={parts[2]} />{/key}
        {:else if parts[1] === 'bourka'}
          <Storm />
        {:else if parts[1] === 'plany'}
          <PlanPuzzles />
        {:else if parts[1] === 'typicke'}
          <Typical />
        {:else if parts[1] === 'repertoar'}
          {#key parts[2]}<OpeningTrainer id={parts[2]} />{/key}
        {:else if parts[1] === 'editor'}
          <Editor />
        {:else if parts[1] === 'hodnoceni'}
          <Evaluation />
        {:else if parts[1] === 'technika'}
          <Technique />
        {:else if parts[1] === 'hadej'}
          {#key parts[2]}<GuessMove id={parts[2]} />{/key}
        {:else if parts[1] === 'datel'}
          <Woodpecker />
        {:else}
          <Training />
        {/if}
      {:else if section === 'kurz'}
        {#if parts[1] === 'test'}
          <Diagnostic />
        {:else}
          {#key parts[1]}<Course id={parts[1]} />{/key}
        {/if}
      {:else if section === 'pokrok'}
        <Progress />
      {:else if section === 'knizka'}
        {#if parts[1] === 'partie'}
          {#key parts[2]}<FamousGames id={parts[2]} />{/key}
        {:else if parts[1] === 'slovnicek'}
          <Glossary term={parts[2]} />
        {:else}
          {#key parts[1]}<Book id={parts[1]} />{/key}
        {/if}
      {:else if section === 'online'}
        {#if parts[1] === 'z' && parts[2]}
          {#key parts[2]}<OnlineEvent id={parts[2].toUpperCase()} />{/key}
        {:else}
          {#key parts[1]}<Online id={parts[1]} />{/key}
        {/if}
      {:else if section === 'nastaveni'}
        <Settings />
      {:else}
        <Home />
      {/if}
    {/key}
  </main>
  <nav class="bottom" aria-label="Navigace">
    {#each NAV as n}
      <a href={n.href} class:active={navKey === n.key} aria-current={navKey === n.key ? 'page' : undefined}>
        <span class="i"><Icon name={n.icon} /></span>
        <span>{n.label}</span>
      </a>
    {/each}
  </nav>
</div>
{#if !settings.onboarded && stats.games + stats.puzzlesSolved === 0}
  <Onboarding />
{/if}
