# Prohlížečové testy (Playwright)

Testy otevřou sestavenou aplikaci ve skutečném prohlížeči (Chromium, rozměr telefonu 402 × 874, dotyk)
a proklikají ji jako hráč. Běží v GitHub Actions u každého pull requestu (úloha `e2e` v `.github/workflows/ci.yml`).

## Co je pokryté

| Soubor | Co hlídá |
| --- | --- |
| `smoke.spec.ts` | všechny obrazovky se načtou, bez chyb v konzoli a bez vodorovného přetečení |
| `session.spec.ts` | úvodní průvodce (úroveň nastaví i obtížnost úloh); lišta „dnešní trénink“: Přeskočit → následující krok, splněný krok → „Další krok“ |
| `course.spec.ts` | test lekce přes „Ukaž řešení“ a výsledek v seznamu lekcí; vstupní test: po chybě nebo „Nevím“ rovnou dál, pokračování se stejnou sadou, „Začít znovu“ s novou; celé kolo „Co se změnilo?“ |
| `game.spec.ts` | partie naostro na čas (hodiny přežijí obnovení, zápis do historie jen jednou, profil); remíza trojím opakováním; pád praporku |
| `gamecoach.spec.ts` | partie s trenérem: nová partie a tvar uložené partie, pokračování po obnovení, vracení tahu, nápověda (i otázkami), Strážce pozornosti, „Co hrozí?“ a „Proč tento tah?“, vzdání a zápis do statistik a archivu, nová partie přes rozehranou, sebereflexe a odhad ratingu, klávesnice, vyskakovací rady („Ukázat tah“ i před odpovědí soupeře), hra z pozice (bez změny výchozího nastavení), karta hodnocení bez ohodnocených tahů, nová partie během hledání tahu soupeře |
| `review.spec.ts` | „skvělý tah“ má v zápisu „!“ a řádek hodnocení na něj skočí |
| `guard.spec.ts` | Strážce: modrá šipka je v každé pozici „Je to bezpečné?“, i po otočení šachovnice |
| `book.spec.ts` | kvíz kapitoly (obnovení odpovědí, uložení výsledku, „znovu“); Hádej tah – pokračování |
| `settings.spec.ts` | přepnutí vzhledu; záloha do souboru tam a zpět; taktika dne se počítá jen jednou |
| `owngame.spec.ts` | vlastní partie: zápis s chybou, rozbor a uložení do Mých partií, tahy na šachovnici a koncept; vlastní varianta v Trenažéru zahájení (editor, trénink, přejmenování, smazání, odpověď na soupeřův tah) |
| `mistakes.spec.ts` | odstraněná pozice z Mých chyb se nevrací; převod starých anglických názvů zahájení |
| `newdrills.spec.ts` | celé kolo „Taktika, nebo klid?“ (rozhodnutí, tah, zpětná vazba) a „Celá varianta zpaměti“ (zadání celé varianty, kontrola, přehrání řešení); souhrn a uložení výsledku |
| `scan-lineend.spec.ts` | celé kolo „Rychlý sken“ v obou režimech (ťukání na figury, omyl, vypršení času, vysvětlení, souhrn, uložení a zapamatovaná volba) a „Jak to skončí?“ (odpovědi bez konečné pozice, odhalení a přehrání varianty, souhrn a uložení); pevná sada úloh |
| `offline.spec.ts` | po uložení do mezipaměti (service worker) fungují bez sítě i neotevřené obrazovky a engine táhne |
| `online.spec.ts` | **se serverem:** online partie dvou hráčů – pozvání kódem i odkazem, tahy naživo u soupeře, hodiny a limit na první tah, odmítnutá remíza, vzdání, mat, výsledek v seznamu partií, u přátel, v žebříčku, v historii a archivu; partie na 20 půltahů je hodnocená, krátká partie ukončená vzdáním se nepočítá do ratingu ani vzájemného skóre; odveta jako nabídka (přijetí s prohozenými barvami, odmítnutí, stažení, volání starší verze aplikace); výchozí limit 3 dny na tah; tah mimo pořadí a nepovolený tah; divák |
| `online-fair.spec.ts` | **se serverem:** zrušení partie před prvním tahem obou hráčů (bez výsledku, ratingu i skóre); partie na hodiny bez prvního tahu do 10 minut se zruší sama; denní limit 5 hodnocených partií se stejným soupeřem; zápas na hodiny – zrušená partie se hraje znovu (jen jednou na hráče), kdo nezačne včas, partii prohrává; pořadatel turnaje vidí v „Moje partie“ jen své partie |
| `sync.spec.ts` | **se serverem:** propojení zařízení kódem (jednorázový), data z prvního zařízení na druhém a změna zpět; odstraněná chyba se nevrací; změny téže položky na obou zařízeních se sloučí |
| `account.spec.ts` | **se serverem:** účet – založení v Nastavení (záchranný kód s „Mám ho uložený“, otisk hesla v databázi), přihlášení na prázdném zařízení z úvodního průvodce (špatné heslo, „Zapomněl jsem heslo“ se záchranným kódem, data účtu hned po přihlášení), změna na druhém zařízení doputuje na první, odhlášení smaže data zařízení a zneplatní jeho token; přihlášení na zařízení s jinými daty: „Přidat do účtu“ / „Nahradit daty z účtu“ / zrušení; odhlášení bez spojení s varováním o neodeslaných změnách |
| `account-admin.spec.ts` | **se serverem:** seznam přihlášených zařízení na dvou zařízeních („Toto zařízení“, odhlášení jiného zařízení s heslem), odhlášené zařízení při dalším spuštění ukáže upozornění na úvodu a synchronizace se dál nezkouší („Přihlásit se“, „Smazat data“), hráč bez účtu upozornění nedostane; smazání účtu (potvrzení jménem a heslem, data na serveru i v zařízení zmizí); správa hráčů `#/sprava` (špatný a správný klíč, hledání, obnova hesla → přihlášení dočasným heslem, vynucená změna hesla, dočasné heslo podruhé neplatí) (snímky obrazovky: `SHOT_DIR=…`) |
| `coach.spec.ts` | **se serverem:** přístupový kód k AI trenérovi (špatný / správný) a otázka k pozici s průběžně vypisovanou odpovědí |
| `duel.spec.ts` | souboj v úlohách dvou hráčů (pozvání odkazem, přerušení a pokračování, výsledek soupeře až po odevzdání, vítěz); hlášení problému na server |
| `v014.spec.ts` | čas na tah, rada k přestávce, uspěchané chyby v profilu, kontrolní test, týdenní zpráva trenéra, obsah hlášení problému |
| `v015.spec.ts` | přestavěný Trénink a úvod, Co je nového, „Zpomal“ v partii; **se serverem:** Zkouška zařízení s odesláním výsledku, poslední známý stav v Online při pomalém serveru |
| `storage.spec.ts` | velké seznamy se stěhují do IndexedDB; automatická záloha před smazáním dat a obnova z ní |
| `endgame-tb.spec.ts` | koncovky: verdikt databáze koncovek (napodobené) a záložní posouzení motorem |
| `import-archive.spec.ts` | import z Lichess a Chess.com s údaji hodin (napodobené odpovědi): čas na tah, uložení do Mých partií, týden podle dne partie, opakovaný import, korespondenční partie bez časů; Moje partie s 60 partiemi: stránky, filtr, hledání, pořadí, odstranění |
| `archive-sync.spec.ts` | **se serverem:** archiv větší než limit synchronizace – druhé zařízení dostane nejnovější část, první si nechá všechno; odstraněná partie se nevrací |
| `maia.spec.ts` | zkušební soupeř Maia: tři odpovědi sítě jsou legální, model se podruhé vezme z mezipaměti; nestažený model → náhradní soupeř |
| `human-share.spec.ts` | „jak častá je tahle chyba u hráčů tvé úrovně“ v rozboru partie: bez stažené sítě jen nabídka a žádné stahování, po přijetí věta s procenty (příště z mezipaměti), odmítnutí platí do zavření aplikace, nepovedené stažení rozbor nerozbije |
| `own-endgames.spec.ts` | koncovky z vlastních partií: prohledání archivu podle (napodobené) databáze koncovek, karta s nálezem, cvičení v trenažéru a uložení pokusu; prázdný archiv a nedostupná databáze; výběr tématu strategických úloh |
| `replay-critical.spec.ts` | „Přehraj si zlom znovu“: z hodnocení archivované partie do cvičení v pozici před chybou, cíl podle hodnocení, odpověď soupeře, verdikt, zápis pokusu a „zvládnuto 2×“; signál „Tady se rozhoduje“ v partii s trenérem (vypnutý v nastavení, stažený u hráče, který rozhodující chvíle zvládá, nikdy naostro) |
| `explain-openings.spec.ts` | vysvětlení úlohy z Lichess slovy po ukázání řešení (klikací pole); „Co hrají hráči tvé úrovně“ (napodobená kniha): odpovědi s procenty, nepokrytá odpověď otevře editor varianty, past s odpovědí; bez připojení hláška a nový pokus |
| `precheck-tilt.spec.ts` | „Kontrola před tahem“ v rozhodující chvíli partie s trenérem: odhad soupeřovy odpovědi, „Nic nebezpečného“ u hrozby, „Zahrát tah“ bez Strážce, „Vybrat jiný tah“, obnovení stránky během kontroly, vypnutí v nastavení i na míře pomoci „Bez Strážce“, statistika v profilu; brána „nejdřív krátký rozbor“ po prohře: dvě pozice z dohrané partie a spuštění partie, obnovení stránky, „Přesto hrát hned“, vypnutí v nastavení, jen poznámka v Online (snímky obrazovky: `SHOT_DIR=…`) |
| `strategy.spec.ts` | „Plány mistrů“: pozice z mistrovské partie, špatný a pak správný plán s vysvětlením, krokování skutečného pokračování (tlačítka i zápis), uložený postup po obnovení, filtr podle struktury; „Moje typické pozice“: karta v profilu a přehled struktur z partií v archivu (plány obou stran, vlastní partie, odkaz na úlohy), prázdný stav s odkazem na import |
| `line-defend.spec.ts` | úlohy v režimu „Zapiš celou variantu“ (napodobená úloha, skutečný engine): zápis tahy i textem, zamčení, celá varianta správně, horší obrana soupeře (posudek enginu), stejně dobrá obrana není chyba, předčasný konec výpočtu, statistika a profil, přepínač; „Ubraň horší pozici“ (napodobené pozice): postup k cíli, vzdání, remíza jako úspěch, zhroucení s chvílí zlomu a lepší obranou na šachovnici, uložení pokusů |
| `coach-progress.spec.ts` | „Co ti pomáhá“ a měsíční zpráva (pevné datum 3. 1. 2027, historie partií za listopad a prosinec): upozornění na úvodní obrazovce a cvičení, které pomáhá, v denním plánu; zpráva s čísly, výběr měsíce a „málo partií na srovnání“; karta v profilu; Trénink doporučí cvičení, které pomáhá, a nepoužívané cvičení mimo slabiny schová pod „Další“, přepínač „Ukazovat všechna cvičení“; dokončená úloha se zapíše do použití (snímky ve světlém i tmavém vzhledu: `SHOT_DIR=…`) |

Ostatní testy server nepotřebují a volání `/api/*` záměrně nechávají selhat jako „bez připojení“.

Ze serverových funkcí zatím prohlížečové testy nepokrývají obrazovku zápasu a turnaje, společný rozbor po partii,
výzvu příteli, vypršení limitu na tah po začátku partie a skutečný odběr upozornění v prohlížeči (zkouší se jen
to, co by server odeslal). Pravidla online partií po jednom (která partie se počítá, denní limit, zrušení, limit
na první tah, odveta, zápasy, rozpis a tabulka turnaje) hlídají `tests/online-fair.test.ts` a `tests/api.test.ts`.

## Testovací server (`/api/*`)

`vite preview` funkce Netlify nespouští. Při testech proto běží vedle náhledu malý server `e2e/api/server.mjs`
(port 4174) a náhled na něj `/api/*` přeposílá (`preview.proxy` ve `vite.config.ts`, jen když je nastavená
proměnná `E2E_API` – běžný náhled ani produkce se nemění). Oba servery spouští Playwright sám.

- Server volá **skutečnou funkci** `netlify/functions/api.mts` – stejný kód jako na Netlify, včetně čekání na tah
  soupeře (dlouhý dotaz až 20 s; zrušení požadavku se k funkci dostane). Nové adresy API fungují bez úprav.
- Databáze je Postgres v paměti (PGlite) se všemi migracemi z `netlify/database/migrations`. Je jedna pro všechny
  testy a po skončení zmizí. Testy se navzájem neruší, protože každý začíná s čistým úložištěm a založí si
  **vlastní hráče** – všechno v API patří hráči. Nepočítej proto s prázdnou databází ani s tím, že kód partie
  nebo přezdívka jsou jediné; ptej se na „moje“ data.
- Nic neodchází ven a nejsou potřeba žádné klíče: upozornění (web-push) se jen zapisují, AI trenér odpovídá
  pevným textem. Klíč správce (`ADMIN_KEY` pro `#/sprava`) je pevný testovací – `ADMIN_KEY` v `e2e/api/constants.ts`. Náhrady jsou v `tests/support/` a sdílí je i `tests/api.test.ts`.
- Pomocné adresy jen pro testy: `/__e2e/health`, `/__e2e/sql` (dotaz do databáze), `/__e2e/push` (co by se
  odeslalo jako upozornění), `/__e2e/ai` (dotazy pro AI trenéra). Z testů se volají pomůckami níže.

## Spuštění

```bash
npx playwright install chromium   # jen poprvé
npm run e2e                       # sestaví aplikaci, spustí ji na portu 4173 (a testovací API na 4174) a pustí testy
npm run e2e -- guard              # jen jeden soubor
npm run e2e -- -g "taktika dne"   # jen testy podle názvu
npm run e2e -- --headed           # s viditelným prohlížečem
```

Když už na portu 4173 něco běží, testy použijí to – po změně aplikace proto nejdřív znovu spusť `npm run build`.
Vlastní náhled musí vědět o testovacím serveru, jinak testy se serverem hned skončí chybou „Testovací API neodpovídá“:

```bash
node e2e/api/server.mjs &                                         # po změně funkce ho spusť znovu
E2E_API=http://127.0.0.1:4174 npx vite preview --port 4173
```

Proměnná `PW_CHROMIUM_PATH=/cesta/k/chrome` vnutí konkrétní prohlížeč, `E2E_PORT` jiný port náhledu
(testovací server pak běží na portu o jedna vyšším, případně `E2E_API_PORT`). Po selhání jsou snímky obrazovky
ve složce `test-results/`; chyby funkce (`console.error`) vypisuje Playwright s označením `[WebServer]`.

## Jak přidat test

1. Nový soubor `e2e/neco.spec.ts`, importy z `./helpers` (ne přímo z `@playwright/test` – `test` z pomůcek
   hlídá chyby na stránce, potvrzuje dialogy a blokuje `/api/*`).
2. Stav aplikace připrav přes `seed(page, { 'sachmat.settings': { onboarded: true }, … })` – naplní localStorage
   před prvním načtením. Každý test má čisté úložiště, testy na sobě nesmí záviset.
3. Na obrazovku přejdi `open(page, 'trenink/strazce')`. Tahy na šachovnici: `clickMove(page, 'e2', 'e4')`
   (počítá s otočenou deskou; po kliknutí pod šachovnici nejdřív `boardInView(page)`), odpověď enginu:
   `playAndWaitReply` / `waitForMoves`, šipky: `arrows(page, 'blue')`, figura na poli: `pieceAt`.
   Uložený stav čti přes `state` – jedna funkce na položku (`state.mistakes(page)`, `state.history(page)`,
   `state.stats(page)`…), partii s počítačem přes `game(page)`. Až se položka přestěhuje jinam (IndexedDB),
   upraví se jen tahle funkce. Na ostatní klíče zbývá `ls(page, 'sachmat.…')`.
4. Nečekej pevný čas – čekej na stav (`await expect(…).toBeVisible()`, `expect.poll(…)`). Engine je na pomalém
   stroji pomalý: dlouhé scénáře označ `test.slow()`.
5. Známou, zatím neopravenou chybu aplikace zapiš jako `test.fixme(…)` s komentářem.
6. Test, který potřebuje server, si ho zapne: `test.use({ api: true })` na začátku souboru. Druhý hráč nebo
   druhé zařízení je `await newDevice()` (samostatný prohlížeč s vlastním úložištěm; vrací stránku, parametr je
   stejný jako u `seed`). Přezdívku a hráče si zakládej přes aplikaci, ať je každý test sám za sebe.
   - `apiCall(page, 'games/ABC123/move', { … })` zavolá API jménem hráče na stránce (na to, co rozhraní nedovolí),
   - `serverSql(page, 'SELECT … WHERE id = $1', [id])` se zeptá databáze (nebo připraví stav, který by přes
     aplikaci trval dlouho – třeba vypršelý čas),
   - `sentPushes(page, endpoint)` vrátí upozornění, která by server poslal na daný odběr.
   Na změnu u soupeře čekej přes `expect(…)` – tah dorazí do 0,5–1,5 s bez obnovení stránky. Synchronizaci
   spouštěj tlačítkem „Synchronizovat teď“ (viz `sync()` v `sync.spec.ts`), ne čekáním na časovač.

```ts
import { test, expect, seed, open } from './helpers';

test('profil bez dat úroveň netvrdí', async ({ page }) => {
  await seed(page);
  await open(page, 'profil');
  await expect(page.locator('main')).toContainText('Úroveň zatím neznám');
});
```
