<script lang="ts">
  // Záchranný kód po založení účtu nebo obnově hesla: ukáže se jen jednou, zavřít jde až po „Mám ho uložený“.
  import { modal } from '../../lib/modal';
  import { recoveryFileText } from '../../lib/account.svelte';

  /** `note`: důležité upozornění pod kódem (odhlášená zařízení, další zařízení připojená k datům) */
  let { login, code, note = '', onDone }: { login: string; code: string; note?: string; onDone: () => void } = $props();
  let copied = $state(false);
  let saved = $state(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      // bez schránky (starší prohlížeč) aspoň označíme kód, ať jde zkopírovat ručně
      const el = document.querySelector('.rc-code');
      if (el) getSelection()?.selectAllChildren(el);
    }
  }

  function download() {
    const blob = new Blob([recoveryFileText(login, code)], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sachmat-zachranny-kod-${login}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    saved = true;
  }
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="rc-h" use:modal>
  <div class="dialog rc">
    <h2 id="rc-h">Tvůj záchranný kód</h2>
    <p>Když zapomeneš heslo, obnovíš ho tímto kódem. <strong>Nikde jinde uložený není</strong> – ani my ho neznáme.</p>
    <p class="rc-code" aria-label="Záchranný kód">{code}</p>
    <p class="muted small">Účet: <strong>{login}</strong></p>
    <div class="row">
      <button data-autofocus onclick={copy}>{copied ? '✓ Zkopírováno' : 'Zkopírovat'}</button>
      <button onclick={download}>{saved ? '✓ Staženo' : 'Stáhnout jako soubor'}</button>
    </div>
    <p class="muted small">Ulož si ho třeba do správce hesel, vyfoť nebo opiš na papír. Kód nikomu neposílej.</p>
    {#if note}<p class="rc-note" role="alert">{note}</p>{/if}
    <div class="row">
      <button class="primary" onclick={onDone}>Mám ho uložený</button>
    </div>
  </div>
</div>

<style>
  .rc {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .rc p {
    margin: 0;
    line-height: 1.45;
  }
  .rc .row {
    margin-top: 0;
  }
  .rc-note {
    border-left: 3px solid var(--bad, #c0392b);
    padding-left: 0.6rem;
  }
  .rc-code {
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: clamp(1.05rem, 5.2vw, 1.4rem);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-align: center;
    background: var(--panel-2);
    border-radius: 10px;
    padding: 0.7rem 0.4rem;
    color: var(--accent);
    user-select: all;
    overflow-wrap: anywhere;
  }
</style>
