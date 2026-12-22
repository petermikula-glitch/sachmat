# Hloubková kontrola aplikace Šachmat (prosinec 2026)

Cíl kontroly: zjistit, co aplikaci dělí od toho, aby byla nejlepším šachovým trenérem – aby přesně poznala úroveň hráče, vedla ho krok za krokem od nováčka k mistrovství, počítala skóre objektivně a zůstala čistá a jednoduchá.

## 1. Shrnutí

**Co je dobré a má zůstat**

- Šachový obsah je věcně správný. Prověřeno bylo 282 pozic, 106 vyučovaných variant motorem Stockfish a 32 koncovek proti tabulkám koncovek. Nenašel se žádný špatný tah ani chybné hodnocení.
- Denní plán s tlačítkem „Spustit dnešní trénink“ je správná páteř aplikace.
- Online hra funguje spolehlivě: každý tah kontroluje server, hodiny běží na serveru, zprávy jsou jen předvolené.
- Při průchodu celé aplikace v prohlížeči nic nespadlo a neobjevila se jediná chyba v konzoli. Tmavý vzhled je čistý, dotykové cíle mají správnou velikost.

**Šest hlavních problémů**

1. **Síla počítačových soupeřů neodpovídá popiskům.** „Úroveň 4 ≈ 1300“ porazila při měření „Úroveň 5 ≈ 1500“ 10:0 a „Úroveň 7 ≈ 2100“ 7:1. Rating z partií se počítá právě proti těmto popiskům, takže vychází jinak podle toho, kterého soupeře si vybereš.
2. **Úroveň hráče se skládá ze tří různých stupnic** (popisky soupeřů, rating úloh, vstupní test) a ukazuje se jako jedno číslo bez nejistoty. Jeden hráč tak v aplikaci vidí čtyři různá „moje hodnocení“.
3. **Vstupní test úroveň nerozpozná.** Umí vrátit jen rozsah asi 830–1730. Kdo odpoví na všechno „nevím“, dostane 860; kdo vyřeší všechno, dostane 1660. Kontrolní test po měsíci je navíc pokaždé stejný.
4. **Chybí cesta pro nováčka a není jedna souvislá cesta pro ostatní.** Pravidla se nikde neučí. Řazených je jen 24 lekcí kurzu, a ten je jedna z 29 položek v Tréninku.
5. **Aplikace tvrdí víc, než z dat ví.** Šipky „zlepšuješ se“, „nejslabší téma“ nebo „co ti pomáhá“ se při simulaci rozsvítily v 76–88 % případů, i když se nic nezměnilo.
6. **Je toho moc najednou.** Trénink má 29 odkazů, profil 11 karet, po partii je asi 10 různých navazujících akcí. Pokročilého hráče trenér ve 14 tazích přerušil nejméně 13krát.

## 2. Jak kontrola proběhla a jak moc jí věřit

Pět souběžných kontrol:

| Oblast | Co se dělalo |
|---|---|
| Výpočty skóre a úrovně | Čtení kódu, simulace, zápasy soupeřů proti sobě (8–20 partií na dvojici) |
| Obsah a výuka | Přečtení všech lekcí, kapitol, kvízů a slovníčku; ověření pozic motorem a tabulkami koncovek |
| Online hra | Čtení celého serveru; nálezy ověřené spuštěním skutečného serveru v testovacím prostředí |
| Ovládání a grafika | Průchod aplikace v prohlížeči za čtyři typy hráčů (nováček, hobby hráč, pokročilý, dva hráči online), 215 snímků obrazovky |
| Srovnání s nejlepšími | Lichess, Chess.com, Chessable, ChessTempo, Aimchess a další; poznatky o učení |

**Omezení, která je fér říct:**

- Zápasy soupeřů proběhly na počítači, ne na telefonu, a je jich málo. Výsledky jako 10:0 a 19:1 jsou průkazné, těsné výsledky ne.
- Žádné měření nedokáže říct, jakému lidskému ratingu který soupeř odpovídá. To zjistíme až kalibrací (viz kapitola 3).
- Ovládání se zkoušelo v prohlížeči Chromium s napodobením telefonu, ne na skutečném iPhonu.
- Stránky Lichess a Chess.com nešly při srovnání číst přímo, část údajů pochází z výňatků vyhledávání.
- Tvrzení o přesnosti vstupního testu a o „šumu“ v šipkách vycházejí ze simulací, ne z dat skutečných hráčů.

## 3. Hodnocení a úroveň hráče

Tohle je nejdůležitější oblast: od úrovně se odvíjí plán, obtížnost úloh i síla soupeřů.

### 3.1 Co už je opraveno

| Verze | Oprava |
|---|---|
| 0.22 | Rating z partií mění jen partie naostro. Dosavadní rating se jednou přepočítal. |
| 0.22 | Opuštěná partie naostro je prohra. |
| 0.22 | Rating úloh mění jen první pokus o novou úlohu; s nápovědou a při opakování se nemění. |
| 0.22.1 (připraveno) | U nové instalace se do počtu započítaných partií už nedostanou partie s trenérem. |
| 0.22.1 (připraveno) | Graf vývoje v profilu po přepočtu neukáže falešný propad. |
| 0.22.1 (připraveno) | Dlaždice „Rating z partií naostro“ ukáže pomlčku, dokud není žádná partie naostro. |

### 3.2 Co zbývá

**Kritické**

- **Žebříček soupeřů není žebříček.** Úrovně 1–4 nastavují motoru „dovednost“ (0, 2, 4, 7), úrovně 5–8 nastavují „Elo“ (1500–2600). Motor si Elo převádí na dovednost zhruba 1,5 – 3,4 – 4,6 – 7,8. Skutečné pořadí síly tak vyšlo: Úroveň 1 < 5 < 2 < 6 ≈ 3 < 7 < 4. (To, že se oba mechanismy míchají, jsem ověřil v kódu; převodní vzorec pochází z paměti pomocníka a zápasy jsou jeho měření.)
- **Tři různí soupeři mají jeden popisek.** „Jako člověk“ (výchozí) porazil „Počítač“ se stejnou úrovní 19:1. Za výhru nad oběma dostaneš stejně bodů. Maia je třetí, opět jiný soupeř.
- **Úroveň v profilu průměruje neslučitelná čísla.** Rating úloh je na stupnici úloh Lichess, která bývá o stovky bodů výš než rating partií. Aplikace odečítá pevných 120 bodů bez opory v datech. Nový hráč bez jediného výsledku je označen „Mírně pokročilý“.

**Důležité**

- **Rating úloh si hráč nechtěně vybírá sám.** Úlohu, kterou nevidí, může přeskočit tlačítkem „Další úloha“ nebo si vzít nápovědu, a nic se nepočítá. Hodnotí se jen úlohy, u kterých si věří. V simulaci to rating zvedlo asi o 240 bodů.
- **Tematické úlohy se hodnotí jako úlohy naslepo.** Když předem víš, že jde o „mat jedním tahem“ nebo „vidličku“, je to silná nápověda. Denní plán přitom posílá hlavně na tematické úlohy.
- **Krátká prohra naostro nic nestojí.** Partie se počítá až od 10 tahů. Kdo ztratí dámu v 8. tahu a vzdá, rating neztratí.
- **Hodnocená partie má příliš volná pravidla.** Hráč si volí barvu, soupeře i hru bez hodin. Opakované výhry nad nejslabším soupeřem přidávají po bodu skoro donekonečna.
- **Slabý soupeř hraje s trenérem silněji než naostro.** Rozbor trenéra a tahy soupeře sdílejí paměť motoru, takže slabý soupeř „opisuje“ z hlubokého rozboru. Velikost vlivu v aplikaci změřená není, v simulaci byla výrazná.
- **„91 % přesnost – Výborně odehraná partie“ po třech hrubých chybách a vzdání.** Přesnost je průměr všech tahů, takže hodně snadných tahů v prohrané pozici ji zvedne.
- **Dovednosti v profilu měří něco jiného, než říkají.**
  - Pozornost se počítá i z partií s trenérem, kde hrubé chyby zastaví Strážce.
  - „Strážce 0 %“ se objeví i hráči, který Strážce nikdy nespustil. Čtyři různá cvičení totiž sdílejí jedno počítadlo.
  - Propočet je celoživotní úspěšnost na úlohách přiměřených ratingu, takže vychází 50–65 % každému.
  - Koncovka se počítá jako zvládnutá po jedné výhře s nápovědou a vracením tahů.
- **Tvrzení pod hranicí šumu.**
  - „Nejslabší téma“ je minimum ze 16 témat po 6 pokusech. Deset stejně silných témat tak vždy ukáže nějaké „nejslabší“.
  - „Co ti pomáhá“ nemá s čím srovnávat, protože počítá cvičení v obou porovnávaných obdobích.
  - Uspěchaný tah je vždy „do 5 vteřin“, bez ohledu na tempo partie.
  - Přenos tréninku do partií označuje 3 partie za spolehlivý vzorek.
  - Medaile „Zlepšení v kontrolním testu“ padne v 48 % případů i bez skutečného zlepšení.
- **Denní plán nikdy nenaplánuje partii naostro.** Kdo se drží plánu, nebude mít po dnešní opravě žádný rating z partií. Plán navíc nezávisí na úrovni: nováček, hobby hráč i pokročilý dostali při průchodu stejný plán.
- **Synchronizace přebírá rating z jednoho zařízení.** Partie odehrané mezitím na druhém zařízení se z ratingu ztratí.

### 3.3 Návrh: jedno poctivé číslo s rozsahem

Tak to dělají Lichess, Chess.com i ChessTempo.

- **Jedna stupnice, řečená nahlas:** „Odhad tvé síly na stupnici Lichess (rapid): 1180–1420, nejspíš kolem 1300.“
- **Vždy rozsah.** Čím víc měřených výkonů, tím je užší. Bez dat žádné číslo ani odznak, jen výzva: „Úroveň zatím neznám. Udělej vstupní test nebo si zahraj měřenou partii.“
- **Počítají se jen výkony bez pomoci:** partie naostro, úlohy napoprvé bez nápovědy a bez známého tématu, test.
- **Každý zdroj má vlastní váhu podle toho, jak je přesný.** Nekalibrovaný soupeř úrovní skoro nepohne. Připojený účet Lichess nebo Chess.com je nejsilnější důkaz a aplikace už partie odtud importovat umí.
- **Když se zdroje rozcházejí, aplikace to řekne:** „Úlohy ti jdou výrazně líp než partie – typické pro hráče, kteří v partii přehlížejí hrozby.“ To je samo o sobě cenná rada trenéra.
- **Změna se hlásí, jen když je průkazná:** „Za 4 týdny +40 (v rámci nejistoty)“ oproti „+140 – skutečné zlepšení“.
- **Odznak úrovně se změní, až když hranici překročí celý rozsah.**

**Kalibrace soupeřů**

1. Všech osm úrovní nastavit jedním mechanismem a s pevným omezením hloubky, aby síla nezávisela na rychlosti telefonu.
2. Nechat všechny soupeře odehrát zápasy každý s každým (asi 200 partií na dvojici) a spočítat jejich skutečné rozestupy. Výsledek hlídat automatickou zkouškou.
3. Ukotvit stupnici k lidem: přes soupeře Maia (učila se na partiích hráčů daného ratingu) a přes hráče s importovaným ratingem z Lichess.
4. Do té doby popisky „≈ 1300“ odstranit a psát jen „Úroveň 1–8“.

**Měřená partie**

Do úrovně by se počítala jen partie s pevnými pravidly: náhodná barva, hodiny, soupeř přiměřený úrovni. Cokoli jiného by byla „tréninková partie naostro“ bez vlivu na úroveň.

## 4. Vstupní test a rozpoznání úrovně

**Nálezy**

- Test má 18 pevných úloh a 6 pozic. Rozsah výsledku je asi 830–1730, chyba kolem ±185 bodů.
- Tři úlohy na oblast nestačí, aby se daly seřadit slabiny.
- Kontrolní test po 28 dnech dává tytéž úlohy (ověřeno v kódu: pevné počáteční číslo pro výběr).
- Na úvodní obrazovce stojí „≈ 8 min“, test sám říká 15–20 minut.
- Po chybě musíš úlohu stejně dořešit, což test zbytečně prodlužuje.
- Volba „Učím se“ při prvním spuštění nesníží obtížnost úloh. První úlohy nováčka měly obtížnost 900–1146.

**Návrh**

1. **Otázka na úvod** s novou první volbou „Šachy teprve poznávám“.
2. **Krátký přizpůsobivý test:** po správné odpovědi těžší úloha, po chybě lehčí. Skončí, až je odhad dost úzký (12–24 úloh). Rozsah 500–2300. Pokaždé jiné úlohy.
3. **Dvě měřené partie** proti zkalibrovanému soupeři. Samotné úlohy sílu v partii přesně neurčí.
4. **Tiché zpřesňování** během prvního týdne.
5. **Výsledek jako rozsah** a jedno tlačítko: „Spustit první trénink“.
6. Dnešní dlouhý test zůstane jako volitelný „Podrobný test“.

## 5. Obsah a cesta od nováčka k mistrovství

### 5.1 Nálezy

- **Nováček nemá kde začít.** Chybí šachovnice a souřadnice, tahy figur, šach, mat, pat, rošáda, braní mimochodem, proměna, hodnota figur, zápis tahů a první vedená partie.
- **Obsah pokrývá zhruba úroveň 800–1700.** Nad 1800 skoro nic není, úlohy končí na obtížnosti 2299.
- **Není jedna cesta.** Zahájení, trenažér koncovek, 48 úloh na plány a 32 mistrovských plánů nejsou navázané na žádnou lekci.
- **Pořadí.** Opozice a klíčová pole jsou až v lekci 22 (označené 1500–2000), ačkoli patří mnohem dřív. Základní maty a zásady zahájení v kurzu chybí. Lekce 15 a 24 se překrývají.
- **Lekce se odemyká dokončením, ne zvládnutím.** Stačí 5 ze 6 a test jde opakovat hned a bez omezení. Čtyři lekce se zkouší z úloh, které s tématem nesouvisí.
- **Zapomínání.** Opakování lekce jsou 3 úlohy po 3, 10 a 30 dnech, pak konec. Chytré opakování, které aplikace má, se používá jen pro vlastní chyby.
- **Osm věcných nepřesností v textech**, žádná není špatný tah:
  - „Sicilská je na všech úrovních nejčastější odpovědí na 1.e4.“ Data v aplikaci říkají opak: na úrovni 900 hraje 1…e5 61 % hráčů a sicilskou 5 %.
  - „Jezdec na opěrném bodě bývá silnější než věž“ – čtyřikrát jako obecné pravidlo.
  - Tři různé definice volného pěšce, jedna chybná.
  - Dva špatně pojmenované motivy, dvě typické pozice slibují výhru při hodnocení asi +0,3, jedno zjednodušení ve věžových koncovkách.
- **Čeština** je kvalitní. Jedenáct drobných nejednotností, například „engine“ vedle „motor“ nebo pět různých významů slova „úroveň“.

### 5.2 Návrh: jedna cesta o šesti stupních

| Stupeň | Úroveň | Obsah | Kolik je nového |
|---|---|---|---|
| 0 – První kroky | 0 → 600 | Tahy figur, šach a mat, zvláštní tahy, hodnota figur, zápis, první partie | Skoro vše nové (12 krátkých lekcí) |
| 1 – Nepřehlížej | 600 → 1000 | Visící figury, myšlenkový postup, hrozby, mat jedním tahem, zásady zahájení, vidlička, mat věží | Skoro vše už je |
| 2 – Základní taktika | 1000 → 1400 | Vazba, základní řada, mat dvěma tahy, odtažený útok, opozice, první repertoár, čas a nervy | Vše už je, jen poskládat |
| 3 – Kombinace a propočet | 1400 → 1700 | Odlákání, mezitah, tichý tah, propočet, útok na krále, věžové koncovky I, obrana | Vše už je |
| 4 – Strategie a technika | 1600 → 1900 | Slabá pole, nejhorší figura, sloupce, struktury, profylaxe, výměny, Lucena a Philidor | Skoro vše už je |
| 5 – Mistrovská třída | 1900 → 2200 | Propočet II, iniciativa, dvě slabiny, koncovky II a III, turnajová praxe | Většinou nové |

Nad 2200 aplikace poctivě řekne, že odtud vedou hlavně vlastní partie, rozbor a literatura.

**Zásady cesty**

- Každý stupeň míchá taktiku, koncovky, zahájení a strategii a končí smíšeným testem bez názvů témat.
- Lekce se zkouší z toho, co učí. Postup dál je až po dvou úspěšných pokusech v různé dny.
- Vše naučené jde do jedné fronty chytrého opakování.
- Nováček se učí jednu figuru po druhé formou malých her („Dojdi věží na hvězdu“), jak to dělají nejlepší aplikace.

## 6. Ovládání a grafika

### 6.1 Chyby k rychlé opravě

- **Strážce rozmaže šachovnici.** Okno „Zastav se! Podívej se na pozici…“ zdědí rozostření pozadí, takže pozice, na kterou se máš dívat, není čitelná. Oprava na jeden řádek.
- **Jedna partie naostro přepne výchozí režim.** Další „Nová partie“ má předvolené Naostro, i když krok plánu říká „Partie s trenérem“.
- **Krok plánu se splní bez vyřešení.** „5 úloh“ ukáže 5/5 i po pěti „Ukaž řešení“.
- **Špatné tlačítko pod palcem.** Po dokončení kroku je „Další krok“ malé tlačítko nahoře, velké dole je „Další úloha“.
- **Drobnosti:** „0 dny“, „4 úloh“, „2 proher“; zastaralá věta v Online, že partie nemají časový limit; počítadlo „(4/110)“ počítá tahy obou stran; vzdání používá systémové okno prohlížeče.

### 6.2 Čísla bez vysvětlení

V celé aplikaci je jediné „Jak se počítá“, u Rychlého skenu. Kontrola sepsala 18 nevysvětlených čísel i s návrhem textu pro každé.

**Návrh:** malý otazník u každého čísla otevře krátké vysvětlení a v profilu bude jedna stránka „Jak se to počítá“ se vším pohromadě. Verdikt po partii se bude řídit výsledkem a hrubými chybami: „Partii rozhodly 3 hrubé chyby. Zbytek jsi hrál přesně – 91 %.“

### 6.3 Zjednodušení

- **Domů:** jedna karta, jedno tlačítko, jeden důvod.
  - „Na řadě: 5 úloh – visící figury. Protože ti v partiích utekly 2 figury. [Pokračovat ≈ 5 min]“
  - Deník, slepé místo a čísla se přesunou do profilu.
- **Trénink:** z 29 odkazů na 9.
  - Nahoře „Na řadě“.
  - Šest řádků podle dovednosti: Pozornost, Taktika, Propočet, Strategie, Koncovky, Zahájení. Každý otevře jedno doporučené cvičení a pod ním ostatní.
  - „Moje chyby“ a „Všechna cvičení“.
- **Pět záložek místo šesti:** Domů, Hrát (včetně Online), Trénink, Knížka, Já (profil, pokrok, nastavení).
- **Po partii** jedna výsledková karta s jednou další akcí místo asi deseti.
- **Tišší trenér.** Míra pomoci podle úrovně: od 1500 žádná okna za dobré tahy a nejvýš jedna otázka za partii.
- **Tři šablony plánu podle úrovně** s jednou větou „proč“.
- **Vzhled:** jedna sada ikon místo směsi ikon a emoji, šest velikostí písma, oprava několika míst se slabým kontrastem.

## 7. Online hra

### 7.1 Chyby a spravedlnost

- **Partii na čas jde zamrazit.** Než oba udělají první tah, hodiny neběží a partii nejde zrušit ani reklamovat.
- **Rating jde nahnat.** Počítá se už partie po dvou tazích. Třicet partií „1. e4 e5 a vzdát“ udělalo při zkoušce ze dvou hráčů s 1200 rating 1393 a 1007.
- **Vzájemné skóre a rating se počítají jinak.** Skóre započítá i partii vzdanou před prvním tahem.
- **Odveta začne bez souhlasu soupeře.** Hned mu běží limit a po 24 hodinách může vyzyvatel reklamovat výhru.
- **Čas se hlídá, jen když je partie otevřená.** Výchozí je „bez limitu“, takže prohrávající může přestat táhnout a rating neztratí.
- **Reakce může shodit tah.** Reakce poslaná ve stejnou chvíli způsobí odmítnutí tahu a aplikace ho nezkusí znovu.
- **Upozornění lze zneužít.** 25 nabídek remízy pošle 25 upozornění; soupeře nejde ztlumit ani zablokovat.
- **Souboj v úlohách je na čestné slovo.** Server přijal podvržený dokonalý výsledek.
- **Menší:** pořadateli turnaje se v „Moje partie“ ukazují cizí partie; při 5 a 7 hráčích jsou nerovně rozdělené barvy; rovnost tří hráčů rozhoduje abeceda.
- **Zátěž:** každý, kdo má partii otevřenou, posílá serveru zhruba jeden až dva dotazy za vteřinu, i u dohrané partie. (Vyčteno z kódu, neměřeno.)

### 7.2 Návrhy

1. Zrušení partie a časový limit na první tah.
2. Jedno pravidlo „tato partie se počítá“ pro rating i skóre (aspoň 10 tahů nebo mat) a denní strop na dvojici hráčů.
3. Odveta jen se souhlasem.
4. Hodinová kontrola vypršených časů a limitů na serveru; výchozí limit 3 dny na tah.
5. Přepínač hodnocená / přátelská partie.
6. Hodnocení s nejistotou jako v kapitole 3.
7. **Tematické partie z vybrané pozice** (koncovka, zahájení) s výměnou barev. Server na to má připravené místo, chybí jen volba při zakládání.
8. **Společný rozbor po partii:** klíčové okamžiky a přesnost obou hráčů.
9. Ztlumení a blokování, omezení počtu nabídek.
10. Později nástroje pro trenéra a žáka (zadání pozic jako domácí úkol).

## 8. Co říká srovnání s nejlepšími

- **Hodnocení s nejistotou** používají všichni velcí. Lichess označí rating otazníkem, dokud je nejistý, a do žebříčku pustí až hráče s malou nejistotou.
- **Test z úloh nestačí na přesné zařazení.** Rating úloh a partií spolu souvisí jen volně (odhad z blogů a fór, ne z odborných studií).
- **Sílu počítačových soupeřů v lidském ratingu nikdo nezveřejňuje.** Musíme si ji změřit sami.
- **Text umělé inteligence bez opory v motoru se plete.** Studie z roku 2026 našla u předního modelu bez nástrojů 22 % chybných dílčích tvrzení. AI trenér v aplikaci by proto měl každé tvrzení o pozici opřít o výpočet motoru.
- **Poznatky o učení aplikaci většinou dávají za pravdu:** rozložené opakování, vybavování z paměti a střídání témat fungují obecně, i když přímo u šachu jsou málo zkoumané. Slabě podložená je metoda Woodpecker i příčinný vliv taktiky na rating.
- **Přerušená série dní měřitelně snižuje chuť pokračovat**, pokud ji nejde „opravit“. Stojí za to přidat jednu záchranu série za týden.

## 9. Navržený postup

Etapy jsou seřazené podle poměru přínosu a práce. Každá je samostatná verze s náhledem.

### Etapa 1 – rychlé opravy (asi 1–2 dny práce)

- Opravná verze 0.22.1 (hotová, čeká na testy).
- Strážce nerozmazává šachovnici.
- Jeden mechanismus síly pro všech osm soupeřů a čistá paměť motoru před tahem soupeře.
- Popisky „≈ Elo“ pryč, dokud nebude kalibrace.
- Kontrolní test s novými úlohami.
- Osm věcných oprav v textech.
- Volba úrovně při prvním spuštění sníží i obtížnost úloh.
- Poslední partie naostro nepřepisuje výchozí režim.
- Verdikt po partii podle výsledku a hrubých chyb.
- Skloňování, zastaralé věty, popisek „Strážce“, délka testu.
- Online: zrušení partie na čas před prvním tahem, pravidlo 10 tahů pro rating, odveta se souhlasem.

### Etapa 2 – poctivé měření (asi 1–2 týdny)

- Záznam měřených výkonů jako jediný zdroj pravdy (vyřeší i synchronizaci).
- Jedno číslo úrovně s rozsahem a stránka „Jak se to počítá“.
- Kalibrace soupeřů zápasy každý s každým a ukotvení přes Maiu.
- Měřená partie s pevnými pravidly; plán ji zařadí jednou týdně.
- Úlohy: přeskočení a nápověda jako nevyřešeno, tematické úlohy bez hodnocení.
- Přizpůsobivý vstupní test.
- Jedno společné pravidlo „je ta změna skutečná?“ pro šipky, nejslabší téma, „co ti pomáhá“ a medaile.
- Dovednosti jen z výkonů bez pomoci.

### Etapa 3 – jedna cesta a zjednodušení (asi 1–2 týdny)

- Obrazovka „Cesta“ se stupni 1–4 poskládanými z toho, co už je.
- Testy lekcí z toho, co lekce učí; postup po dvou úspěších v různé dny.
- Jedna fronta chytrého opakování pro vše naučené.
- Nové Domů, Trénink a pět záložek.
- Tři šablony plánu podle úrovně.
- Tišší trenér pro pokročilé, jedna výsledková karta po partii.

### Etapa 4 – První kroky pro nováčky (asi 1–2 týdny)

- Stupeň 0: dvanáct krátkých lekcí formou malých her.
- První vedená partie proti nejslabšímu soupeři.
- Vlastní plán pro nováčka, bez vstupního testu.

### Etapa 5 – online hra (asi 1 týden)

- Kontrola časů na serveru, přepínač hodnocená / přátelská, ztlumení.
- Tematické partie z pozice.
- Společný rozbor po partii.
- Úspornější dotazování serveru.

### Etapa 6 – Mistrovská třída (průběžně)

- Stupeň 5 a úlohy nad 2300.
- Připojení účtu Lichess jako kotvy úrovně.

## 10. Otázky k rozhodnutí

1. **Pořadí etap.** Navrhuji 1 → 2 → 3 → 4 → 5 → 6. Pokud je pro tebe cesta pro nováčky důležitější než zjednodušení, lze etapy 3 a 4 prohodit.
2. **Stupnice úrovně.** Navrhuji stupnici Lichess (rapid), protože na ní jsou úlohy, Maia i importované partie. Druhá možnost je vlastní stupnice aplikace bez nároku na srovnání s jinými.
3. **Popisky soupeřů.** Než proběhne kalibrace, navrhuji psát jen „Úroveň 1–8“ bez čísla. Rating z partií by do té doby měl velkou nejistotu a úrovní by hýbal málo.
4. **Úlohy s nápovědou.** Dnes se nepočítají vůbec. Lichess je počítá jako nevyřešené. Navrhuji převzít pravidlo Lichess a přidat samostatný režim „procvičování bez hodnocení“.
5. **Pět záložek.** Sloučení „Hra“ a „Online“ do „Hrát“ a přesun nastavení pod „Já“ je větší změna zvyku. Chceš ji, nebo zatím jen zjednodušit obsah stávajících záložek?

---

Podrobné zprávy pomocníků (anglicky, celkem asi 1 700 řádků, se soubory a řádky v kódu ke každému nálezu) jsou ve složce `docs/audit-2026-12/`: `algorithms.md` (výpočty skóre), `content.md` (obsah a výuka), `online.md` (online hra), `ux.md` (ovládání a grafika) a `benchmark.md` (srovnání s nejlepšími). Odkazy na snímky obrazovky a pomocné skripty v nich míří do dočasné složky, která se po skončení práce maže.
