# Šachmat – můj trenér

PWA aplikace pro zlepšování v šachu: hra s trenérem, který vysvětluje chyby a hlídá pozornost, trénink z vlastních chyb, taktické úlohy, koncovky, AI trenér a knížka.

**Web:** https://sachmat-trener.netlify.app

## Co umí

- **Šachový učitel (v0.10)**:
  - **Kurz** (`#/kurz`) – 24 lekcí ve třech úrovních (pozornost a taktika → kombinace a propočet → strategie a technika). Každá lekce má výklad s přehrávatelným příkladem, postup v partii, procvičování na úlohách z Lichess podle témat a test; splněný test otevře další lekci. **Vstupní diagnostika** (`#/kurz/test`, 18 úloh v šesti oblastech + 6 pozic k ohodnocení) odhadne sílu, zařadí do úrovně a nastaví rating úloh. Denní plán navrhuje aktuální lekci.
  - **Nejdřív ty, pak engine** – po partii hráč nejdřív sám označí zlom partie a co ho překvapilo, trenér to pak porovná s rozborem (metoda Dvoreckého). Volitelný zápis do deníku.
  - **Vysvětli svůj tah** – v kritických chvílích (soupeřova hrozba, nebo pozice s jediným dobrým tahem) se trenér zeptá „Co hrozí?“ (odpověď ťuknutím na pole) nebo „Proč tento tah?“ a hodnotí i myšlenku, nejen tah. Nejvýš 4× za partii.
  - **Sokratovská nápověda** – místo hotového tahu otázky s odpovědí ťuknutím: „Které soupeřovy figury nejsou kryté?“, „Kterou figurou?“, „Kam?“. V úlohách i ve hře.
  - **Hodnocení pozice** (`#/trenink/hodnoceni`) – kdo stojí lépe a proč (materiál, aktivita, král, struktura, volný pěšec, vývin) na 400 klidných pozicích z otevřené databáze hodnocení Lichess (CC0) se Stockfishem; trenér sleduje, které faktory hráč přehlíží.
  - **Hádej tah** (`#/trenink/hadej`) – u slavných partií tipuješ každý tah mistra: shoda 3 body, stejně dobrý tah podle enginu 2, hratelný 1.
  - **Technika** (`#/trenink/technika`) – dotáhni vyhranou koncovku proti plné síle enginu, nebo udrž horší (120 + 120 pozic z Lichess eval DB).
  - **Woodpecker** (`#/trenink/datel`) – pevná sada 50/100/200 úloh kolem tvého ratingu, řešená v cyklech, každý s cílem za polovinu času.
  - **Trenér si pamatuje** – AI trenér dostává krátký profil (časté chyby, slabá témata, kurz, chyby v zahájení, deník; lze vypnout), ve hře připomene chybu z minula ve stejném zahájení, na úvodní obrazovce je **deník** „Co jsem se dnes naučil?“ a po týdnu otázka, jestli se to daří dodržovat. Data pozic sestavuje `scripts/build-positions.py`.
- **Tvůj plán na dnes** (úvodní obrazovka) – osobní plán na 15–20 minut sestavený z tvých dat: chyby k zopakování, 8 úloh na téma, ve kterém nejčastěji chybuješ, cvičení na zlozvyk, partie a další kapitola knížky. U každého kroku je vysvětlení „proč“.
- **Proč jsem to přehlédl?** – každá chyba z partie dostane typ (nechaná figura bez ochrany, přehlédnutá vidlička, šach, mat, slabá základní řada, nevyužitá taktika, přehlédnutý mat, poziční chyba) s tipem a odkazem na cvičení. V Mém pokroku je přehled typů po měsících a „slepé místo“ na úvodní obrazovce.
- **Dva způsoby hry** – při nové partii si vybereš:
  - **🎓 S trenérem** – nápovědy, varování Strážce, Co hrozí?, vracení tahů a průběžné hodnocení tahů (popsáno níže).
  - **⚔️ Naostro** – žádné rady, nápovědy, proužek hodnocení ani vracení tahů; hraješ jen s tím, co ses naučil. Po partii trenér celou partii rozebere: **hodnocení partie** (přesnost, počty skvělých, nejlepších, výborných a dobrých tahů, nepřesností, chyb a hrubých chyb), **klíčové momenty** (2–3 nejhorší chyby jako úlohy „najdi lepší tah“) a **průchod partií s trenérem** tah po tahu s vysvětlením a lepšími tahy. Stejné hodnocení dostaneš i po online partii s člověkem.
- **Novinky ve verzi 0.17** (pozornost, propočet, strategie):
  - **Rychlý sken** (`#/trenink/sken`) – pozice z úloh na 5/10/15 s; režim „Nekryté figury“ (jezdci, střelci, věže a dámy obou barev, které žádná vlastní figura nekryje) a „Kdo může útočit“ (figury strany na tahu s povoleným braním nebo šachem). Výsledek s vysvětlením u každého pole, rekordy v `sachmat.scan`.
  - **Kontrola před tahem** – v rozhodující chvíli partie s trenérem (`src/lib/critical.ts`, nejvýš 3× za partii, s odstupem) hráč nejdřív ukáže nejlepší odpověď soupeře nebo „Nic nebezpečného“; motor odhad posoudí (`src/lib/precheck.ts`). Vypne se v Nastavení nebo na nejnižší míře pomoci. Statistika v profilu (`sachmat.precheck`).
  - **Krátký rozbor po prohře** – po prohrané partii nebo partii s ≥ 2 hrubými chybami (do 15 minut) „Začít“ v nové partii nejdřív nabídne dvě pozice (z dohrané partie, Mých chyb nebo úloh); „Přesto hrát hned“ jde vždy (`src/lib/tilt.ts`, `sachmat.tiltGate`). Online partie se nezdržují.
  - **Zapiš celou variantu** – režim Úloh: celé řešení se zapíše dopředu (tahy na šachovnici nebo text), po vyřešení rozbor, kde se výpočet rozešel (vlastní tah / odpověď soupeře – férově posouzená motorem / výpočet skončil brzy); `src/lib/lineCalc.ts`, `sachmat.lineCalc`. Zadávání sdílí s Variantou naráz (`LineEntry.svelte`).
  - **Jak to skončí?** (`#/trenink/propocet/konec`) – vynucená varianta z úloh bez zobrazení konce; otázky na materiál, mat/šach a visící figuru (`src/lib/lineend.ts`).
  - **Ubraň horší pozici** (`#/trenink/obrana`) – 48 pozic (−1,2 až −2,4 podle Stockfishe, malé koncovky ověřené v databázi koncovek; `scripts/build-defend.mjs`, `public/data/defend.json`) proti enginu aspoň 1800 nebo o 400 silnějšímu než hráč. Úspěch: remíza, vyrovnání, nebo vydržet 25 tahů; po nezdaru místo, kde se obrana zlomila (`src/lib/defend.ts`).
  - **Najdi plán** (`#/trenink/najdi-plan`) – 16 pozic z mistrovských partií v `src/content/games.ts` (pozice a pokračování se přehrávají z uložených tahů partie, nic se nepíše ručně), tři plány, vysvětlení a krokování skutečného pokračování; plány ověřené Stockfishem.
  - **Moje typické pozice** (`#/trenink/struktury`, karta v profilu) – deterministické rozpoznání pěšcové struktury po 12.–16. tahu (`src/lib/structures.ts`: izolovaný pěšec, visící pěšci, Carlsbad, francouzský řetěz, královská indická, Maroczy, sicilská, stonewall …) z partií v archivu; plány obou stran, vlastní partie, odkazy na cvičení.
- **Novinky ve verzi 0.16** (učitel, který vede):
  - **Opakování lekcí** – splněná lekce se připomene po 3, 10 a 30 dnech (`REVIEW_GAPS` v `src/lib/teacher.ts`): tři úlohy bez nápověd, dvě správně stačí. Nepovedené opakování se vrátí za tři dny. Krok je v denním plánu (`#/kurz/<lekce>/opakovani`).
  - **Moje zásady** (`#/trenink/zasady`) – nejvýš tři zásady z nabídky (doporučené podle typů chyb a podílu uspěchaných tahů) a jedna vlastní. Připomenou se v okně nové partie; hodnocení partie ukáže, které partie porušila (chyba typu, na který zásada míří, u „pěti vteřin“ tah do 5 s). Historie partií si zásady pamatuje (`rules`, `rulesBroken`).
  - **Ubírání pomoci** – čtyři úrovně (plná pomoc → bez Strážce). Po pěti partiích s trenérem s nejvýš jednou hrubou chybou (počítají se i ty, které zastavil Strážce) učitel pomoc ubere a dá vědět na úvodu s možností vrátit; když se hrubé chyby hromadí, navrhne pomoc vrátit; na nejnižší úrovni navrhne partii naostro. Nastavení → „Míra pomoci“.
  - **Přenos tréninku do partií** – karta v profilu porovná typy chyb na partii za posledních 30 dní s předchozími 30 a počet vyřešených úloh na odpovídající témata (`sachmat.themeDays`). Ukáže se jen při aspoň třech partiích v obou obdobích. Když je úloh hodně a chyba v partiích neubývá, denní plán nabídne místo úloh cvičení pozornosti během hry.
  - **Měsíční plán** – 28 dní s jedním zaměřením (nejslabší oblast vstupního testu, jinak nejčastější typ chyby). Denní plán dává úlohy na zaměření, profil ukazuje týden a co v něm dělat; kontrolní test po třech až čtyřech týdnech plán uzavře a porovná výsledek oblasti a hrubé chyby na partii.
  - **Přehraj si zlom znovu** (`#/partie/<id>/zlom/<půltah>`) – z klíčového momentu partie v archivu cvičení proti soupeři podobné síly (Maia, když je v zařízení, jinak „lidský“ soupeř). Cíl podle šance na výhru (udrž výhodu / nepusť soupeře do výhody / ubraň se), posouzení motorem po každém tahu, úspěch po osmi tazích. Původní tah a nejlepší pokračování až po verdiktu. Pokusy v `sachmat.replays` (sčítají se mezi zařízeními).
  - **Čas v rozhodujících chvílích** – rozbor tahu označí rozhodující chvíle (vynucený mat, zisk materiálu, jediný dobrý tah; `src/lib/critical.ts`). Hodnocení partie a profil porovnají čas v nich s klidnými tahy; v partii s trenérem signál „⚑ Tady se rozhoduje“, který zmizí, když hráč v rozhodujících chvílích přestane chybovat (jde vypnout).
  - **Vysvětlení úloh slovy** (`src/lib/puzzleExplain.ts`) – po vyřešení nebo ukázání řešení úlohy věta, proč řešení funguje (vidlička, vazba, odtažení, nekrytá figura, mat a pole kolem krále…). Počítá se z pozice a řešení v chess.js, bez AI; témata Lichess slouží jen jako nápověda. Na vzorku 3000 úloh konkrétní vysvětlení u 81 %, jinak obecná rada k tématu. V Úlohách, Woodpeckeru a kurzu.
  - **Co hrají hráči tvé úrovně** (`#/trenink/repertoar/<id>?uroven`) – pro pozice repertoáru odpovědi soupeřů z lidské knihy zahájení (Lichess, pásma 900–1800) s podílem a úspěšností, upozornění na odpovědi bez přípravy (odkaz do editoru variant) a „pasti“ – časté tahy, po kterých se soupeřům statisticky nedaří (s volitelným ověřením motorem). Lidská kniha nově nese i výsledky partií (`[san, n, výhry bílého, remízy]`, větší vzorek).
- **Novinky ve verzi 0.15**:
  - **Přehlednější Trénink a úvod** – Trénink má čtyři skupiny podle cíle (pozornost, taktika a propočet, strategie, zahájení a koncovky), v každé doporučené cvičení a zbytek pod „Další“. Úvod ukazuje plán na dnes, nejvýš jedno upozornění, Taktiku dne a týden; méně časté karty jsou sbalené.
  - **Plán podle času na tah** – většina chyb ze spěchu → „Je tu vůbec něco?“, chyby po rozmyslu → Varianta naráz / Spočítej a ohodnoť; jinak se střídá Strážce a Co se změnilo.
  - **„Zpomal“ v partii** – slabší tah zahraný do tří vteřin dostane v partii s trenérem krátké upozornění (nejvýš třikrát za partii, ne v zahájení, jde vypnout).
  - **Co je nového** (`#/novinky`) – přehled novinek po aktualizaci, obsah v `src/content/whatsnew.ts`.
  - **Zkouška zařízení** (`#/zarizeni`) – ověří motor, ukládání, Maiu, upozornění, server a databázi koncovek; výsledek jde poslat jako hlášení.
  - **Rychlejší start online** – aplikace při startu na pozadí probudí server (`/api/ping`); Online ukáže poslední známý stav hned a přepíše ho, až server odpoví.
  - **Počítadla ze dvou zařízení se sčítají** – synchronizace si u statistik pamatuje verzi naposledy viděnou na serveru (`sachmat.syncBase`) a při změně na obou stranách sečte přírůstky; rekordy a ratingy se nesčítají.
  - **Připomínka jen jednou** – i když plánovač funkci kvůli pomalé databázi spustí vícekrát.
  - **Čas na tah z Lichess a Chess.com** – import čte údaje z hodin (`clocks=true`, `[%clk]`; `src/lib/clocktimes.ts`), takže uspěchané chyby jsou vidět i ze skutečných partií. Importované partie se ukládají do Mých partií a do týdenních čísel se počítají podle dne, kdy se hrály.
  - **Archiv 200 partií** – celý archiv je jen v zařízení (`sachmat.archiveAll`, IndexedDB); mezi zařízeními se synchronizuje nejnovější část, která se vejde do limitu (asi 70 partií), a seznam smazaných partií. Moje partie mají filtr podle výsledku a druhu, hledání, stránkování a AI trenéra u partie.
  - **Koncovky z tvých partií** – aplikace projde archiv, pozice do 7 figur ověří v databázi koncovek Lichess a najde tahy, které pustily výhru nebo remízu (nejvýš 40 dotazů při otevření seznamu, 200 na tlačítko, vždy po jednom s pauzou). Z nálezů jsou cvičení v trenažéru koncovek.
  - **Jak častá je tahle chyba** – u chyby v rozboru partie věta, kolik hráčů tvé úrovně hraje stejný tah a kolik jich najde nejlepší (odhad sítě Maia; nabídne stažení, sama nic nestahuje).
  - **Strategické úlohy podle tématu** – devět témat a „Mix“ (`#/trenink/plany/<téma>`).
- **Novinky ve verzi 0.14**:
  - **Čas na tah** – partie s počítačem i online partie na hodiny ukládají, jak dlouho hráč nad tahem přemýšlel. Hodnocení partie řekne, kolik chyb vzniklo ze spěchu (do 5 vteřin), profil ukazuje podíl uspěchaných chyb z posledních partií.
  - **Hlídání únavy** – okno nové partie poradí přestávku po dvou prohrách za sebou, při klesající přesnosti ve třetí partii v řadě, po partii se třemi hrubými chybami a pozdě v noci.
  - **Je tu vůbec něco?** (`#/trenink/jetu`) – kolo deseti pozic, zhruba polovina s kombinací a polovina klidných (klidné ověřuje Stockfish). Hráč nejdřív rozhodne, jestli tam kombinace je; tvrzení musí doložit tahem.
  - **Varianta naráz** (`#/trenink/propocet/varianta`) – hráč zadá celou variantu za obě strany a teprve pak se dozví, jestli sedí s řešením a kde se rozešla.
  - **Nová témata úloh** – mat na základní řadě, útok na krále, proměna pěšce, věžové a pěšcové koncovky, nevýhoda tahu (berou úlohy ze stávajících sad).
  - **Chytřejší opakování chyb** – Moje chyby plánuje algoritmus FSRS (knihovna `ts-fsrs`, MIT): rozestup podle toho, jak hráči pozice jde; bez plánovače platí původní pevné rozestupy.
  - **Týdenní zpráva AI trenéra** – s přístupovým kódem AI trenér jednou týdně zhodnotí uplynulý týden (čísla, typy chyb, čas na tah, nejhorší momenty z partií) a navrhne tři úkoly. Stojí jeden dotaz, jde vypnout.
  - **Vzorové partie podle strategického tématu** – 8 nových komentovaných partií (izolovaný pěšec z obou stran, karlovarská struktura a minoritní útok, opěrný bod a dobrý jezdec, otevřený sloupec a sedmá řada, pěšcový řetěz, visící pěšci, dvojice střelců); tahy převzaté z veřejných sbírek partií, zastávky ověřené Stockfishem. **20 nových strategických úloh** „vyber plán“ (profylaxe, výměny, slabí pěšci, průlomy, zjednodušení…), ověřených skriptem `scripts/check-plans.mjs`.
  - **Soupeř Maia (zkušební)** – třetí styl soupeře: neuronová síť Maia 3 (5M, CSSLab University of Toronto) předpovídá tah, jaký by zahrál člověk dané síly. Běží v prohlížeči přes `onnxruntime-web` ve vlastním workeru; model (asi 14 MB se staženým běhovým prostředím) se stáhne až při prvním výběru a uloží pro hru offline. Když se nenačte nebo nestihne odpovědět, zahraje tah běžný „lidský“ soupeř. Model je šířen pod licencí **AGPL-3.0** (`public/maia/NOTICE.md`), převod je opakovatelný skriptem `scripts/maia-export.py`. Na iPhonu a iPadu zatím nevyzkoušeno.
  - **Vlastní partie** (`#/trenink/import/vlastni`) – partii odjinud lze vložit zápisem (PGN i prostý seznam tahů, česká i anglická písmena) nebo naklikat na šachovnici; rozebere se a uloží do Mých partií.
  - **Vlastní repertoár** – v Trenažéru zahájení „Moje varianty“: vlastní varianty zadané na šachovnici, z odchylek v partiích („Přidat odpověď do repertoáru“ s návrhem motoru) nebo z archivu partie.
  - **Přesné koncovky** – trenažér koncovek ověřuje výsledek pozice v databázi koncovek Lichess (`tablebase.lichess.ovh`, do 7 figur; jen s připojením, jinak rozhoduje motor). Když limit tahů vyprší ve vyhrané pozici, jednou se prodlouží.
  - **Opakovaný test** – vstupní test si pamatuje všechny výsledky, ukáže změnu po oblastech a graf; po čtyřech týdnech připomene kontrolní test.
  - **Bezpečné úložiště** – archiv partií, historie, moje chyby a deník zahájení bydlí v IndexedDB (`src/lib/kv.ts`), ostatní v localStorage. Když se zápis nevejde, aplikace to oznámí. Jednou týdně (a před smazáním nebo nahráním zálohy) vznikne automatická záloha v zařízení, poslední tři jdou obnovit v Nastavení.
  - **Synchronizace jedním požadavkem** – stažení i odeslání změn jede jedním `POST /api/sync` (dřív dva požadavky).
  - **Nahlásit problém** (`#/problem`) – hráč popíše potíž, aplikace přibalí obrazovku, verzi, zařízení, rozehranou pozici a poslední chyby (bez jména a kódů). Ukládá `/api/report` (tabulka `reports`, limit 8 denně na adresu); výpis `/api/reports` jen s hlavičkou `x-admin-key` podle proměnné prostředí `ADMIN_KEY`.
  - **Souboj v úlohách** (`#/online/s`) – dva hráči dostanou stejných deset úloh ze základní sady; vyhrává víc vyřešených, při shodě kratší čas. Pozvánka odkazem nebo výzva příteli, výsledek soupeře je vidět až po odevzdání vlastního (tabulka `duels`, `/api/duels`).
  - **Číslo na ikoně** – online partie na tahu plus chyby čekající na zopakování (jde vypnout). **Úklid databáze** jednou denně (nevyzvednuté pozvánky, prošlé kódy, stará počítadla; dohrané partie zůstávají).
- **Profil hráče** (`#/profil`) – aktuální úroveň (odhad síly spojený z ratingu partií, ratingu úloh a vstupního testu, šest pojmenovaných úrovní), šest dovedností na stupnici 0–100 (pozornost, taktika, propočet, strategie, zahájení, koncovky), vývoj za posledních 30 dní proti předchozím (hrubé chyby, přesnost, ratingy), graf odhadu síly po týdnech (stav se ukládá jednou týdně) a srovnání partií naostro s partiemi s trenérem.
- **Spustit dnešní trénink** – tlačítko na úvodní obrazovce provede kroky denního plánu jeden po druhém; nahoře běží lišta s krokem a tlačítkem „Další krok“.
- **Hodiny v partii naostro** – volitelné tempo (5+3, 10+5, 15+10, 30 min). Čas běží jen hráči na tahu a při opuštění aplikace se zastaví.
- **Cvičení „Co se změnilo?“** – po tahu soupeře označíš, které tvé figury jsou nově napadené a co soupeř přestal krýt.
- **Aplikace si pamatuje rozdělanou práci** – test a procvičování v lekci, vstupní test, kvíz kapitoly i „Hádej tah“ se ukládají po každé úloze a dají se dokončit později; u kapitol si pamatuje, kam jsi dočetl; u lekcí ukazuje nejlepší výsledek testu. Pokrok se mezi zařízeními slučuje (bere se lepší stav).
- **Moje partie** (`#/partie`) – archiv posledních 30 dohraných partií (proti počítači i online): zápis, hodnocení, průchod s trenérem, klíčové momenty, „zahrát si tuto pozici“ a export PGN. Slučuje se mezi zařízeními.
- **Tento týden** – karta na úvodní obrazovce a v profilu: dny tréninku, partie, úlohy a hrubé chyby na partii, srovnání s minulým týdnem a malý cíl na týden (navrhne se v pondělí podle minulého týdne).
- **Lichess / Chess.com** – účet se zapamatuje, aplikace jednou denně zjistí nové partie (veřejná API, přímo z prohlížeče), nabídne je na úvodní obrazovce a umí je rozebrat najednou.
- **Repertoár z vlastních partií** – v Trenažéru zahájení přehled, kde nejčastěji opouštíš naučené varianty a čím tě z nich vyvádějí soupeři (bere partie z archivu, online i importu).
- **Koncovky: 16 pozic** – k původním osmi přibyla opozice (výhra i obrana), krajní pěšec, špatný střelec, vzdálený volný pěšec, věž za pěšcem, odříznutí krále a mat dvěma střelci; všechny ověřené Stockfishem.
- **Cvičení „Spočítej a ohodnoť“** (`#/trenink/propocet/bilance`) – přečteš si vynucenou variantu, přehraješ ji jen v hlavě a řekneš, co po ní získáš (mat, dámu, věž, figuru, kvalitu, pěšce, nic). Pak se varianta přehraje na desce.
- **Tvé slepé místo tento týden** – na úvodní obrazovce věta typu „Nejčastěji ti utíkaly soupeřovy vidličky (5×)“ s odkazem na sérii 5 úloh na to téma.
- **Hra s trenérem** – soupeř Stockfish 19 (8 úrovní síly).
  - **Soupeř „jako člověk“** (výchozí) – zahájení hraje podle statistik partií hráčů podobné síly z otevřené databáze Lichess (CC0, `public/data/book/*.json`, pásma 900/1200/1500/1800, sestaveno skriptem `scripts/build-human-book.py` z měsíčního exportu 2026-11) a dál volí mezi několika kandidáty Stockfishe s „lidskými“ preferencemi (braní, brání zpět, občas přehlédne tichý tah). Mat jedním tahem nepřehlédne. Přepínač „Počítač“ vrací klasický engine. Trenér hodnotí každý tah (stejné prahy jako Lichess) a vysvětluje česky, co se stalo.
  - **Strážce pozornosti** – při hrubé chybě tě zastaví a nabídne vrácení tahu.
  - **Co hrozí?** – ukáže, co by soupeř udělal, kdyby byl na tahu znovu.
  - Stupňovaná **nápověda**, tipy k zásadám zahájení a rozbor partie.
  - Na telefonu a iPadu na výšku se rady trenéra ukazují ve **vyskakovacím okně** pod šachovnicí (na šířku vedle ní), takže není potřeba skrolovat. Lišta a zápis tahů jsou v jednom řádku. Dá se vypnout v Nastavení.
- **Trénink** (`#/trenink`):
  - **Moje chyby** – chyby z vlastních partií (s trenérem, online i importovaných) se vrací jako úlohy podle opakování s rostoucími intervaly (1, 3, 7, 14, 30, 60 dní).
  - **Strážce** – rychlé kolo 10 pozic: „Je tento tah bezpečný?“ a „Co hrozí?“, měří úspěšnost a čas.
  - **Koncovky** – 8 základních koncovek (maty, pravidlo čtverce, opozice, Lucena, Philidor) proti plné síle enginu.
  - **Import partií** z Lichess a Chess.com (veřejná API) s rozborem a uložením chyb.
  - **Bouřka úloh** – 3 minuty, co nejvíc úloh se stoupající obtížností (chyba −10 s, série 5 správných +3 s), rekord se ukládá.
  - **Propočet a vizualizace** – cesta jezdce (kolik tahů na pole), naslepo („kde skončila figura po těchto tazích?“), „spočítej všechny šachy a braní“, **kombinace naslepo** (pozici vidíš 10 s, pak se figury skryjí a celou kombinaci na 3–5 tahů zahraješ zpaměti) a **kandidátní tahy** (najdi 2–4 rozumné tahy, engine ukáže, jestli mezi nimi byl ten nejlepší).
  - **Strategické úlohy** – „vyber nejlepší plán ze tří“ s vysvětlením každé možnosti.
  - **Typické pozice** – izolovaný pěšec, opačné rošády, minoritní útok… s plánem a hrou proti enginu.
  - **Trenažér zahájení** – repertoár s opakováním v rozestupech (Leitnerovy přihrádky 0, 1, 3, 7, 14, 30, 60 dní).
  - **Editor pozice** – postav libovolnou pozici, nech ji rozebrat (3 nejlepší varianty) nebo ji dohraj s trenérem.
- **Taktika dne** na úvodní obrazovce (stejná úloha pro všechny, mění se o půlnoci), **série dní** 🔥 a **kruh denního plánu**.
- **Hra s trenérem navíc** – graf hodnocení po partii (ťuknutím přejdeš na tah), název zahájení (lichess-org/chess-openings, CC0), **odhad ratingu** z partií a volitelně **adaptivní síla** soupeře, předtahy (premove) a přejetí prstem po šachovnici pro procházení tahů.
- **Vzhled** – teplá paleta (tmavá čokoládová / světlá krémová), nadpisy písmem Fraunces (SIL OFL, `@fontsource-variable/fraunces`), světlý/tmavý/automatický motiv, 6 barev šachovnice (hnědá, dřevo, modrá, zelená, šedá, fialová), 5 sad figur, SVG ikony, úvodní průvodce pro nové hráče.
- **Můj pokrok** – přesnost a hrubé chyby v čase, úspěšnost podle taktických témat, typy přehlédnutí po měsících, rady co trénovat. Tlačítko **Export do PDF** otevře tisk (v iOS „Sdílet → Uložit do Souborů“ / „Tisk → PDF“) s upravenou tiskovou podobou.
- **AI trenér** – otázky k pozici nebo rozbor partie vlastními slovy. Volá Claude (`claude-opus-5-5`) přes Netlify AI Gateway z funkce `/api/coach`; klíč doplňuje Netlify sám (proměnné `ANTHROPIC_API_KEY` a `ANTHROPIC_BASE_URL`), v repozitáři nic není. Varianty bere jen z analýzy Stockfishe, kterou mu aplikace pošle. Denní limity: `AI_DAILY_LIMIT_PLAYER` (výchozí 30 otázek na hráče) a `AI_DAILY_LIMIT_TOTAL` (výchozí 200 celkem), nastavují se v proměnných prostředí na Netlify. Spotřebovává kredity AI Gateway. **Přístup jen na kód:** AI trenér funguje jen s přístupovým kódem. Kódy nastaví majitel v proměnné prostředí `AI_ACCESS_CODES` na Netlify (víc kódů oddělených čárkou, volitelně s popiskem `jmeno:kod`, kód aspoň 8 znaků); bez této proměnné je AI trenér vypnutý pro všechny. Hráč kód zadá v Nastavení → Trenér v partii; bez kódu se AI trenér v aplikaci vůbec neukazuje. Chybné pokusy o kód jsou omezené na 10 denně na hráče.
- **Synchronizace mezi zařízeními** (Nastavení → „iPhone, iPad a další zařízení“) – jedno zařízení vytvoří párovací kód (6 znaků, platí 10 minut, jednorázový), druhé ho zadá a dostane vlastní token ke stejnému hráči (tabulka `player_tokens`). Data (chyby, statistiky, historie, nastavení…) se ukládají po klíčích do `player_data`. Při startu a návratu do aplikace se data stáhnou, sloučí (chyby podle id, historie sjednocením, čísla ve statistikách maximem) a nahrají; server odmítne přepsat klíč, který mezitím změnilo jiné zařízení (`/api/sync`, `/api/link`, `/api/link/claim`).
- **Záloha** – export a import všech dat do souboru JSON (Nastavení).
- **Denní připomínka tréninku** – v Nastavení se zvolí hodina; plánovaná funkce `netlify/functions/remind.mts` (každou hodinu) pošle push jen tomu, kdo ten den ještě netrénoval, a napíše, kolik chyb čeká na zopakování a o jakou sérii dní by přišel („Dnes ti chybí 1 cvičení do 🔥 5“; časové pásmo podle zařízení).
- **Export partie** – PGN přes systémové sdílení (nebo schránku) a odkaz na rozbor na Lichess.
- **Značení polí** – výrazné souřadnice na okrajích šachovnice a pole či tahy zmíněné v radách trenéra (např. „f7“, „Dxf7“) jdou ťuknutím zvýraznit na šachovnici.
- **iPhone a iPad** – rozložení na šířku (šachovnice vlevo, ovládání vpravo, navigace v liště), tmavý pruh pod stavovým řádkem ve světlém režimu, návod k přidání na plochu (iOS 26: „Otevřít jako webovou aplikaci“), trvalé úložiště (`navigator.storage.persist`), displej nezhasne během partie a úloh (Wake Lock), jemná haptika při tazích (iOS 18+), klávesové zkratky pro iPad s klávesnicí (←/→ procházení, H nápověda, T hrozba, U zpět, F otočit, Esc).
- **Úlohy** – přes 41 000 úloh z otevřené databáze Lichess (CC0) + vlastní úvodní sada s podrobným vysvětlením. Základních 5 000 je v aplikaci vždy (i offline), rozšířené sady po tématech (`public/data/puzzles/*.json`) se stahují až při výběru tématu. Filtr podle témat (pozornost, vidličky, vazby, maty…), rating, opakování chybných úloh.
- **Knížka** – 19 kapitol v pěti částech: jak trénovat, myšlenkový postup proti přehlédnutím, zásady zahájení, **přehled zahájení** (otevřené, polootevřené a zavřené hry, gambity – italská, španělská, skotská, sicilská, francouzská, Caro-Kann, dámský gambit, slovanská, indické obrany, anglická… s ukázkami a doporučením, co hrát), italská hra, londýnský systém, obrana proti 1.e4 a 1.d4, taktické motivy, matové obrazce, kombinace, útok na krále, propočet variant, strategie, plány ve střední hře, pěšci a slabá pole, koncovky, věžové koncovky, praktická hra. Diagramy se dají přehrát a pozice zahrát s trenérem. Na konci každé kapitoly je **kvíz** (zahraj tah na šachovnici nebo vyber odpověď), pojmy v textu odkazují do **slovníčku**.
- **Slavné partie** – komentované partie (Morphy, Anderssen, Steinitz, Lasker, Capablanca, Rubinstein, Fischer, Karpov…) s česky psanými poznámkami a zastávkami „Co bys teď zahrál?“.
- **Online hra s přáteli** – bez registrace (jen přezdívka), pozvánka kódem nebo odkazem, tahy ověřuje server, remíza, vzdání, odveta, rozbor partie trenérem po skončení, volitelný limit času na tah (1, 3 nebo 7 dní – po vypršení si soupeř může vzít výhru), emoji reakce a rychlé zprávy („Dobrou hru!“, „Pěkný tah!“…).
  - **Přátelé a žebříček** – přátelé jsou hráči, se kterými už jsi hrál(a): vidíš, kdo je online, vzájemné skóre a můžeš je přímo **vyzvat** (dostanou push, výzvu může přijmout jen vyzvaný). Online partie mají **rating** (Elo, K = 40 prvních 10 partií, pak 24) a žebříček mezi přáteli.
  - **Sledování** – rozehranou partii přítele lze sledovat naživo.
  - **Zápas** na 2–6 partií (barvy se střídají, končí, jakmile má někdo rozhodnutou většinu) a **turnaj každý s každým** pro 3–8 hráčů (všechny partie najednou, s limitem na tah; tabulka s body a Sonneborn-Berger). Pozvánka odkazem nebo kódem, push při startu a konci. Tabulky `events` a `event_players`.
  - **Společný rozbor** po partii – oba hráči vidí stejnou pozici a šipky/kroužky (čtyři barvy), listování jedním se projeví u druhého; vidíš, jestli je soupeř v rozboru s tebou.
  - **Partie na hodiny** – tempa 3+2, 5+0, 5+3, 10+0, 10+5, 15+10 a 30+0 (minuty na partii + sekundy za tah). Čas počítá server (sloupce `clock_*` v tabulce `games`), hodiny se spustí po prvním tahu obou hráčů, tah se zpožděním sítě do 0,4 s se do času nepočítá. Komu dojde čas, prohrává (remíza, když soupeř nemá materiál na mat). Při partii na hodiny se nepošle push na každý tah, jen na konec partie.
  - **Skóre u obou hráčů** – nad a pod šachovnicí jméno, hodiny, sebrané figury a materiálová převaha (+N). Ve stavu partie je vzájemné skóre z dokončených partií proti tomuto soupeři. Backend: Netlify Functions (`netlify/functions/api.mts`) + Netlify Database (Postgres, migrace v `netlify/database/migrations`).
- **Push upozornění na tah** – Web Push (VAPID, knihovna `web-push`). Klíče VAPID si server vygeneruje sám při prvním použití a drží je jen v databázi (tabulka `app_secrets`), nic se nenastavuje ručně. Obsluha v service workeru je v `public/push-sw.js`. Na iPhonu/iPadu fungují jen z aplikace přidané na plochu (iOS 16.4+).
- Funguje **offline** a **aktualizuje se sama** (service worker, `registerType: autoUpdate`).

## Vývoj

```bash
npm install
npm run dev      # vývojový server
npm run build    # produkční build do dist/
npm run check    # kontrola typů
npm test         # testy (Vitest): obsah knížky/úloh/partií, šachová logika, online API nad PGlite
```

GitHub Actions (`.github/workflows/ci.yml`) spouští kontrolu typů, testy a build u každého pull requestu.

Pro online hru lokálně: `npm i -g netlify-cli`, `netlify database migrations apply` a pak `npm run dev` (Vite plugin `@netlify/vite-plugin` spustí funkce i lokální databázi).

Engine (Stockfish 19 lite) se při `dev`/`build` kopíruje z `node_modules/stockfish` do `public/engine/`. Načte se až při prvním výpočtu. Když prohlížeč umí `SharedArrayBuffer` a stránka je izolovaná (hlavičky COOP/COEP v `netlify.toml`), běží vícevláknová verze (2–4 vlákna), jinak jednovláknová.

## Aktualizace databáze úloh

Viz `scripts/select-lichess-puzzles.py` – vybere úlohy z `lichess_db_puzzle.csv.zst` do `public/data/lichess-puzzles.json`. Rozšířené sady po tématech vytvoří `scripts/select-puzzle-chunks.py` (do `public/data/puzzles/`). Názvy zahájení: `scripts/build-openings.mjs` (z TSV souborů lichess-org/chess-openings).

## Nasazení

Netlify buildí podle `netlify.toml` (`npm run build` → `dist`). Push do `main` = produkce, pull requesty dostanou náhled.
`sw.js` a `index.html` se necachují, takže si nainstalovaná aplikace novou verzi stáhne hned při dalším otevření.

## Licence

GPL-3.0-or-later (kvůli Stockfishi a chessgroundu, které jsou GPL-3.0).
Sady figur z projektu Lichess: cburnett (GPLv2+), merida (GPLv2+), chessnut (Apache 2.0), fantasy (MIT), mpchess (GPLv3+). Úlohy a názvy zahájení: Lichess, CC0.
