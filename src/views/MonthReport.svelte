<script lang="ts">
  // Měsíční zpráva o pokroku (#/profil/mesic/2026-12): měsíc proti předchozímu, chyby, cvičení, co pomáhá,
  // co zůstává nejslabší a doporučení na další měsíc. Počítá se v zařízení, funguje offline.
  import { today, go } from '../lib/store.svelte';
  import Illustration from '../components/Illustration.svelte';
  import { KIND_INFO } from '../lib/coach';
  import KindIcon from '../components/KindIcon.svelte';
  import { availableMonths, monthReportFor } from '../lib/coachProgress.svelte';
  import { markMonthSeen } from '../lib/usage.svelte';
  import { monthName, monthIn, monthOf, prevMonth, MONTH_MIN_GAMES } from '../lib/monthReport';
  import { effectNumbers, VERDICT_TEXT } from '../lib/effect';

  let { month: asked }: { month?: string } = $props();

  const months = $derived(availableMonths());
  const thisMonth = monthOf(today());
  /** bez měsíce v adrese: poslední ukončený měsíc s daty, jinak tento */
  const month = $derived(asked && /^\d{4}-\d{2}$/.test(asked) ? asked : (months.find((m) => m < thisMonth) ?? thisMonth));
  const r = $derived(monthReportFor(month));
  const running = $derived(month === thisMonth);
  const hasData = $derived(r.cur.days > 0 || r.cur.games > 0 || r.topUsed.length > 0);
  /** výběr měsíce: všechny s daty a vždy i ten zobrazený */
  const options = $derived([...new Set([...months, month])].sort().reverse());

  // ukončený měsíc je otevřením „přečtený“ – upozornění na úvodní obrazovce zmizí
  $effect(() => {
    if (month < thisMonth) markMonthSeen(month);
  });

  const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
  const fmt = (v: number | null, digits = 1, unit = '') => (v === null ? '–' : (digits ? cz1(v) : String(Math.round(v))) + unit);
  /** šipka změny: u chyb je lepší méně, u ostatního víc */
  function dir(now: number | null, before: number | null, lowerBetter: boolean, tol = 0): 'up' | 'down' | 'same' | null {
    if (now === null || before === null) return null;
    if (Math.abs(now - before) <= tol) return 'same';
    return now < before === lowerBetter ? 'up' : 'down';
  }
  const rows = $derived([
    { label: 'Partie', before: r.before.games, now: r.cur.games, text: (v: number | null) => fmt(v, 0), d: null },
    {
      label: 'Hrubé chyby na partii',
      before: r.before.blunders,
      now: r.cur.blunders,
      text: (v: number | null) => fmt(v),
      d: r.enough ? dir(r.cur.blunders, r.before.blunders, true, 0.15) : null,
    },
    { label: 'Přesnost', before: r.before.accuracy, now: r.cur.accuracy, text: (v: number | null) => fmt(v, 0, ' %'), d: r.enough ? dir(r.cur.accuracy, r.before.accuracy, false, 1) : null },
    { label: 'Vyřešené úlohy', before: r.before.puzzles, now: r.cur.puzzles, text: (v: number | null) => fmt(v, 0), d: null },
    { label: 'Dny tréninku', before: r.before.days, now: r.cur.days, text: (v: number | null) => fmt(v, 0), d: null },
  ]);
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
  const dny = (n: number) => (n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní');
</script>

<a class="back" href="#/profil">← Profil</a>
<section class="month">
  <header class="head">
    <Illustration name="mesicni-zprava" size={96} decorative />
    <h1>Měsíční zpráva</h1>
    <label class="pick">
      <span class="muted small">Měsíc</span>
      <select value={month} onchange={(e) => go(`/profil/mesic/${e.currentTarget.value}`)} aria-label="Měsíc zprávy">
        {#each options as m}<option value={m}>{monthName(m)}</option>{/each}
      </select>
    </label>
  </header>

  {#if !hasData}
    <div class="card">
      <p>Za {monthName(month)} nemám žádná data – v tomhle měsíci jsi netrénoval(a) ani nehrál(a).</p>
      {#if months.length}<p class="small">Vyber jiný měsíc nahoře.</p>{/if}
    </div>
  {:else}
    <div class="card">
      <h2>{monthName(month)[0].toUpperCase() + monthName(month).slice(1)} v číslech</h2>
      {#if running}<p class="muted small">Měsíc ještě běží – čísla se do jeho konce mění.</p>{/if}
      <table class="nums">
        <thead><tr><th></th><th>{monthName(r.prev).split(' ')[0]}</th><th>{monthName(month).split(' ')[0]}</th></tr></thead>
        <tbody>
          {#each rows as row (row.label)}
            <tr>
              <th>{row.label}</th>
              <td class="muted">{row.text(row.before)}</td>
              <td class:better={row.d === 'up'} class:worse={row.d === 'down'}>
                <strong>{row.text(row.now)}</strong>
                {#if row.d === 'up'}<span aria-label="lepší"> ▲</span>{:else if row.d === 'down'}<span aria-label="horší"> ▼</span>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if !r.enough}
        <p class="small note">
          Na férové srovnání chyb potřebuju aspoň {MONTH_MIN_GAMES} partií v každém z obou měsíců (teď {r.before.games} a {r.cur.games}).
        </p>
      {/if}
      {#if r.ratings.puzzle || r.ratings.game}
        <ul class="ratings">
          {#if r.ratings.puzzle}
            <li>Rating úloh: {r.ratings.puzzle.from} → <strong>{r.ratings.puzzle.to}</strong> <span class="muted">({signed(r.ratings.puzzle.to - r.ratings.puzzle.from)})</span></li>
          {/if}
          {#if r.ratings.game}
            <li>Rating partií: {r.ratings.game.from} → <strong>{r.ratings.game.to}</strong> <span class="muted">({signed(r.ratings.game.to - r.ratings.game.from)})</span></li>
          {/if}
        </ul>
      {/if}
    </div>

    <div class="card">
      <h2>Nejčastější chyby z partií</h2>
      {#if r.kindChanges.some((k) => k.n > 0)}
        <ul class="kinds">
          {#each r.kindChanges.filter((k) => k.n > 0 || k.nBefore > 0).slice(0, 5) as k (k.kind)}
            <li>
              <span class="kl"><KindIcon kind={k.kind} size={28} />{KIND_INFO[k.kind].label}</span>
              <span class="chg">
                <span class="muted">{k.nBefore}×</span> → <strong>{k.n}×</strong>
                {#if k.trend === -1}<span class="better"> ubylo</span>{:else if k.trend === 1}<span class="worse"> přibylo</span>{:else if k.trend === 0}<span class="muted"> stejně</span>{/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if r.enough}<p class="muted small">„Ubylo / přibylo“ podle počtu na partii, ne celkem.</p>{/if}
      {:else}
        <p class="small">{monthIn(month)[0].toUpperCase() + monthIn(month).slice(1)} se v rozebraných partiích žádná chyba neuložila.</p>
      {/if}
      {#if r.weakest}
        <p class="weak">
          <KindIcon kind={r.weakest.kind} size={36} />
          <span>
          <strong>Zůstává nejslabší:</strong> {KIND_INFO[r.weakest.kind].label.toLowerCase()}
          ({r.weakest.n}×{r.weakest.perGame !== null ? `, ${cz1(r.weakest.perGame)} na partii` : ''}). {KIND_INFO[r.weakest.kind].tip}
          </span>
        </p>
      {/if}
    </div>

    <div class="card">
      <h2>Cvičení</h2>
      {#if r.topUsed.length}
        <ul class="used">
          {#each r.topUsed as u (u.id)}
            {@const e = r.effects.find((x) => x.id === u.id)}
            <li>
              <span><strong>{u.label}</strong> <span class="muted small">{u.days} {dny(u.days)}</span></span>
              {#if e}
                <span class="small" class:better={e.verdict === 'helps'} class:worse={e.verdict === 'no-effect'}>
                  {VERDICT_TEXT[e.verdict]}{e.verdict !== 'no-data' ? ` (${effectNumbers(e)})` : ''}
                </span>
              {/if}
            </li>
          {/each}
        </ul>
        <p class="muted small">
          Účinek = jak se změnily chyby, na které cvičení míří, proti předchozímu měsíci (jen při aspoň {MONTH_MIN_GAMES} partiích v obou
          měsících). Je to souvislost, ne důkaz.
        </p>
      {:else}
        <p class="small">{monthIn(month)[0].toUpperCase() + monthIn(month).slice(1)} zatím nemám zapsané žádné cvičení (zapisuju je od verze 0.19).</p>
      {/if}
    </div>

    <div class="card recs">
      <h2>Na {month < thisMonth && prevMonth(thisMonth) === month ? 'tento' : 'další'} měsíc</h2>
      <ol>
        {#each r.recommendations as rec}
          <li>{rec.text} <a href={rec.href}>{rec.link} →</a></li>
        {/each}
      </ol>
    </div>
  {/if}
</section>

<style>
  .month {
    display: grid;
    gap: 1rem;
    max-width: 44rem;
    margin: 0 auto;
  }
  /* ilustrace vlevo, vpravo pod sebou nadpis a výběr měsíce – záhlaví není vyšší než obrázek */
  .head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    column-gap: 0.9rem;
    row-gap: 0.3rem;
  }
  .head :global(.ilu) {
    grid-row: span 2;
  }
  .head h1 {
    margin: 0;
    align-self: end;
  }
  .head .pick {
    align-self: start;
    justify-self: start;
  }
  .pick {
    display: grid;
    gap: 0.15rem;
  }
  .pick select {
    min-height: 44px;
  }
  .nums {
    width: 100%;
    border-collapse: collapse;
  }
  .nums th,
  .nums td {
    padding: 0.4rem 0.3rem;
    border-bottom: 1px solid var(--line);
    text-align: right;
  }
  .nums tbody th {
    text-align: left;
    font-weight: 400;
  }
  .nums thead th {
    font-size: var(--fs-sm);
    color: var(--muted);
    font-weight: 600;
  }
  .better {
    color: var(--good);
  }
  .worse {
    color: var(--bad);
  }
  .note {
    margin-top: 0.7rem;
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .ratings,
  .kinds,
  .used {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0 0;
    display: grid;
    gap: 0.4rem;
  }
  .kinds li,
  .used li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.2rem 0.8rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--line);
  }
  .chg {
    white-space: nowrap;
  }
  .weak {
    margin-top: 0.8rem;
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
  }
  .kl {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
  }
  .recs ol {
    margin: 0;
    padding-left: 1.3rem;
    display: grid;
    gap: 0.5rem;
  }
  .recs a {
    white-space: nowrap;
  }
</style>
