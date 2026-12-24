<script lang="ts">
  import Icon from './Icon.svelte';
  import { CLASS_ICON, keyMoments, type MoveReview, type MoveClass } from '../lib/coach';
  import { count } from '../lib/plural';
  import KeyMoments from './KeyMoments.svelte';
  import { tempoStats, tempoSentence, secText } from '../lib/tempo';
  import { brokenRules, ruleById } from '../lib/teacher';
  import { critStats, critSentence } from '../lib/critical';
  import { archive } from '../lib/archive.svelte';
  import { momentLabel, replayBadge, replayKey } from '../lib/replay';
  import { replays } from '../lib/replays.svelte';
  import { gameVerdict, ACCURACY_HELP, MARKS_LEGEND } from '../lib/verdict';

  let {
    reviews,
    times,
    onwalk,
    progress = null,
    failed = false,
    onretry,
    onpick,
    rulesActive,
    gameId,
    outcome,
    onTime = false,
  }: {
    /** výsledek z pohledu hráče – slovní hodnocení se řídí výsledkem a hrubými chybami, ne průměrnou přesností */
    outcome?: 'win' | 'draw' | 'loss' | null;
    /** prohra na čas */
    onTime?: boolean;
    /** Moje zásady platné během partie – ukáže se, které partie dodržela */
    rulesActive?: string[];
    /** partie v Mých partiích → u klíčových momentů nabídka „Přehraj si zlom znovu“ */
    gameId?: string;
    /** ťuknutí na řádek hodnocení: ukázat (další) tah této kategorie v partii */
    onpick?: (ply: number) => void;
    /** rozbor se nepovedl (např. se nenačetl šachový motor) */
    failed?: boolean;
    onretry?: () => void;
    reviews: (MoveReview | null)[];
    /** čas nad vlastními tahy (ms, podle půltahu) – kolik chyb vzniklo ze spěchu */
    times?: (number | null)[];
    /** spustí průchod partií s trenérem */
    onwalk?: () => void;
    /** [hotovo, celkem] během rozboru */
    progress?: [number, number] | null;
  } = $props();

  let showMoments = $state(false);
  const moments = $derived(keyMoments(reviews));
  /** zlomy, které jde přehrát (partie musí být v archivu – cvičení si ji odtud načte) */
  const replayable = $derived(gameId && archive.some((g) => g.id === gameId) ? moments.filter((m) => m.fenBefore) : []);
  const tempo = $derived(tempoStats(reviews, times));
  const tempoText = $derived(tempoSentence(tempo));
  /** čas a chyby v rozhodujících chvílích (jen se změřeným časem a rozborem, který je zná) */
  const critText = $derived(critSentence(critStats(reviews, times)));
  const mine = $derived(reviews.filter((r): r is MoveReview => !!r));
  const acc = $derived(mine.length ? Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length) : 0);

  const ROWS: { key: MoveClass | 'only'; label: string; icon: string }[] = [
    { key: 'only', label: 'Skvělé tahy', icon: '!' },
    { key: 'best', label: 'Nejlepší', icon: CLASS_ICON.best },
    { key: 'good', label: 'Výborné', icon: CLASS_ICON.good },
    { key: 'ok', label: 'Dobré', icon: CLASS_ICON.ok },
    { key: 'inaccuracy', label: 'Nepřesnosti', icon: CLASS_ICON.inaccuracy },
    { key: 'mistake', label: 'Chyby', icon: CLASS_ICON.mistake },
    { key: 'blunder', label: 'Hrubé chyby', icon: CLASS_ICON.blunder },
  ];
  const counts = $derived(
    Object.fromEntries(
      ROWS.map((r) => [
        r.key,
        r.key === 'only' ? mine.filter((m) => m.only).length : mine.filter((m) => m.cls === r.key && !(r.key === 'best' && m.only)).length,
      ]),
    ) as Record<string, number>,
  );
  const max = $derived(Math.max(1, ...Object.values(counts)));

  /** tahy dané kategorie; opakované ťuknutí na stejný řádek jde na další z nich */
  const inRow = (key: string) => mine.filter((m) => (key === 'only' ? m.only : m.cls === key && !(key === 'best' && m.only)));
  let lastPick = { key: '', i: -1 };
  function pick(key: string) {
    const list = inRow(key);
    if (!list.length || !onpick) return;
    const i = lastPick.key === key ? (lastPick.i + 1) % list.length : 0;
    lastPick = { key, i };
    onpick(list[i].ply);
  }
  const broken = $derived(rulesActive?.length ? brokenRules(rulesActive, reviews, times) : null);
  const verdict = $derived(
    gameVerdict({ outcome, onTime, moves: mine.length, accuracy: acc, blunders: counts.blunder ?? 0, mistakes: counts.mistake ?? 0 }),
  );
  /** obvod kolečka přesnosti (poloměr 27) a jeho barva: zelená od 85 %, zlatá od 65 %, jinak červená */
  const RING = 2 * Math.PI * 27;
  const accTone = $derived(acc >= 85 ? 'good' : acc >= 65 ? 'mid' : 'low');
  /** vysvětlení přesnosti a značek – po ťuknutí na číslo přesnosti */
  let showHelp = $state(false);
</script>

<section class="card report" aria-label="Hodnocení partie">
  {#if progress}
    <h2>Trenér hodnotí partii…</h2>
    <p class="muted">Rozebírám každý tvůj tah ({progress[0]}/{progress[1]}). Můžeš zatím procházet zápis.</p>
    <progress max={progress[1]} value={progress[0]}></progress>
  {:else if failed}
    <h2>Rozbor se nepovedl</h2>
    <p class="muted">Šachový motor se nepodařilo spustit nebo se přerušil. Partie je uložená – zkus rozbor spustit znovu.</p>
    {#if onretry}<button class="primary walk" onclick={onretry}>Zkusit rozbor znovu</button>{/if}
  {:else if mine.length}
    <div class="head">
      <h2>Hodnocení partie</h2>
      <button class="acc" aria-label="Přesnost {acc} procent – co to znamená?" aria-expanded={showHelp} aria-controls="acc-help" onclick={() => (showHelp = !showHelp)}>
        <!-- přesnost jako kolečko (stejné jako denní plán): výsledek je čitelný na první pohled -->
        <svg class="ring" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
          <circle cx="32" cy="32" r="27" class="track" />
          <circle cx="32" cy="32" r="27" class="fill {accTone}" stroke-dasharray="{(RING * acc) / 100} {RING}" transform="rotate(-90 32 32)" />
          <text x="32" y="37" text-anchor="middle">{acc}&nbsp;%</text>
        </svg>
        <span>přesnost <span class="i" aria-hidden="true">ⓘ</span></span>
      </button>
    </div>
    {#if verdict}<p class="verdict">{verdict}</p>{/if}
    {#if showHelp}
      <p class="help small" id="acc-help">{ACCURACY_HELP}<br />Značky u tahů: {MARKS_LEGEND}.</p>
    {/if}
    <p class="muted">Tvých tahů: {mine.length}.{#if onpick}{' '}Ťukni na řádek a ukážu ti ty tahy v partii.{/if}</p>
    <ul class="rows">
      {#each ROWS as r}
        {#if r.key !== 'only' || counts.only}
          <li>
            <button
              class="row {r.key}"
              disabled={!onpick || !counts[r.key]}
              onclick={() => pick(r.key)}
              aria-label="{r.label}: {counts[r.key]}{onpick && counts[r.key] ? ' – ukázat v partii' : ''}"
            >
              <span class="ic" aria-hidden="true">{r.icon}</span>
              <span class="lb">{r.label}</span>
              <span class="track" aria-hidden="true"><span class="fill" style:width="{(counts[r.key] / max) * 100}%"></span></span>
              <strong class="n">{counts[r.key]}</strong>
            </button>
          </li>
        {/if}
      {/each}
    </ul>
    {#if tempo}
      <p class="tempo">
        <span class="ic" aria-hidden="true"><Icon name="clock" size={18} /></span>
        <span>Průměrně {secText(tempo.avgMs)} na tah.{#if tempoText}{' '}{tempoText}{/if}</span>
      </p>
    {/if}
    {#if critText}
      <p class="tempo crit">
        <span class="ic" aria-hidden="true"><Icon name="flag" size={18} /></span>
        <span>{critText}</span>
      </p>
    {/if}
    {#if broken}
      <div class="rules-check">
        <strong>Tvoje zásady a tahle partie</strong>
        <ul>
          {#each rulesActive ?? [] as id (id)}
            {@const ok = !broken.includes(id as never)}
            <li class:bad={!ok}><span aria-hidden="true">{ok ? '✓' : '✗'}</span> {ruleById(id)?.short ?? id}{ok ? '' : ' – tady to ujelo'}</li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if moments.length}
      <button class="primary walk" onclick={() => (showMoments = true)}>
        <Icon name="puzzle" size={18} /> Najdi lepší tah – {count(moments.length, 'klíčový moment', 'klíčové momenty', 'klíčových momentů')}
      </button>
      <p class="muted small">Vrátím tě do pozic, kde jsi nejvíc ztratil. Zkus v klidu najít, co šlo zahrát lépe.</p>
    {/if}
    {#if replayable.length}
      <div class="replay">
        <h3>Přehraj si zlom znovu</h3>
        <p class="muted small">Zahraj si pozici před chybou znovu proti soupeři stejné síly. Tentokrát ji zvládni.</p>
        <ul>
          {#each replayable as m (m.ply)}
            {@const badge = replayBadge(replays[replayKey(gameId!, m.ply)])}
            <li>
              <a class="button" href="#/partie/{gameId}/zlom/{m.ply}">↻ {momentLabel(m.fenBefore, m.san)}{CLASS_ICON[m.cls]}</a>
              {#if badge}<span class="muted small" class:done={badge.startsWith('zvládnuto')}>{badge}</span>{/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if onwalk}
      <button class="walk" class:primary={!moments.length} onclick={onwalk}>▶ Projít partii s trenérem</button>
      <p class="muted small">Tah po tahu ti vysvětlím, co se v partii dělo, a u slabších tahů ukážu lepší.</p>
    {/if}
  {:else}
    <!-- partie skončila dřív, než trenér stihl ohodnotit jediný tah (např. vzdání hned po návratu k partii) -->
    <h2>Hodnocení partie</h2>
    <p class="muted">Není co hodnotit – v téhle partii není ohodnocený žádný tvůj tah.</p>
  {/if}
</section>

{#if showMoments}
  <KeyMoments moments={moments} onclose={() => (showMoments = false)} />
{/if}

<style>
  .rules-check {
    margin: 0.6rem 0;
    padding: 0.5rem 0.7rem;
    border-radius: 0.6rem;
    background: var(--panel-2);
  }
  .rules-check ul {
    list-style: none;
    margin: 0.3rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
  }
  .rules-check li span {
    display: inline-block;
    width: 1.1rem;
    font-weight: 700;
    color: var(--good, #2e9d57);
  }
  .rules-check li.bad span {
    color: var(--bad, #d0453a);
  }
  .report h2 {
    margin: 0;
    font-size: var(--fs-md);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
  }
  .acc {
    display: grid;
    justify-items: center;
    gap: 0;
    line-height: 1.1;
    padding: 0.15rem 0.3rem;
    background: none;
    border: 0;
    box-shadow: none;
    color: inherit;
  }
  .acc .i {
    font-size: 0.85em;
  }
  .verdict {
    margin: 0.4rem 0 0;
    font-weight: 600;
  }
  .help {
    margin: 0.4rem 0 0;
    padding: 0.5rem 0.7rem;
    border-radius: 0.6rem;
    background: var(--panel-2);
    line-height: 1.4;
  }
  .verdict + .muted,
  .help + .muted {
    margin-top: 0.3rem;
  }
  .ring .track {
    fill: none;
    stroke: color-mix(in srgb, var(--muted) 22%, transparent);
    stroke-width: 6;
  }
  .ring .fill {
    fill: none;
    stroke: var(--accent);
    stroke-width: 6;
    stroke-linecap: round;
    transition: stroke-dasharray 0.7s ease-out;
  }
  .ring .fill.good {
    stroke: var(--good);
  }
  .ring .fill.low {
    stroke: var(--bad);
  }
  .ring text {
    fill: var(--text);
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .acc span {
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .rows {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .row {
    display: grid;
    grid-template-columns: 1.8rem 7.5rem 1fr 2rem;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
    padding: 0.15rem 0;
    min-block-size: 36px;
    background: none;
    border: 0;
    border-radius: 8px;
    color: inherit;
    font: inherit;
    text-align: left;
    box-shadow: none;
  }
  .row:disabled {
    opacity: 1;
    cursor: default;
  }
  .row:not(:disabled):active {
    background: color-mix(in srgb, var(--muted) 15%, transparent);
  }
  .ic {
    font-weight: 800;
    text-align: center;
  }
  .n {
    text-align: right;
  }
  .track {
    height: 0.55rem;
    background: color-mix(in srgb, var(--muted) 20%, transparent);
    border-radius: 99px;
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: 99px;
    background: var(--c);
  }
  .row.only {
    --c: #1c7ed6;
  }
  .row.best,
  .row.good {
    --c: #2f9e44;
  }
  .row.ok {
    --c: #74b816;
  }
  .row.inaccuracy {
    --c: #f08c00;
  }
  .row.mistake {
    --c: #e8590c;
  }
  .row.blunder {
    --c: #e03131;
  }
  .row .ic {
    color: var(--c);
  }
  .walk {
    width: 100%;
    margin-top: 0.25rem;
  }
  progress {
    width: 100%;
    accent-color: var(--accent);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .replay {
    margin-top: 0.75rem;
  }
  .replay h3 {
    margin: 0;
    font-size: var(--fs-base);
  }
  .replay p {
    margin: 0.2rem 0 0.4rem;
  }
  .replay ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .replay li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .replay .done {
    color: var(--good);
    font-weight: 600;
  }
  .tempo {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    margin: 0.6rem 0 0;
    padding: 0.55rem 0.7rem;
    border-radius: 0.6rem;
    background: var(--surface-2, rgba(127, 127, 127, 0.12));
    font-size: var(--fs-base);
    line-height: 1.4;
  }
</style>
