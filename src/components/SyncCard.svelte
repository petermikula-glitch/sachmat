<script lang="ts">
  import Icon from './Icon.svelte';
  import { kvFlush } from '../lib/kv';
  import { onDestroy } from 'svelte';
  import { syncEnabled, lastSync, syncNow, enableSync, disableSync, createLinkCode, claimLinkCode } from '../lib/sync';
  import { identity } from '../lib/online';
  import { account } from '../lib/account.svelte';
  import PasswordInput from './account/PasswordInput.svelte';

  let enabled = $state(syncEnabled());
  let last = $state(lastSync());
  let busy = $state(false);
  let msg = $state('');
  let err = $state('');
  let link = $state<{ code: string; expiresAt: string } | null>(null);
  let codeInput = $state('');
  let showJoin = $state(false);
  /** přihlášené zařízení: kód pro propojení jen po zadání hesla */
  let askPw = $state(false);
  let linkPw = $state('');
  let now = $state(Date.now());
  const timer = setInterval(() => (now = Date.now()), 1000);
  // založení účtu na téže obrazovce (karta Účet) synchronizaci zapne – ukázat to hned
  $effect(() => {
    if (account.login) {
      enabled = syncEnabled();
      last = lastSync();
    }
  });
  onDestroy(() => clearInterval(timer));

  const left = $derived(link ? Math.max(0, new Date(link.expiresAt).getTime() - now) : 0);
  const leftText = $derived(`${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`);

  function ago(iso: string | null): string {
    if (!iso) return 'zatím ne';
    const s = Math.round((now - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'před chvílí';
    if (s < 3600) return `před ${Math.round(s / 60)} min`;
    return new Date(iso).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function run(fn: () => Promise<void>) {
    busy = true;
    err = '';
    msg = '';
    try {
      await fn();
    } catch (e) {
      err = (e as Error).message;
    }
    enabled = syncEnabled();
    last = lastSync();
    busy = false;
  }

  const newCode = () => {
    // u účtu chce server heslo (kód by jinak mohl vyrobit kdokoli s tímto zařízením v ruce)
    if (account.login && !askPw) {
      askPw = true;
      err = '';
      msg = '';
      return;
    }
    return run(async () => {
      link = await createLinkCode(account.login ? linkPw : undefined);
      askPw = false;
      linkPw = '';
    });
  };

  const join = () =>
    run(async () => {
      const had = identity();
      if (had && !confirm('Toto zařízení se připojí k hráči z druhého zařízení. Místní data se sloučí. Online partie, které jsi hrál(a) jen tady pod jinou přezdívkou, už neuvidíš. Pokračovat?'))
        return;
      await claimLinkCode(codeInput);
      msg = 'Propojeno! Načítám data z druhého zařízení…';
      setTimeout(() => void kvFlush().then(() => location.reload()), 900);
    });

  const syncNowClick = () =>
    run(async () => {
      const changed = await syncNow();
      if (changed) {
        msg = 'Načtena data z jiného zařízení.';
        setTimeout(() => void kvFlush().then(() => location.reload()), 700);
      } else msg = 'Vše je synchronizované.';
    });

  const turnOn = () =>
    run(async () => {
      const changed = await enableSync();
      msg = 'Synchronizace zapnutá. Data jsou zálohovaná na serveru.';
      // na serveru byla novější data z dřívějška → načíst je do běžící aplikace
      if (changed) setTimeout(() => void kvFlush().then(() => location.reload()), 900);
    });

  function turnOff() {
    if (!confirm('Vypnout synchronizaci na tomto zařízení? Data tady zůstanou, jen se přestanou posílat.')) return;
    disableSync();
    enabled = false;
    link = null;
  }
</script>

<div class="card sync">
  <h2><Icon name="repeat" size={18} /> iPhone, iPad a další zařízení</h2>
  {#if enabled}
    <p>
      Synchronizace je zapnutá. Postup, Moje chyby, statistiky i rozehraná partie se přenášejí mezi tvými zařízeními.
      <span class="muted small">Naposledy: {ago(last)}.</span>
    </p>
  {:else}
    <p class="muted small">
      Na iPhonu a iPadu má každá aplikace na ploše vlastní úložiště, takže se data mezi zařízeními samy nepřenesou.
      Propoj je kódem – data se uloží i na server jako záloha.
    </p>
  {/if}

  {#if !account.login}
    <p class="hint small">
      <Icon name="bulb" size={18} /> Jednodušší je <button class="link" onclick={() => document.getElementById('ucet')?.scrollIntoView({ behavior: 'smooth' })}>účet</button>
      (nahoře v Nastavení): na jiném zařízení se jen přihlásíš jménem a heslem, bez opisování kódu.
    </p>
  {/if}

  {#if link && left > 0}
    <div class="code-box" role="status">
      <p>Na druhém zařízení otevři <strong>Nastavení → Mám kód z jiného zařízení</strong> a zadej:</p>
      <p class="code">{link.code}</p>
      <p class="muted small">Kód platí ještě {leftText} a jde použít jednou.</p>
    </div>
  {/if}

  {#if askPw && account.login}
    <form
      class="pw"
      aria-label="Heslo pro propojení"
      onsubmit={(e) => {
        e.preventDefault();
        newCode();
      }}
    >
      <p class="muted small">
        Na zařízení s účtem stačí se na druhém zařízení přihlásit jménem a heslem. Když chceš přesto kód, zadej heslo k účtu.
      </p>
      <input type="text" name="username" autocomplete="username" value={account.login} readonly hidden />
      <PasswordInput id="sy-pw" name="password" label="Heslo" autocomplete="current-password" bind:value={linkPw} />
      <div class="row">
        <button class="primary" type="submit" disabled={busy || !linkPw}>Vytvořit kód</button>
        <button type="button" class="link" onclick={() => ((askPw = false), (linkPw = ''))}>Zrušit</button>
      </div>
    </form>
  {/if}

  <div class="row">
    {#if enabled}
      <button class="primary" onclick={newCode} disabled={busy}><Icon name="phone" size={18} /> Propojit další zařízení</button>
      <button onclick={syncNowClick} disabled={busy}>Synchronizovat teď</button>
    {:else}
      <button class="primary" onclick={newCode} disabled={busy}><Icon name="phone" size={18} /> Propojit s jiným zařízením</button>
      <button onclick={turnOn} disabled={busy}>Jen zálohovat na server</button>
    {/if}
    <button class="link" onclick={() => (showJoin = !showJoin)} aria-expanded={showJoin}>Mám kód z jiného zařízení</button>
  </div>

  {#if showJoin}
    <form
      class="join"
      onsubmit={(e) => {
        e.preventDefault();
        join();
      }}
    >
      <input
        bind:value={codeInput}
        maxlength="7"
        placeholder="Kód, např. K7MPQ2"
        aria-label="Kód z jiného zařízení"
        autocapitalize="characters"
        autocomplete="one-time-code"
        spellcheck="false"
      />
      <button class="primary" disabled={busy || codeInput.trim().length < 6}>Propojit</button>
    </form>
  {/if}

  {#if msg}<p class="good-text small" role="status">{msg}</p>{/if}
  {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
  {#if enabled && account.login}
    <p class="muted small">Na zařízení přihlášeném k účtu je synchronizace zapnutá vždy.</p>
  {:else if enabled}<button class="link small" onclick={turnOff}>Vypnout synchronizaci na tomto zařízení</button>{/if}
</div>

<style>
  .hint {
    background: var(--panel-2);
    border-radius: var(--radius);
    padding: 0.5rem 0.75rem;
    margin: 0.5rem 0 0;
  }
  .hint .link {
    display: inline;
    min-block-size: 0;
    min-inline-size: 0;
    padding: 0;
    font-size: inherit;
  }
  .code-box {
    background: var(--panel-2);
    border-radius: var(--radius);
    padding: 0.6rem 0.9rem;
    margin-top: 0.5rem;
  }
  .code-box p {
    margin: 0.3rem 0;
  }
  .code {
    font-size: var(--fs-xl);
    font-weight: 700;
    letter-spacing: 0.25em;
    font-variant-numeric: tabular-nums;
    text-align: center;
    color: var(--accent);
  }
  .pw {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .pw p {
    margin: 0;
  }
  .join {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.6rem;
  }
  .join input {
    flex: 1;
    min-width: 0;
    font: inherit;
    padding: 0.45rem 0.7rem;
    border-radius: 8px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
</style>
