<script lang="ts">
  // Přihlášená zařízení účtu (karta Účet): popisek, odkdy je přihlášené, kdy bylo naposledy aktivní,
  // „Toto zařízení“ a odhlášení jednoho jiného zařízení (s heslem).
  import { onMount } from 'svelte';
  import PasswordInput from './PasswordInput.svelte';
  import { listDevices, logoutDevice } from '../../lib/account.svelte';
  import { czDate, seenText, type DeviceInfo } from '../../lib/devices';

  let { login, version = 0 }: { login: string; /** změna = načíst seznam znovu (po odhlášení ostatních) */ version?: number } = $props();

  let devices = $state<DeviceInfo[] | null>(null);
  /** k účtu je ještě starší přihlášení z doby před seznamem zařízení */
  let legacy = $state(false);
  let loadErr = $state('');
  /** zařízení, u kterého je otevřené odhlášení */
  let pick = $state<string | null>(null);
  let pw = $state('');
  let busy = $state(false);
  let err = $state('');
  let msg = $state('');

  async function load() {
    loadErr = '';
    try {
      const r = await listDevices();
      devices = r.devices;
      legacy = r.legacy;
    } catch (e) {
      loadErr = (e as Error).message || 'Seznam zařízení se nepodařilo načíst.';
    }
  }
  onMount(() => {
    void load();
    // po návratu do aplikace (třeba z jiného zařízení, kde se hráč právě přihlásil) načíst seznam znovu
    const again = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  });
  $effect(() => {
    if (version) void load();
  });

  function toggle(id: string) {
    pick = pick === id ? null : id;
    pw = '';
    err = '';
    msg = '';
  }

  async function logout(e: SubmitEvent, d: DeviceInfo) {
    e.preventDefault();
    busy = true;
    err = '';
    try {
      await logoutDevice(d.id, pw);
      pick = null;
      pw = '';
      msg = `Zařízení „${d.label}“ je odhlášené. Data na něm zůstala, ale už se nesynchronizují.`;
      await load();
    } catch (e) {
      err = (e as Error).message;
    }
    busy = false;
  }
</script>

<ul class="devices" aria-label="Přihlášená zařízení">
  {#if devices}
    {#each devices as d (d.id)}
      <li class:current={d.current}>
        <div class="dev">
          <span class="name">
            <strong>{d.label}</strong>
            {#if d.current}<span class="chip">Toto zařízení</span>{/if}
          </span>
          <span class="muted small">přihlášeno {czDate(d.createdAt)} · {d.current ? 'používáš ho teď' : seenText(d.lastSeenAt)}</span>
        </div>
        {#if !d.current}
          <button class="small-btn" onclick={() => toggle(d.id)} aria-expanded={pick === d.id}>Odhlásit</button>
        {/if}
        {#if pick === d.id}
          <form class="pick" onsubmit={(e) => logout(e, d)} aria-label="Odhlásit zařízení {d.label}">
            <p class="muted small">Zadej heslo. Zařízení „{d.label}“ se odhlásí; data na něm zůstanou, ale přestanou se synchronizovat.</p>
            <input type="text" name="username" autocomplete="username" value={login} readonly hidden />
            <PasswordInput id="dev-pw-{d.id}" name="password" label="Heslo" autocomplete="current-password" bind:value={pw} />
            <div class="row">
              <button class="primary" type="submit" disabled={busy}>Odhlásit zařízení</button>
              <button type="button" class="link" onclick={() => toggle(d.id)}>Zrušit</button>
            </div>
            {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
          </form>
        {/if}
      </li>
    {/each}
  {:else if loadErr}
    <li class="muted small">{loadErr}</li>
  {:else}
    <li class="muted small">Načítám…</li>
  {/if}
</ul>
{#if devices && legacy}
  <p class="muted small legacy">
    K účtu může být přihlášené ještě starší zařízení z doby před aktualizací – v seznamu není, dokud ho znovu nepoužije.
    Zruší ho „Odhlásit všechna ostatní zařízení“.
  </p>
{/if}
{#if msg}<p class="good-text small" role="status">{msg}</p>{/if}

<style>
  .legacy {
    margin: 0.5rem 0 0;
  }
  .devices {
    list-style: none;
    margin: 0.6rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
  }
  .devices li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.8rem;
    padding: 0.6rem 0.75rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .devices li.current {
    border-left: 3px solid var(--accent);
  }
  .dev {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .chip {
    font-size: var(--fs-xs);
    font-weight: 600;
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--accent);
    color: var(--bg, #000);
  }
  .small-btn {
    min-height: 36px;
    padding: 0.2rem 0.8rem;
    font-size: var(--fs-sm);
  }
  .pick {
    flex-basis: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .pick p {
    margin: 0;
  }
</style>
