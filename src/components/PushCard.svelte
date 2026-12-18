<script lang="ts">
  import { onMount } from 'svelte';
  import { pushState, enablePush, disablePush, testPush, type PushState } from '../lib/online';

  let status = $state<PushState | 'loading'>('loading');
  let busy = $state(false);
  let msg = $state('');

  onMount(async () => {
    status = await pushState().catch(() => 'unsupported' as const);
  });

  async function run(fn: () => Promise<PushState>) {
    busy = true;
    msg = '';
    try {
      status = await fn();
      if (status === 'on') msg = 'Hotovo. Až soupeř táhne, ozve se telefon.';
    } catch (e) {
      msg = (e as Error).message || 'Upozornění se nepodařilo zapnout.';
    }
    busy = false;
  }

  async function test() {
    busy = true;
    msg = '';
    try {
      await testPush();
      msg = 'Zkušební upozornění odesláno – mělo by se objevit během pár sekund.';
    } catch (e) {
      msg = (e as Error).message;
    }
    busy = false;
  }
</script>

{#if status !== 'loading' && status !== 'unsupported'}
  <div class="card push" class:on={status === 'on'}>
    <h2>🔔 Upozornění na tah</h2>
    {#if status === 'on'}
      <p>Upozornění jsou zapnutá na tomto zařízení. Dáme ti vědět, když soupeř táhne, přijme pozvánku nebo nabídne remízu.</p>
      <div class="row">
        <button onclick={test} disabled={busy}>Vyzkoušet</button>
        <button class="link" onclick={() => run(disablePush)} disabled={busy}>Vypnout</button>
      </div>
    {:else if status === 'off'}
      <p>Nemusíš mít aplikaci otevřenou – telefon ti dá vědět, když jsi na tahu.</p>
      <button class="primary" onclick={() => run(enablePush)} disabled={busy}>Zapnout upozornění</button>
    {:else if status === 'denied'}
      <p class="muted">
        Upozornění jsou pro tuto aplikaci zakázaná. Povolíš je v nastavení telefonu (Nastavení → Oznámení → Šachmat) nebo
        prohlížeče u této stránky.
      </p>
    {:else if status === 'needs-install'}
      <p class="muted">
        Na iPhonu a iPadu fungují upozornění jen z nainstalované aplikace: v Safari klepni na
        <strong>Sdílet → Přidat na plochu</strong>, otevři Šachmat z plochy a tady upozornění zapni.
      </p>
    {/if}
    {#if msg}<p class="small" role="status">{msg}</p>{/if}
  </div>
{/if}

<style>
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.1rem;
  }
  p {
    margin: 0 0 0.6rem;
  }
  .row {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }
  .push.on h2 {
    color: var(--accent);
  }
  .small {
    font-size: 0.9rem;
    margin: 0.6rem 0 0;
  }
</style>
