<script lang="ts">
  import { shareWithImage, APP_URL } from '../lib/shareImage';
  // Profil: medaile za milníky. Získané barevně s dnem získání, nezískané šedé s postupem; ťuknutím se ukáže,
  // jak medaili získat. Otevřením profilu hráč nové medaile viděl – upozornění na úvodní obrazovce zmizí.
  import Illustration from './Illustration.svelte';
  import { milestonesNow, milestonesSeen, initMilestones, markMilestonesSeen } from '../lib/milestonesState.svelte';
  import { milestoneImage, milestoneDate, type MilestoneId } from '../lib/milestones';

  initMilestones();
  /** medaile nové od minula – zvýrazní se, dokud je profil otevřený */
  const fresh = new Set(milestonesNow().filter((m) => m.achieved && !milestonesSeen.ids.includes(m.id)).map((m) => m.id));
  markMilestonesSeen();

  const list = $derived(milestonesNow());
  const got = $derived(list.filter((m) => m.achieved).length);
  let open = $state<MilestoneId | null>(null);
  const detail = $derived(list.find((m) => m.id === open) ?? null);

  let shareNote = $state('');
  async function shareMilestone(title: string) {
    const r = await shareWithImage('milnik', { title: 'Šachmat – nový milník', text: `Mám nový milník v šachovém tréninku: ${title}.`, url: APP_URL });
    shareNote = r === 'copied' ? 'Zkopírováno do schránky.' : '';
  }
</script>

<div class="card milestones" id="milniky">
  <h2>Milníky <span class="muted small count">{got} z {list.length}</span></h2>
  <ul class="grid">
    {#each list as m (m.id)}
      <li>
        <button
          class="medal"
          class:locked={!m.achieved}
          class:sel={open === m.id}
          aria-pressed={open === m.id}
          aria-label="{m.title}: {m.achieved ? 'získáno' : `zatím ne${m.progress ? `, ${m.progress}` : ''}`}"
          onclick={() => (open = open === m.id ? null : m.id)}
        >
          <Illustration name={milestoneImage(m.id)} size={60} decorative />
          <span class="t">{m.title}</span>
          <span class="s">
            {#if fresh.has(m.id)}<span class="new">nová</span>{:else if m.achieved}{m.date ? milestoneDate(m.date) : 'získáno'}{:else}{m.progress ?? ''}{/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="small detail" aria-live="polite">
    {#if detail}
      <strong>{detail.title}.</strong>
      {#if detail.achieved}
        Získáno{detail.date ? ` ${milestoneDate(detail.date)}` : ''}. {detail.howTo}
        <button class="link" data-testid="milestone-share" onclick={() => shareMilestone(detail.title)}>Pochlubit se</button>{#if shareNote}{' '}<span class="muted">{shareNote}</span>{/if}
      {:else}
        {detail.howTo}{detail.progress ? ` Teď: ${detail.progress}.` : ''}
      {/if}
    {:else}
      <span class="muted">Ťukni na medaili – ukáže se, jak ji získat.</span>
    {/if}
  </p>
</div>

<style>
  h2 {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  .count {
    font-weight: 400;
    font-family: var(--font-body, inherit);
  }
  .grid {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.4rem 0.3rem;
  }
  .medal {
    width: 100%;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.2rem;
    padding: 0.4rem 0.15rem;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--radius);
    color: inherit;
    font: inherit;
    text-align: center;
    cursor: pointer;
    min-height: 44px;
  }
  .medal.sel {
    border-color: var(--line);
    background: var(--panel-2);
  }
  .t {
    font-size: var(--fs-xs);
    font-weight: 650;
    line-height: 1.2;
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  .s {
    font-size: var(--fs-xs);
    color: var(--muted);
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  /* nezískaná: šedá a průhlednější, ale pořád čitelná */
  .locked :global(img) {
    filter: grayscale(1);
    opacity: 0.4;
  }
  .locked .t {
    color: var(--muted);
    font-weight: 600;
  }
  .new {
    display: inline-block;
    padding: 0 0.4rem;
    border-radius: 99px;
    background: var(--accent);
    color: var(--bg);
    font-weight: 650;
  }
  .detail {
    margin: 0.5rem 0 0;
    min-height: 2.6em;
    line-height: 1.4;
  }
</style>
