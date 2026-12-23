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
            <span class="name">{s.label}</span>
            <span class="val" class:muted={s.kind === 'none'}>
              {s.kind === 'rate' ? s.value.replace(' na partii', '') : s.value}
              {#if s.verdict === -1}<span class="tag weak">slabší místo</span>{:else if s.verdict === 1}<span class="tag strong">silnější místo</span>{/if}
            </span>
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
    gap: 0.5rem;
    padding: 0.45rem 0;
    text-decoration: none;
    color: inherit;
  }
  .val {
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
    margin-left: 0.35rem;
    padding: 0.05rem 0.4rem;
    border-radius: 99px;
    border: 1px solid currentColor;
  }
  .tag.weak {
    color: var(--bad);
  }
  .tag.strong {
    color: var(--good);
  }
</style>
