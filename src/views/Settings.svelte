<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { dumpAll, replaceAll, autoSnapshot, listSnapshots, restoreSnapshot, storageEstimate, type Snapshot } from '../lib/kv';
  import { checkAiCode } from '../lib/aicoach';
  import SyncCard from '../components/SyncCard.svelte';
  import AccountCard from '../components/AccountCard.svelte';
  import { forgetOnServer } from '../lib/account.svelte';
  import { identity } from '../lib/online';
  import PushCard from '../components/PushCard.svelte';
  import { isIOS } from '../lib/device';
  import { settings, saveSettings } from '../lib/store.svelte';
  import { todayBudget } from '../lib/todayPlan.svelte';
  import { PLAN_LENGTHS, type PlanLength } from '../lib/plan';
  import { help, currentHelpLevel, setHelpLevel, setHelpAuto } from '../lib/teacher.svelte';
  import { HELP_LEVELS, MAX_HELP } from '../lib/teacher';
  import { LEVELS } from '../lib/engine';
  import { checkForUpdate, updateState } from '../lib/pwa.svelte';
  import Board from '../components/Board.svelte';
  import { applyTheme, applyFont, applyNotation, FONT_SCALES } from '../lib/theme';
  import { cz } from '../lib/chessutil';

  /** zápis tahů písmeny, nebo figurkami – projeví se na obrazovkách otevřených po změně */
  function setNotation(on: boolean) {
    settings.figurines = on;
    saveSettings();
    applyNotation();
  }

  const BOARDS = [
    ['brown', 'Hnědá'],
    ['wood', 'Dřevo'],
    ['blue', 'Modrá'],
    ['green', 'Zelená'],
    ['gray', 'Šedá'],
    ['purple', 'Fialová'],
  ] as const;
  const PIECE_SETS = [
    ['cburnett', 'Klasické'],
    ['merida', 'Merida'],
    ['chessnut', 'Chessnut'],
    ['fantasy', 'Fantasy'],
    ['mpchess', 'MPChess'],
    ['ilustrovane', 'Ilustrované'],
  ] as const;
  const PREVIEW = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

  const built = new Date(__BUILD_TIME__).toLocaleString('cs-CZ');
  /** automatická délka denního plánu – kolik by to dnes bylo */
  const autoMinutes = $derived(todayBudget('auto').minutes);

  let backupMsg = $state('');

  // AI trenér: přístupový kód
  let aiCodeInput = $state(settings.aiCode ?? '');
  let aiChecking = $state(false);
  let aiMsg = $state('');
  let aiOk = $state(false);
  async function saveAiCode() {
    const code = aiCodeInput.trim();
    if (!code) return removeAiCode();
    aiChecking = true;
    aiMsg = '';
    const err = await checkAiCode(code);
    aiChecking = false;
    aiOk = !err;
    if (err) {
      aiMsg = err;
      return;
    }
    settings.aiCode = code;
    saveSettings();
    aiMsg = 'Kód platí. AI trenéra najdeš v partii pod šachovnicí.';
  }
  function removeAiCode() {
    settings.aiCode = '';
    aiCodeInput = '';
    saveSettings();
    aiOk = true;
    aiMsg = 'Kód odebrán, AI trenér je v tomto zařízení skrytý.';
  }

  function exportData() {
    const data: Record<string, string> = dumpAll();
    // přístupový kód k AI trenérovi do souboru zálohy nepatří (soubor se dá poslat dál)
    try {
      const st = JSON.parse(data['sachmat.settings'] ?? '{}');
      if (st.aiCode) {
        delete st.aiCode;
        data['sachmat.settings'] = JSON.stringify(st);
      }
    } catch {
      /* nastavení necháme, jak je */
    }
    const blob = new Blob([JSON.stringify({ app: 'sachmat', version: __APP_VERSION__, exported: new Date().toISOString(), data }, null, 1)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sachmat-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    localStorage.setItem('sachmat.lastBackup', new Date().toISOString().slice(0, 10));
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
      // pojistka: stav před nahráním zálohy si uložíme, kdyby soubor nebyl ten pravý
      await autoSnapshot(Date.now(), true);
      await replaceAll(Object.fromEntries(keys.map((k) => [k, parsed.data[k]])));
      location.reload();
    } catch {
      backupMsg = 'Tohle není platná záloha Šachmatu.';
    }
  }

  let snaps = $state<Snapshot[]>([]);
  let est = $state<{ usage: number; quota: number; persisted: boolean } | null>(null);
  $effect(() => {
    void listSnapshots().then((v) => (snaps = v));
    void storageEstimate().then((v) => (est = v));
  });
  const mb = (b: number) => (b >= 1024 * 1024 * 1024 ? `${(b / 1024 / 1024 / 1024).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1024 / 1024))} MB`);
  async function restore(sn: Snapshot) {
    if (!confirm(`Vrátit data do stavu z ${new Date(sn.at).toLocaleDateString('cs-CZ')}? Co jsi odehrál potom, se v tomto zařízení ztratí.`)) return;
    if (await restoreSnapshot(sn.day)) location.reload();
    else backupMsg = 'Zálohu se nepodařilo načíst.';
  }

  async function resetAll() {
    const me = identity();
    const text = me?.login
      ? `Smazat z tohoto zařízení všechna data (postup, statistiky, rozehranou partii)? Zařízení se odhlásí z účtu „${me.login}“ – účet a data v něm zůstanou (smazat účet jde v kartě Účet).`
      : me
        ? 'Smazat všechna data (postup, statistiky, rozehranou partii)? Smaže se i tvoje online přezdívka a data na serveru (pokud je nepoužívá jiné propojené zařízení).'
        : 'Smazat všechna data (postup, statistiky, rozehranou partii)?';
    if (!confirm(text)) return;
    // nejdřív server: hráč bez účtu se smaže, zařízení s účtem se odhlásí (viz forgetOnServer)
    if (!(await forgetOnServer()) && !confirm('Nepodařilo se spojit se serverem, data na serveru se teď nesmažou. Smazat aspoň data v tomto zařízení?'))
      return;
    // před smazáním ještě jedna automatická záloha – dá se z ní vrátit (Nastavení → Záloha)
    await autoSnapshot(Date.now(), true);
    await replaceAll({});
    location.reload();
  }

  /** telefon: méně posouvání – delší karty jsou sbalené, na širším displeji rozbalené */
  const roomy = typeof matchMedia === 'function' ? matchMedia('(min-width: 700px)').matches : true;
</script>

<section class="settings cols">
  <h1>Nastavení</h1>

  <AccountCard />

  <details class="card more" open={roomy} data-section="Vzhled">
    <summary><h2>Vzhled</h2><span class="muted small">barvy, písmo, šachovnice, figury</span></summary>
    <label class="field">
      Barvy aplikace
      <select bind:value={settings.appTheme} onchange={() => (saveSettings(), applyTheme())}>
        <option value="auto">Podle systému</option>
        <option value="light">Světlé</option>
        <option value="dark">Tmavé</option>
      </select>
    </label>
    <div class="field">
      <span id="font-label">Velikost písma</span>
      <div class="chips" role="radiogroup" aria-labelledby="font-label">
        {#each FONT_SCALES as [f, label]}
          <button
            role="radio"
            aria-checked={settings.fontScale === f}
            class:on={settings.fontScale === f}
            onclick={() => ((settings.fontScale = f), saveSettings(), applyFont())}
            ><span class="aa" style:font-size="{f}em" aria-hidden="true">Aa</span>{label}</button
          >
        {/each}
      </div>
    </div>
    <div class="look">
      <div class="preview"><Board fen={PREVIEW} coordinates={false} /></div>
      <div class="pickers">
        <span>Šachovnice</span>
        <div class="chips" role="radiogroup" aria-label="Barvy šachovnice">
          {#each BOARDS as [id, label]}
            <button
              role="radio"
              aria-checked={settings.boardTheme === id}
              class:on={settings.boardTheme === id}
              onclick={() => ((settings.boardTheme = id), saveSettings())}
            >
              <span class="swatch" data-b={id}></span>{label}
            </button>
          {/each}
        </div>
        <span>Figury</span>
        <div class="chips" role="radiogroup" aria-label="Sada figur">
          {#each PIECE_SETS as [id, label]}
            <button
              role="radio"
              aria-checked={settings.pieceSet === id}
              class:on={settings.pieceSet === id}
              onclick={() => ((settings.pieceSet = id), saveSettings())}>{label}</button
            >
          {/each}
        </div>
        <span>Zápis tahů</span>
        <div class="chips" role="radiogroup" aria-label="Zápis tahů">
          <button role="radio" aria-checked={!settings.figurines} class:on={!settings.figurines} onclick={() => setNotation(false)}>Písmena · {cz('Nf3', false)}</button>
          <button role="radio" aria-checked={!!settings.figurines} class:on={!!settings.figurines} onclick={() => setNotation(true)} data-testid="notation-figurines"
            >Figurky · {cz('Nf3', true)}</button
          >
        </div>
      </div>
    </div>
  </details>

  <details class="card more" open={roomy} data-section="Hra">
    <summary><h2>Hra</h2><span class="muted small">režim, síla soupeře, zvuky</span></summary>
    <div class="field">
      <span id="mode-label">Jak hrát novou partii</span>
      <div class="chips" role="radiogroup" aria-labelledby="mode-label">
        <button role="radio" aria-checked={settings.gameMode !== 'real'} class:on={settings.gameMode !== 'real'} onclick={() => ((settings.gameMode = 'coach'), saveSettings())}><Icon name="cap" size={18} /> S trenérem</button>
        <button role="radio" aria-checked={settings.gameMode === 'real'} class:on={settings.gameMode === 'real'} onclick={() => ((settings.gameMode = 'real'), saveSettings())}><Icon name="swords" size={18} /> Naostro</button>
      </div>
      <span class="muted small">Naostro: žádné rady ani vracení tahů, hodnocení a průchod partií až po jejím konci. Jednu partii jde zahrát i jinak – výchozí volba se tím nezmění.</span>
    </div>
    <label class="field">
      <span>Výchozí síla soupeře: <strong>{LEVELS[settings.level].label}</strong></span>
      <input type="range" min="0" max={LEVELS.length - 1} bind:value={settings.level} onchange={saveSettings} />
    </label>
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
    <label class="switch">
      <input type="checkbox" bind:checked={settings.premove} onchange={saveSettings} />
      Předtahy v online partiích na hodiny
    </label>
  </details>

  <details class="card more">
    <summary><h2>Trenér v partii s trenérem</h2><span class="muted small">nápovědy, Strážce, otázky, AI</span></summary>
    <p class="muted small">Platí jen pro hru s trenérem. Naostro trenér mlčí až do konce partie.</p>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.socraticHints} onchange={saveSettings} />
      Nápověda v partii otázkami (navádění)
    </label>
    <span class="muted small">Vypnuto: Nápověda ukáže myšlenku a figuru, druhým ťuknutím tah. Zapnuto: trenér se nejdřív ptá a ty odpovídáš ťuknutím na šachovnici.</span>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.askWhy} onchange={saveSettings} />
      V kritických chvílích se ptát „Co hrozí?“ a „Proč tento tah?“
    </label>
    <span class="muted small">Trenér hodnotí i tvůj myšlenkový postup, nejen tah. Nejvýš čtyřikrát za partii.</span>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.reflect} onchange={saveSettings} />
      Po partii nejdřív vlastní rozbor, pak motor
    </label>
    <span class="muted small">Kde byl podle tebe zlom? Co tě překvapilo? Trenér pak tvůj odhad porovná s rozborem.</span>
    <div class="aicode">
      <label for="aicode"><strong>AI trenér</strong> – přístupový kód</label>
      <span class="muted small">
        AI trenér (otázky k pozici a rozbor partie vlastními slovy) je jen pro pozvané. Kód ti dá správce aplikace.
        Bez kódu se AI trenér v aplikaci neukazuje; všechno ostatní funguje dál.
      </span>
      <div class="row">
        <input id="aicode" type="password" autocomplete="off" bind:value={aiCodeInput} placeholder="přístupový kód" />
        <button onclick={saveAiCode} disabled={aiChecking}>{aiChecking ? 'Ověřuji…' : 'Uložit a ověřit'}</button>
        {#if settings.aiCode}<button onclick={removeAiCode}>Odebrat</button>{/if}
      </div>
      {#if aiMsg}<span class="small" class:okmsg={aiOk} class:badmsg={!aiOk} role="status">{aiMsg}</span>{/if}
    </div>
    {#if settings.aiCode}
    <label class="switch">
      <input type="checkbox" bind:checked={settings.aiProfile} onchange={saveSettings} />
      AI trenér si pamatuje můj profil
    </label>
    <span class="muted small">K otázce se přiloží krátké shrnutí: časté chyby, slabá témata, kurz a poslední zápisy z deníku. Díky tomu může navázat na minulé partie.</span>
    {/if}
    <label class="switch">
      <input type="checkbox" bind:checked={settings.adaptive} onchange={saveSettings} />
      Přizpůsobovat sílu trenéra mým výsledkům
    </label>
    <span class="muted small">Po výhře trenér trochu přidá, po prohře ubere. Odhad tvého ratingu najdeš v Pokroku – počítají se do něj jen partie naostro.</span>
    <div class="field help-level">
      <label class="field">
        Míra pomoci
        <select value={currentHelpLevel()} onchange={(e) => setHelpLevel(Number(e.currentTarget.value))}>
          {#each HELP_LEVELS as l}<option value={l.level}>{l.name}</option>{/each}
        </select>
      </label>
      <span class="muted small">{HELP_LEVELS[currentHelpLevel()].text}</span>
      <label class="switch">
        <input type="checkbox" checked={help.auto} onchange={(e) => setHelpAuto(e.currentTarget.checked)} />
        Ubírat pomoc automaticky, když se mi daří
      </label>
      <span class="muted small">Po pěti partiích s trenérem skoro bez hrubých chyb trenér pomoc ubere (dá vědět a dá se vrátit). Cíl je hrát bez berliček.</span>
    </div>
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
      <input type="checkbox" checked={settings.slowNudge !== false} onchange={(e) => ((settings.slowNudge = e.currentTarget.checked), saveSettings())} />
      „Zpomal“ – upozornit na slabší tah zahraný do tří vteřin
    </label>
    <label class="switch">
      <input type="checkbox" checked={settings.critSignal !== false} onchange={(e) => ((settings.critSignal = e.currentTarget.checked), saveSettings())} />
      „Tady se rozhoduje“ – označit rozhodující chvíle v partii
    </label>
    <span class="muted small">Signál svítí, dokud v posledních 5 partiích chybuješ aspoň ve 30 % rozhodujících chvil; když je zvládáš, trenér ho přestane ukazovat. V partii naostro se neukazuje nikdy.</span>
    <label class="switch">
      <input type="checkbox" checked={settings.precheck !== false} onchange={(e) => ((settings.precheck = e.currentTarget.checked), saveSettings())} />
      „Kontrola před tahem“ – v rozhodující chvíli nejdřív ukázat soupeřovu odpověď
    </label>
    <span class="muted small">
      Než tah v rozhodující chvíli platí, zahraješ za soupeře jeho nejlepší odpověď (nebo řekneš „Nic nebezpečného“) a trenér to posoudí.
      Nejvýš třikrát za partii s trenérem, dokud rozhodující chvíle nezvládáš. Na míře pomoci „{HELP_LEVELS[MAX_HELP].name}“ se nespouští{settings.precheck !== false && currentHelpLevel() >= MAX_HELP ? ' – teď je proto vypnutá' : ''}.
    </span>
    <label class="switch">
      <input type="checkbox" checked={settings.tiltGate !== false} onchange={(e) => ((settings.tiltGate = e.currentTarget.checked), saveSettings())} />
      Po prohře nejdřív krátký rozbor, pak další partie
    </label>
    <span class="muted small">Když do 15 minut po prohře (nebo po partii se dvěma a více hrubými chybami) začínáš další partii, nejdřív si projdeš dvě pozice z tvých chyb. Online partie s lidmi se nezdržují.</span>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.coachPopup} onchange={saveSettings} />
      Rady trenéra ve vyskakovacím okně (telefon, iPad na výšku)
    </label>
    <span class="muted small">Okno se ukáže pod šachovnicí, takže nemusíš skrolovat. Všechny rady najdeš i pod šachovnicí.</span>
  </details>

  <details class="card more" open={roomy} data-section="Aplikace">
    <summary><h2>Aplikace</h2><span class="muted small">instalace, upozornění, záloha dat</span></summary>
    <label class="field">
      Délka denního plánu
      <select
        value={String(settings.planMinutes ?? 'auto')}
        onchange={(e) => {
          const v = e.currentTarget.value;
          settings.planMinutes = (v === 'auto' ? 'auto' : Number(v)) as PlanLength;
          saveSettings();
        }}
      >
        {#each PLAN_LENGTHS as l (l)}
          <option value={String(l)}>{l === 'auto' ? `Automaticky (teď ≈ ${autoMinutes} min)` : `${l} minut`}</option>
        {/each}
      </select>
    </label>
    <p class="muted small">Automaticky podle toho, kolik v posledních dvou týdnech opravdu trénuješ – o kousek víc, ať se posouváš. Po pauze začne zlehka.</p>
    <label class="switch">
      <input type="checkbox" checked={settings.showAllDrills === true} onchange={(e) => ((settings.showAllDrills = e.currentTarget.checked), saveSettings())} />
      Ukazovat všechna cvičení
    </label>
    <p class="muted small">Jinak Trénink schová pod „Další“ cvičení, která zatím neděláš a která nemíří na tvé nejčastější chyby z partií. Nic nezmizí – stačí rozbalit „Další“.</p>
    <label class="switch">
      <input type="checkbox" bind:checked={settings.badgeDue} onchange={saveSettings} />
      Číslo na ikoně: kolik chyb čeká na zopakování
    </label>
    <p class="muted small">Funguje u aplikace přidané na plochu (iPhone, iPad) a v prohlížečích, které to umějí. Online partie, kde jsi na tahu, se počítají vždy.</p>
    <p>Verze {__APP_VERSION__} · sestaveno {built}</p>
    <p><a href="#/novinky">Co je nového →</a></p>
    <p><a href="#/problem">Něco nefunguje? Nahlásit problém →</a></p>
    <p><a href="#/zarizeni">Zkouška zařízení: co na tomhle telefonu funguje →</a></p>
    <p class="muted small">
      Aplikace se aktualizuje sama: po každém otevření zkontroluje, jestli je k dispozici nová verze, a nainstaluje ji.
    </p>
    <button onclick={checkForUpdate} disabled={updateState.checking}>
      {updateState.checking ? 'Kontroluji…' : 'Zkontrolovat aktualizace'}
    </button>
    {#if updateState.message}<p class="muted small">{updateState.message}</p>{/if}
  </details>

  <details class="card more">
    <summary><h2>Zdroje a licence</h2></summary>
    <ul class="small">
      <li>Šachový motor: <strong>Stockfish 19</strong> (WebAssembly verze stockfish.js), licence GPL-3.0.</li>
      <li>Figurky v zápisu tahů a sebraný materiál: výřez z písma <strong>DejaVu Sans</strong> (volná licence Bitstream Vera / DejaVu).</li>
      <li>Šachovnice: <strong>chessground</strong> od Lichess, licence GPL-3.0. Figury „cburnett“ (Colin M. L. Burnett, GPL-2.0+), „merida“ (Armando H. Marroquin, GPL-2.0+), „chessnut“ (Alexis Luengas, Apache-2.0), „fantasy“ (Maurizio Monge, MIT) a „mpchess“ (Maxime Chupin, GPL-3.0+) – převzaté ze sady Lichess. Figury „Ilustrované“ a ilustrace vznikly pro tuto aplikaci.</li>
      <li>Pravidla a notace: <strong>chess.js</strong>, licence BSD-2.</li>
      <li>Vyhodnocení tahů používá stejné prahy šance na výhru jako Lichess.</li>
      <li>Texty v knížce jsou původní. Vycházejí z klasické šachové literatury, která je volným dílem (Capablanca, Lasker, Nimcovič, Steinitz).</li>
      <li>Úlohy: vlastní úvodní sada ověřená motorem Stockfish 19 a přes 40 000 úloh z otevřené databáze Lichess (licence CC0, verze z 1. 12. 2026).</li>
    </ul>
    <p class="small">
      Aplikace je open source (GPL-3.0):
      <a href="https://github.com/petermikula-glitch/sachmat" target="_blank" rel="noopener">github.com/petermikula-glitch/sachmat</a>
    </p>
  </details>

  <details class="group">
    <summary class="card"><h2>Data a zařízení</h2><span class="muted small">synchronizace, upozornění, záloha</span></summary>
    <div class="group-body">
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
        <h3>Automatické zálohy v tomto zařízení</h3>
        {#if snaps.length}
          <p class="muted small">Jednou týdně si aplikace sama uloží kopii všech dat (drží poslední tři). Hodí se, když si data omylem smažeš nebo nahraješ špatný soubor. Neochrání před ztrátou telefonu – na to je propojení zařízení nebo soubor.</p>
          <ul class="snaps">
            {#each snaps as sn}
              <li>
                <span>{new Date(sn.at).toLocaleDateString('cs-CZ')} <span class="muted small">· {Math.max(1, Math.round(sn.size / 1024))} kB</span></span>
                <button onclick={() => restore(sn)}>Obnovit</button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted small">Zatím žádná. První se vytvoří sama, jakmile v aplikaci něco odehraješ.</p>
        {/if}
        {#if est}
          <p class="muted small">
            Aplikace zabírá {mb(est.usage)} z {mb(est.quota)}, které jí prohlížeč dovolí.
            {est.persisted ? 'Úložiště je trvalé – prohlížeč ho sám nesmaže.' : 'Prohlížeč může data smazat, když aplikaci dlouho neotevřeš; přidej si ji na plochu a propoj zařízení.'}
          </p>
        {/if}
      </div>

      <div class="card danger">
        <h2>Data</h2>
        <p class="muted small">Data se ukládají v tomto zařízení (a při zapnuté synchronizaci i na serveru).</p>
        <button onclick={resetAll}>Smazat všechna data</button>
      </div>
    </div>
  </details>
</section>

<style>
  .help-level {
    margin-top: 0.6rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .aicode {
    display: grid;
    /* sloupec se smí zúžit pod šířku obsahu (pole s kódem jinak při větším písmu přeteče) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
    padding: 0.6rem 0;
  }
  .aicode .row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .aicode input {
    flex: 1 1 10rem;
    min-width: 0;
  }
  .okmsg {
    color: var(--good);
  }
  .badmsg {
    color: var(--bad);
  }
  .settings {
    display: grid;
    gap: 1rem;
    max-width: 40rem;
    margin: 0 auto;
  }
  /* počítač a tablet na šířku: karty ve sloupcích (app.css .cols) */
  @media (min-width: 1000px) {
    .settings {
      max-width: 78rem;
    }
  }
  @media (min-width: 1500px) {
    .settings {
      max-width: 104rem;
    }
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: var(--fs-md);
  }
  .field {
    display: grid;
    /* sloupec se smí zúžit pod šířku obsahu – jinak dlouhý výběr nebo pole roztáhne stránku do strany */
    grid-template-columns: minmax(0, 1fr);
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
    font-size: var(--fs-sm);
  }
  details > summary {
    cursor: pointer;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
  }
  details > summary::-webkit-details-marker {
    display: none;
  }
  details > summary h2 {
    margin: 0;
  }
  details > summary::after {
    content: '▾';
    margin-left: auto;
    color: var(--muted);
    transition: transform 0.2s;
  }
  details[open] > summary::after {
    transform: rotate(180deg);
  }
  details.more[open] > summary {
    margin-bottom: 0.6rem;
  }
  .group-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
    margin-top: 1rem;
  }
  .look {
    display: grid;
    grid-template-columns: minmax(120px, 180px) 1fr;
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 420px) {
    .look {
      grid-template-columns: 1fr;
    }
    .preview {
      max-width: 200px;
    }
  }
  .pickers {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chips button {
    font-size: var(--fs-sm);
    padding: 0.3rem 0.6rem;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .aa {
    font-weight: 700;
    line-height: 1;
  }
  .chips button.on {
    outline: 2px solid var(--accent);
  }
  .swatch {
    width: 1em;
    height: 1em;
    border-radius: 3px;
    background: linear-gradient(135deg, var(--l) 50%, var(--d) 50%);
  }
  .swatch[data-b='brown'] { --l: #f0d9b5; --d: #b58863; }
  .swatch[data-b='wood'] { --l: #e9c99a; --d: #a8743f; }
  .swatch[data-b='blue'] { --l: #dee3e6; --d: #8ca2ad; }
  .swatch[data-b='green'] { --l: #ffffdd; --d: #86a666; }
  .swatch[data-b='gray'] { --l: #e3e3e3; --d: #a4a4a4; }
  .swatch[data-b='purple'] { --l: #e9e0f5; --d: #9b84bd; }
  .snaps {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .snaps li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
  }
</style>
