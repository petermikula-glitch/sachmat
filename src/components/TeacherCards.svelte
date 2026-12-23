<script lang="ts">
  // Profil: měsíční plán (jedno zaměření na čtyři týdny) a „Projevuje se trénink v partiích?“.
  import { today } from '../lib/store.svelte';
  import { dny } from '../lib/plural';
  import { KIND_INFO } from '../lib/coach';
  import KindIcon from './KindIcon.svelte';
  import { cycle, proposeCycle, beginProposedCycle, cancelCycle, transferNow } from '../lib/teacher.svelte';
  import { cycleWeek, cycleWeekText, cycleVerdict, transferReliable, CYCLE_DAYS, daysBetween } from '../lib/teacher';

  const cur = $derived(cycle.current && !cycle.current.closed ? cycle.current : null);
  const week = $derived(cur ? cycleWeek(cur, today()) : 0);
  const left = $derived(cur ? Math.max(0, CYCLE_DAYS - daysBetween(cur.start, today())) : 0);
  const last = $derived(cycle.past.at(-1));
  const proposal = $derived(cur ? null : proposeCycle());
  let confirmCancel = $state(false);

  const rows = $derived(transferNow());
  const reliable = $derived(rows.filter(transferReliable).slice(0, 5));
  const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
</script>

<div class="card">
  <h2>Měsíční plán</h2>
  {#if cur}
    <p><strong>{cur.label}</strong> · týden {Math.min(week, 4)} ze 4{left ? ` · zbývá ${left} ${dny(left)}` : ''}</p>
    <div class="weeks" aria-hidden="true">{#each [1, 2, 3, 4] as w}<span class:done={w < week} class:now={w === week}></span>{/each}</div>
    <p class="small">{cycleWeekText(cur, week)}</p>
    <p class="muted small">{cur.why}</p>
    {#if week >= 5}
      <a class="button primary" href="#/kurz/test">Kontrolní test</a>
    {:else if confirmCancel}
      <p class="small">Opravdu plán ukončit? Denní plán se vrátí k běžnému výběru.</p>
      <div class="row">
        <button onclick={() => (cancelCycle(), (confirmCancel = false))}>Ano, ukončit</button>
        <button onclick={() => (confirmCancel = false)}>Ne</button>
      </div>
    {:else}
      <button class="link" onclick={() => (confirmCancel = true)}>Ukončit plán</button>
    {/if}
  {:else}
    {#if last?.result}
      <p class="small"><strong>Minulý měsíc:</strong> {cycleVerdict(last)}</p>
    {/if}
    {#if proposal}
      <p class="small">
        Čtyři týdny s jedním zaměřením: první týden poznáš slabinu, pak ji opakuješ, přeneseš do partií a upevníš. Na konci kontrolní test.
      </p>
      <p class="small">Návrh: <strong>{proposal.label}</strong>. {proposal.why}</p>
      <button class="primary" onclick={beginProposedCycle}>Začít měsíční plán</button>
    {:else}
      <p class="muted small">Až uděláš vstupní test nebo odehraješ pár partií, navrhnu ti zaměření na měsíc.</p>
      <a class="button" href="#/kurz/test">Vstupní test</a>
    {/if}
  {/if}
</div>

<div class="card">
  <h2>Projevuje se trénink v partiích?</h2>
  <p class="muted small">Posledních 30 dní proti předchozím 30: kolikrát na partii se chyba objevila a kolik úloh na to téma jsi vyřešil.</p>
  {#if reliable.length}
    <table>
      <thead><tr><th>Chyba</th><th>Dřív</th><th>Teď</th><th>Úloh</th></tr></thead>
      <tbody>
        {#each reliable as r (r.kind)}
          <tr>
            <th><span class="kl"><KindIcon kind={r.kind} size={24} />{KIND_INFO[r.kind].label}</span></th>
            <td>{cz1(r.before)}</td>
            <td class:better={r.trend < 0} class:worse={r.trend > 0}>{cz1(r.now)} {r.trend < 0 ? '↓' : r.trend > 0 ? '↑' : '→'}</td>
            <td>{r.trained}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {@const stuck = reliable.find((r) => r.trained >= 40 && r.trend >= 0 && r.now >= 0.3)}
    {@const win = reliable.find((r) => r.trend < 0)}
    {#if stuck}
      <p class="small">
        <strong>{KIND_INFO[stuck.kind].label}:</strong> úloh na tohle máš dost, v partiích se to ale nemění. Úlohy to samy nevyřeší – zkus
        v partiích s trenérem vědomě hlídat právě tohle a cvičení <a href="#/trenink/jetu">Taktika, nebo klid?</a>
      </p>
    {:else if win}
      <p class="small"><strong>{KIND_INFO[win.kind].label}:</strong> v partiích ubývá{win.trained ? ' – trénink se přenáší' : ''}.</p>
    {/if}
  {:else}
    <p class="small">
      Na poctivé srovnání zatím není dost partií – potřebuju aspoň tři partie v posledních 30 dnech i v těch předchozích. Hraj dál, číslo se
      objeví samo.
    </p>
  {/if}
</div>

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  p {
    line-height: 1.45;
  }
  /* poslední odstavec nepřidává pod sebe místo navíc (karta má vlastní okraj) */
  p:last-child {
    margin-bottom: 0;
  }
  .weeks {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.3rem;
    margin: 0.4rem 0;
  }
  .weeks span {
    height: 0.45rem;
    border-radius: 999px;
    background: var(--panel-2);
  }
  .weeks span.done {
    background: var(--accent);
  }
  .weeks span.now {
    background: color-mix(in srgb, var(--accent) 55%, transparent);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.2rem;
    border-bottom: 1px solid var(--panel-2);
  }
  td {
    white-space: nowrap;
  }
  .kl {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .better {
    color: var(--good, #2e9d57);
    font-weight: 600;
  }
  .worse {
    color: var(--bad, #d0453a);
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .link {
    background: none;
    border: none;
    padding: 0.2rem 0;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
    min-height: 32px;
  }
</style>
