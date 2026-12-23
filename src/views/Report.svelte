<script lang="ts">
  // „Nahlásit problém“: popis od hráče + technické údaje potřebné k zopakování chyby.
  import { sendReport, reportDetail, lastScreens } from '../lib/report';

  const DRAFT = 'sachmat.reportDraft';
  let text = $state(localStorage.getItem(DRAFT) ?? '');
  let busy = $state(false);
  let error = $state('');
  let sent = $state(false);
  let showDetail = $state(false);
  const screens = lastScreens();
  /** obrazovka, na které hráč byl, než přišel sem */
  const from = screens.at(-1) ?? 'domů';
  const detail = $derived(showDetail ? JSON.stringify(reportDetail(), null, 1) : '');

  $effect(() => {
    try {
      if (text) localStorage.setItem(DRAFT, text);
      else localStorage.removeItem(DRAFT);
    } catch {
      /* koncept se neuloží, nevadí */
    }
  });

  async function send() {
    if (text.trim().length < 3 || busy) return;
    busy = true;
    error = '';
    try {
      await sendReport(text.trim(), from);
      sent = true;
      text = '';
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<section class="narrow">
  <a class="back" href="#/nastaveni">← Nastavení</a>
  <h1>Nahlásit problém</h1>
  {#if sent}
    <div class="card">
      <h2>Díky, hlášení dorazilo</h2>
      <p>Podívám se na to. Když si vzpomeneš na další podrobnost, klidně pošli další hlášení.</p>
      <a class="button primary" href="#/">Zpět do aplikace</a>
    </div>
  {:else}
    <div class="card">
      <p>
        Napiš, co se stalo a co jsi čekal. Stačí pár slov – třeba „v úloze se nedalo táhnout“ nebo „po partii se neukázalo hodnocení“.
      </p>
      <label class="lbl" for="report-text">Co se stalo?</label>
      <textarea id="report-text" bind:value={text} rows="6" maxlength="2000" placeholder="Popiš problém…"></textarea>
      <p class="muted small">
        K hlášení se přibalí: obrazovka, odkud jsi přišel (<strong>{from}</strong>), verze aplikace, typ zařízení a prohlížeče, rozehraná pozice
        partie, nastavení vzhledu a hry a poslední chyby aplikace. Neposílá se jméno, přezdívka ani žádný přístupový kód.
      </p>
      <button class="link" onclick={() => (showDetail = !showDetail)} aria-expanded={showDetail}>
        {showDetail ? 'Skrýt přesný obsah' : 'Ukázat přesně, co se odešle'}
      </button>
      {#if showDetail}<pre class="detail">{detail}</pre>{/if}
      {#if error}<p class="bad-text" role="alert">{error}</p>{/if}
      <div class="row">
        <button class="primary" disabled={busy || text.trim().length < 3} onclick={send}>{busy ? 'Odesílám…' : 'Odeslat hlášení'}</button>
      </div>
    </div>
  {/if}
</section>

<style>
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    padding: 0.6rem 0.7rem;
    border-radius: 0.6rem;
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--text);
    resize: vertical;
  }
  .lbl {
    display: block;
    font-weight: 600;
    margin: 0.6rem 0 0.3rem;
  }
  .detail {
    max-height: 16rem;
    overflow: auto;
    font-size: var(--fs-xs);
    padding: 0.6rem;
    border-radius: 0.6rem;
    background: var(--bg);
    border: 1px solid var(--line);
    white-space: pre-wrap;
    word-break: break-word;
  }
  .row {
    margin-top: 0.8rem;
  }
</style>
