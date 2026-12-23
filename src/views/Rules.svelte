<script lang="ts">
  // Moje zásady: hráč si vybere nejvýš tři zásady, které si před partií připomene.
  // Aplikace po každé partii ukáže, jestli je dodržel (podle typu chyb a času na tah).
  import { rules, toggleRule, saveRules } from '../lib/rules.svelte';
  import { suggestedRules } from '../lib/teacher.svelte';
  import { history } from '../lib/training.svelte';
  import { RULES, MAX_RULES, ruleById, ruleRecord, type RuleId } from '../lib/teacher';

  const suggested = $derived(suggestedRules());
  const others = $derived(RULES.filter((r) => !suggested.includes(r.id)));
  const full = $derived(rules.active.length >= MAX_RULES);
  let custom = $state(rules.custom);

  function saveCustom() {
    rules.custom = custom.trim().slice(0, 140);
    saveRules();
  }
</script>

<section class="narrow">
  <a class="back" href="#/trenink">← Trénink</a>
  <h1>Moje zásady</h1>
  <p class="muted">
    Vyber si nejvýš {MAX_RULES} zásady, které si připomeneš před každou partií. Po partii uvidíš, jestli jsi je dodržel. Méně je víc – tři
    zásady se dají opravdu hlídat, deset ne.
  </p>

  {#if rules.active.length}
    <div class="card">
      <h2>Moje zásady teď</h2>
      <ol class="active">
        {#each rules.active as id (id)}
          {@const r = ruleById(id)}
          {#if r}
            {@const rec = ruleRecord(history, id)}
            <li>
              <span>{r.text}</span>
              <span class="muted small">
                {#if rec.games}
                  dodržená v {rec.games - rec.broken} z {rec.games} posledních partií
                {:else}
                  zatím bez partie
                {/if}
              </span>
              <button class="link small" onclick={() => toggleRule(r.id)}>Odebrat</button>
            </li>
          {/if}
        {/each}
      </ol>
      {#if rules.custom}<p class="small"><strong>Moje vlastní:</strong> {rules.custom}</p>{/if}
    </div>
  {/if}

  {#snippet ruleRow(id: RuleId, hint: boolean)}
    {@const r = ruleById(id)!}
    {@const on = rules.active.includes(id)}
    <label class="rule" class:on>
      <input type="checkbox" checked={on} disabled={!on && full} onchange={() => toggleRule(id)} />
      <span>
        {r.text}
        {#if hint}<span class="tag">doporučená</span>{/if}
      </span>
    </label>
  {/snippet}

  <div class="card">
    <h2>Doporučené podle tvých partií</h2>
    {#if history.length < 3}
      <p class="muted small">Až odehraješ pár partií, doporučím zásady podle chyb, které děláš nejčastěji.</p>
    {/if}
    {#each suggested as id (id)}{@render ruleRow(id, true)}{/each}
    {#if full}<p class="muted small">Máš vybrané {MAX_RULES}. Když chceš jinou, nejdřív jednu odeber.</p>{/if}
  </div>

  <details class="card">
    <summary>Další zásady</summary>
    {#each others as r (r.id)}{@render ruleRow(r.id, false)}{/each}
  </details>

  <div class="card">
    <h2>Vlastní zásada</h2>
    <p class="muted small">Ukáže se před partií. Tuhle aplikace sama nekontroluje.</p>
    <input type="text" maxlength="140" placeholder="např. Nehraju na mat, dokud nemám vyvinuté figury." bind:value={custom} onchange={saveCustom} />
  </div>
</section>

<style>
  h2 {
    font-size: var(--fs-base);
    margin: 0 0 0.5rem;
  }
  .active {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .active li span {
    display: block;
  }
  .rule {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    padding: 0.5rem 0;
    min-height: 44px;
    cursor: pointer;
    line-height: 1.4;
  }
  .rule input {
    margin-top: 0.25rem;
    width: 1.15rem;
    height: 1.15rem;
    flex: none;
  }
  .rule.on {
    font-weight: 600;
  }
  .tag {
    display: inline-block;
    margin-left: 0.3rem;
    font-size: var(--fs-xs);
    font-weight: 500;
    padding: 0 0.4rem;
    border-radius: 999px;
    background: var(--accent-soft, rgba(80, 140, 255, 0.15));
  }
  summary {
    cursor: pointer;
    min-height: 32px;
    font-weight: 600;
  }
  input[type='text'] {
    width: 100%;
  }
  .link {
    background: none;
    border: none;
    padding: 0.2rem 0;
    color: var(--accent, #3b7dd8);
    text-decoration: underline;
    cursor: pointer;
    min-height: 32px;
  }
</style>
