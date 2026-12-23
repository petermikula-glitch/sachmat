<script lang="ts">
  // Přihlášení k účtu (a „Zapomněl jsem heslo“). Používá ho karta Účet v Nastavení i úvodní průvodce.
  // Po ověření jména a hesla: případně záchranný kód (obnova), otázka „přidat, nebo nahradit“ a načtení dat účtu.
  import PasswordInput from './PasswordInput.svelte';
  import RecoveryCodeDialog from './RecoveryCodeDialog.svelte';
  import { identity } from '../../lib/online';
  import {
    login,
    recover,
    finishLogin,
    abandonSession,
    dataChoice,
    hasLocalProgress,
    normalizeLogin,
    passwordProblem,
    normalizePassword,
    type Session,
    type DataChoice,
  } from '../../lib/account.svelte';

  let { idPrefix = 'li' }: { idPrefix?: string } = $props();

  let mode = $state<'login' | 'recover'>('login');
  let name = $state('');
  let password = $state('');
  let code = $state('');
  let newPassword = $state('');
  let newPassword2 = $state('');
  let busy = $state(false);
  let err = $state('');
  let msg = $state('');
  /** ověřené přihlášení čekající na záchranný kód nebo volbu dat */
  let pending = $state<Session | null>(null);
  let showCode = $state(false);
  /** otázka, co s daty tohoto zařízení (null = žádná) */
  let choosing = $state<DataChoice | null>(null);
  /** hráč a účet, které jsou teď na zařízení (pro text otázky) */
  let prev = $state<{ name: string; login?: string } | null>(null);
  let progress = $state(false);

  async function done(s: Session, how: 'merge' | 'replace') {
    choosing = null;
    busy = true;
    msg = 'Přihlášeno! Načítám data z účtu…';
    try {
      await finishLogin(s, how);
    } catch (e) {
      busy = false;
      msg = '';
      err = (e as Error).message;
    }
  }

  /** Po ověření: stejný hráč → sloučit; prázdné zařízení → vzít data z účtu; jinak se zeptat (viz dataChoice). */
  function proceed(s: Session) {
    const kind = dataChoice(s);
    if (kind === 'same') return done(s, 'merge');
    if (kind === 'empty') return done(s, 'replace');
    const me = identity();
    prev = me ? { name: me.name, login: me.login } : null;
    progress = hasLocalProgress();
    pending = s;
    choosing = kind;
    busy = false;
  }

  async function submitLogin(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    if (!name.trim() || !password) {
      err = 'Zadej jméno i heslo.';
      return;
    }
    busy = true;
    try {
      const s = await login(name, password);
      await proceed(s);
    } catch (e) {
      err = (e as Error).message;
      busy = false;
    }
  }

  async function submitRecover(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    const problem = passwordProblem(normalizePassword(newPassword), normalizeLogin(name));
    if (!name.trim() || !code.trim()) err = 'Zadej jméno účtu a záchranný kód.';
    else if (problem) err = problem;
    else if (newPassword !== newPassword2) err = 'Hesla se neshodují.';
    if (err) return;
    busy = true;
    try {
      pending = await recover(name, code, newPassword);
      showCode = true;
    } catch (e) {
      err = (e as Error).message;
    }
    busy = false;
  }

  async function cancelChoice() {
    const s = pending;
    choosing = null;
    pending = null;
    if (s) await abandonSession(s);
  }
</script>

{#if choosing && pending}
  {@const acc = pending.login}
  <div class="choice" role="group" aria-labelledby="{idPrefix}-choice-h">
    {#if choosing === 'other-login'}
      <h3 id="{idPrefix}-choice-h">Na tomto zařízení jsou data jiného účtu{prev?.login ? ` („${prev.login}“)` : ''}.</h3>
      <p>
        Do účtu „{acc}“ se přidat nedají. Po přihlášení se z tohoto zařízení smažou a načtou se data účtu „{acc}“. V původním
        účtu zůstává to, co se do něj stihlo uložit.
      </p>
      <button class="primary" onclick={() => pending && done(pending, 'replace')}>Nahradit daty z účtu</button>
    {:else}
      {#if choosing === 'anon'}
        <h3 id="{idPrefix}-choice-h">Na tomto zařízení hraješ bez účtu jako „{prev?.name}“.</h3>
        <p class="warn">
          Po přihlášení k účtu „{acc}“ se toto zařízení přepne na hráče z účtu. <strong>Online partie, rating, přátelé a turnaje</strong>
          hráče „{prev?.name}“ se do účtu přenést nedají – tady je už neuvidíš.
        </p>
        {#if progress}
          <p>Tréninková data z tohoto zařízení (úlohy, Moje chyby, statistiky, lekce) můžeš přidat do účtu, nebo je nahradit daty z účtu.</p>
        {/if}
      {:else}
        <h3 id="{idPrefix}-choice-h">Na tomto zařízení už jsou nějaká data.</h3>
        <p>Přidat je do účtu, nebo je nahradit daty z účtu?</p>
      {/if}
      {#if choosing === 'local' || progress}
        <button class="primary" onclick={() => pending && done(pending, 'merge')}>Přidat do účtu</button>
        <p class="muted small">
          Moje chyby, partie a lekce z tohoto zařízení se spojí s tím, co už je v účtu, a počty (vyřešené úlohy, odehrané partie…) se
          k účtu přičtou.
        </p>
        <button onclick={() => pending && done(pending, 'replace')}>Nahradit daty z účtu</button>
        <p class="muted small">Data z tohoto zařízení se smažou a uvidíš jen to, co je v účtu.</p>
      {:else}
        <button class="primary" onclick={() => pending && done(pending, 'replace')}>Přihlásit se k účtu „{acc}“</button>
      {/if}
    {/if}
    <button class="link" onclick={cancelChoice}>Zrušit přihlášení</button>
  </div>
{:else if mode === 'login'}
  <form class="acc-form" onsubmit={submitLogin} aria-label="Přihlásit se">
    <div class="field">
      <label for="{idPrefix}-name">Jméno účtu</label>
      <input
        id="{idPrefix}-name"
        name="username"
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
        maxlength="40"
        required
        bind:value={name}
      />
    </div>
    <PasswordInput id="{idPrefix}-pw" name="password" label="Heslo" autocomplete="current-password" bind:value={password} />
    <div class="row">
      <button class="primary" type="submit" disabled={busy}>{busy ? 'Přihlašuji…' : 'Přihlásit se'}</button>
      <button
        type="button"
        class="link"
        onclick={() => {
          mode = 'recover';
          err = '';
        }}>Zapomněl jsem heslo</button
      >
    </div>
  </form>
{:else}
  <form class="acc-form" onsubmit={submitRecover} aria-label="Obnovit heslo">
    <p class="muted small">Zadej jméno účtu a záchranný kód, který ses dozvěděl při zakládání účtu. Pak si zvol nové heslo.</p>
    <div class="field">
      <label for="{idPrefix}-rname">Jméno účtu</label>
      <input
        id="{idPrefix}-rname"
        name="username"
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
        maxlength="40"
        required
        bind:value={name}
      />
    </div>
    <div class="field">
      <label for="{idPrefix}-code">Záchranný kód</label>
      <input
        id="{idPrefix}-code"
        name="recovery-code"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        maxlength="40"
        placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
        required
        bind:value={code}
      />
    </div>
    <PasswordInput id="{idPrefix}-npw" name="new-password" label="Nové heslo" autocomplete="new-password" bind:value={newPassword} />
    <PasswordInput id="{idPrefix}-npw2" name="new-password-2" label="Nové heslo znovu" autocomplete="new-password" bind:value={newPassword2} />
    <div class="row">
      <button class="primary" type="submit" disabled={busy}>{busy ? 'Ověřuji…' : 'Nastavit nové heslo'}</button>
      <button
        type="button"
        class="link"
        onclick={() => {
          mode = 'login';
          err = '';
        }}>Zpět na přihlášení</button
      >
    </div>
  </form>
{/if}

{#if msg}<p class="good-text small" role="status">{msg}</p>{/if}
{#if err}<p class="bad-text small" role="alert">{err}</p>{/if}

{#if showCode && pending}
  <RecoveryCodeDialog
    login={pending.login}
    code={pending.recoveryCode ?? ''}
    note="Heslo je změněné a všechna ostatní zařízení jsou odhlášená – přihlas se na nich novým heslem."
    onDone={() => {
      showCode = false;
      if (pending) void proceed(pending);
    }}
  />
{/if}

<style>
  .acc-form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
    margin-top: 0.6rem;
  }
  .acc-form p {
    margin: 0;
  }
  .acc-form .row {
    margin-top: 0.2rem;
  }
  .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
  }
  .field label {
    font-weight: 600;
    font-size: var(--fs-base);
  }
  .choice {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    margin-top: 0.6rem;
    padding: 0.8rem 0.9rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .choice h3 {
    margin: 0;
    font-size: var(--fs-base);
  }
  .choice p {
    margin: 0 0 0.3rem;
  }
  .choice .warn {
    border-left: 3px solid var(--bad, #c0392b);
    padding-left: 0.6rem;
  }
  .choice button:not(.link) {
    justify-self: start;
  }
</style>
