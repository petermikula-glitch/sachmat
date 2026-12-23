# Druhá hloubková kontrola (23. 12. 2026)

Kontrola všeho, co přibylo od první prosincové kontroly: verze 0.24–0.77. Tři části: server a online hra, měřicí
logika, rozhraní. První dvě prošli nezávislí pomocníci čtením kódu (nic nespouštěli); čtyři nejzávažnější nálezy
jsou ověřené v kódu, ostatní jsou podle jejich zprávy. Rozhraní je ověřené strojově (viz konec).

**Shrnutí:** žádná kritická chyba – jádro (ukládání tahů, hodiny, rating, přístupová práva, migrace) je v pořádku.
Vážnější nálezy jsou dvou druhů: (1) aplikace na několika místech tvrdí „zlepšuješ se“ nebo „prokazatelně slabší“,
aniž by to data unesla; (2) dvě místa na serveru, která se po čase sama zaseknou.

Značení: **V** vážné, **S** střední, **N** nízké. Soubor a řádek platí pro verzi 0.77.

## Stav oprav (verze 0.78)

**Opraveno:** V1, V2, V3, V4, V5, V6, S1, S2, S3, S4 (stárnutí testu), S5, S6, S7, S8, S9, S10, S11, S12.
Z nízkých: neviditelné znaky a vyhrazené jméno v přezdívce, chybný vstup bez chyby 500, avatar smazaného hráče,
odveta v partii zápasu, strop hlášení podle adresy, dotazování po trvalé chybě a u dohraného zápasu, rozehraná
partie z Lichess, text o tísni u krátkých temp. Ze sekce Rozhraní tři opravy uvedené níže.

**Doplněno ve verzi 0.79:** remíza proti soupeřově nabídce se uzavře, rozehrané partie jsou v přehledu napřed,
blokující hráč není vidět online, strop pokusů u propojení kódem, pravdivý text medailí; 109 jednosloupcových
mřížek se smí zúžit (ověřeno porovnáním snímků 41 obrazovek před a po); rozdíl úlohy − partie je změřený
(`docs/kalibrace/ulohy-partie.md`).

**Zůstává otevřené:**
- S4 druhá část: u nováčka se test počítá zároveň jako rating úloh i jako vlastní zdroj.
- V2 je řešené vyšší hranicí (2 · √2 · kolísání ratingu), ne porovnáním výkonu ve dvou obdobích ze záznamu.
- V5: volné partie po vypršení limitu server dál sám neukončuje – jen už neblokují frontu.
- Nízké: čas tahu při dvou rychlých tazích, lhůta 400 ms u diváka, rating na hodiny v zápasech, výchozí rating podle klienta, připomínka při pomalém běhu, sloučení záznamů dvou zařízení, plná
  historie a opakovaný rozbor, medaile „napoprvé“, prahy, které se nesplní, tahy zahájení v porovnání rychlosti.
- Rozhraní: mezery ve dvousloupcovém rozložení, ověření na skutečných zařízeních.
- Zdrojové obrázky (61 MB): smazání z aktuální verze by repozitář nezmenšilo – zůstaly by v historii. Zmenšení
  by vyžadovalo přepsat historii repozitáře, což se bez výslovného rozhodnutí nedělá.
- Soukromí (k rozhodnutí, ne chyba): co posílá AI trenér, kód AI trenéra v synchronizaci, viditelnost „online“.

---

## 1. Měření a statistika

Hlavní slib aplikace je „poctivé měření“. Tady mu několik míst neodpovídá.

### V1 – Počet úloh za ratingem zahrnuje i nehodnocené úlohy
`profileData.svelte.ts:44`, `todayPlan.svelte.ts:110` → `level.ts:124`.
Do „kolik výkonů stojí za číslem“ jde `puzzlesSolved + puzzlesFailed`, tedy i tematické, opakované a procvičovací
úlohy, které ratingem nehýbou. Důsledek: deset úloh v režimu procvičování vytvoří zdroj „Úlohy: kolem 900 ± 330“
z výchozího čísla, ukáže se název úrovně a uloží týdenní stav. U zkušenějšího hráče vyjde nejistota asi o 40 % menší,
než má být, a „skutečná změna“ se hlásí dřív.
**Návrh:** všude, kde počet stojí za ratingem, brát `puzzleRatingOf(log).rated` a `gameRatingOf(log).rated`.
`puzzlesSolved` nechat jen jako počítadlo aktivity. Malá změna, velký dopad.

### V2 – Šipky u ratingu a „Zlepšuješ se“ nejsou test významnosti
`significance.ts:60` (`ratingChange`): stačí rozdíl 60 bodů a 20 úloh nebo 8 partií.
Rating hráče se stálou silou kolísá sám o sobě (směrodatná odchylka asi 42 bodů u úloh, 52 u partií). Podle
simulace dostane zhruba **každý čtvrtý hráč, který se nezměnil**, hlášku „zlepšuješ se“ nebo „nedařilo se“.
**Návrh:** porovnávat výkon ve dvou obdobích spočítaný ze záznamu měřených výkonů (má časy) a hlásit změnu až od
dvou směrodatných chyb – u úloh asi 130 bodů, u partií 150–200.

### V3 – „▲ +N – skutečné zlepšení“ porovnává odhady z různých zdrojů
`Profile.svelte:153`, `level.ts:176`; týdenní stav ukládá jen číslo a počty.
Když hráč připojí účet Lichess, odhad skočí třeba z 1050 na 1480 a profil napíše „skutečné zlepšení +430“.
Opačně po 60 dnech, kdy rating odjinud vyprší. Podobně se jako zlepšení hlásí pouhé zpřesnění odhadu z výchozí
hodnoty.
**Návrh:** do týdenního stavu ukládat, ze kterých zdrojů odhad byl a s jakou nejistotou. Změnu hlásit jen při
stejné sadě zdrojů a s nejistotou obou stavů.

### V4 – „Prokazatelně slabší téma“ testuje 16 témat naráz
`themePerf.ts:89`. Každé téma se porovnává zvlášť na hladině 2 směrodatných chyb. Při 16 tématech vyjde podle
simulace „prokazatelně slabé“ téma asi **30 % hráčů, kteří žádné slabé téma nemají**. To téma pak řídí denní plán
a radu „na čem teď pracovat“.
**Návrh:** pro rodinu 16 témat zvednout hranici na zhruba 3 směrodatné chyby (pro tři dovednosti na 2,4).

### S1 – Strategie ukazuje krajní hodnoty jako rating
`skills.ts:272`. 12 z 12 úloh „Vyber plán“ dá „Strategie 2 600“, tři a méně správně „400“; jedna odpověď pohne
číslem o tisíc bodů.
**Návrh:** přidat slabý výchozí odhad kolem celkové síly (jako u vstupního testu), nebo na okraji psát „nad 1 900“
bez čísla.

### S2 – Starý ukazatel spěchu pořád řídí plán
`tempo.ts:91` (`fastShare`) → `plan.ts:279`, `Training.svelte:82`, `teacher.ts:102`, týdenní přehled.
U bleskových partií je většina tahů pod 5 s, takže vyjde „75 % chyb ve spěchu“ a plán se posune k pozornosti,
i když novější porovnání (`hasteRisk`, `troubleRisk`) říká, že spěch chyby nepřidává. Profil může ukázat obě věty
vedle sebe.
**Návrh:** rozhodování napojit na `hasteRisk` / `troubleRisk`; podíl nechat jen jako popis.

### S3 – Porovnání dvou testů přeceňuje jistotu
`significance.ts:93`, `Diagnostic.svelte:268`, `courseutil.ts:137`.
Zlepšení se hlásí, když je nový výsledek nad starým číslem – bez nejistoty starého testu. Nezměněný hráč dostane
„zlepšení“ asi ve 12 % opakování a „pokles“ v dalších 12 %. Šipky po oblastech (3 úlohy na oblast) se objeví asi
u 70 % opakování čistě náhodou.
**Návrh:** počítat s nejistotou obou testů; u přizpůsobivého testu šipky po oblastech vypustit.

### S4 – Výsledek testu nestárne a u nováčka se počítá dvakrát
`level.ts:129`. Starý test drží asi čtvrtinovou váhu navždy; hráč, který se od testu zlepšil o 400 bodů, má odhad
asi o 100 níž. U nováčka test přepíše rating úloh a zároveň je vlastním zdrojem.
**Návrh:** nejistotu testu zvětšovat s časem nebo s počtem úloh od testu.

### S5 – „Nejčastější typ přehlédnutí“ není spolehlivé zjištění
`attention.ts:69`. Test „nejčastější ze čtyř proti 25 %“ vyjde falešně u 9–22 % hráčů; pokud rozbor některý typ
přiděluje častěji obecně, vyjde skoro každému stejný. Do náhradního vzorku se míchají partie s trenérem.
**Návrh:** přísnější hranice a aspoň 12 chyb; psát „nejčastější“, ne „prokazatelně převažuje“.

### S6 – Denní plán nezná rating z Lichess
`todayPlan.svelte.ts:107` skládá vstup odhadu sám a rating odjinud vynechá. Hráč s 1900 na Lichess a bez dat
v aplikaci dostane výchozí šablonu plánu.
**Návrh:** použít společnou funkci `levelInput()`. Jednořádková oprava.

### S7 – „● stejné“ se píše, i když se nic netestovalo
`level.ts:273`. Řádek se ukáže od dvou partií za období, test potřebuje osm.
**Návrh:** psát „nelze říct“ nebo řádek skrýt.

### Nízké
- Tři prahy, které se prakticky nikdy nesplní: věta o rozporu zdrojů, verdikt u Taktiky a Strategie, dovednost
  Zahájení (potřebuje 12 úloh se značkou, která je u 2,8 % úloh).
- Text „pod desetinou času“ u tísně neplatí pro krátká tempa (hranice 20 s je třetina hodin u partie na minutu).
- Do porovnání rychlých a pomalých tahů se počítají i tahy zahájení a vynucená braní.
- Sloučení záznamů ze dvou zařízení může tiše zahodit starší řádky druhého zařízení.
- Při plné historii (300 partií) se starší importovaná partie hned zahodí a rozebírá se znovu každý den.
- Medaile a počítadlo „napoprvé“ počítají i opakované úlohy.
- Rozehraná partie z Lichess by se uložila jako remíza.

### Co je v měření v pořádku
Společné funkce významnosti, slučování zdrojů odhadu, výpočet témat, přizpůsobivý test, čtení hodin z Lichess
i Chess.com (včetně přídavku, berserku a černého na tahu), okna trendu pozornosti, křivky převodu ratingů (přepočet
dal stejná čísla), slučování záznamu podle klíče, oddělení partií s pomocí od partií bez ní.

---

## 2. Server a online hra

### V5 – Hodinová kontrola se po čase zahltí opuštěnými partiemi
`api.mts:3051`. Dotaz bere 100 nejstarších partií s limitem na tah bez dalšího filtru. Volné partie server nikdy
neukončí, takže po sté opuštěné partii se na novější nedostane: turnajové partie se přestanou uzavírat a připomínky
přestanou chodit. Nová partie má limit 72 hodin automaticky, takže sem spadne každá opuštěná.
**Návrh:** do dotazu přidat podmínku (jen partie zápasů a turnajů, nebo ty, které ještě nedostaly připomínku)
a volné partie po několika dnech po limitu ukončit.

### V6 – Zápas může natrvalo zamrznout
`api.mts:537`, `904`. Partie se uloží jako dohraná a teprve potom se počítá rating a zakládá další partie zápasu.
Když druhý krok selže (výpadek databáze, ukončení funkce), další partie nevznikne a zápas zůstane „běžící“ navždy.
**Návrh:** založení další partie udělat opakovatelné a volat ho i z hodinové kontroly a při otevření zápasu.

### S8 – Upozornění jde posílat bez omezení
`api.mts:2855`, `2653`, `959`. Nabídka odvety → zrušení → nabídka, totéž u výzev a zápasů; pokaždé odejde
upozornění. Obranou je jen zablokování.
**Návrh:** denní strop upozornění na dvojici hráčů a strop otevřených zápasů na zakladatele.

### S9 – Turnaj jde založit úplně bez časového limitu
`api.mts:963`. Takové partie hodinová kontrola nevidí; jeden nepřítomný hráč zablokuje tabulku navždy.
**Návrh:** na serveru vynutit výchozí limit 72 hodin.

### S10 – Dva hráči naráz se můžou připojit do zápasu pro dva
`api.mts:1004`. Třetí hráč zůstane v tabulce; stejně může turnaj přesáhnout 8 hráčů.
**Návrh:** nejdřív přepnout stav zápasu a hráče přidat jen při úspěchu.

### S11 – Statistiku strategických úloh jde zahltit
`api.mts:2567`. Strop 400 různých úloh je společný; jeden hráč s vymyšlenými názvy ho vyčerpá a skutečné úlohy se
přestanou sbírat.
**Návrh:** kontrolovat název úlohy proti seznamu skutečných úloh.

### S12 – Synchronizace se rozbije po překročení 80 klíčů
`api.mts:1322`. Aplikace jich má asi 73. Po dalších osmi funkcích server odmítne celou dávku a synchronizace
tiše přestane fungovat.
**Návrh:** zvednout strop, nevyhovující klíč přeskočit místo odmítnutí všeho a přidat test, který počet hlídá.

### Nízké
- Čas tahu se při dvou rychlých tazích za sebou může ztratit (zapisuje se zvlášť).
- Nabídka remízy přepíše soupeřovu nabídku místo uzavření remízy.
- Odveta jde přes server založit i u partie zápasu (aplikace ji jen skrývá).
- Hlášení problému nemá spolehlivý strop na adresu u IPv6; propojení zařízení kódem nemá počítadlo pokusů.
- Chybný vstup dává chybu 500 místo 400.
- Smazanému hráči zůstává avatar a ratingy.
- Blokovaný hráč dál vidí, že jsem online, a kód mé rozehrané partie.
- Otevřená partie se po chybě 401 nebo 404 dotazuje každé tři vteřiny donekonečna.
- Přezdívka může obsahovat neviditelné znaky; výchozí rating si nový hráč určí sám (800–2000).

### Soukromí – k vědomí
- AI trenér posílá do služby Anthropic přezdívku, text profilu a otázku.
- Přístupový kód k AI trenérovi se synchronizuje na server nešifrovaně.
- Kdo s tebou někdy hrál, vidí, že jsi online, a může sledovat tvou rozehranou partii.

### Co je na serveru v pořádku
Zámek při ukládání tahu (všechny souběhy), hodiny, opakovatelnost hodinové kontroly, oddělený rating, odveta
s výměnou barev, přístupová práva u každé akce, správa (klíč, počítadlo pokusů), všechny dotazy parametrizované,
přejmenování jednou denně, blokování u pozvánek, migrace jen přidávají.

---

## 3. Rozhraní

Strojová kontrola na 402 × 874 (iPhone 17) při písmu 100 % a 135 % a na 1440 × 900: 40 obrazovek, rozehraná
partie, okno nové partie, online partie dvou hráčů, archiv. Hlídá se přetékání, zalomené štítky, oříznutý text,
překryvy.

**Nalezeno a opraveno** (0.71–0.77): přepínač záložek na dva řádky, karta dovedností, výběr tematické pozice
roztahující Online, čtyři obrazovky přetékající při větším písmu, archiv a řádek přítele, okno „Zastav se!“ přes
šachovnici, rady trenéra přes ostatní karty, úzký sloupec na počítači.

**Opraveno při této kontrole:**
- Formulář nové online partie by se na telefonu zavřel hráči pod rukama, jakmile se načtou přátelé.
- Mezipaměť obrázků měla strop 120 souborů při více než 300 – offline by obrázky mizely.
- Panel „Zastav se!“ mohl na malém telefonu zakrýt spodní řady šachovnice.

**Zůstává:**
- Stejný vzor chyby (jednosloupcová mřížka, kterou dlouhý obsah roztáhne) je v kódu na desítkách míst; opravená
  jsou ta, kam kontrola dosáhla. **Návrh:** jednou projít všechny `display: grid` bez šířky sloupce.
- Sbalení karet na telefonu se rozhoduje při otevření obrazovky; po otočení telefonu se nezmění.
- Na počítači zůstávají ve dvousloupcovém rozložení mezery pod kratší kartou.
- Zdrojové obrázky zabírají v repozitáři 61 MB (celý repozitář 42 MB zabalený). **Návrh:** přesunout mimo
  repozitář nebo zmenšit.
- Neověřeno na skutečných zařízeních: Safari na iPhonu, spouštěcí obrazovka, sdílení s obrázkem, čtečka obrazovky.

---

## Doporučené pořadí

1. **V1, S6, S7** – malé opravy s velkým dopadem na poctivost čísel (hodina práce).
2. **V5, V6, S9** – server se jinak po čase zasekne sám; týká se každého, kdo hraje online.
3. **V2, V3, V4** – „zlepšuješ se“ a „slabší téma“ jen tehdy, když to data unesou. Větší práce, ale je to jádro
   toho, co aplikace slibuje.
4. **S1–S5** – zpřesnění dalších tvrzení.
5. **S8, S10–S12** a nízké nálezy – až bude online hrát víc lidí.
