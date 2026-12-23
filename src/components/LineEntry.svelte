<script lang="ts">
  // Zadávání celé varianty (své tahy i odpovědi soupeře): tahy na šachovnici přidává rodič, tady je
  // výpis zadané varianty, psaní tahů textem a tlačítka zpět / znovu. Používá „Celá varianta zpaměti“
  // i úlohy v režimu „Zapiš celou variantu“.
  import { lineTokens } from '../lib/balance';
  import { FULLLINE_MAX_INPUT, canExtend, parseLineText } from '../lib/fullline';

  interface Props {
    /** pozice, ze které varianta začíná (hráč je na tahu) */
    fen: string;
    /** zadaná varianta (UCI) */
    entered: string[];
    max?: number;
    disabled?: boolean;
    onchange: (next: string[]) => void;
  }
  let { fen, entered, max = FULLLINE_MAX_INPUT, disabled = false, onchange }: Props = $props();

  let typed = $state('');
  let error = $state('');

  const tokens = $derived(lineTokens(fen, entered) ?? []);
  const canAdd = $derived(!disabled && canExtend(fen, entered, max));

  function addTyped(e: Event) {
    e.preventDefault();
    if (!typed.trim() || disabled) return;
    const r = parseLineText(fen, entered, typed, max);
    error = r.error ?? '';
    if (r.added) onchange(r.moves);
    // co se přečetlo, z pole zmizí; zůstane jen nepřečtený zbytek k opravě
    typed = r.rest ?? '';
  }

  function undo() {
    error = '';
    if (entered.length) onchange(entered.slice(0, -1));
  }
  function clear() {
    error = '';
    onchange([]);
  }
</script>

<p class="moves line" aria-label="Zadaná varianta">
  {#each tokens as t}
    <span class="ply">
      {#if t.num}<span class="num">{t.num}</span>{/if}
      <span>{t.san}</span>
    </span>
  {:else}
    <span class="muted empty">Zatím žádný tah.</span>
  {/each}
</p>
<p class="muted small">
  {#if canAdd}
    Teď zadáváš: <strong>{entered.length % 2 === 0 ? 'svůj tah' : 'odpověď soupeře'}</strong>.
  {:else if !disabled}
    Dál už zadávat nejde – variantu zkontroluj, nebo se vrať o tah.
  {/if}
</p>
<form class="type" onsubmit={addTyped}>
  <input
    type="text"
    bind:value={typed}
    placeholder="nebo napiš tahy: Dxh7+ Kxh7"
    aria-label="Tahy varianty textem"
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    disabled={!canAdd}
  />
  <button type="submit" disabled={!canAdd || !typed.trim()}>Přidat</button>
</form>
{#if error}<p class="bad-text small" role="alert">{error}</p>{/if}
<div class="choices">
  <button disabled={disabled || !entered.length} onclick={undo}>← Zpět o tah</button>
  <button disabled={disabled || !entered.length} onclick={clear}>Začít znovu</button>
</div>

<style>
  p {
    margin: 0 0 0.6rem;
  }
  .moves {
    font-size: var(--fs-md);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    min-height: 1.8rem;
  }
  .empty {
    font-size: var(--fs-base);
    font-weight: 400;
  }
  .ply {
    white-space: nowrap;
  }
  .num {
    color: var(--muted);
    font-weight: 600;
  }
  .type {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.5rem;
    margin: 0 0 0.5rem;
  }
  .type input {
    min-width: 0;
    min-height: 44px;
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  .choices button {
    min-height: 48px;
  }
</style>
