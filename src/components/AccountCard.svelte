<script lang="ts">
  import Icon from './Icon.svelte';
  // Karta „Účet“ v Nastavení: založení účtu, přihlášení a správa (heslo, záchranný kód, odhlášení).
  import { onMount } from 'svelte';
  import { kvFlush } from '../lib/kv';
  import { identity } from '../lib/online';
  import LoginPanel from './account/LoginPanel.svelte';
  import PasswordInput from './account/PasswordInput.svelte';
  import RecoveryCodeDialog from './account/RecoveryCodeDialog.svelte';
  import DeviceList from './account/DeviceList.svelte';
  import DeleteAccount from './account/DeleteAccount.svelte';
  import {
    account,
    refreshAccount,
    createAccount,
    changePassword,
    newRecoveryCode,
    logoutOthers,
    flushChanges,
    logoutHere,
    wipeHere,
    otherDevicesWarning,
    normalizeLogin,
    loginProblem,
    normalizePassword,
    passwordProblem,
  } from '../lib/account.svelte';

  onMount(() => void refreshAccount());

  /** který formulář je otevřený */
  let open = $state<'create' | 'login' | 'password' | 'code' | 'others' | 'logout' | 'wipe' | 'delete' | null>(null);
  /** po odhlášení ostatních zařízení načíst jejich seznam znovu */
  let devicesVersion = $state(0);
  // přihlášeno dočasným heslem od správce → formulář na změnu hesla rovnou otevřený
  let askedForPassword = false;
  $effect(() => {
    if (account.login && account.mustChangePassword && !askedForPassword) {
      askedForPassword = true;
      open = 'password';
    }
  });
  let busy = $state(false);
  let err = $state('');
  let msg = $state('');
  // formuláře
  let name = $state('');
  let pw = $state('');
  let pw2 = $state('');
  let current = $state('');
  /** změna hesla: odhlásit i ostatní zařízení (výchozí) */
  let logoutOthersToo = $state(true);
  /** po založení účtu: kolik dalších zařízení je připojeno ke stejným datům (upozornění) */
  let otherWarn = $state(0);
  /** online přezdívka (jméno účtu je jen pro přihlášení) */
  const nick = $derived(account.login ? (identity()?.name ?? '') : '');
  /** záchranný kód k zobrazení (po založení účtu nebo na vyžádání) */
  let code = $state<string | null>(null);
  /** po založení účtu přišla ze serveru novější data → po zavření kódu načíst aplikaci znovu */
  let reloadAfterCode = false;
  /** zpráva po zavření záchranného kódu (po změně dočasného hesla) */
  let afterCode = '';
  /** odhlášení: změny, které se nepodařilo odeslat (null = ještě se nezkoušelo) */
  let unsent = $state<string[] | null>(null);
  let offline = $state(false);

  function toggle(which: typeof open) {
    open = open === which ? null : which;
    err = '';
    msg = '';
    pw = '';
    pw2 = '';
    current = '';
    logoutOthersToo = true;
    unsent = null;
    offline = false;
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
    busy = false;
  }

  function newPwProblem(login: string): string | null {
    const problem = passwordProblem(normalizePassword(pw), login);
    if (problem) return problem;
    if (pw !== pw2) return 'Hesla se neshodují.';
    return null;
  }

  const create = (e: SubmitEvent) => {
    e.preventDefault();
    const login = normalizeLogin(name);
    const problem = loginProblem(login) ?? newPwProblem(login);
    if (problem) {
      err = problem;
      return;
    }
    return run(async () => {
      const r = await createAccount(name, pw);
      reloadAfterCode = r.reload;
      otherWarn = r.otherDevices;
      code = r.code;
      open = null;
      pw = pw2 = '';
    });
  };

  const savePassword = (e: SubmitEvent) => {
    e.preventDefault();
    const problem = newPwProblem(account.login ?? '');
    if (problem) {
      err = problem;
      return;
    }
    return run(async () => {
      const others = logoutOthersToo;
      const newCode = await changePassword(current, pw, others);
      open = null;
      current = pw = pw2 = '';
      if (others) otherWarn = 0;
      const done = others
        ? 'Heslo je změněné. Ostatní zařízení jsou odhlášená – přihlas se na nich novým heslem.'
        : 'Heslo je změněné. Na ostatních zařízeních zůstáváš přihlášený.';
      // po dočasném heslu od správce je i nový záchranný kód (starý znal správce) – ukáže se jako při založení účtu
      if (newCode) {
        afterCode = `${done} Záchranný kód je nový – ten od správce už neplatí.`;
        code = newCode;
      } else msg = done;
    });
  };

  const makeCode = (e: SubmitEvent) => {
    e.preventDefault();
    return run(async () => {
      code = await newRecoveryCode(current);
      open = null;
      current = '';
    });
  };

  const others = (e: SubmitEvent) => {
    e.preventDefault();
    return run(async () => {
      await logoutOthers(current);
      open = null;
      current = '';
      otherWarn = 0;
      devicesVersion++;
      msg = 'Ostatní zařízení jsou odhlášená. Přihlášené zůstává jen toto.';
    });
  };

  /** Odhlášení: nejdřív odeslat změny; když to nejde, varovat a čekat na potvrzení. */
  const logout = (force = false) =>
    run(async () => {
      if (!force) {
        msg = 'Odesílám poslední změny…';
        const left = await flushChanges();
        msg = '';
        if (left === null || left.length) {
          offline = left === null;
          unsent = left ?? [];
          return;
        }
      }
      msg = 'Odhlašuji a mažu data z tohoto zařízení…';
      await logoutHere();
    });

  const wipe = () =>
    run(async () => {
      msg = 'Mažu data z tohoto zařízení…';
      await wipeHere();
    });

  function codeDone() {
    code = null;
    if (reloadAfterCode) void kvFlush().then(() => location.reload());
    else if (afterCode) msg = afterCode;
    else msg = account.login ? 'Účet je hotový. Na jiném zařízení se přihlas stejným jménem a heslem.' : '';
    afterCode = '';
  }
</script>

<div class="card account" id="ucet">
  <h2><Icon name="user" size={18} /> Účet</h2>
  {#if account.login}
    <p>Jsi přihlášený jako <strong class="login">{account.login}</strong>.</p>
    <p class="muted small">
      Postup, statistiky i nastavení se ukládají do účtu. Na jiném zařízení se stačí přihlásit stejným jménem a heslem.
      {#if nick}Jméno účtu slouží jen k přihlášení – ostatní hráči ho nevidí. Online hraješ pod přezdívkou „{nick}“.{/if}
    </p>
    {#if otherWarn > 0}
      <p class="bad-text warn-box" role="alert">{otherDevicesWarning(otherWarn)}</p>
    {/if}
    {#if account.mustChangePassword}
      <p class="warn-box must" role="alert">
        Přihlásil ses dočasným heslem od správce. <strong>Zvol si vlastní heslo</strong> – dočasným heslem se podruhé přihlásit nepůjde.
      </p>
    {/if}
    <div class="row">
      <button onclick={() => toggle('password')} aria-expanded={open === 'password'}>Změnit heslo</button>
      <button onclick={() => toggle('code')} aria-expanded={open === 'code'}>Nový záchranný kód</button>
    </div>

    {#if open === 'password'}
      <form class="acc-form" onsubmit={savePassword} aria-label="Změnit heslo">
        <input type="text" name="username" autocomplete="username" value={account.login} readonly hidden />
        <PasswordInput
          id="ac-cur"
          name="current-password"
          label={account.mustChangePassword ? 'Dočasné heslo od správce' : 'Současné heslo'}
          autocomplete="current-password"
          bind:value={current}
        />
        <PasswordInput id="ac-new" name="new-password" label="Nové heslo" autocomplete="new-password" bind:value={pw} />
        <PasswordInput id="ac-new2" name="new-password-2" label="Nové heslo znovu" autocomplete="new-password" bind:value={pw2} />
        <label class="check"><input type="checkbox" bind:checked={logoutOthersToo} /> Odhlásit ostatní zařízení</label>
        <p class="muted small">
          {logoutOthersToo
            ? 'Všechna ostatní zařízení (i ta propojená kódem) se odhlásí a přihlásíš se na nich novým heslem. Přihlášené zůstane jen toto.'
            : 'Na ostatních zařízeních zůstaneš přihlášený.'}
        </p>
        <div class="row"><button class="primary" type="submit" disabled={busy}>Uložit nové heslo</button></div>
      </form>
    {:else if open === 'code'}
      <form class="acc-form" onsubmit={makeCode} aria-label="Nový záchranný kód">
        <p class="muted small">Dostaneš nový záchranný kód a ten starý přestane platit.</p>
        <input type="text" name="username" autocomplete="username" value={account.login} readonly hidden />
        <PasswordInput id="ac-codepw" name="password" label="Heslo" autocomplete="current-password" bind:value={current} />
        <div class="row"><button class="primary" type="submit" disabled={busy}>Vytvořit nový kód</button></div>
      </form>
    {/if}

    <h3>Přihlášená zařízení</h3>
    <DeviceList login={account.login} version={devicesVersion} />
    <div class="row devrow">
      <button onclick={() => toggle('logout')} aria-expanded={open === 'logout'}>Odhlásit se z tohoto zařízení</button>
      <button onclick={() => toggle('others')} aria-expanded={open === 'others'}>Odhlásit všechna ostatní zařízení</button>
    </div>

    {#if open === 'logout'}
      <div class="acc-form logout" role="group" aria-label="Odhlásit se z tohoto zařízení">
        <p>
          Hodí se na půjčeném nebo cizím počítači. Z tohoto zařízení se <strong>smažou všechna data aplikace</strong> (postup,
          partie, nastavení). V účtu zůstanou – po přihlášení se zase načtou.
        </p>
        {#if unsent}
          <p class="bad-text" role="alert">
            {offline
              ? 'Nepodařilo se spojit se serverem, takže poslední změny z tohoto zařízení nejsou v účtu.'
              : `Část změn se nepodařilo odeslat do účtu (${unsent.length}).`}
            Když se teď odhlásíš, o tyto změny přijdeš.
          </p>
          <div class="row">
            <button onclick={() => logout(false)} disabled={busy}>Zkusit znovu</button>
            <button class="danger-btn" onclick={() => logout(true)} disabled={busy}>Přesto odhlásit</button>
          </div>
        {:else}
          <div class="row">
            <button class="primary" onclick={() => logout(false)} disabled={busy}>Odhlásit a smazat data z tohoto zařízení</button>
          </div>
        {/if}
      </div>
    {:else if open === 'others'}
      <form class="acc-form" onsubmit={others} aria-label="Odhlásit ostatní zařízení">
        <p class="muted small">
          Všechna ostatní zařízení (i ta propojená kódem) se odhlásí. Data na nich zůstanou, ale přestanou se synchronizovat,
          dokud se tam znovu nepřihlásíš. Hodí se, když jsi zapomněl odhlásit cizí počítač.
        </p>
        <input type="text" name="username" autocomplete="username" value={account.login} readonly hidden />
        <PasswordInput id="ac-otherpw" name="password" label="Heslo" autocomplete="current-password" bind:value={current} />
        <div class="row"><button class="primary" type="submit" disabled={busy}>Odhlásit ostatní zařízení</button></div>
      </form>
    {/if}

    <h3>Smazat účet</h3>
    {#if open === 'delete'}
      <DeleteAccount login={account.login} onClose={() => toggle('delete')} />
    {:else}
      <p class="muted small">Smaže účet i všechna data na serveru. Nejde to vrátit.</p>
      <div class="row"><button class="danger-btn" onclick={() => toggle('delete')}>Smazat účet…</button></div>
    {/if}
  {:else if account.expired}
    <p class="bad-text" role="alert">
      Toto zařízení je odhlášené z účtu (třeba z jiného zařízení přes „Odhlásit všechna ostatní zařízení“). Data tady
      zůstala, ale nesynchronizují se.
    </p>
    <p class="muted small">
      Přihlas se znovu – po přihlášení ke stejnému účtu se data z tohoto zařízení spojí s účtem. K jinému účtu se nepřidají,
      ale smažou. Není to tvoje zařízení? Smaž z něj data.
    </p>
    <LoginPanel idPrefix="ac-re" />
    <div class="row">
      <button onclick={() => toggle('wipe')} aria-expanded={open === 'wipe'}>Smazat data z tohoto zařízení</button>
    </div>
    {#if open === 'wipe'}
      <div class="acc-form logout" role="group" aria-label="Smazat data z tohoto zařízení">
        <p>
          Z tohoto zařízení se <strong>smažou všechna data aplikace</strong> (postup, partie, nastavení). V účtu zůstane to, co se do
          něj stihlo uložit před odhlášením.
        </p>
        <div class="row">
          <button class="primary" onclick={wipe} disabled={busy}>Smazat data z tohoto zařízení</button>
        </div>
      </div>
    {/if}
  {:else}
    <p>S účtem si data otevřeš na jakémkoli zařízení – stačí se přihlásit jménem a heslem.</p>
    <p class="muted small">
      Účet je dobrovolný. Bez něj aplikace funguje dál, data jsou ale jen v tomto zařízení. Při založení účtu se všechno,
      co tady máš, uloží do účtu.
    </p>
    <div class="row">
      <button class:primary={open !== 'login'} onclick={() => toggle('create')} aria-expanded={open === 'create'}>Založit účet</button>
      <button class:primary={open === 'login'} onclick={() => toggle('login')} aria-expanded={open === 'login'}>Přihlásit se</button>
    </div>

    {#if open === 'create'}
      <form class="acc-form" onsubmit={create} aria-label="Založit účet">
        <div class="field">
          <label for="ac-login">Jméno</label>
          <input
            id="ac-login"
            name="username"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            maxlength="40"
            aria-describedby="ac-login-hint"
            required
            bind:value={name}
          />
          <span id="ac-login-hint" class="muted small"
            >3–30 znaků: písmena (i s háčky a čárkami), číslice a . _ - (bez mezer). Velikost písmen nehraje roli. Jméno slouží jen k
            přihlášení – soupeři online ho neuvidí.</span
          >
        </div>
        {#if account.otherDevices > 0}
          <p class="bad-text small warn-box" role="alert">{otherDevicesWarning(account.otherDevices)}</p>
        {/if}
        <PasswordInput id="ac-pw" name="new-password" label="Heslo (aspoň 8 znaků)" autocomplete="new-password" bind:value={pw} />
        <PasswordInput id="ac-pw2" name="new-password-2" label="Heslo znovu" autocomplete="new-password" bind:value={pw2} />
        <div class="row"><button class="primary" type="submit" disabled={busy}>{busy ? 'Zakládám…' : 'Založit účet'}</button></div>
      </form>
    {:else if open === 'login'}
      <LoginPanel idPrefix="ac-li" />
    {/if}
  {/if}

  {#if msg}<p class="good-text small" role="status">{msg}</p>{/if}
  {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
</div>

{#if code}
  <RecoveryCodeDialog login={account.login ?? ''} {code} note={otherWarn > 0 ? otherDevicesWarning(otherWarn) : ''} onDone={codeDone} />
{/if}

<style>
  .account p {
    line-height: 1.45;
  }
  .login {
    color: var(--accent);
  }
  h3 {
    margin: 1rem 0 0;
    font-size: var(--fs-base);
  }
  .acc-form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
    margin-top: 0.7rem;
  }
  .acc-form p {
    margin: 0;
  }
  .acc-form .row {
    margin-top: 0.2rem;
  }
  .logout {
    padding: 0.7rem 0.85rem;
    border-radius: var(--radius);
    background: var(--panel-2);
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
  .warn-box {
    border-left: 3px solid var(--bad, #c0392b);
    padding-left: 0.6rem;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    font-weight: 600;
    font-size: var(--fs-base);
  }
  .danger-btn {
    border-color: var(--bad, #c0392b);
  }
  .must {
    border-left-color: var(--warn);
    background: var(--panel-2);
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
  }
  .devrow {
    margin-top: 0.6rem;
  }
</style>
