<script lang="ts">
  // Dovednosti jako řádky (0.59): co umím a kde mám slabší místo – krátká verze pro přehled Tréninku.
  // Čísla počítá lib/skills (stejná stupnice jako úroveň); podrobnosti jsou na profilu.
  import { skillsNow } from '../lib/profileData.svelte';

  const skills = $derived(skillsNow());
  /** ukazujeme, jen když je aspoň něco změřeno – jinak by to byl sloupec „málo dat“ */
  const measured = $derived(skills.some((s) => s.kind !== 'none'));
</script>

{#if measured}
  <div class="card skill-rows" data-testid="skill-rows">
    <div class="head">
      <h2>Tvoje dovednosti</h2>
      <a class="small" href="#/profil">Podrobnosti →</a>
    </div>
    <ul>
      {#each skills as s (s.id)}
        <li>
          <a href={s.href} data-skill={s.id}>
            <span class="name">
              {s.label}
              <!-- štítek pod názvem: vedle čísla se na úzkém telefonu lámal na dva řádky -->
              {#if s.verdict === -1}<span class="tag weak">slabší místo</span>{:else if s.verdict === 1}<span class="tag strong">silnější místo</span>{/if}
            </span>
            <span class="val" class:muted={s.kind === 'none'}>{s.kind === 'rate' ? s.value.replace(' na partii', '') : s.value}</span>
          </a>
        </li>
      {/each}
    </ul>
    <p class="muted small">Stejná stupnice jako tvoje úroveň. Ťuknutím přejdeš na cvičení.</p>
  </div>
{/if}

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.1rem 0.75rem;
  }
  .head a {
    white-space: nowrap;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-base);
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  a[data-skill] {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0;
    min-block-size: 44px;
    text-decoration: none;
    color: inherit;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.15rem 0.5rem;
    flex: 0 0 auto;
    max-inline-size: 60%;
  }
  .val {
    /* číslo se nezalamuje, dokud má místo; na úzkém telefonu se zalomí samo a nepřekryje název */
    flex: 0 1 auto;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    text-align: right;
  }
  .val.muted {
    font-weight: 400;
    font-size: var(--fs-sm);
  }
  .tag {
    font-weight: 600;
    font-size: var(--fs-xs);
    padding: 0.05rem 0.45rem;
    border-radius: 99px;
    border: 1px solid currentColor;
    white-space: nowrap;
  }
  .tag.weak {
    color: var(--bad);
  }
  .tag.strong {
    color: var(--good);
  }
</style>
