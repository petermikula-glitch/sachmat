<script lang="ts">
  // Smazání účtu (karta Účet): co se smaže, potvrzení napsáním jména účtu a heslo. Nejde to vrátit.
  import PasswordInput from './PasswordInput.svelte';
  import { deleteAccount, normalizeLogin } from '../../lib/account.svelte';

  let { login, onClose }: { login: string; onClose: () => void } = $props();

  let typed = $state('');
  let pw = $state('');
  let busy = $state(false);
  let err = $state('');
  const ready = $derived(normalizeLogin(typed) === login && pw.length > 0);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!ready) return;
    busy = true;
    err = '';
    try {
      await deleteAccount(typed, pw);
    } catch (e) {
      err = (e as Error).message;
      busy = false;
    }
  }
</script>

<form class="del" onsubmit={submit} aria-label="Smazat účet">
  <p class="warn"><strong>Smaže účet i všechna data na serveru. Nejde to vrátit.</strong></p>
  <ul class="small">
    <li>Zmizí postup, statistiky, nastavení i Moje chyby uložené v účtu a všechna přihlášená zařízení se odhlásí.</li>
    <li>Rozehrané online partie se vzdají. Dohrané partie zůstanou soupeřům v historii pod jménem „Smazaný hráč“.</li>
    <li>Z tohoto zařízení se smažou všechna data aplikace. Na ostatních zařízeních data zůstanou, dokud je nesmažeš tam.</li>
  </ul>
  <div class="field">
    <label for="del-login">Pro potvrzení napiš jméno účtu: <strong>{login}</strong></label>
    <input id="del-login" name="confirm-login" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" bind:value={typed} />
  </div>
  <input type="text" name="username" autocomplete="username" value={login} readonly hidden />
  <PasswordInput id="del-pw" name="password" label="Heslo" autocomplete="current-password" bind:value={pw} />
  <div class="row">
    <button class="danger-btn" type="submit" disabled={!ready || busy}>{busy ? 'Mažu…' : 'Smazat účet natrvalo'}</button>
    <button type="button" class="link" onclick={onClose} disabled={busy}>Zrušit</button>
  </div>
  {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
</form>

<style>
  .del {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
    margin-top: 0.7rem;
    padding: 0.75rem 0.85rem;
    border-radius: var(--radius);
    background: var(--panel-2);
    border-left: 3px solid var(--bad);
  }
  .del p,
  .del ul {
    margin: 0;
  }
  .del ul {
    padding-left: 1.1rem;
    display: grid;
    gap: 0.3rem;
    line-height: 1.4;
  }
  .warn {
    color: var(--bad);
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
  .danger-btn {
    border-color: var(--bad);
    color: var(--bad);
    font-weight: 600;
  }
  .danger-btn:disabled {
    opacity: 0.55;
  }
</style>
