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
    needsDataChoice,
    normalizeLogin,
    passwordProblem,
    normalizePassword,
    type Session,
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
  let choosing = $state(false);

  async function done(s: Session, how: 'merge' | 'replace') {
    choosing = false;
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

  /** Po ověření: stejný hráč → sloučit; jinak data tady → zeptat se; prázdné zařízení → vzít data z účtu. */
  function proceed(s: Session) {
    if (identity()?.id === s.id) return done(s, 'merge');
    if (needsDataChoice(s)) {
      pending = s;
      choosing = true;
      busy = false;
      return;
    }
    return done(s, 'replace');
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
    choosing = false;
    pending = null;
    if (s) await abandonSession(s);
  }
</script>

{#if choosing && pending}
  <div class="choice" role="group" aria-labelledby="{idPrefix}-choice-h">
    <h3 id="{idPrefix}-choice-h">Na tomto zařízení už jsou nějaká data.</h3>
    <p>Přidat je do účtu, nebo je nahradit daty z účtu?</p>
    <button class="primary" onclick={() => pending && done(pending, 'merge')}>
      Přidat do účtu
    </button>
    <p class="muted small">Partie, úlohy a statistiky z tohoto zařízení se spojí s tím, co už je v účtu.</p>
    <button onclick={() => pending && done(pending, 'replace')}>Nahradit daty z účtu</button>
    <p class="muted small">Data z tohoto zařízení se smažou a uvidíš jen to, co je v účtu.</p>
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
    font-size: 0.92rem;
  }
  .choice {
    display: grid;
    gap: 0.4rem;
    margin-top: 0.6rem;
    padding: 0.8rem 0.9rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .choice h3 {
    margin: 0;
    font-size: 1rem;
  }
  .choice p {
    margin: 0 0 0.3rem;
  }
  .choice button:not(.link) {
    justify-self: start;
  }
</style>
