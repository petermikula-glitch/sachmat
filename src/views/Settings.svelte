<script lang="ts">
  import SyncCard from '../components/SyncCard.svelte';
  import PushCard from '../components/PushCard.svelte';
  import { isIOS } from '../lib/device';
  import { settings, saveSettings } from '../lib/store.svelte';
  import { LEVELS } from '../lib/engine';
  import { checkForUpdate, updateState } from '../lib/pwa.svelte';

  const built = new Date(__BUILD_TIME__).toLocaleString('cs-CZ');

  let backupMsg = $state('');

  function exportData() {
    const data: Record<string, string> = {};
    for (const k of Object.keys(localStorage)) if (k.startsWith('sachmat.')) data[k] = localStorage.getItem(k)!;
    const blob = new Blob([JSON.stringify({ app: 'sachmat', version: __APP_VERSION__, exported: new Date().toISOString(), data }, null, 1)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sachmat-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    backupMsg = 'Záloha stažena. Ulož si ji třeba na Disk nebo pošli do druhého zařízení.';
  }

  async function importData(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.app !== 'sachmat' || typeof parsed.data !== 'object') throw new Error();
      const keys = Object.keys(parsed.data).filter((k) => k.startsWith('sachmat.') && typeof parsed.data[k] === 'string');
      if (!keys.length) throw new Error();
      if (!confirm(`Nahrát zálohu z ${new Date(parsed.exported).toLocaleString('cs-CZ')}? Současná data v tomto zařízení se nahradí.`)) return;
      for (const k of Object.keys(localStorage)) if (k.startsWith('sachmat.')) localStorage.removeItem(k);
      for (const k of keys) localStorage.setItem(k, parsed.data[k]);
      location.reload();
    } catch {
      backupMsg = 'Tohle není platná záloha Šachmatu.';
    }
  }

  function resetAll() {
    if (!confirm('Smazat všechna data (postup, statistiky, rozehranou partii)?')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('sachmat.')) localStorage.removeItem(k);
    location.reload();
  }
</script>

<section class="settings">
  <h1>Nastavení</h1>

  <div class="card">
    <h2>Trenér</h2>
    <label class="field">
      Strážce pozornosti
      <select bind:value={settings.guard} onchange={saveSettings}>
        <option value="blunder">Zastavit mě u hrubých chyb</option>
        <option value="mistake">Zastavit mě i u chyb</option>
        <option value="off">Vypnuto</option>
      </select>
      <span class="muted small">Když zahraješ chybu, trenér tě zastaví a dá ti šanci tah vzít zpět.</span>
    </label>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.threatPrompt} onchange={saveSettings} />
      Upozorňovat, když soupeř něco chystá
    </label>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.evalBar} onchange={saveSettings} />
      Ukazovat ukazatel hodnocení pozice
    </label>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.squareNames} onchange={saveSettings} />
      Názvy polí na každém poli šachovnice (a1–h8)
    </label>
    <span class="muted small">Pomůže, když trenér mluví o polích. Pole v jeho radách můžeš také ťuknutím ukázat na šachovnici.</span>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.coachPopup} onchange={saveSettings} />
      Rady trenéra ve vyskakovacím okně (telefon, iPad na výšku)
    </label>
    <span class="muted small">Okno se ukáže pod šachovnicí, takže nemusíš skrolovat. Všechny rady najdeš i pod šachovnicí.</span>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.sound} onchange={saveSettings} />
      Zvuky
    </label>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.haptics} onchange={saveSettings} />
      Vibrace při tazích a chybách
    </label>
    {#if isIOS}
      <span class="muted small">Na iPhonu jen jemné ťuknutí (iOS 18 a novější) a hlavně při tvých vlastních tazích.</span>
    {/if}
    <label class="switch">
      <input type="checkbox" bind:checked={settings.keepAwake} onchange={saveSettings} />
      Nezhasínat displej během hry a tréninku
    </label>
    <label class="field">
      Výchozí síla soupeře: <strong>{LEVELS[settings.level].label}</strong>
      <span class="muted">({LEVELS[settings.level].elo})</span>
      <input type="range" min="0" max={LEVELS.length - 1} bind:value={settings.level} onchange={saveSettings} />
    </label>
  </div>

  <div class="card">
    <h2>Aplikace</h2>
    <p>Verze {__APP_VERSION__} · sestaveno {built}</p>
    <p class="muted small">
      Aplikace se aktualizuje sama: po každém otevření zkontroluje, jestli je k dispozici nová verze, a nainstaluje ji.
    </p>
    <button onclick={checkForUpdate} disabled={updateState.checking}>
      {updateState.checking ? 'Kontroluji…' : 'Zkontrolovat aktualizace'}
    </button>
    {#if updateState.message}<p class="muted small">{updateState.message}</p>{/if}
  </div>

  <div class="card">
    <h2>O aplikaci a zdroje</h2>
    <ul class="small">
      <li>Engine: <strong>Stockfish 19</strong> (WebAssembly verze stockfish.js), licence GPL-3.0.</li>
      <li>Šachovnice: <strong>chessground</strong> od Lichess, licence GPL-3.0. Figury „cburnett“ (Colin M. L. Burnett).</li>
      <li>Pravidla a notace: <strong>chess.js</strong>, licence BSD-2.</li>
      <li>Vyhodnocení tahů používá stejné prahy šance na výhru jako Lichess.</li>
      <li>Texty v knížce jsou původní. Vycházejí z klasické šachové literatury, která je volným dílem (Capablanca, Lasker, Nimcovič, Steinitz).</li>
      <li>Úlohy: vlastní úvodní sada ověřená enginem Stockfish 19 a přes 5 000 úloh z otevřené databáze Lichess (licence CC0, verze z 1. 12. 2026).</li>
    </ul>
    <p class="small">
      Aplikace je open source (GPL-3.0):
      <a href="https://github.com/petermikula-glitch/sachmat" target="_blank" rel="noopener">github.com/petermikula-glitch/sachmat</a>
    </p>
  </div>

  <SyncCard />

  <PushCard reminders />

  <div class="card">
    <h2>Záloha do souboru</h2>
    <p class="muted small">
      Postup, statistiky, Moje chyby i online přezdívka jsou uložené v tomto zařízení. Záloha je soubor, který
      můžeš nahrát v jiném telefonu nebo tabletu (pohodlnější je propojení zařízení výše). Obsahuje i klíč k tvé online přezdívce – nesdílej ho s ostatními.
    </p>
    <div class="row">
      <button onclick={exportData}>⬇ Stáhnout zálohu</button>
      <label class="button">
        ⬆ Nahrát zálohu
        <input type="file" accept="application/json,.json" onchange={importData} hidden />
      </label>
    </div>
    {#if backupMsg}<p class="small" role="status">{backupMsg}</p>{/if}
  </div>

  <div class="card danger">
    <h2>Data</h2>
    <p class="muted small">Data se ukládají v tomto zařízení (a při zapnuté synchronizaci i na serveru).</p>
    <button onclick={resetAll}>Smazat všechna data</button>
  </div>
</section>

<style>
  .settings {
    display: grid;
    gap: 1rem;
    max-width: 40rem;
    margin: 0 auto;
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1.1rem;
  }
  .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.9rem;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-block-size: 44px;
  }
  .switch input {
    width: 1.3rem;
    height: 1.3rem;
    accent-color: var(--accent);
  }
  .small {
    font-size: 0.88rem;
  }
</style>
