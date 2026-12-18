<script lang="ts">
  // Návod k instalaci na iPhonu a iPadu (Safari nemá tlačítko „Nainstalovat“).
  import { isIOS, isStandalone } from '../lib/device';

  const KEY = 'sachmat.installHint';
  let hidden = $state(!isIOS || isStandalone() || Number(localStorage.getItem(KEY) ?? 0) > Date.now());

  function later() {
    localStorage.setItem(KEY, String(Date.now() + 14 * 24 * 3600_000));
    hidden = true;
  }
</script>

{#if !hidden}
  <aside class="card install" aria-labelledby="install-title">
    <h2 id="install-title">📲 Nainstaluj si Šachmat na plochu</h2>
    <p class="muted small">
      Z plochy se aplikace otevře přes celou obrazovku, funguje offline, umí upozornění na tah a Safari její data nemaže.
    </p>
    <ol>
      <li>
        Klepni na
        <svg class="ico" viewBox="0 0 24 24" aria-label="Sdílet" role="img"
          ><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg
        >
        <strong>Sdílet</strong> (v iOS 26 je pod tlačítkem <strong>⋯</strong> vedle adresy).
      </li>
      <li>Vyber <strong>Přidat na plochu</strong> (případně nejdřív <em>Zobrazit více</em>).</li>
      <li>Nech zapnuté <strong>Otevřít jako webovou aplikaci</strong> a klepni na <strong>Přidat</strong>.</li>
    </ol>
    <p class="muted small">
      Pozor: aplikace na ploše má vlastní úložiště. Pokud už tady v Safari máš postup, přenes ho v Nastavení přes
      <a href="#/nastaveni">propojení zařízení</a>.
    </p>
    <button class="link" onclick={later}>Teď ne</button>
  </aside>
{/if}

<style>
  .install {
    border: 1px solid var(--accent);
  }
  h2 {
    margin: 0 0 0.4rem;
    font-size: 1.1rem;
  }
  ol {
    margin: 0.4rem 0;
    padding-left: 1.3rem;
    display: grid;
    gap: 0.35rem;
  }
  .ico {
    width: 1.2em;
    height: 1.2em;
    vertical-align: -0.2em;
    color: var(--accent);
  }
</style>
