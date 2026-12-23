# Postup prací po hloubkové kontrole

Tento soubor je předávka mezi rozhovory: říká, co je hotové, co je na řadě a podle čeho pokračovat.
Po každé sloučené verzi ho aktualizuj.

## Podklady

- Shrnutí kontroly, schválený plán a pět rozhodnutí: `docs/hloubkova-kontrola-2026-12.md`
- Podrobné nálezy se soubory a řádky: `docs/audit-2026-12/` (`algorithms.md`, `content.md`, `online.md`, `ux.md`, `benchmark.md`)
- Kalibrace soupeřů: `docs/kalibrace-souperu.md`

## Schválená rozhodnutí (22. 12. 2026)

1. Pořadí etap 1 → 2 → 3 → 4 → 5 → 6.
2. Úroveň hráče na stupnici Lichess (rapid), vždy jako rozsah s nejistotou.
3. Soupeři jen „Úroveň 1–8“ bez čísla, dokud nejsou zkalibrovaní.
4. Úloha s nápovědou nebo přeskočená se počítá jako nevyřešená; k tomu režim procvičování bez hodnocení.
5. Pět záložek místo šesti (Domů, Hrát, Trénink, Knížka, Já).

## Stav etap

| Etapa | Obsah | Stav |
|---|---|---|
| 1 | Rychlé opravy | verze 0.23 |
| 2 | Poctivé měření: záznam měřených výkonů, jedno číslo úrovně s rozsahem, kalibrace soupeřů, měřená partie, přizpůsobivý vstupní test | všech sedm částí ve verzích 0.24–0.31; zbývají dodělávky sepsané níže |
| 3 | Jedna cesta (stupně 1–4) a zjednodušení ovládání | **rozpracováno**: části 1–8 a kus 9 ve verzích 0.35–0.45; zbytky u jednotlivých částí níže |
| 4 | První kroky pro nováčky (stupeň 0) | verze 0.46–0.50; zbytky níže |
| 5 | Online hra: kontrola časů na serveru, hodnocená / přátelská partie, tematické partie, společný rozbor | verze 0.51 a 0.53–0.56; zbytky u bodů 4 a 6 níže |
| 6 | Mistrovská třída (stupeň 5), úlohy nad 2300, připojení účtu Lichess | rating z Lichess / Chess.com jako zdroj odhadu síly (0.58), stupeň 5 Cesty z výkonových cílů (0.61). Nehotové: vlastní lekce a obsah pro stupeň 5, úlohy nad 2500 |

## Etapa 5 – navržené rozdělení na verze

Podklady: `docs/audit-2026-12/online.md` (nálezy A1–A15, B1–B10, tabulka priorit).

1. ✅ (0.51) **Úspornější dotazování, jen klient** (A7, první úroveň): dohraná partie se po 2 minutách přestane ptát, přehled Online po 45 s.
2. ✅ (0.53) **Server: hodinová kontrola** v `netlify/functions/remind.mts` (A2, B2): ukončit partie s vypršenými hodinami, uzavřít turnajové partie po limitu na tah, připomenout hráči blížící se limit. Potřebuje vytáhnout z `api.mts` společnou funkci na ukončení partie (dnes je jen uvnitř obsluhy požadavku).
3. ✅ (0.53) **Server: tah se ukládá proti stavu partie, ne proti verzi** (A3) – reakce nebo společný rozbor už neshodí soupeřův tah.
4. ✅ částečně (0.55) **Hodnocená / přátelská partie, ztlumení, limity nabídek** (A6, B1). Blokování a jedno přejmenování denně ve verzi 0.57. Oddělený rating na hodiny ve verzi 0.62. Výchozí rating podle odhadu síly od 0.64. Nehotové: ztlumení je jen na zařízení (nesynchronizuje se), blokovaný se od 0.64 nepřipojí kódem do pozvánky ani zápasu; do turnaje pro víc hráčů ano.
5. ✅ (0.54) **Tematická partie z pozice** s výměnou barev (D1): `src/content/thematic.ts`, jen pro jednu partii (ne zápas ani turnaj).
6. ✅ částečně (0.56) **Společné shrnutí po partii**: přesnost a klíčové momenty obou hráčů (D2, B9). Časy na tah na serveru od 0.62 (textové shrnutí, ne graf). Nehotové: varianty mimo partii ve společném rozboru, rozbor pro diváky.

Body 2–6 mění serverovou funkci a databázi, které se nasazují sloučením do `main`. Dělat je, až je půjde vyzkoušet v náhledu na dvou zařízeních; proto je tahle větev neobsahuje.

## Etapa 4 – navržené rozdělení na verze

Podklady: `docs/audit-2026-12/content.md` §1.2 a §8 (stupeň 0, 12 krátkých lekcí), `ux.md` 9.3 (prvních 10 minut nováčka).

1. ✅ (0.46) **Tahy figur hrou**: věž, střelec, dáma, jezdec, král, pěšec (`src/lib/firstSteps.ts`, `#/prvni-kroky`); volba „Šachy teprve poznávám“ v úvodním průvodci.
2. ✅ (0.47) **Šach, mat a pat**: poznat šach a tři způsoby, jak z něj; mat proti patu; mat jedním tahem (`src/lib/firstRules.ts`).
3. ✅ (0.48) **Zvláštní tahy a hodnota figur**: rošáda, braní mimochodem, proměna; 1-3-3-5-9 a výhodná výměna (`SPECIAL_UNITS`).
4. ✅ (0.49) **Šachovnice a zápis**: najdi pole podle jména; K D V S J, x, +, #, O-O. Remízy (`NOTATION_UNITS`). Pravidlo 50 tahů je jen ve výkladu okruhu, vlastní úlohu nemá.
5. ✅ částečně (0.50) **První partie**: karta se třemi zásadami a partie s trenérem proti nejslabšímu soupeři; První kroky jako krok plánu nováčka a stupeň 0 na Cestě.

Od 0.63 má první partie živý seznam tří zásad a První kroky závěrečnou zkoušku z 15 úloh. Co z etapy 4 zbylo: šablona plánu pro pásmo pod 800 je jen krok „První kroky“ nahoře, zbytek plánu je šablona „základy“; úlohy na pravidla jsou krátké (2–5 na okruh) a pravidlo 50 tahů nemá vlastní úlohu; nápověda „tečky povolených tahů“ v první partii není.

## Etapa 3 – navržené rozdělení na verze

Podklady: `docs/hloubkova-kontrola-2026-12.md` (etapa 3), `docs/audit-2026-12/ux.md` (§1, §9 a tabulka priorit), `content.md` (cesta a stupně).

1. ✅ (0.35) **Pět záložek** (Domů, Hrát, Trénink, Knížka, Já) s přepínači částí. `ux.md` 1.2, 1.3.
2. ✅ (0.36) **Hrát bez okna se sedmi volbami**: volba režimu, shrnutí výchozích voleb a „Upravit volby“. `ux.md` 1.4. (Okno zůstalo oknem – po příchodu na Hrát bez rozehrané partie se pořád otevře samo.)
3. ✅ částečně (0.37) **Trénink jako cesta, ne katalog**: jedno doporučení na obrazovku, Moje partie pod Hrát, profil a pokrok pod Já. Nehotové z `ux.md` 1.1 a §9.2: řádky dovedností místo dlaždic, „Všechna cvičení“ na jedné stránce, přejmenování žargonu („Varianta naráz“, „Je tu vůbec něco?“, „Najdi plán“ × „Nejlepší plán“), přesun Zásad a Typických pozic pod Já a Přidat partii / Editoru pod Hrát.
4. ✅ částečně (0.35) **Já**: Profil a Můj pokrok jsou části jedné záložky (Přehled / Podrobnosti). Nehotové: obsah se pořád překrývá (týdenní čísla, ratingy) a zbytek přestavby dovedností (F1.4).
5. ✅ (0.40, 0.44) **Obrazovka „Cesta“** se stupni 1–4 z toho, co už je (`src/content/path.ts`, `#/cesta`); kurz říká „Stupeň“. Nehotové: kurz má dál vlastní tři stupně (ty na cestě jsou čtyři a dělí lekce jinak) – sjednotit, až bude stupeň 0; stupeň nekončí smíšeným testem bez názvů témat; cvičení, zahájení (repertoár) a strategické úlohy na cestě nejsou; cesta není na úvodní obrazovce.
6. ✅ částečně (0.41) **Testy lekcí**: lekce splněná až druhým úspěšným testem v jiný den (`applyTest`). Nehotové: testy tří strategických lekcí pořád zkoušejí něco jiného, než lekce učí (lekce 17, 19, 20, 21 – `content.md` 2.2); potvrzení lekce je od 0.42 krok denního plánu. Od 0.43 se lekce o struktuře a o plánu testují úlohami „Nejlepší plán“ na svá témata (`kind: 'plans'`). Zbývá: lekce „Realizace převahy“ a „Obrana horších pozic“ mají dál taktické úlohy s volně souvisejícími tématy; lekce 1 (myšlenkový postup) se testuje hledáním visících figur, ne kontrolou před tahem.
7. ✅ částečně (0.45) **Jedna fronta opakování**: jeden přehled nad pěti zdroji (`reviewQueue`). Nehotové: zdroje mají dál každý vlastní plánování (FSRS jen u chyb), koncovky a přečtené kapitoly se neopakují vůbec, fronta není na úvodní obrazovce ani v denním plánu jako jeden krok.
8. ✅ (0.38, 0.39) **Tři šablony plánu podle úrovně** (`planTemplate`) a krok „hodnocené úlohy (mix)“ (`ratedMixDue`). Nehotové z F7.2: otázka „Na čem chceš pracovat?“ v úvodním průvodci; šablona se hráči nikde neukazuje; pásmo pod 800 (pravidla, vidění šachovnice) patří k etapě 4.
9. ✅ částečně (0.40) **Tišší trenér pro pokročilé**: výchozí „menší pomoc“ od síly 1500 (`advancedDefault`). Jedna hlavní akce po partii ve verzi 0.59. Nehotové: méně vyskakovacích karet za dobré tahy a přísloví v zahájení na menší pomoci (`ux.md` 9.5); tři překryvy za sebou před koncem partie (`ux.md` 2.6) zůstávají.

## Etapa 2 – navržené rozdělení na verze

Každá verze má být samostatně nasaditelná.

1. ✅ (0.24) **Záznam měřených výkonů.** Partie naostro a úlohy napoprvé se ukládají jako seznam (kdy, soupeř, styl, výsledek). Synchronizace seznamy sjednotí a rating se z nich přepočítá. Viz `algorithms.md` F-FIX-5, F-FIX-7.
2. ✅ (0.25) **Úlohy.** Nápověda a přeskočení jako nevyřešeno, tematické úlohy bez hodnocení, režim procvičování. Viz F-FIX-3, F-FIX-4.
3. ✅ (0.28) **Kalibrace soupeřů.** Zápasy každý s každým včetně stylů „jako člověk“ a Maia, tabulka sil s nejistotou, rating zvlášť podle stylu. Viz F3.1–F3.3.
4. ✅ (0.26) **Jedno číslo úrovně s rozsahem** a stránka „Jak se to počítá“. Viz `algorithms.md` §12, `ux.md` 3.1 a 3.6.
5. ✅ (0.27) **Měřená partie** s pevnými pravidly a její zařazení do týdenního plánu; krátká prohra naostro se počítá. Viz F3.3, F-FIX-6, F7.1.
6. ✅ (0.31) **Přizpůsobivý vstupní test.** Viz F2.1–F2.3, `content.md` §2.4, `benchmark.md` (návrh testu).
7. ✅ (0.30) **Jedno pravidlo „je ta změna skutečná?“** pro šipky, nejslabší téma, „co ti pomáhá“ a medaile; dovednosti jen z výkonů bez pomoci. Viz F1.3, F1.4, F5.x, F6.x.

### Co je hotové z části 1 a co z ní zbylo

- Hotovo: záznam `sachmat.ratedLog` (`src/lib/ratedLog.ts`), ratingy se z něj přepočítávají, synchronizace záznamy sjednocuje, bilance partií v Mém pokroku.
- Styl soupeře je v záznamu uložený, ale síla se zatím bere jen podle úrovně (`opponentStrength`); rating podle stylu přijde s kalibrací (část 3).
- Zbylo z F-FIX-7: rozehraná partie naostro, kterou synchronizace nahradí partií z jiného zařízení, se nepočítá jako prohra; medaile „100 úloh napoprvé“ dál počítá `stats.puzzlesSolved` včetně opakovaných (počet hodnocených úloh už je v záznamu: `puzzleRatingOf(log).rated`); přechodné zrychlení ratingu úloh po staré inflaci. Vzít s částí 2 a 7.

### Co zbylo z části 2

- Vyřešeno v 0.38: denní plán jednou za pár dní zařadí hodnocené úlohy naslepo (`ratedMixDue`).
- Úloha viděná jinde (Bouřka, Datel, kurz, test) se v Úlohách dál bere jako nová (`algorithms.md` F6.1).

### Co zbylo z části 4

- Rozdíl úlohy − partie (`PUZZLE_OFFSET = 300 ± 150`) je předpoklad z auditu (§12), ne měření. Ukotví ho až připojení účtu Lichess (etapa 6); importované partie z Lichess už v archivu jsou a mají rating soupeřů – dá se z nich spočítat výkon jako nejsilnější zdroj.

### Co ukázala kalibrace (část 3) a co z ní zbylo

Výsledky: `docs/kalibrace/README.md`. Změřené síly jsou v `OPPONENT_STRENGTH` (`src/lib/ratedLog.ts`).

- Stupnice je soupeři mezi sebou, ne lidský rating; nejistota převodu partií v odhadu síly (`BOT_SCALE_SD = 250`) proto zůstává. Ukotví ji až účet Lichess (etapa 6).
- Úrovně 7–8 stylů „Počítač“ a „Jako člověk“ jsou změřené málo (16–52 partií, ± 95 až ± 185). Doměřit: `PAIRS=h7-e7,h7-e6,h8-e7,h8-e8,h7-h8,h6-h7 node scripts/calibrate.mjs`, asi 30 minut.
- **Maia skoro nesílí s úrovní**: úroveň 8 hraje zhruba jako „Počítač“ úroveň 4, úrovně 4 a 5 jsou stejné. Od 0.29 to okno nové partie říká (popis podle `comparableEngineLevel`); počet nabízených úrovní zůstal 8. Rozhodnuto (0.64): Maia si nechává 8 úrovní. Každá úroveň je jiná síť natrénovaná na partiích lidí jiného ratingu, takže se liší stylem chyb, i když proti počítači vycházejí podobně silné; okno nové partie dál ukazuje srovnatelnou úroveň „Počítače“.
- Opraveno v 0.29: „Jako člověk“ na úrovních 7–8 už nezávisí na rychlosti zařízení (strop hloubky, čas jen pojistka) a v partii s trenérem nečte rozbor trenéra z paměti motoru. Vliv mazání hashe na sílu s trenérem změřený není; naostro se nic nezměnilo, takže změřené síly platí.
- Úrovně 3–5 stylu „Jako člověk“ jsou blízko u sebe (1270 / 1360 / 1490).
- Výběr tahu „jako člověk“ v jasně vyhraných pozicích je skoro náhodný mimo mat jedním tahem (`human.ts:95`, z četby kódu, neměřeno).
- Údaj z prosincové kontroly „Jako člověk poráží Počítač 19–1“ se nepotvrdil (10 výher, 1 remíza, 3 prohry na úrovni 1).

### Co zbylo z části 6

- **Blok pro úplné nováčky** (pravidla, „která figura visí“, mat jednou figurou) v testu není: nejslabší hráč dostává nejlehčí úlohy na pozornost z databáze (od ratingu asi 520). Patří k etapě 4 (první kroky pro nováčky).
- **Znalostní otázky** (opozice, zásady zahájení, plán – `content.md` §2.4) v testu nejsou; měří jen taktiku a zvlášť hodnocení pozice.
- **Oblasti**: z 12–18 úloh připadají na oblast 2–3, „nejvíc ti chybí“ je tedy dál hrubé. Oblast „Koncovky“ pořád bere obecnou značku `endgame` (`content.md` F16).
- Čas na úlohu se neměří (odhalil by hádání).
- Simulace v `tests/adaptiveTest.test.ts` počítá s ideální bankou úloh; skutečná banka má na okrajích (pod 600, nad 2200) úloh málo, tam bude odhad hrubší.

### Dodělávky po etapě 2

Uživatel 22. 12. 2026: pokračovat postupně podle plánu, na větvi, do `main` sloučit až nakonec.

- ✅ (0.32) Statistika témat jen z prvních pokusů, spěch proti podílu všech rychlých tahů, týdenní cíl jen z partií bez pomoci.
- ✅ (0.33) První krok přestavby dovedností: témata úloh proti průměru hráče na stupnici ratingu (`src/lib/themePerf.ts`).
- ✅ (0.34) Rada „na čem teď pracovat“ jen z měřených výkonů (`recommendFocus`); denní plán, Trénink a profil pro AI trenéra berou slabé téma z `provenWeak`.
- ✅ (0.52) F1.4: šest skóre 0–100 nahradily odhady na společné stupnici (`src/lib/skills.ts`). Strategie se od 0.60 měří z prvních pokusů u úloh „Nejlepší plán“ (obtížnost je odhad podle úrovně úlohy, ne měření). Zbývá: Zahájení měří jen taktiku v prvních tazích a potřebuje ~300 hodnocených úloh, než se ukáže; Pozornost je četnost, ne body ratingu; trenažér koncovek a repertoár se do odhadu nepočítají (nejsou to hodnocené první pokusy). Řádky dovedností v Tréninku pořád chybí.

### Co zbylo z části 7

Pravidla jsou v `src/lib/significance.ts`. Nedodělané z nálezů F1.4, F5.x a F6.x (`algorithms.md`):

- **Dovednosti** (F1.4) jsou dál šest skóre 0–100 z různých zdrojů; jen Pozornost a část Strategie teď berou partie bez pomoci. Přestavba na odhad na společné stupnici s nejistotou z klouzavého okna je velká práce (L) a hotová není.
- **Statistika témat** (F6.2): od 0.32 jen první pokusy v Úlohách a první cyklus Datla; úlohy z kurzu se počítají dál a starší čísla se nepřepočítala.
- **Spěch** (F5.2): od 0.32 profil porovnává chybovost rychlých a pomalých tahů. Práh 5 s je pořád stejný pro všechna tempa a denní plán se dál řídí starým podílem (`fastShare`, `plan.ts`).
- **Typy chyb** (F5.1) se dál vypisují jako počet bez jmenovatele a z míchaných zdrojů; četnosti se s partiemi bez pomoci nepárují.

### Co zbylo z části 5

- Změny ratingu se po partii zaokrouhlují na celé body (`ratingDelta`): výhra nad soupeřem o 700 bodů slabším dá +1. S rozmezím ± 1 úroveň kolem navrženého soupeře to už nejde nahánět, zlomkové změny tedy nejsou nutné.
- Vyřešeno v 0.42: když za Maiu zahraje náhradní soupeř, měřená partie se přepne na tréninkovou.

## Co z etapy 1 zůstalo otevřené

- Online: server neřeší vypršené časy sám (jen při otevření partie); rating jde nahánět do denního limitu krátkými partiemi zakončenými matem; nabídky odvety a remízy nemají omezení počtu. Etapa 5, body 2 a 4.
- Krok plánu „N úloh“ (`ux.md` B7): od 0.25 se úloha počítá až po tahu hráče; tah podle ukázané šipky se ale počítá dál.
- Test lekce stále nutí úlohu po chybě dořešit (jen vstupní test jde rovnou dál).

## Způsob práce

- Změny ve větvi, žádost o sloučení do `main`, odkaz na náhled Netlify; sloučit jen na výslovný pokyn.
- Při každé změně zvýšit verzi v `package.json` a přidat blok do `src/content/whatsnew.ts`.
- Nejvýš jeden až dva pomocníci naráz a jen na velké oddělené celky; dlouhou strojovou práci (zápasy soupeřů, testy) pouštět jako skripty na pozadí.
- Před sloučením: `npx svelte-check`, `npx vitest run`, `npm run build`, prohlížečové testy (`e2e/README.md`). Testy s šachovým motorem při zátěži stroje občas kolísají; při selhání je pusť samostatně.

## Po dokončení plánu šesti etap (verze 0.65–0.66)

- ✅ (0.65) **Automatický rozbor nových partií** z Lichess / Chess.com: nejvýš dvě denně po otevření úvodní obrazovky, chyby do Mých chyb (`src/lib/autoImport.ts`, `autoImport.svelte.ts`, `importGames.ts`). Pozornost se měří přednostně z partií proti lidem.
- ✅ (0.66) **Převod ratingů změřený** na vzorku hráčů (`docs/kalibrace/prevod-ratingu.md`). Převod z Chess.com stojí jen na 14 a 12 hráčích – až bude větší vzorek, přepočítat.
- ✅ (0.66) **Test lekce Obrana horší pozice** hledá tah, který pozici drží (18 pozic, `src/content/defendTest.ts`).
- ✅ (0.66) **Měření obtížnosti strategických úloh**: sbírají se první pokusy (součty po pásmech síly). Obtížnost se změní, až bude dat dost; do té doby platí odhad podle úrovně úlohy. Posílá se jen hráčům s online účtem.

Zbývá a nápady: vlastní lekce pro stupeň 5, úlohy nad 2500, graf času na tah, tematická partie v zápase, automatický rozbor i mimo úvodní obrazovku (teď se odchodem přeruší), vyzkoušení na skutečných zařízeních a na začátečníkovi.

## Úpravy rozhraní (verze 0.67)

Průchod se snímky na telefonu a počítači (23. 12. 2026) a automatická kontrola přístupnosti (axe, pravidla WCAG 2 A a AA) na 11 obrazovkách ve světlém i tmavém vzhledu – bez nálezu.

- ✅ Profil rozdělen na Přehled a Podrobnosti; na telefonu z asi 3 800 na 1 900 bodů výšky.
- ✅ Návod k instalaci sbalený, dnešní plán je hned nahoře.
- ✅ Přejmenovaná cvičení: Varianta naráz → Celá varianta zpaměti, Je tu vůbec něco? → Taktika, nebo klid?, Nejlepší plán → Vyber plán, Najdi plán → Plány mistrů. Adresy (`#/trenink/…`) a klíče úložiště zůstaly.
- ✅ Na konci partie jedno okno; sebereflexe dělí dlouhou partii na části.
- ✅ Tišší trenér od úrovně „Menší pomoc“.
- ✅ Graf času na tah ve společném shrnutí; osa u dovedností; „ještě N úloh“ místo „málo dat“.
- ✅ Automatický rozbor běží i mimo úvodní obrazovku, zastaví ho partie nebo cvičení.

Od 0.68 karta Pozornost (typ přehlédnutí, trend, souvislost s časem – `src/lib/attention.ts`); od 0.69 stupnice písma o sedmi velikostech (`--fs-*` v `app.css`).

Nehotové: kontrola přístupnosti je jen automatická (čtečka obrazovky a ovládání klávesnicí ručně zkoušené nejsou); společné shrnutí a test obrany jsem na telefonu neviděl se skutečnými daty; časová tíseň (zbývající čas na hodinách) se u chyb nesleduje, jen rychlost tahu.

