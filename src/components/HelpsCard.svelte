<script lang="ts">
  import More from './More.svelte';
  // Profil: „Co ti pomáhá“ – která cvičení se podle partií projevují, u kterých zatím nic nevidím, a návrh.
  import { effectNow, topKindsNow } from '../lib/coachProgress.svelte';
  import { dny } from '../lib/plural';
  import { hasUsed } from '../lib/usage.svelte';
  import { effectNumbers, suggestExercise, MIN_GAMES, MIN_USE_DAYS, VERDICT_TEXT } from '../lib/effect';
  import { availableMonths } from '../lib/coachProgress.svelte';
  import { monthName } from '../lib/monthReport';
  import KindIcon from './KindIcon.svelte';

  const rows = $derived(effectNow());
  const helps = $derived(rows.filter((r) => r.verdict === 'helps').slice(0, 3));
  /** s dost daty, ale bez viditelného zlepšení */
  const flat = $derived(rows.filter((r) => r.verdict === 'no-effect' || r.verdict === 'unclear').slice(0, 4));
  const fewGames = $derived(rows.filter((r) => r.verdict === 'no-data' && r.reason === 'games'));
  const fewUses = $derived(rows.filter((r) => r.verdict === 'no-data' && r.reason === 'uses'));
  const topKind = $derived(topKindsNow()[0]);
  const suggestion = $derived(suggestExercise(rows, topKindsNow(), hasUsed));
  const lastMonth = $derived(availableMonths()[0]);
  const names = (xs: { label: string }[]) => xs.map((x) => x.label).join(', ');
</script>

<div class="card helps-card">
  <h2>Co ti pomáhá</h2>
  <p class="muted small">Cvičení, která děláš, a tvoje partie: posledních 30 dní proti předchozím 30.</p>

  {#if !rows.length}
    <p class="small">Zatím nemám co porovnat. Od teď si zapisuju, která cvičení děláš – za pár týdnů tu uvidíš, co se ti v partiích projevuje.</p>
  {/if}

  {#if helps.length}
    <h3>Vypadá to, že pomáhá</h3>
    <ul class="list">
      {#each helps as r (r.id)}
        <li class="good">
          <a href={r.href}>{r.label}</a>
          <span class="muted small">{effectNumbers(r)} · {r.useDays} {dny(r.useDays)} cvičení</span>
        </li>
      {/each}
    </ul>
  {/if}

  {#if flat.length}
    <h3>Zatím bez viditelného účinku</h3>
    <ul class="list">
      {#each flat as r (r.id)}
        <li class:bad={r.verdict === 'no-effect'}>
          <a href={r.href}>{r.label}</a>
          <span class="muted small">{VERDICT_TEXT[r.verdict]} · {effectNumbers(r)}</span>
        </li>
      {/each}
    </ul>
  {/if}

  {#if fewGames.length}
    <p class="muted small">
      <strong>Zatím nevíme:</strong> {names(fewGames)} – na srovnání potřebuju aspoň {MIN_GAMES} partií v každém z obou období.
    </p>
  {/if}
  {#if fewUses.length}
    <p class="muted small"><strong>Málo dat:</strong> {names(fewUses)} – cvičil(a) jsi méně než {MIN_USE_DAYS} dny.</p>
  {/if}

  {#if suggestion}
    <p class="suggest small">
      <!-- návrh míří na nejčastější chybu z partií: její obrázek vedle textu, který ji jmenuje -->
      {#if topKind}<KindIcon kind={topKind} size={36} />{/if}
      <span><strong>Návrh:</strong> {suggestion.text} <a href={suggestion.href}>Vyzkoušet →</a></span>
    </p>
  {/if}

  <p class="muted small note">Je to souvislost, ne důkaz – partie ovlivňují i soupeři a forma.</p>
  <More label="Kdy řeknu „pomáhá“">
    Až když chyba ubyde aspoň o pětinu, z aspoň {MIN_GAMES} partií v obou obdobích a po aspoň {MIN_USE_DAYS} dnech cvičení, a pokles je větší než běžné kolísání.
  </More>
  {#if lastMonth}
    <a class="month-link" href="#/profil/mesic/{lastMonth}">Měsíční zpráva: {monthName(lastMonth)} →</a>
  {/if}
</div>

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  h3 {
    font-size: var(--fs-base);
    margin: 0.8rem 0 0.3rem;
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .list li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.05rem;
    padding-left: 0.7rem;
    border-left: 3px solid var(--line);
  }
  .list li.good {
    border-left-color: var(--good);
  }
  .list li.bad {
    border-left-color: var(--warn);
  }
  .list a {
    font-weight: 600;
  }
  .suggest {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    margin-top: 0.8rem;
    padding: 0.55rem 0.7rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .note {
    margin-top: 0.7rem;
  }
  .month-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    font-weight: 600;
  }
</style>
