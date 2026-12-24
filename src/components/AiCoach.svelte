<script lang="ts">
  import Icon from './Icon.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { count } from '../lib/plural';
  import { askCoach, type ChatMsg } from '../lib/aicoach';
  import { md } from '../lib/md';
  import { settings } from '../lib/store.svelte';
  import { linkSquares, onSquareClick } from '../lib/boardFocus.svelte';

  interface Props {
    kind?: 'position' | 'game';
    /** sestaví kontext v okamžiku otázky (pozice se mezitím mohla změnit) */
    context: () => Promise<string> | string;
    suggestions?: string[];
    title?: string;
    /** změna klíče (nová pozice/partie) vymaže rozhovor */
    resetKey?: string;
    open?: boolean;
  }
  let {
    kind = 'position',
    context,
    suggestions = ['Jaký je tady plán?', 'Co hrozí?', 'Proč byl můj tah chyba?'],
    title = 'Zeptej se AI trenéra',
    resetKey = '',
    open = false,
  }: Props = $props();

  let chat = $state<ChatMsg[]>([]);
  let input = $state('');
  let busy = $state(false);
  let error = $state('');
  let left = $state<number | null>(null);
  let expanded = $state(untrack(() => open));
  let ctrl: AbortController | null = null;
  let lastKey = untrack(() => resetKey);

  $effect(() => {
    if (resetKey !== lastKey) {
      lastKey = resetKey;
      ctrl?.abort();
      chat = [];
      error = '';
      busy = false;
    }
  });

  async function ask(q: string) {
    q = q.trim();
    if (!q || busy) return;
    busy = true;
    error = '';
    input = '';
    const history = chat.slice(-6);
    chat = [...chat, { role: 'user', text: q }, { role: 'assistant', text: '' }];
    const idx = chat.length - 1;
    ctrl = new AbortController();
    try {
      const ctx = await context();
      const r = await askCoach({ kind, context: ctx, question: q, history }, (t) => (chat[idx].text += t), ctrl.signal);
      left = r.left;
      if (!chat[idx].text.trim()) chat[idx].text = 'Trenér nic neodpověděl. Zkus otázku položit jinak.';
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        error = (e as Error).message;
        chat = chat.slice(0, -2);
        input = q;
      }
    }
    busy = false;
  }

  function paragraphs(t: string): string[] {
    return t.split(/\n{2,}/).filter((p) => p.trim());
  }

  onDestroy(() => ctrl?.abort());
</script>

<!-- AI trenér je jen pro pozvané: bez přístupového kódu (Nastavení) se v aplikaci vůbec neukazuje -->
{#if settings.aiCode?.trim()}
<details class="card ai" bind:open={expanded}>
  <summary><Icon name="chat" size={18} /> {title}</summary>
  <div class="body">
    {#if !chat.length}
      <p class="muted small">
        AI trenér (Claude) vidí pozici a analýzu Stockfishe a vysvětlí ti plány a myšlenky vlastními slovy. Potřebuje
        internet.
      </p>
    {/if}
    {#each chat as m, i}
      <div class="m {m.role}">
        {#if m.role === 'assistant'}
          {#if !m.text && busy && i === chat.length - 1}
            <p class="muted"><span class="dot"></span> Trenér přemýšlí…</p>
          {:else}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="coach-text" onclick={onSquareClick}>
              {#each paragraphs(m.text) as p}<p>{@html linkSquares(md(p).replace(/\n/g, '<br>'))}</p>{/each}
            </div>
          {/if}
        {:else}
          <p>{m.text}</p>
        {/if}
      </div>
    {/each}
    {#if error}<p class="bad-text small">{error}</p>{/if}
    <div class="chips">
      {#each suggestions as s}
        <button class="chipbtn" onclick={() => ask(s)} disabled={busy}>{s}</button>
      {/each}
    </div>
    <form
      class="ask"
      onsubmit={(e) => {
        e.preventDefault();
        ask(input);
      }}
    >
      <input bind:value={input} maxlength="600" placeholder="Vlastní otázka…" aria-label="Otázka pro trenéra" disabled={busy} />
      <button class="primary" disabled={busy || !input.trim()}>Zeptat se</button>
    </form>
    {#if left !== null}<p class="muted small">Dnes ještě {count(left, 'otázka', 'otázky', 'otázek')}.</p>{/if}
  </div>
</details>
{/if}

<style>
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .m p {
    margin: 0 0 0.45rem;
  }
  .m.user {
    justify-self: end;
    background: var(--panel-2);
    border-radius: 12px 12px 2px 12px;
    padding: 0.4rem 0.7rem;
    max-width: 90%;
  }
  .m.user p {
    margin: 0;
  }
  .m.assistant {
    border-left: 3px solid var(--accent);
    padding-left: 0.7rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chipbtn {
    border-radius: 999px;
    font-size: var(--fs-sm);
    padding: 0.2rem 0.75rem;
  }
  .ask {
    display: flex;
    gap: 0.4rem;
  }
  .ask input {
    flex: 1;
    min-width: 0;
    font: inherit;
    padding: 0.45rem 0.7rem;
    border-radius: 8px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .dot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: var(--accent);
    animation: pulse 1s infinite alternate;
  }
  @keyframes pulse {
    from {
      opacity: 0.3;
    }
    to {
      opacity: 1;
    }
  }
</style>
