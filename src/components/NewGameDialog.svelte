<script lang="ts">
  import Icon from './Icon.svelte';
  // Okno nové partie s počítačem: režim (s trenérem / naostro), barva, síla a styl soupeře, hodiny.
  // Volby drží obrazovka partie (přežijí zavření okna); okno je jen ukazuje a mění.
  import { LEVELS } from '../lib/engine';
  import Face from './Face.svelte';
  import { opponentFace, opponentFaceAlt } from '../lib/faces';
  import { CLOCKS, type GameMode, type OpponentStyle } from '../lib/game';
  import { settings, saveSettings } from '../lib/store.svelte';
  import { history } from '../lib/training.svelte';
  import { fatigueAdvice } from '../lib/fatigue';
  import { modal } from '../lib/modal';
  import { rules } from '../lib/rules.svelte';
  import { ruleById } from '../lib/teacher';
  import { measuredRange, measuredClock, clampLevel, MEASURED_CLOCKS } from '../lib/measured';
  import { styleMaxLevel } from '../lib/ratedLog';

  let {
    mode = $bindable(),
    color = $bindable(),
    level = $bindable(),
    style = $bindable(),
    clock = $bindable(),
    measured = $bindable(true),
    proposal = 0,
    easier = null,
    canCancel,
    gated = false,
    onstart,
    oncancel,
  }: {
    mode: GameMode;
    color: 'w' | 'b' | 'random';
    /** index do LEVELS */
    level: number;
    style: OpponentStyle;
    /** id z CLOCKS (jen naostro) */
    clock: string;
    /** naostro: měřená partie (počítá se do úrovně), nebo tréninková */
    measured?: boolean;
    /** měřená partie: navržený soupeř (index do LEVELS) */
    proposal?: number;
    /** měřená partie: styl se slabším nejslabším soupeřem, když je zvolený styl nad síly hráče */
    easier?: OpponentStyle | null;
    /** je co nechat rozehrané → okno jde zavřít bez nové partie */
    canCancel: boolean;
    /** po „Začít“ se otevře brána „nejdřív krátký rozbor“ (tilt.ts) – rada k přestávce je pak v ní */
    gated?: boolean;
    onstart: () => void;
    oncancel: () => void;
  } = $props();

  /** rada k přestávce (série proher, klesající přesnost) – počítá se při otevření okna */
  const tired = $derived(fatigueAdvice(history, Date.now(), new Date().getHours()));

  /** podrobné volby (barva, soupeř, hodiny…) jsou sbalené, dokud si je hráč nerozbalí */
  let edit = $state(false);
  const STYLE = { human: 'jako člověk', engine: 'počítač', maia: 'Maia' } as const;
  const EASIER = { human: '„Jako člověk“', engine: '„Počítač“', maia: '„Maia“' } as const;
  const COLOR = { w: 'za bílé', b: 'za černé', random: 'barva náhodně' } as const;
  const GUARD = { blunder: 'Strážce u hrubých chyb', mistake: 'Strážce i u chyb', off: 'Strážce vypnutý' } as const;
  /** jednořádkové shrnutí toho, s čím se partie spustí */
  const summary = $derived.by(() => {
    const opp = `Soupeř: ${LEVELS[level].label}, ${STYLE[style]}`;
    const ck = CLOCKS.find((c) => c.id === clock)?.label ?? '';
    if (mode === 'coach') return `${opp} · ${COLOR[color]} · ${GUARD[settings.guard]}.`;
    if (measured) return `Měřená partie – počítá se do tvé úrovně. ${opp} (navrhuju podle tvé síly) · barvu vylosuju · hodiny ${ck}.`;
    return `Tréninková partie naostro – do úrovně se nepočítá. ${opp} · ${COLOR[color]} · ${clock === 'none' ? 'bez hodin' : `hodiny ${ck}`}.`;
  });

  /** platí pravidla měřené partie (los barvy, hodiny, soupeř kolem navrženého) */
  const strict = $derived(mode === 'real' && measured);
  const range = $derived(strict ? measuredRange(proposal, style) : [0, styleMaxLevel(style)]);
  // přepnutí na měřenou partii (nebo jiný styl → jiný navržený soupeř) srovná volby do povolených mezí
  $effect(() => {
    // i mimo měřenou partii: styl s méně úrovněmi (Maia končí osmou) srovná sílu do svého stropu
    const l = strict ? clampLevel(level, proposal, style) : Math.min(level, styleMaxLevel(style));
    if (l !== level) level = l;
    if (!strict) return;
    const c = measuredClock(clock);
    if (c !== clock) clock = c;
  });
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="new-title" use:modal>
  <div class="dialog">
    <h2 id="new-title">Nová partie</h2>
    {#if tired || gated}
      <!-- rada k přestávce (fatigue.ts) a brána „nejdřív krátký rozbor“ (tilt.ts) v jednom okénku, ať si neodporují -->
      <div class="tired" role="note">
        <strong><Icon name="coffee" size={18} /> {tired ? 'Chvilku počkej' : 'Nejdřív krátký rozbor'}</strong>
        {#if tired}<p>{tired.text}</p>{/if}
        {#if gated}
          <p>{tired ? '' : 'Po prohře (nebo partii s hrubými chybami) se chyby sčítají. '}Po „Začít“ si nejdřív projdeš dvě krátké pozice z tvých chyb, pak se partie spustí.</p>
        {:else}
          <a class="button" href="#/trenink/chyby">Projít své chyby</a>
        {/if}
      </div>
    {/if}
    {#if rules.active.length || rules.custom}
      <div class="rules" role="note">
        <strong>Moje zásady pro tuhle partii</strong>
        <ul>
          {#each rules.active as id (id)}<li>{ruleById(id)?.text ?? id}</li>{/each}
          {#if rules.custom}<li>{rules.custom}</li>{/if}
        </ul>
      </div>
    {:else}
      <p class="muted small rules-hint">Tip: <a href="#/trenink/zasady" onclick={oncancel}>vyber si tři zásady</a>, které si připomeneš před každou partií.</p>
    {/if}
    <fieldset>
      <legend>Jak chceš hrát?</legend>
      <div class="modes">
        <label class="mode" class:sel={mode === 'coach'}>
          <input type="radio" bind:group={mode} value="coach" />
          <strong><Icon name="cap" size={18} /> S trenérem</strong>
          <span class="muted small">Nápovědy, „Co hrozí?“, varování před chybou a komentář ke každému tahu.</span>
        </label>
        <label class="mode" class:sel={mode === 'real'}>
          <input type="radio" bind:group={mode} value="real" />
          <strong><Icon name="swords" size={18} /> Naostro</strong>
          <span class="muted small">Bez rad a vracení tahů. Po partii hodnocení všech tahů a průchod s trenérem.</span>
        </label>
      </div>
    </fieldset>
    {#if edit}
    {#if mode === 'real'}
      <fieldset>
        <legend>Počítá se do úrovně?</legend>
        <div class="seg">
          <label><input type="radio" bind:group={measured} value={true} /> Měřená partie</label>
          <label><input type="radio" bind:group={measured} value={false} /> Tréninková</label>
        </div>
        <p class="muted small hint">
          {measured
            ? 'Podle měřených partií se počítá tvoje úroveň. Barvu vylosuju, hraje se na čas a soupeře navrhuju podle tvé síly. Od tvého druhého tahu je vzdání i opuštění partie prohra.'
            : 'Bez rad jako měřená, ale do úrovně se nepočítá. Barvu, soupeře i hodiny si vyber, jak chceš.'}
        </p>
      </fieldset>
    {/if}
    {#if strict}
      <p class="lot"><strong>Barva:</strong> vylosuju ji při startu.</p>
    {:else}
      <fieldset>
        <legend>Hraju za</legend>
        <div class="seg">
          <label><input type="radio" bind:group={color} value="w" /> Bílé</label>
          <label><input type="radio" bind:group={color} value="b" /> Černé</label>
          <label><input type="radio" bind:group={color} value="random" /> Náhodně</label>
        </div>
      </fieldset>
    {/if}
    <label class="field">
      <span class="oppline"><Face name={opponentFace(style, level)} alt={opponentFaceAlt(style, level)} size={56} eager /><span>Síla soupeře: <strong>{LEVELS[level].label}</strong>{#if strict && level === proposal}{' '}<span class="muted small">(navržený)</span>{/if}</span></span>
      <input type="range" min={range[0]} max={range[1]} bind:value={level} />
      <span class="muted small">
        {strict
          ? `Navrhuju ${LEVELS[proposal].label} – podle tvých dosavadních výsledků. Můžeš o úroveň níž nebo výš.`
          : 'Síla soupeřů zatím není přepočtená na rating – vyber úroveň, se kterou hraješ vyrovnaně.'}
      </span>
      {#if strict && easier && level === range[0]}
        <span class="small easier" data-testid="easier-style">
          I nejslabší soupeř tohoto stylu je na tebe zatím silný.
          <button type="button" class="link" onclick={() => (style = easier!)}>Zkus styl {EASIER[easier]}</button> – začíná níž.
        </span>
      {/if}
    </label>
    <fieldset>
      <legend>Styl soupeře</legend>
      <div class="seg">
        <label><input type="radio" bind:group={style} value="human" /> Jako člověk</label>
        <label><input type="radio" bind:group={style} value="engine" /> Počítač</label>
        <label><input type="radio" bind:group={style} value="maia" /> Maia (zkušební)</label>
      </div>
      <p class="muted small hint">
        {#if style === 'maia'}{#await import('./MaiaHint.svelte') then m}<m.default {level} />{/await}{:else}{style === 'human'
          ? 'Zahájení hraje podle statistik partií hráčů té síly na Lichess a chybuje jako člověk – bere zpět, přehlédne tichý tah.'
          : 'Stockfish s omezenou silou – hraje přesně a pak náhle udělá „počítačovou“ chybu.'}{/if}
      </p>
    </fieldset>
    {#if mode === 'real'}
      <fieldset>
        <legend>Hodiny</legend>
        <div class="seg">
          {#each strict ? MEASURED_CLOCKS : CLOCKS as c}
            <label><input type="radio" bind:group={clock} value={c.id} /> {c.label}</label>
          {/each}
        </div>
        <p class="muted small hint">Minuty na partii + sekundy za každý tah. Tvůj čas běží, jen když jsi na tahu; mimo aplikaci hodiny stojí. Soupeřův čas ubývá jen naoko – na čas neprohraje.</p>
      </fieldset>
    {/if}
    {#if mode === 'coach'}
    <label class="field">
      Strážce pozornosti
      <select bind:value={settings.guard} onchange={saveSettings}>
        <option value="blunder">Zastavit mě u hrubých chyb</option>
        <option value="mistake">Zastavit mě i u chyb</option>
        <option value="off">Vypnuto</option>
      </select>
    </label>
    {/if}
    {:else}
      <!-- jedno rozhodnutí (jak hrát) a start; ostatní volby jsou shrnuté a jdou upravit -->
      <div class="summary" data-testid="new-summary">
        <p class="oppline"><Face name={opponentFace(style, level)} alt={opponentFaceAlt(style, level)} size={48} eager /><span>{summary}</span></p>
        <button class="link" onclick={() => (edit = true)}>Upravit volby</button>
      </div>
    {/if}
    <div class="row">
      <button class="primary start" onclick={onstart}>Začít</button>
      {#if canCancel}<button onclick={oncancel}>Zrušit</button>{/if}
    </div>
  </div>
</div>

<style>
  .oppline {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .summary {
    margin: 0.4rem 0 0.8rem;
    padding: 0.6rem 0.75rem;
    border-radius: 0.6rem;
    background: color-mix(in srgb, var(--muted) 10%, transparent);
  }
  .summary p {
    margin: 0 0 0.3rem;
  }
  .lot {
    margin: 0.2rem 0 0.6rem;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 0.75rem;
  }
  .modes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .mode {
    position: relative;
    display: grid;
    gap: 0.2rem;
    align-content: start;
    padding: 0.6rem 0.7rem;
    border: 2px solid var(--panel-2);
    border-radius: var(--radius);
    background: var(--panel-2);
    cursor: pointer;
  }
  .mode.sel {
    border-color: var(--accent);
  }
  .mode input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .mode:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .row .start {
    flex: 1 1 8rem;
  }
  .seg {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .seg label {
    background: var(--panel-2);
    padding: 0 0.8rem;
    border-radius: 999px;
    gap: 0.35rem;
  }
  .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.9rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .tired {
    margin: 0 0 0.8rem;
    padding: 0.7rem 0.8rem;
    border-radius: 0.7rem;
    border: 1px solid var(--warn, #c98a1b);
    background: color-mix(in srgb, var(--warn, #c98a1b) 12%, transparent);
  }
  .rules {
    margin: 0 0 0.8rem;
    padding: 0.6rem 0.8rem;
    border-radius: 0.7rem;
    border: 1px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .rules ul {
    margin: 0.3rem 0 0;
    padding-left: 1.1rem;
    line-height: 1.4;
  }
  .rules-hint {
    margin: 0 0 0.6rem;
  }
  .tired p {
    margin: 0.3rem 0 0.6rem;
    line-height: 1.4;
  }
</style>
