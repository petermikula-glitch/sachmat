<script lang="ts">
  // Správa hráčů (#/sprava) – není odkázaná z aplikace; jen pro správce s klíčem ADMIN_KEY.
  // Přehled počtů, hledání účtů a akce: obnovit heslo (dočasné heslo + nový záchranný kód), odhlásit zařízení, smazat účet.
  import { onMount } from 'svelte';
  import PasswordInput from '../components/account/PasswordInput.svelte';
  import { admin, adminKey, setAdminKey, adminError, ACTION_TEXT, type AdminStats, type AdminAccount, type AdminLogEntry } from '../lib/admin';
  import { czDate, seenText } from '../lib/devices';
  import { normalizeLogin } from '../lib/accountRules';

  let key = $state(adminKey());
  let keyInput = $state('');
  let err = $state('');
  let msg = $state('');
  let busy = $state(false);

  let stats = $state<AdminStats | null>(null);
  let q = $state('');
  let page = $state(0);
  let list = $state<{ accounts: AdminAccount[]; total: number; pageSize: number } | null>(null);
  let log = $state<AdminLogEntry[]>([]);
  /** otevřená akce u účtu */
  let action = $state<{ id: string; kind: 'reset' | 'logout' | 'delete' } | null>(null);
  let confirmLogin = $state('');
  /** výsledek obnovy hesla – ukáže se jen jednou */
  let reset = $state<{ login: string; tempPassword: string; recoveryCode: string } | null>(null);

  async function guard(fn: () => Promise<void>) {
    busy = true;
    err = '';
    try {
      await fn();
    } catch (e) {
      err = adminError(e);
      // špatný klíč (nebo vypnutá správa): zapomenout a zeptat se znovu
      if (/klíč|zapnutá/.test(err)) {
        setAdminKey('');
        key = '';
      }
    }
    busy = false;
  }

  async function loadAll() {
    const [s, l, lg] = await Promise.all([admin.stats(), admin.accounts(q, page), admin.log()]);
    stats = s;
    list = l;
    log = lg;
  }

  onMount(() => {
    if (key) void guard(loadAll);
  });

  const enter = (e: SubmitEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setAdminKey(keyInput.trim());
    key = keyInput.trim();
    keyInput = '';
    return guard(loadAll);
  };

  function leave() {
    setAdminKey('');
    key = '';
    stats = null;
    list = null;
    log = [];
    reset = null;
    msg = '';
  }

  const search = (e?: SubmitEvent) => {
    e?.preventDefault();
    page = 0;
    return guard(async () => {
      list = await admin.accounts(q, page);
    });
  };

  const goPage = (d: number) => {
    page = Math.max(0, page + d);
    return guard(async () => {
      list = await admin.accounts(q, page);
    });
  };

  function open(id: string, kind: 'reset' | 'logout' | 'delete') {
    action = action?.id === id && action.kind === kind ? null : { id, kind };
    confirmLogin = '';
    msg = '';
    err = '';
  }

  const run = (a: AdminAccount) =>
    guard(async () => {
      const kind = action?.kind;
      if (kind === 'reset') reset = await admin.resetPassword(a.id);
      else if (kind === 'logout') {
        await admin.logoutAll(a.id);
        msg = `Všechna zařízení účtu „${a.login}“ jsou odhlášená.`;
      } else if (kind === 'delete') {
        await admin.remove(a.id, confirmLogin);
        msg = `Účet „${a.login}“ je smazaný.`;
      }
      action = null;
      await loadAll();
    });

  const pages = $derived(list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1);
</script>

<section class="admin">
  <h1>Správa hráčů</h1>

  {#if !key}
    <form class="card keyform" onsubmit={enter} aria-label="Klíč správce">
      <p class="muted small">
        Jen pro správce aplikace. Klíč je v nastavení serveru (proměnná ADMIN_KEY). Zůstane jen v této záložce – po jejím
        zavření se zapomene.
      </p>
      <PasswordInput id="adm-key" name="admin-key" label="Klíč správce" autocomplete="current-password" bind:value={keyInput} />
      <div class="row"><button class="primary" type="submit" disabled={busy}>Pokračovat</button></div>
      {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
    </form>
  {:else}
    <div class="row top">
      <button class="link" onclick={() => guard(loadAll)} disabled={busy}>Načíst znovu</button>
      <button class="link" onclick={leave}>Zapomenout klíč</button>
    </div>

    {#if stats}
      <div class="stats" aria-label="Přehled">
        <div class="stat"><strong>{stats.players}</strong><span>hráčů</span></div>
        <div class="stat"><strong>{stats.accounts}</strong><span>s účtem</span></div>
        <div class="stat"><strong>{stats.active7}</strong><span>aktivních za 7 dní</span></div>
        <div class="stat"><strong>{stats.active30}</strong><span>aktivních za 30 dní</span></div>
        <div class="stat"><strong>{stats.devices}</strong><span>přihlášených zařízení</span></div>
        <div class="stat"><strong>{stats.deleted}</strong><span>smazaných (v historii soupeřů)</span></div>
      </div>
    {/if}

    {#if reset}
      <div class="card reset" role="dialog" aria-label="Nové údaje k účtu">
        <h2>Údaje pro „{reset.login}“</h2>
        <p class="small">Předej je hráči osobně. <strong>Ukazují se jen teď</strong> – nikde uložené nejsou.</p>
        <dl>
          <dt>Dočasné heslo</dt>
          <dd><code class="secret">{reset.tempPassword}</code></dd>
          <dt>Nový záchranný kód</dt>
          <dd><code class="secret">{reset.recoveryCode}</code></dd>
        </dl>
        <p class="muted small">
          Dočasné heslo platí na jedno přihlášení a nejvýš 72 hodin; aplikace pak hráče požádá o vlastní heslo a dá mu
          i nový záchranný kód (tento pak přestane platit). Všechna jeho zařízení jsou odhlášená.
        </p>
        <div class="row"><button class="primary" onclick={() => (reset = null)}>Hotovo, předal jsem je</button></div>
      </div>
    {/if}

    <div class="card">
      <h2>Účty</h2>
      <form class="search" onsubmit={search} role="search">
        <label class="sr" for="adm-q">Hledat jméno účtu nebo přezdívku</label>
        <input id="adm-q" type="search" placeholder="Jméno účtu nebo přezdívka" autocomplete="off" bind:value={q} />
        <button type="submit" disabled={busy}>Hledat</button>
      </form>
      {#if msg}<p class="good-text small" role="status">{msg}</p>{/if}
      {#if err}<p class="bad-text small" role="alert">{err}</p>{/if}
      {#if list}
        {#if list.accounts.length}
          <ul class="accounts">
            {#each list.accounts as a (a.id)}
              <li>
                <div class="who">
                  <strong class="login">{a.login}</strong>
                  <span class="muted small">přezdívka „{a.name}“</span>
                  {#if a.mustChangePassword}<span class="chip warn">čeká na vlastní heslo</span>{/if}
                </div>
                <div class="muted small">
                  založen {czDate(a.createdAt)} · {seenText(a.lastSeen)} · zařízení: {a.devices}
                </div>
                <div class="row actions">
                  <button class="small-btn" onclick={() => open(a.id, 'reset')} aria-expanded={action?.id === a.id && action.kind === 'reset'}
                    >Obnovit heslo</button
                  >
                  <button class="small-btn" onclick={() => open(a.id, 'logout')} aria-expanded={action?.id === a.id && action.kind === 'logout'}
                    >Odhlásit všechna zařízení</button
                  >
                  <button
                    class="small-btn danger-btn"
                    onclick={() => open(a.id, 'delete')}
                    aria-expanded={action?.id === a.id && action.kind === 'delete'}>Smazat účet</button
                  >
                </div>
                {#if action?.id === a.id}
                  <div class="confirm" role="group" aria-label="Potvrzení">
                    {#if action.kind === 'reset'}
                      <p class="small">
                        Hráč dostane dočasné heslo a nový záchranný kód (starý přestane platit). Všechna jeho zařízení se odhlásí.
                      </p>
                      <div class="row"><button class="primary" onclick={() => run(a)} disabled={busy}>Vytvořit dočasné heslo</button></div>
                    {:else if action.kind === 'logout'}
                      <p class="small">Všechna zařízení účtu „{a.login}“ se odhlásí. Data v účtu zůstanou, přihlásit se půjde znovu.</p>
                      <div class="row"><button class="primary" onclick={() => run(a)} disabled={busy}>Odhlásit všechna zařízení</button></div>
                    {:else}
                      <p class="small bad-text">
                        Smaže účet i všechna data na serveru. Nejde to vrátit. Dohrané partie zůstanou soupeřům jako „Smazaný hráč“.
                      </p>
                      <label class="small" for="adm-del-{a.id}">Pro potvrzení napiš jméno účtu: <strong>{a.login}</strong></label>
                      <input id="adm-del-{a.id}" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={confirmLogin} />
                      <div class="row">
                        <button class="danger-btn" onclick={() => run(a)} disabled={busy || normalizeLogin(confirmLogin) !== a.login}
                          >Smazat účet natrvalo</button
                        >
                      </div>
                    {/if}
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
          <div class="row pager">
            <button class="small-btn" onclick={() => goPage(-1)} disabled={busy || page === 0}>← Předchozí</button>
            <span class="muted small">stránka {page + 1} z {pages} · {list.total} účtů</span>
            <button class="small-btn" onclick={() => goPage(1)} disabled={busy || page + 1 >= pages}>Další →</button>
          </div>
        {:else}
          <p class="muted small">{q ? 'Nic nenalezeno.' : 'Zatím žádné účty.'}</p>
        {/if}
      {:else if busy}
        <p class="muted small">Načítám…</p>
      {/if}
    </div>

    {#if log.length}
      <div class="card">
        <h2>Poslední akce správce</h2>
        <ul class="log">
          {#each log as l, i (i)}
            <li class="small">
              <span class="muted">{new Date(l.at).toLocaleString('cs-CZ')}</span> · {ACTION_TEXT[l.action] ?? l.action} ·
              {l.login ? `„${l.login}“` : 'smazaný účet'} <span class="muted">· správce {l.who}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  {/if}
</section>

<style>
  .admin {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    max-width: 40rem;
    margin: 0 auto;
  }
  .keyform {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
  }
  .keyform p {
    margin: 0;
  }
  .top {
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 1rem;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 0.5rem;
  }
  .stat {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.1rem;
    padding: 0.6rem 0.75rem;
    border-radius: var(--radius);
    background: var(--panel);
    box-shadow: var(--shadow-sm);
  }
  .stat strong {
    font-size: var(--fs-lg);
    font-family: var(--font-display);
  }
  .stat span {
    color: var(--muted);
    font-size: var(--fs-sm);
    line-height: 1.25;
  }
  .search {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
  }
  .search input {
    flex: 1;
    min-width: 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .accounts,
  .log {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .accounts li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
    padding: 0.65rem 0.75rem;
    border-radius: var(--radius);
    background: var(--panel-2);
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
  }
  .login {
    color: var(--accent);
    overflow-wrap: anywhere;
  }
  .chip.warn {
    font-size: var(--fs-xs);
    padding: 0.05rem 0.5rem;
    color: var(--warn);
    border: 1px solid var(--warn);
    background: transparent;
  }
  .actions {
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .small-btn {
    min-height: 36px;
    padding: 0.2rem 0.7rem;
    font-size: var(--fs-sm);
  }
  .danger-btn {
    border-color: var(--bad);
    color: var(--bad);
  }
  .danger-btn:disabled {
    opacity: 0.55;
  }
  .confirm {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    padding: 0.6rem 0.7rem;
    border-radius: 10px;
    background: var(--panel);
  }
  .confirm p {
    margin: 0;
  }
  .pager {
    justify-content: space-between;
    align-items: center;
    margin-top: 0.7rem;
    gap: 0.4rem;
  }
  .reset {
    border-left: 4px solid var(--warn);
  }
  .reset h2 {
    margin-top: 0;
  }
  .reset dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    margin: 0.6rem 0;
  }
  .reset dt {
    font-weight: 600;
    font-size: var(--fs-sm);
  }
  .reset dd {
    margin: 0 0 0.4rem;
  }
  .secret {
    font-size: var(--fs-md);
    letter-spacing: 0.04em;
    padding: 0.2rem 0.5rem;
    border-radius: 6px;
    background: var(--panel-2);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .log li {
    line-height: 1.4;
  }
</style>
