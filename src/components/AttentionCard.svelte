<script lang="ts">
  import More from './More.svelte';
  import { whyLog } from '../lib/whyLog.svelte';
  import { whySummary, whyText } from '../lib/whyLog';
  import Illustration from './Illustration.svelte';
  // Pozornost v kostce (0.68): kolik hrubých chyb, jestli jich ubývá, co přesně hráč přehlíží a jak to souvisí
  // s časem na tah. Všechno z partií bez pomoci, přednostně proti lidem. Čísla počítá lib/attention a lib/tempo.
  import { history, mistakes } from '../lib/training.svelte';
  import { today } from '../lib/store.svelte';
  import { attentionTrend, oversightProfile, oversightText, trendText, OVERSIGHT } from '../lib/attention';
  import { hasteRisk, hasteRiskParts, troubleRisk, troubleParts } from '../lib/tempo';

  const trend = $derived(attentionTrend(history));
  const profile = $derived(oversightProfile(mistakes, today()));
  const type = $derived(oversightText(profile));
  /** spěch: jen partie proti lidem se změřeným časem (hodiny z Lichess / Chess.com, online v aplikaci) */
  const haste = $derived(hasteRisk(history.filter((h) => h.source !== 'hra' && typeof h.timedMoves === 'number').slice(-30)));
  /** časová tíseň: partie, kde je znám stav hodin před tahem (z Lichess / Chess.com, rozebrané od verze 0.70) */
  const trouble = $derived(troubleRisk(history.filter((h) => h.source !== 'hra').slice(-40)));
  /** obrázek k převažujícímu typu přehlédnutí */
  const TYPE_ART = { figura: 'pozornost-figura', hrozba: 'pozornost-hrozba', sance: 'pozornost-sance', pozice: 'pozornost-plan' } as const;
  /** deník přehlédnutí: co hráč sám uvedl jako příčinu svých chyb */
  const why = $derived(whyText(whySummary(whyLog, today())));
</script>

{#if trend}
  <div class="card attention" data-testid="attention-card">
    <h2>
      Pozornost
      {#if trend.dir === -1}<span class="tag good">zlepšuje se</span>{:else if trend.dir === 1}<span class="tag bad">zhoršuje se</span>{/if}
    </h2>
    <p data-testid="attention-trend">{trendText(trend)}</p>
    {#if type}
      <p class="withicon" data-testid="attention-type">
        {#if profile.dominant}<Illustration name={TYPE_ART[profile.dominant]} size={52} decorative />{/if}
        <span>{type.text} <a href={type.drill.href}>Trénovat: {type.drill.label} →</a></span>
      </p>
    {:else if profile.n > 0}
      <p class="muted small" data-testid="attention-type">
        Žádný typ chyb u tebe prokazatelně nepřevažuje ({profile.groups
          .filter((g) => g.n)
          .map((g) => `${OVERSIGHT[g.id].label.toLowerCase()} ${g.n}×`)
          .join(', ')}).
      </p>
    {/if}
    {#if why}
      <p class="small" data-testid="attention-why">
        {why.text}
        {#if why.drill}<a href={why.drill.href}>Trénovat: {why.drill.label} →</a>{/if}
      </p>
    {/if}
    {#if trouble}
      <!-- se stavem hodin jde rozlišit spěch bez důvodu od časové tísně -->
      {@const t = troubleParts(trouble)}
      <div class="small withicon" data-testid="attention-trouble">
        {#if trouble.troubleVerdict}<Illustration name="pozornost-tisen" size={52} decorative />{:else if trouble.hasteVerdict}<Illustration name="pozornost-spech" size={52} decorative />{/if}
        <div>{t.lead}<More label="Čísla">{t.nums}</More></div>
      </div>
    {:else if haste}
      {@const h = hasteRiskParts(haste)}
      <div class="small withicon" data-testid="attention-haste">
        {#if haste.verdict === 1}<Illustration name="pozornost-spech" size={52} decorative />{/if}
        <div>{h.lead}<More label="Čísla">{h.nums}</More></div>
      </div>
    {:else}
      <p class="muted small">Souvislost s časem na tah ukážu, až budu mít dost partií se změřeným časem (z Lichess, Chess.com nebo online).</p>
    {/if}
  </div>
{/if}

<style>
  .withicon {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  h2 {
    margin: 0 0 0.4rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  p {
    margin: 0.35rem 0;
  }
  .tag {
    font-family: var(--font-body, inherit);
    font-weight: 600;
    font-size: var(--fs-xs);
    padding: 0.05rem 0.45rem;
    border-radius: 99px;
    border: 1px solid currentColor;
  }
  .tag.good {
    color: var(--good);
  }
  .tag.bad {
    color: var(--bad);
  }
</style>
