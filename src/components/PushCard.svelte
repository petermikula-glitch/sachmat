<script lang="ts">
  import Icon from './Icon.svelte';
  import { onMount } from 'svelte';
  import { pushState, enablePush, disablePush, testPush, setReminder, type PushState } from '../lib/online';
  import { settings, saveSettings } from '../lib/store.svelte';

  /** v Nastavení se ukazuje i denní připomínka tréninku */
  let { reminders = false }: { reminders?: boolean } = $props();
  const HOURS = [7, 8, 9, 12, 16, 17, 18, 19, 20, 21];
  let remindMsg = $state('');

  async function changeReminder(e: Event) {
    const v = (e.currentTarget as HTMLSelectElement).value;
    const hour = v === '' ? null : Number(v);
    remindMsg = '';
    try {
      await setReminder(hour);
      settings.remindHour = hour;
      saveSettings();
      remindMsg = hour === null ? 'Připomínka vypnutá.' : `Připomenu ti trénink každý den v ${hour}:00, pokud ještě nebudeš mít odtrénováno.`;
    } catch (err) {
      remindMsg = (err as Error).message;
      (e.currentTarget as HTMLSelectElement).value = settings.remindHour === null ? '' : String(settings.remindHour);
    }
  }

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
    <h2><Icon name="bell" size={18} /> {reminders ? 'Upozornění' : 'Upozornění na tah'}</h2>
    {#if status === 'on'}
      <p>Upozornění jsou zapnutá na tomto zařízení. Dáme ti vědět, když soupeř táhne, přijme pozvánku nebo nabídne remízu.</p>
      <div class="row">
        <button onclick={test} disabled={busy}>Vyzkoušet</button>
        <button class="link" onclick={() => run(disablePush)} disabled={busy}>Vypnout</button>
      </div>
      {#if reminders}
        <label class="remind">
          <span><Icon name="clock" size={18} /> Denní připomínka tréninku</span>
          <select value={settings.remindHour === null ? '' : String(settings.remindHour)} onchange={changeReminder}>
            <option value="">Vypnuto</option>
            {#each HOURS as h}<option value={String(h)}>v {h}:00</option>{/each}
          </select>
        </label>
        <p class="muted small">
          Přijde jen ve dnech, kdy ještě netrénuješ. Se zapnutou synchronizací ti napíše i kolik chyb čeká na zopakování.
        </p>
        {#if remindMsg}<p class="small" role="status">{remindMsg}</p>{/if}
      {/if}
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
    font-size: var(--fs-md);
  }
  p {
    margin: 0 0 0.6rem;
  }
  .row {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }
  .remind {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.9rem 0 0.3rem;
  }
  .push.on h2 {
    color: var(--accent);
  }
  .small {
    font-size: var(--fs-sm);
    margin: 0.6rem 0 0;
  }
</style>
