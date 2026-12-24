<script lang="ts">
  import Icon from '../components/Icon.svelte';
  // Profil hráče: na jaké úrovni je, jak se vyvíjí a které dovednosti má silné a slabé.
  import LevelChart from '../components/LevelChart.svelte';
  import { dny, vyhry, remizy, prohry } from '../lib/plural';
  import WeekReport from '../components/WeekReport.svelte';
  import TeacherCards from '../components/TeacherCards.svelte';
  import StructuresCard from '../components/StructuresCard.svelte';
  import HelpsCard from '../components/HelpsCard.svelte';
  import MilestonesCard from '../components/MilestonesCard.svelte';
  import KindIcon from '../components/KindIcon.svelte';
  import Illustration from '../components/Illustration.svelte';
  import { stats, today, streak, settings, saveSettings } from '../lib/store.svelte';
  import { history, mistakes } from '../lib/training.svelte';
  import { course } from '../lib/course.svelte';
  import { fastShare, hasteRisk, hasteRiskParts, FAST_MS, HASTE_MIN_ERRORS } from '../lib/tempo';
  import More from '../components/More.svelte';
  import { critSummary, critSummaryText } from '../lib/critical';
  import { precheckSummary } from '../lib/precheck';
  import { tiltSummary } from '../lib/tilt';
  import { precheckStats, tiltStats } from '../lib/attention.svelte';
  import { syncEnabled } from '../lib/sync';
  import { levelInput, skillsNow, profileLog, snapshotProfile, playerName, firstDay } from '../lib/profileData.svelte';
  import { oversightProfile, oversightText } from '../lib/attention';
  import AttentionCard from '../components/AttentionCard.svelte';
  import { weakestSkill } from '../lib/skills';
  import { themePerformance, themePerfText, provenWeak, THEME_MIN } from '../lib/themePerf';
  import { rated } from '../lib/ratedLog.svelte';
  import { recommendFocus, estimateRating, realChange, sourceSet, levelSeries, tierLabel, tierOf, tierBadge, trends, verdict, modeCompare, snapshotBefore, TIERS } from '../lib/level';
  import { lineCalcStats, defendStats } from '../lib/linedrills.svelte';
  import { lineCalcLine, lineCalcSummary } from '../lib/lineCalc';
  import { defendSummary } from '../lib/defend';

  /**
   * 'main' = Přehled (jméno, úroveň, dovednosti, zpráva trenéra, milníky); 'detail' = karty, které patří do
   * Podrobností (vývoj v čase, srovnání, co pomáhá, čísla) – vkládá je obrazovka Můj pokrok. Dřív bylo všechno
   * na jedné stránce dlouhé jedenáct obrazovek telefonu.
   */
  let { part = 'main' }: { part?: 'main' | 'detail' } = $props();

  snapshotProfile();

  const input = $derived(levelInput());
  const est = $derived(estimateRating(input));
  const tier = $derived(tierOf(est.rating));
  const tierName = $derived(tierLabel(est));
  const skills = $derived(skillsNow(input));
  /** podrobnosti u dovedností (z čeho číslo je) jsou sbalené – na telefonu jinak zaberou tři obrazovky */
  let skillDetail = $state(false);
  /** poloha na pruhu dovednosti: stupnice 400–2400 */
  const skillPos = (r: number) => Math.max(0, Math.min(100, (r - 400) / 20));
  const tr = $derived(trends(input, profileLog));
  const cmp = $derived(modeCompare(history));
  /** podíl chyb zahraných ve spěchu (z partií se změřeným časem na tah, nejvýš 20 posledních) */
  const haste = $derived(fastShare(history.filter((h) => typeof h.timedErr === 'number').slice(-20)));
  /** dělá hráč víc chyb, když hraje rychle? (rychlé tahy proti pomalým, posledních 30 partií se změřeným časem) */
  const risk = $derived(hasteRisk(history.filter((h) => typeof h.timedMoves === 'number').slice(-30)));
  const old = $derived(snapshotBefore(profileLog, today()));
  // změna odhadu jen proti záznamu, který už stál na skutečných datech
  // … a jen když tehdy i dnes stojí na stejných zdrojích: připojení Lichess nebo nový test odhad posune,
  // ale není to změna hráče (druhá kontrola, V3). Starší záznamy zdroje nemají – u nich se změna nehlásí.
  const sameSources = $derived(!!old && old.snap.src === sourceSet(est));
  const ratingDelta = $derived(old && sameSources && ((old.snap.pn ?? 0) >= 10 || (old.snap.gn ?? 0) > 0) ? est.rating - old.snap.r : null);

  /** témata úloh proti průměru hráče – jen ta, kde je rozdíl prokazatelný */
  const themes = $derived(themePerformance(rated.log.puzzles, stats.puzzleRating));
  const proven = $derived(themes.filter((t) => t.verdict !== 0));
  /** na čem pracovat: jen z měřených výkonů bez pomoci (lib/level recommendFocus) */
  const focus = $derived(recommendFocus(history, provenWeak(rated.log.puzzles, stats.puzzleRating), weakestSkill(skills), oversightText(oversightProfile(mistakes, today()))));

  // vývoj odhadu síly po týdnech
  /** graf úrovně za celou dobu: týdenní záznamy + dnešek */
  const series = $derived(levelSeries(profileLog, today(), est));
  const fmt = (d: string) => {
    const [, m, day] = d.split('-').map(Number);
    return `${day}. ${m}.`;
  };
  const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
  /** poloha na ose odhadu síly (400–2400) v procentech */
  const pos = (r: number) => Math.max(0, Math.min(100, ((r - 400) / 2000) * 100));

  let name = $state(playerName());
  let editing = $state(false);
  function saveName() {
    settings.playerName = name.trim().slice(0, 30);
    saveSettings();
    editing = false;
  }

  const since = firstDay();
  const daysTrained = Object.keys(stats.days).length;
  const lastBackup = localStorage.getItem('sachmat.lastBackup');
  const synced = syncEnabled();
</script>

<section class="profile cols" class:detail={part === 'detail'}>
  {#if part === 'main'}
  <header class="card head">
    <span class="avatar" aria-hidden="true">{(name.trim()[0] ?? '♞').toUpperCase()}</span>
    <div class="who">
      {#if editing}
        <form
          class="namef"
          onsubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <input bind:value={name} maxlength="30" placeholder="Tvoje jméno" aria-label="Tvoje jméno" />
          <button class="primary">Uložit</button>
        </form>
      {:else}
        <h1>{name.trim() || 'Můj profil'}</h1>
        <button class="link" onclick={() => (editing = true)}>{name.trim() ? 'Změnit jméno' : 'Doplnit jméno'}</button>
      {/if}
      <p class="muted small">
        {#if since}Trénuješ od {fmt(since)} {since.slice(0, 4)} · {daysTrained} {dny(daysTrained)} tréninku{:else}Začni první úlohou nebo partií.{/if}
        {#if streak()} · série {streak()} <Icon name="flame" size={18} />{/if}
      </p>
    </div>
  </header>

  <div class="card level">
    {#if est.confidence === 0}
      <div class="lv">
        <Illustration name={tierBadge(0)} size={68} decorative />
        <div class="lvname">
          <p class="muted small">Odhad síly</p>
          <h2>Úroveň zatím neznám</h2>
        </div>
      </div>
      <p>Udělej vstupní test (čtvrt hodiny), zahraj aspoň tři měřené partie nebo vyřeš deset úloh naslepo – pak ti řeknu, kde zhruba jsi.</p>
      <p class="small"><a class="button primary" href="#/kurz/test">Udělat vstupní test</a></p>
    {:else}
      <div class="lv">
        <Illustration name={tierBadge(tier.index)} size={68} decorative />
        <div class="lvname">
          <p class="muted small">{tierName?.between ? 'Zatím mezi úrovněmi' : 'Aktuální úroveň'}</p>
          <h2 class:between={tierName?.between}>{tierName?.name}</h2>
        </div>
        <div class="rt" aria-label="Odhad síly {est.lo} až {est.hi}, nejspíš kolem {est.rating}">
          <strong data-testid="strength-range">{est.lo}–{est.hi}</strong>
          <span class="muted small">nejspíš kolem {est.rating}</span>
        </div>
      </div>
      <p class="muted small">Odhad síly na stupnici Lichess (rapid). Čím víc partií naostro a úloh naslepo, tím užší rozsah.</p>
      <div class="band" role="img" aria-label="Rozsah {est.lo} až {est.hi} na ose 400 až 2400">
        <span class="range" style:left="{pos(est.lo)}%" style:width="{pos(est.hi) - pos(est.lo)}%"></span>
        <span class="mid" style:left="{pos(est.rating)}%"></span>
        {#each TIERS.slice(1) as t}<span class="tick" style:left="{pos(t.from)}%"></span>{/each}
      </div>
      <div class="axis muted small" aria-hidden="true"><span>400</span><span>1400</span><span>2400</span></div>
      <ul class="sources">
        {#each est.sources as s}
          <li><span>{s.label}{s.id === 'test' ? '' : `: ${s.n}`}</span><span class="muted">kolem {Math.round(s.mid / 10) * 10}, ± {Math.round((1.64 * s.sd) / 10) * 10}</span></li>
        {/each}
      </ul>
      {#if est.conflict}<p class="conflict">{est.conflict}</p>{/if}
      {#if series.length >= 2}
        <h3 class="chart-h">Vývoj úrovně</h3>
        <LevelChart points={series} />
      {:else if est.confidence > 0}
        <p class="muted small" data-testid="level-chart-wait">Graf vývoje úrovně se začne kreslit příští týden – stav si ukládám jednou týdně.</p>
      {/if}
      {#if ratingDelta !== null && Math.abs(ratingDelta) >= 10}
        <p class="small">
          {#if realChange(ratingDelta, est.sdChange, old!.snap.sc)}
            <span class="delta" class:up={ratingDelta > 0} class:down={ratingDelta < 0}>{ratingDelta > 0 ? '▲ +' : '▼ −'}{Math.abs(ratingDelta)} od {fmt(old!.date)}</span>
            – {ratingDelta > 0 ? 'skutečné zlepšení.' : 'pokles větší než běžné kolísání.'}
          {:else}
            <span class="muted">Od {fmt(old!.date)} {ratingDelta > 0 ? '+' : '−'}{Math.abs(ratingDelta)} – v rámci běžného kolísání.</span>
          {/if}
        </p>
      {/if}
      <p class="small">
        <a href="#/profil/vypocet">Jak se to počítá →</a>
        · <a href="#/kurz/test">{course.diagnosis ? 'Prověřit úroveň testem znovu' : 'Prověřit úroveň vstupním testem'} →</a>
      </p>
    {/if}
  </div>

  <div class="card">
    <h2>Dovednosti</h2>
    {#if focus}
      <p data-testid="focus"><strong>Na čem teď pracovat.</strong> {focus.text} <a href={focus.href}>Trénovat →</a></p>
    {:else}
      <p class="muted small" data-testid="focus">Žádná dovednost teď není prokazatelně slabší než ostatní – trénuj podle denního plánu. Čísla 0–100 níž jsou orientační a mezi sebou se nedají srovnávat.</p>
    {/if}
    {#if themes.length}
      <div class="themes" data-testid="theme-perf">
        <h3>Témata úloh proti tvému průměru</h3>
        {#if proven.length}
          <ul class="tp">
            {#each proven as t (t.id)}
              <li class:weak={t.verdict === -1}>
                <a href="#/ulohy?filtr={t.id}">{t.label}</a>
                <span class="muted small">{themePerfText(t)} · {t.n} úloh</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="small">Žádné téma se od tvého průměru prokazatelně neliší.</p>
        {/if}
        {#if skillDetail}
          <p class="muted small">
            Z hodnocených úloh (naslepo, napoprvé): výsledek proti tomu, co se čeká podle obtížnosti úlohy. Ukazuju jen rozdíl větší než běžné
            kolísání; na téma je potřeba aspoň {THEME_MIN} úloh.
          </p>
        {/if}
      </div>
    {/if}
    <ul class="skills" data-testid="skills">
      {#each skills as s (s.id)}
        <li>
          <a href={s.href} data-skill={s.id}>
            <span class="sl">
              <strong>{s.label}</strong>
              <span class="sv" class:muted={s.kind === 'none'}>
                {s.value}
                {#if s.kind === 'scale'}<span class="rng">{s.lo}–{s.hi}</span>{/if}
                {#if s.verdict === -1}<span class="tag weak">slabší místo</span>{:else if s.verdict === 1}<span class="tag strong">silnější místo</span>{/if}
              </span>
            </span>
            {#if s.kind === 'scale'}
              <span class="track" aria-hidden="true">
                <span class="srange" style:left="{skillPos(s.lo ?? 0)}%" style:width="{Math.max(2, skillPos(s.hi ?? 0) - skillPos(s.lo ?? 0))}%"></span>
                <span class="me" style:left="{skillPos(est.rating)}%"></span>
              </span>
            {/if}
            {#if skillDetail}<span class="muted small">{s.detail}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
    {#if skills.some((s) => s.kind === 'scale')}
      <p class="muted small axis-note" aria-hidden="true"><span>400</span><span>1400</span><span>2400</span></p>
      <p class="muted small">Pruh = rozsah dovednosti, svislá čárka = tvoje celková úroveň. Pruh vlevo od čárky je pod tvou úrovní.</p>
    {/if}
    <button class="link small" aria-expanded={skillDetail} onclick={() => (skillDetail = !skillDetail)} data-testid="skill-detail-toggle">
      {skillDetail ? 'Skrýt podrobnosti' : 'Z čeho ta čísla jsou?'}
    </button>
    {#if skillDetail}
      <p class="muted small">
        Čísla jsou na stejné stupnici jako tvoje úroveň (Lichess rapid), pruh ukazuje rozsah a čárka tvou celkovou úroveň. „Slabší místo“ píšu jen
        tam, kde je rozdíl větší než běžné kolísání. Počítá se z posledních 400 hodnocených úloh a 10 partií bez pomoci, takže se čísla hýbou
        s tím, jak hraješ teď. Ťuknutím přejdeš na cvičení.
      </p>
    {/if}
  </div>

  <AttentionCard />

  <WeekReport auto seen />

  <MilestonesCard />

  <p class="more-link"><a class="button" href="#/pokrok">Vývoj v čase, srovnání a čísla →</a></p>

  <p class="muted small safe">
    {#if synced}
      Profil je synchronizovaný mezi tvými zařízeními.
    {:else}
      Profil je uložený jen v tomto zařízení{lastBackup ? ` (poslední záloha ${fmt(lastBackup)})` : ' a zatím nemá zálohu'}.
      <a href="#/nastaveni">Zapnout synchronizaci nebo stáhnout zálohu</a>
    {/if}
  </p>
  {:else}
  <div class="card">
    <h2>Jak se vyvíjíš</h2>
    <p>{verdict(tr)}</p>
    {#if tr.length}
      <ul class="trends">
        {#each tr as t}
          <li>
            <span>{t.label}</span>
            <span class="chg">
              <span class="muted">{t.before}</span>
              <span aria-hidden="true">→</span>
              <strong>{t.now}</strong>
              <span class="arrow" class:up={t.dir === 1} class:down={t.dir === -1}>{t.dir === 1 ? '▲ lepší' : t.dir === -1 ? '▼ horší' : t.unsure ? 'málo partií' : '● stejné'}</span>
            </span>
          </li>
        {/each}
      </ul>
      <p class="muted small">Partie: posledních 30 dní proti předchozím 30. Ratingy: proti stavu {old ? `z ${fmt(old.date).replace(/\.$/, '')}` : 'před měsícem'}.</p>
    {/if}
    {#if haste}
      <div class="haste">
        <KindIcon kind="spech" size={32} />
        <div>
          <strong>Uspěchané chyby: {haste.pct} %</strong>
          {#if risk}
            {@const r = hasteRiskParts(risk)}
            <div data-testid="haste-risk">
              {r.lead}
              <More label="Čísla">{haste.fast} z {haste.errors} chyb v posledních {haste.games} partiích jsi zahrál do {FAST_MS / 1000} vteřin. {r.nums}</More>
            </div>
          {:else}
            <div>
              {haste.fast} z {haste.errors} chyb v posledních {haste.games} partiích jsi zahrál do {FAST_MS / 1000} vteřin.
              <More label="Co to znamená">
                Kolik chyb spěch opravdu přidává, řeknu, až budu mít aspoň {HASTE_MIN_ERRORS} chyb z partií se změřeným časem – samotný podíl klame (v rychlé partii je do
                {FAST_MS / 1000} vteřin většina tahů).
              </More>
            </div>
          {/if}
        </div>
      </div>
    {/if}
    {#if history.some((h) => typeof h.critN === 'number')}
      <!-- rozhodující chvíle: chyby a čas v nich za posledních (nejvýš 20) partií, které je znají -->
      {@const cs = critSummary(history.filter((h) => typeof h.critN === 'number').slice(-20))}
      {#if cs}
        <p class="haste crit">
          <span aria-hidden="true"><Icon name="flag" size={18} /></span>
          <span><strong>Rozhodující chvíle.</strong> {critSummaryText(cs)}</span>
        </p>
      {/if}
    {/if}
    {#if precheckSummary(precheckStats)}
      <p class="haste precheck">
        <span aria-hidden="true"><Icon name="search" size={18} /></span>
        <span><strong>Kontrola před tahem.</strong> {precheckSummary(precheckStats)}</span>
      </p>
    {/if}
    {#if tiltSummary(tiltStats)}
      <p class="haste tilt">
        <span aria-hidden="true"><Icon name="coffee" size={18} /></span>
        <span><strong>Krátký rozbor po prohře.</strong> {tiltSummary(tiltStats)}</span>
      </p>
    {/if}
    {#if lineCalcStats.total}
      <!-- úlohy se zapsanou celou variantou: kolik výpočtů sedělo a kde se nejčastěji rozcházejí -->
      <p class="haste calc">
        <span aria-hidden="true">✎</span>
        <span><strong>Propočet celé varianty.</strong> {lineCalcLine(lineCalcStats)}. {lineCalcSummary(lineCalcStats).advice}</span>
      </p>
    {/if}
    {#if defendStats.tries}
      <p class="haste defend">
        <span aria-hidden="true"><Icon name="shield" size={18} /></span>
        <span><strong>Obrana horších pozic:</strong> {defendSummary(defendStats)}. <a href="#/trenink/obrana">Trénovat</a></span>
      </p>
    {/if}
    <p class="muted small">Graf úrovně za celou dobu je v <a href="#/profil">Přehledu</a> u karty úrovně.</p>
  </div>

  {#if cmp.real || cmp.coach}
    <div class="card">
      <h2>Naostro a s trenérem</h2>
      <p class="muted small">Přenáší se trénink do hry bez pomoci? Posledních 30 partií.</p>
      <table>
        <thead><tr><th></th><th>Partií</th><th>Přesnost</th><th>Hrubé chyby</th></tr></thead>
        <tbody>
          {#if cmp.real}<tr><th>Naostro a online</th><td>{cmp.real.n}</td><td>{cmp.real.accuracy} %</td><td>{cz1(cmp.real.blunders)}</td></tr>{/if}
          {#if cmp.coach}<tr><th>S trenérem</th><td>{cmp.coach.n}</td><td>{cmp.coach.accuracy} %</td><td>{cz1(cmp.coach.blunders)}</td></tr>{/if}
        </tbody>
      </table>
      {#if cmp.real && cmp.coach}
        <p class="small">
          {cmp.real.blunders <= cmp.coach.blunders + 0.3
            ? 'Bez pomoci hraješ skoro stejně jistě jako s trenérem – trénink se přenáší.'
            : 'Bez trenéra děláš víc hrubých chyb. Před každým tahem si sám polož otázku „Co hrozí?“ – tu ti jinak připomíná trenér.'}
        </p>
      {:else if !cmp.real}
        <p class="small">Zatím žádná partie naostro. Zkus jednu – ukáže, co z tréninku už umíš použít sám.</p>
      {/if}
    </div>
  {/if}

  <TeacherCards />

  <HelpsCard />

  <StructuresCard />

  <div class="card">
    <h2>V číslech</h2>
    <dl class="nums">
      <div><dt>Partie</dt><dd><strong>{stats.games}</strong><span class="muted small">{stats.wins} {vyhry(stats.wins)} · {stats.draws} {remizy(stats.draws)} · {stats.losses} {prohry(stats.losses)}</span></dd></div>
      <div><dt>Úlohy</dt><dd><strong>{stats.puzzlesSolved}</strong><span class="muted small">vyřešeno</span></dd></div>
      <div><dt>Kurz</dt><dd><strong>{input.course.passed} / {input.course.total}</strong><span class="muted small">splněných lekcí</span></dd></div>
      <div><dt>Knížka</dt><dd><strong>{stats.chaptersRead.length}</strong><span class="muted small">přečtených kapitol</span></dd></div>
    </dl>
  </div>
  {/if}
</section>

<style>
  .chart-h {
    margin: 0.7rem 0 0;
    font-size: var(--fs-sm);
  }
  .profile {
    display: grid;
    gap: 1rem;
    max-width: 44rem;
    margin: 0 auto;
  }
  /* počítač a tablet na šířku: karty ve sloupcích (app.css .cols) */
  @media (min-width: 1000px) {
    .profile {
      max-width: 78rem;
    }
  }
  @media (min-width: 1500px) {
    .profile {
      max-width: 104rem;
    }
  }
  h1,
  h2,
  h3 {
    margin: 0;
  }
  h2 {
    font-size: var(--fs-md);
  }
  h3 {
    font-size: var(--fs-base);
    margin-top: 0.8rem;
  }
  p {
    margin: 0.4rem 0 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .avatar {
    flex: none;
    width: 3.4rem;
    height: 3.4rem;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: var(--fs-lg);
    font-weight: 700;
    background: var(--accent);
    color: var(--bg);
  }
  .who {
    min-width: 0;
    display: grid;
    gap: 0.15rem;
    justify-items: start;
  }
  .who h1 {
    font-size: var(--fs-lg);
    overflow-wrap: anywhere;
  }
  .namef {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .namef input {
    min-width: 0;
    flex: 1 1 9rem;
  }
  .link {
    background: none;
    border: 0;
    padding: 0;
    min-block-size: 32px;
    color: var(--accent);
    text-decoration: underline;
    font-size: var(--fs-sm);
  }
  .lv {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }
  /* název úrovně se nesmí zlomit uprostřed slova – na úzkém displeji se rozsah přesune pod něj */
  .lvname {
    flex: 1 1 9.5rem;
    min-width: 0;
  }
  .lv h2 {
    overflow-wrap: normal;
    word-break: keep-all;
    hyphens: none;
  }
  .axis-note {
    display: flex;
    justify-content: space-between;
    margin: 0.2rem 0 0;
  }
  .more-link {
    margin: 0;
  }
  .lvname p {
    margin: 0;
  }
  .lv h2 {
    font-family: var(--font-display);
    font-size: var(--fs-lg);
    line-height: 1.15;
  }
  .rt {
    display: grid;
    justify-items: end;
    line-height: 1.2;
  }
  .rt strong {
    font-size: var(--fs-lg);
    font-variant-numeric: tabular-nums;
  }
  .delta,
  .arrow {
    font-size: var(--fs-sm);
    color: var(--muted);
    white-space: nowrap;
  }
  .up {
    color: var(--good);
  }
  .down {
    color: var(--bad);
  }
  .lv h2.between {
    font-size: var(--fs-md);
  }
  .band {
    position: relative;
    height: 0.7rem;
    border-radius: 99px;
    background: color-mix(in srgb, var(--muted) 22%, transparent);
    margin-top: 0.7rem;
  }
  .band .range {
    position: absolute;
    inset-block: 0;
    border-radius: 99px;
    background: color-mix(in srgb, var(--accent) 55%, transparent);
  }
  .band .mid {
    position: absolute;
    inset-block: -3px;
    width: 3px;
    margin-left: -1.5px;
    border-radius: 2px;
    background: var(--accent);
  }
  .band .tick {
    position: absolute;
    inset-block: 0;
    width: 1px;
    background: color-mix(in srgb, var(--text, currentColor) 30%, transparent);
  }
  .axis {
    display: flex;
    justify-content: space-between;
    margin-top: 0.15rem;
  }
  .sources {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    font-size: var(--fs-base);
  }
  .sources li {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .themes {
    margin: 0.6rem 0 0.8rem;
  }
  .tp {
    list-style: none;
    padding: 0;
    margin: 0.3rem 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
  }
  .tp li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.2rem 0.75rem;
  }
  .tp li.weak a {
    font-weight: 700;
  }
  .conflict {
    border-left: 3px solid var(--accent);
    padding-left: 0.6rem;
  }
  .trends,
  .skills {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.55rem;
  }
  .trends li {
    display: flex;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
    align-items: baseline;
  }
  .chg {
    display: inline-flex;
    gap: 0.4rem;
    align-items: baseline;
    font-variant-numeric: tabular-nums;
  }
  .skills a {
    display: grid;
    gap: 0.2rem;
    text-decoration: none;
    color: inherit;
    padding: 0.2rem 0;
  }
  .sl {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .sv {
    font-variant-numeric: tabular-nums;
    font-weight: 650;
  }
  .track {
    height: 0.55rem;
    border-radius: 99px;
    background: color-mix(in srgb, var(--muted) 22%, transparent);
  }
  .track {
    position: relative;
    display: block;
    margin: 0.25rem 0;
  }
  .srange {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 99px;
    background: var(--accent);
  }
  .me {
    position: absolute;
    top: -0.2rem;
    bottom: -0.2rem;
    width: 2px;
    background: var(--text);
  }
  .rng {
    font-weight: 400;
    font-size: var(--fs-sm);
    color: var(--muted);
    margin-left: 0.3rem;
  }
  .tag {
    font-weight: 600;
    font-size: var(--fs-xs);
    margin-left: 0.4rem;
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
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 0.5rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    text-align: right;
    padding: 0.3rem 0.2rem;
    border-bottom: 1px solid var(--line);
    font-weight: 400;
  }
  thead th {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  tbody th {
    text-align: left;
    font-weight: 600;
  }
  .nums {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
    gap: 0.75rem;
    margin: 0.6rem 0 0;
  }
  .nums div {
    display: grid;
  }
  .nums dt {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .nums dd {
    margin: 0;
    display: grid;
  }
  .nums dd strong {
    font-size: var(--fs-lg);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .safe {
    text-align: center;
    margin: 0;
  }
  .haste {
    display: flex;
    gap: 0.5rem;
    margin: 0.7rem 0 0.4rem;
    line-height: 1.4;
  }
</style>
