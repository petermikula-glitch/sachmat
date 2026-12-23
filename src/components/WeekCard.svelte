<script lang="ts">
  // Tento týden: co je odtrénováno, srovnání s minulým týdnem a malý cíl s plněním.
  import { stats, today, persist } from '../lib/store.svelte';
  import { history } from '../lib/training.svelte';
  import { attentionTrend, trendText } from '../lib/attention';
  import { dny, partie, ulohy } from '../lib/plural';
  import { weekRange, prevWeek, weekStats, suggestGoal, goalLines, weekSentence, type WeekGoal } from '../lib/week';

  let { compact = false }: { compact?: boolean } = $props();

  const range = weekRange(today());
  const before = prevWeek(today());
  const cur = $derived(weekStats(history, stats.days, range.from, range.to));
  const prev = $derived(weekStats(history, stats.days, before.from, before.to));

  // cíl se navrhne jednou na začátku týdne a pak už se během týdne nemění
  function loadGoal(): WeekGoal {
    try {
      const g = JSON.parse(localStorage.getItem('sachmat.weekGoal') ?? 'null') as WeekGoal | null;
      if (g && g.week === range.from && typeof g.days === 'number') return g;
      // cíl minulého týdne si necháme – týdenní zpráva trenéra řekne, jestli se splnil
      if (g && g.week === before.from) persist('sachmat.weekGoalPrev', g);
    } catch {
      /* navrhneme nový */
    }
    const g = suggestGoal(range.from, weekStats(history, stats.days, before.from, before.to));
    persist('sachmat.weekGoal', g);
    return g;
  }
  const goal = loadGoal();
  const lines = $derived(goalLines(goal, cur));
  const doneAll = $derived(lines.every((l) => l.done));
  const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
  /** jedna věta o pozornosti: hrubé chyby v posledních partiích bez pomoci a jestli jich ubývá */
  const attention = $derived(attentionTrend(history));
</script>

<section class="card week" aria-label="Tento týden">
  <h2>Tento týden {#if doneAll}<span class="chip ok">cíl splněn 🎉</span>{/if}</h2>
  <p class="nums">
    <span><strong>{cur.days}</strong> {dny(cur.days)}</span>
    <span><strong>{cur.games}</strong> {partie(cur.games)}</span>
    <span><strong>{cur.puzzles}</strong> {ulohy(cur.puzzles)}</span>
    {#if cur.blunders !== null}<span><strong>{cz1(cur.blunders)}</strong> hr. chyby / partie</span>{/if}
  </p>
  {#if !compact}<p class="muted small">{weekSentence(cur, prev)}</p>{/if}
  <ul class="goals">
    {#each lines as l}
      <li class:done={l.done}>
        <span class="check" aria-hidden="true">{l.done ? '✓' : ''}</span>
        <span class="lb">{l.label}</span>
        <span class="muted small">{l.text}</span>
        <span class="track" aria-hidden="true"><span class="fill" style:width="{l.progress * 100}%"></span></span>
      </li>
    {/each}
  </ul>
  {#if attention}
    <p class="muted small att" data-testid="week-attention"><a href="#/profil">Pozornost:</a> {trendText(attention)}</p>
  {/if}
</section>

<style>
  .week {
    display: grid;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-md);
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  p {
    margin: 0;
  }
  .chip.ok {
    background: color-mix(in srgb, var(--good) 20%, var(--panel));
    font-size: var(--fs-sm);
  }
  .nums {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1rem;
    font-variant-numeric: tabular-nums;
  }
  .nums strong {
    font-size: var(--fs-md);
  }
  .goals {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.45rem;
  }
  .goals li {
    display: grid;
    grid-template-columns: 1.4rem 1fr auto;
    align-items: center;
    gap: 0.1rem 0.4rem;
  }
  .check {
    width: 1.2rem;
    height: 1.2rem;
    border-radius: 50%;
    border: 2px solid var(--muted);
    display: grid;
    place-items: center;
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  li.done .check {
    border-color: var(--good);
    background: var(--good);
    color: var(--panel);
  }
  .track {
    grid-column: 2 / -1;
    height: 0.35rem;
    border-radius: 99px;
    background: color-mix(in srgb, var(--muted) 22%, transparent);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: 99px;
    background: var(--accent);
  }
  li.done .fill {
    background: var(--good);
  }
</style>
