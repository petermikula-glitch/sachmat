<script lang="ts">
  // Zkouška zařízení: jedním ťuknutím ověří, co tady funguje, a výsledek jde poslat jako hlášení.
  import { onDestroy } from 'svelte';
  import { runCheck, summarize, STATUS_ICON, type Check, type CheckResult } from '../lib/devicecheck';
  import { engine } from '../lib/engine';
  import { storageEstimate, listSnapshots } from '../lib/kv';
  import { isStandalone } from '../lib/device';
  import { readStartTimes, startSummary, startText, START_SLOW_MS } from '../lib/startTimes';
  import { pushState } from '../lib/online';
  import { tbProbe } from '../lib/tablebase';
  import { sendReport } from '../lib/report';
  import { MAIA_DOWNLOAD_MB } from '../lib/maia';
  import { maiaFailKind, maiaFailText } from '../lib/maiaFail';

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const mb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1024 / 1024))} MB`);

  let results = $state<CheckResult[]>([]);
  let running = $state(false);
  let current = $state('');
  let withMaia = $state(false);
  let sent = $state(false);
  let sending = $state(false);
  let error = $state('');

  const maia = () => import('../lib/maia');

  const CHECKS: Check[] = [
    {
      id: 'app',
      label: 'Aplikace',
      run: async () => {
        const installed = isStandalone();
        const sw = !!navigator.serviceWorker?.controller;
        return {
          status: sw ? 'ok' : 'warn',
          detail: `Verze ${__APP_VERSION__}. ${installed ? 'Běží jako aplikace z plochy.' : 'Běží v prohlížeči (není přidaná na plochu).'} ${sw ? 'Funguje i bez připojení.' : 'Režim bez připojení zatím není připravený – zkus aplikaci zavřít a otevřít znovu.'}`,
        };
      },
    },
    {
      id: 'start',
      label: 'Rychlost spouštění',
      run: async () => {
        const s = startSummary(readStartTimes());
        if (!s) return { status: 'warn', detail: 'Zatím nezměřeno – zavři aplikaci, otevři ji znovu a zkoušku zopakuj.' };
        return {
          status: s.usual > START_SLOW_MS ? 'warn' : 'ok',
          detail: `${startText(s)}${s.usual > START_SLOW_MS ? ' To je pomalé – pošli výsledek, podívám se na to.' : ''}`,
        };
      },
    },
    {
      id: 'storage',
      label: 'Ukládání dat',
      run: async () => {
        const est = await storageEstimate();
        const snaps = await listSnapshots();
        let idb = false;
        try {
          idb = !!(await indexedDB.databases?.())?.some((d) => d.name === 'sachmat');
        } catch {
          idb = false;
        }
        const parts = [idb ? 'Velké úložiště (IndexedDB) funguje.' : 'Velké úložiště není dostupné – data jsou jen v malém úložišti prohlížeče.'];
        if (est) parts.push(`Zabráno ${mb(est.usage)} z ${mb(est.quota)}. ${est.persisted ? 'Úložiště je trvalé.' : 'Prohlížeč ho může po delší době smazat – přidej aplikaci na plochu a propoj zařízení.'}`);
        parts.push(snaps.length ? `Automatické zálohy: ${snaps.length}.` : 'Automatická záloha ještě nevznikla.');
        return { status: !idb ? 'warn' : est && !est.persisted ? 'warn' : 'ok', detail: parts.join(' ') };
      },
    },
    {
      id: 'engine',
      label: 'Šachový motor',
      run: async () => {
        const t = Date.now();
        const a = await engine.analyse(START, { depth: 12, movetime: 4000 });
        const ms = Date.now() - t;
        if (!a.bestmove) return { status: 'fail', detail: 'Motor neodpověděl tahem.', ms };
        return {
          status: ms > 8000 ? 'warn' : 'ok',
          detail: `Rozbor výchozí pozice za ${(ms / 1000).toFixed(1).replace('.', ',')} s, vláken: ${engine.threads}${globalThis.crossOriginIsolated ? '' : ' (víc vláken prohlížeč nepovolil)'}.`,
          ms,
        };
      },
    },
    {
      id: 'maia',
      label: 'Soupeř Maia',
      run: async () => {
        const m = await maia();
        const before = m.maiaState();
        if (before.status === 'unsupported') return { status: 'fail', detail: 'Tento prohlížeč Maiu nespustí. V partii za ni hraje běžný soupeř.' };
        if (!withMaia && before.status !== 'ready') return { status: 'skip', detail: `Nezkoušeno – stáhlo by se asi ${MAIA_DOWNLOAD_MB} MB. Zaškrtni „Vyzkoušet i Maiu“ a spusť zkoušku znovu.` };
        const t = Date.now();
        try {
          await m.loadMaia(true);
        } catch (e) {
          // technický důvod zůstane v závorce – podle něj se dá chyba opravit
          const err = m.maiaState().error ?? (e as Error).message;
          return { status: 'fail', detail: `${maiaFailText(maiaFailKind(err), 'opponent')} (${err})`, ms: Date.now() - t };
        }
        const loadMs = Date.now() - t;
        const p = await m.maiaPolicy(START, 1500);
        const top = [...p.policy].sort((x, y) => y.p - x.p)[0];
        return {
          status: loadMs > 8000 ? 'warn' : 'ok',
          detail: `Načtení ${(loadMs / 1000).toFixed(1).replace('.', ',')} s${m.maiaState().cached ? ' (z paměti zařízení)' : ' (staženo)'}, tah za ${Math.round(p.ms)} ms${top ? `, nejčastější první tah ${top.uci}` : ''}.${loadMs > 8000 ? ' Načítání je pomalé – první tah partie může zahrát běžný soupeř.' : ''}`,
          ms: loadMs,
        };
      },
    },
    {
      id: 'push',
      label: 'Upozornění',
      run: async () => {
        const s = await pushState();
        const text: Record<string, [CheckResult['status'], string]> = {
          unsupported: ['warn', 'Tento prohlížeč upozornění neumí.'],
          'needs-install': ['warn', 'Na iPhonu a iPadu fungují upozornění jen z aplikace přidané na plochu.'],
          denied: ['warn', 'Upozornění jsou pro aplikaci v nastavení zařízení zakázaná.'],
        };
        const hit = text[s as string];
        if (hit) return { status: hit[0], detail: hit[1] };
        return { status: 'ok', detail: s === 'on' ? 'Zapnutá.' : 'Dostupná (zapneš je v Nastavení nebo v Online).' };
      },
    },
    {
      id: 'extras',
      label: 'Číslo na ikoně a displej',
      run: async () => {
        const badge = 'setAppBadge' in navigator;
        const wake = 'wakeLock' in navigator;
        return {
          status: badge && wake ? 'ok' : 'warn',
          detail: `${badge ? 'Číslo na ikoně: ano.' : 'Číslo na ikoně: tady ne.'} ${wake ? 'Displej při partii nezhasne.' : 'Displej při partii může zhasnout.'}`,
        };
      },
    },
    {
      id: 'server',
      label: 'Server (online hra, synchronizace)',
      run: async () => {
        if (!navigator.onLine) return { status: 'skip', detail: 'Bez připojení.' };
        const t = Date.now();
        const res = await fetch('/api/ping', { cache: 'no-store' });
        const ms = Date.now() - t;
        if (!res.ok) return { status: 'fail', detail: `Server odpověděl chybou ${res.status}.`, ms };
        return { status: ms > 5000 ? 'warn' : 'ok', detail: `Odpověděl za ${(ms / 1000).toFixed(1).replace('.', ',')} s${ms > 5000 ? ' – po delší pauze se server probouzí, další dotazy budou rychlé' : ''}.`, ms };
      },
    },
    {
      id: 'tablebase',
      label: 'Databáze koncovek',
      run: async () => {
        if (!navigator.onLine) return { status: 'skip', detail: 'Bez připojení – koncovky posuzuje motor.' };
        const t = Date.now();
        const v = await tbProbe('8/8/8/4k3/8/8/8/4K2Q w - - 0 1', 6000);
        const ms = Date.now() - t;
        return v === 'win'
          ? { status: 'ok', detail: `Odpovídá (za ${(ms / 1000).toFixed(1).replace('.', ',')} s).`, ms }
          : { status: 'warn', detail: 'Neodpověděla – koncovky zatím posuzuje motor.', ms };
      },
    },
  ];

  let stopped = false;
  onDestroy(() => {
    stopped = true;
    engine.cancelAll();
  });

  async function run() {
    if (running) return;
    running = true;
    sent = false;
    error = '';
    results = [];
    for (const c of CHECKS) {
      if (stopped) return;
      current = c.label;
      results = [...results, await runCheck(c, c.id === 'maia' ? 60_000 : 30_000)];
    }
    current = '';
    running = false;
  }

  const sum = $derived(results.length === CHECKS.length ? summarize(results) : null);

  async function send() {
    if (sending || !sum) return;
    sending = true;
    error = '';
    try {
      await sendReport(`Zkouška zařízení: ${sum.text}`, 'zarizeni', { deviceCheck: $state.snapshot(results) });
      sent = true;
    } catch (e) {
      error = (e as Error).message;
    } finally {
      sending = false;
    }
  }
</script>

<section class="narrow">
  <a class="back" href="#/nastaveni">← Nastavení</a>
  <h1>Zkouška zařízení</h1>
  <div class="card">
    <p>Ověřím, co na tomhle zařízení opravdu funguje: šachový motor, ukládání, upozornění, spojení se serverem. Trvá to asi půl minuty a nic se při tom nezmění.</p>
    <label class="switch">
      <input type="checkbox" bind:checked={withMaia} disabled={running} />
      Vyzkoušet i Maiu (stáhne asi {MAIA_DOWNLOAD_MB} MB, pokud ji ještě nemáš)
    </label>
    <div class="row">
      <button class="primary" disabled={running} onclick={run}>{running ? `Zkouším: ${current}…` : results.length ? 'Spustit znovu' : 'Spustit zkoušku'}</button>
    </div>
  </div>

  {#if results.length}
    <div class="card">
      {#if sum}<h2>{sum.text}</h2>{/if}
      <ul class="checks">
        {#each results as r (r.id)}
          <li class={r.status}>
            <span class="st" aria-hidden="true">{STATUS_ICON[r.status]}</span>
            <span class="txt">
              <strong>{r.label}</strong>
              <span class="muted small">{r.detail}</span>
            </span>
          </li>
        {/each}
      </ul>
      {#if sum}
        {#if sent}
          <p class="good-text" role="status"><strong>Odesláno, díky.</strong> Podle výsledku poznám, co na tvém zařízení doladit.</p>
        {:else}
          <p class="muted small">Výsledek můžeš poslat k nahlédnutí. Odejde to, co vidíš výše, a k tomu typ zařízení a verze aplikace – žádné jméno ani kódy.</p>
          <button class="primary" disabled={sending} onclick={send}>{sending ? 'Odesílám…' : 'Poslat výsledek'}</button>
        {/if}
        {#if error}<p class="bad-text" role="alert">{error}</p>{/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .checks {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0 0.8rem;
    display: grid;
    gap: 0.7rem;
  }
  .checks li {
    display: grid;
    grid-template-columns: 1.6rem 1fr;
    gap: 0.5rem;
    align-items: start;
  }
  .txt {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.1rem;
    line-height: 1.4;
  }
  .st {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-weight: 700;
    font-size: var(--fs-sm);
    color: #1c1a17;
    background: var(--muted);
  }
  .ok .st {
    background: var(--good);
  }
  .warn .st {
    background: var(--warn);
  }
  .fail .st {
    background: var(--bad);
  }
  .row {
    margin-top: 0.7rem;
  }
</style>
