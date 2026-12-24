<script lang="ts">
  import Icon from './Icon.svelte';
  // Deník „Co jsem se dnes naučil?“ a připomenutí zápisu po týdnu.
  import { journal, addJournal, wroteToday, recallEntry, answerRecall } from '../lib/memory.svelte';
  import { today } from '../lib/store.svelte';

  let { active }: { active: boolean } = $props();

  let text = $state('');
  let answered = $state<'ano' | 'zatim-ne' | null>(null);
  const recall = $derived((void journal.length, recallEntry()));
  const todayEntry = $derived(journal.filter((j) => j.date === today() && j.source === 'den').at(-1));
  const SUGGEST = ['Před tahem kontroluju šachy, braní a hrozby.', 'Nenechávám figury bez ochrany.', 'Hledám nejdřív aktivní tahy soupeře.'];

  function save() {
    addJournal(text, 'den');
    text = '';
  }

  function answer(a: 'ano' | 'zatim-ne') {
    if (!recall) return;
    answerRecall(recall.id, a);
    answered = a;
  }
</script>

{#if recall}
  <div class="card journal">
    <h2><Icon name="edit" size={18} /> Před týdnem sis zapsal</h2>
    <blockquote>„{recall.text}“</blockquote>
    <p>Daří se ti to v partiích dodržovat?</p>
    <div class="row">
      <button class="primary" onclick={() => answer('ano')}>Ano, daří</button>
      <button onclick={() => answer('zatim-ne')}>Zatím ne</button>
    </div>
  </div>
{:else if answered}
  <div class="card journal">
    <p>
      {answered === 'ano'
        ? 'Výborně – tak se z poučky stává návyk. 👏'
        : 'Nevadí, návyk chce čas. Připomeň si to před každou partií – a zkus Strážce nebo Kandidátní tahy.'}
    </p>
  </div>
{/if}

{#if todayEntry}
  <div class="card journal done">
    <span class="muted small">Dnešní zápis v deníku:</span> „{todayEntry.text}“
  </div>
{:else if active && !wroteToday()}
  <div class="card journal">
    <h2><Icon name="edit" size={18} /> Co ses dnes naučil?</h2>
    <p class="muted small">Jedna věta stačí. Zapsaná myšlenka se pamatuje mnohem líp – a za týden se tě na ni zeptám.</p>
    <textarea bind:value={text} rows="2" maxlength="280" placeholder="Např. „Před braním se podívám, co je kryté.“"></textarea>
    <div class="suggest">
      {#each SUGGEST as s}<button class="chip" onclick={() => (text = s)}>{s}</button>{/each}
    </div>
    <div class="row"><button class="primary" disabled={!text.trim()} onclick={save}>Zapsat do deníku</button></div>
  </div>
{/if}

<style>
  .journal h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  blockquote {
    margin: 0.4rem 0;
    padding-left: 0.7rem;
    border-left: 3px solid var(--accent);
    font-style: italic;
  }
  textarea {
    width: 100%;
    font: inherit;
    padding: 0.5rem;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: inherit;
    box-sizing: border-box;
  }
  .suggest {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-top: 0.4rem;
  }
  .suggest .chip {
    border: none;
    cursor: pointer;
    min-block-size: 40px;
    padding-block: 0.4rem;
    text-align: left;
    white-space: normal;
  }
  .done {
    font-size: var(--fs-base);
  }
</style>
