// „Co je nového“: krátký přehled novinek po aktualizaci. Nejnovější verze je první.
// Při vydání nové verze sem přidej blok – test hlídá, že nejnovější blok odpovídá verzi v package.json.

export interface NewsItem {
  title: string;
  text: string;
  /** kam vede „Vyzkoušet“ (adresa v aplikaci) */
  href?: string;
}
export interface NewsBlock {
  /** první dvě čísla verze, např. '0.15' */
  version: string;
  date: string;
  items: NewsItem[];
}

export const WHATS_NEW: NewsBlock[] = [
  {
    version: '1.5',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Každý krok říká, čím se splní',
        text: 'Krok, který je na řadě, je v plánu rozbalený: vidíš, proč ho máš, kolik je hotovo a jednou větou čím se splní. Ostatní kroky rozbalíš šipkou.',
        href: '#/',
      },
      {
        title: 'Nad cvičením vidíš, kolik zbývá',
        text: 'Lišta plánu se teď ukazuje u každého kroku, i když trénink nespustíš tlačítkem. U úloh počítá „3/12 · zbývá 9“, u cvičení na jedno kolo ukazuje průběh kola.',
      },
      {
        title: 'Dnes raději něco jiného',
        text: 'Cvičení nebo partii, do které se ti nechce, vyměníš za jiné ze stejné oblasti. Platí pro oba tvoje přístroje.',
      },
      {
        title: 'Kratší seznam a shrnutí dne',
        text: 'Splněné kroky se sbalí do jednoho řádku. Po splnění plánu uvidíš, jak dopadly úlohy, Strážce a partie a kolik minut jsi trénoval.',
      },
      {
        title: 'Odhad času podle tebe',
        text: 'Čas u kroku s úlohami se počítá z toho, jak dlouho ti úloha opravdu trvá.',
      },
    ],
  },
  {
    version: '1.4',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Krok „Zopakuj lekci“ se už nezasekne',
        text: 'Když plán dne nabízel opakování lekce, která podle data na řadě nebyla (třeba ji mezitím zapsalo druhé zařízení), odkaz jen otevřel výklad a krok nešel splnit. Teď se opakování z plánu spustí vždy a po dokončení se krok odškrtne.',
        href: '#/',
      },
      {
        title: 'Opakování chyb: hotovo, když už nic nečeká',
        text: 'Krok „Zopakuj své chyby“ je splněný i tehdy, když už žádná chyba k opakování nezbývá – například po opakování na druhém zařízení.',
      },
      {
        title: 'Potvrzení lekce z kteréhokoli zařízení',
        text: 'Krok „Potvrď lekci“ se odškrtne, jakmile je lekce splněná, ať ji potvrdil telefon nebo tablet.',
      },
    ],
  },
  {
    version: '1.3',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Pestřejší denní plán',
        text: 'Cvičení propočtu se v plánu konečně střídají – začátečník dostával totéž i přes padesát dní v řadě. Strážce je nově mezi rozcvičkami a vyjde několikrát týdně místo jednou za dva měsíce.',
        href: '#/',
      },
      {
        title: 'Měřená partie i pro pokročilé',
        text: 'Kdo měl v plánu často strategii, dostával místo partie pořád jen „Partii z typické pozice“ a měřená partie nepřišla nikdy. Teď má měřená partie přednost a typická pozice vyjde nejvýš obden.',
      },
      {
        title: 'Rating úloh jen z úloh tvé úrovně',
        text: 'Úloha o víc než 400 bodů nad nebo pod tvým ratingem se do něj nepočítá. U příliš těžkých úloh totiž neúspěch nestál nic a úspěch dal plný zisk, takže rating šel jen nahoru.',
      },
      {
        title: 'Kontrola všech 43 000 úloh',
        text: 'Každé řešení jsem přehrál tah po tahu – žádné není chybné. Vzorek 408 úloh a všechny vlastní a strategické úlohy navíc prověřil šachový motor.',
      },
    ],
  },
  {
    version: '1.2',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Čitelnější světlý vzhled',
        text: 'Právě vybraný tah v zápisu partie a štítky „Jsi na tahu“ v Online měly ve světlém vzhledu tmavé písmo na tmavém jantaru. Teď je písmo bílé a dobře čitelné – v partii s počítačem, online i v souboji úloh.',
        href: '#/online',
      },
      {
        title: 'Cesta: zamčené lekce jdou přečíst',
        text: 'Názvy zamčených lekcí na Cestě byly ve světlém vzhledu příliš bledé. Jsou o něco výraznější, pořád ale jasně odlišené od otevřených.',
      },
      {
        title: 'Sebrané figury pro čtečku obrazovky',
        text: 'Ukazatel sebraných figur u jména hráče má popisek, který čtečka obrazovky přečte správně – i když zatím nikdo nic nesebral.',
      },
    ],
  },
  {
    version: '1.1',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Vrácení tahu se souhlasem soupeře',
        text: 'V online partii můžeš po chybě požádat o vrácení tahu. Soupeř uvidí žádost a buď ji povolí – tah se vrátí – nebo nepovolí a partie pokračuje. V jedné partii jde požádat nejvýš třikrát; v zápasech a turnajích se tahy nevracejí.',
        href: '#/online',
      },
      {
        title: 'Chat v partii',
        text: 'Pod šachovnicí online partie je chat se soupeřem. Zprávy vidíte jen vy dva, diváci ne. Kdo o chat nestojí, skryje si ho; zablokovaný hráč psát nemůže.',
      },
      {
        title: 'Upozornění na žádost i zprávu',
        text: 'Když nejsi u partie, přijde ti upozornění, že soupeř žádá o vrácení tahu nebo ti napsal. Na zprávy nejvýš jednou za dvě minuty, ať tě chat nezahltí.',
      },
    ],
  },
  {
    version: '1.0',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Strategie pro pokročilé: dvě nové lekce',
        text: 'Část 4 kurzu má lekce „Plán podle pěšcové struktury“ a „Zavřený střed: kam míří řetěz“. Zkouší se na pozicích z velmistrovských partií – vybíráš plán, který v partii zvolil mistr.',
        href: '#/kurz',
      },
      {
        title: 'Pozvi kamaráda odkazem',
        text: 'V Online u seznamu hráčů je tlačítko „Pozvat kamaráda“. Kdo odkaz otevře a přijme, uvidíte se navzájem a můžete se vyzývat – i když nemá účet a ještě jste spolu nehráli.',
      },
      {
        title: 'Správný plán už není vždy první',
        text: 'Ve cvičení „Vyber plán“ a v testech strategických lekcí byla správná odpověď pokaždé ta horní. Teď se pořadí možností u každé úlohy míchá.',
      },
      {
        title: 'Rychlost spouštění ve Zkoušce zařízení',
        text: 'Aplikace si při každém startu změří, jak dlouho trval a čím. Zkouška zařízení v Nastavení ukáže poslední start i obvyklý čas a výsledek jde poslat.',
      },
    ],
  },
  {
    version: '0.99',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Upozornění jen mimo aplikaci – rozhoduje server',
        text: 'Dokud máš otevřenou online partii, server ti upozornění vůbec nepošle. Když aplikaci schováš nebo zamkneš telefon, zase chodí. Telefon už je nemusí zahazovat, takže o povolení upozornění nepřijdeš.',
        href: '#/online',
      },
      {
        title: 'Doměření nejsilnějších soupeřů',
        text: 'Úrovně 9 a 10 jsou změřené na 64 partiích, nově i „Jako člověk 10“. Návrh soupeře a přepočet úrovně u nejsilnějších hráčů sedí líp.',
      },
      {
        title: 'Úklid nepoužívaných přezdívek',
        text: 'Přezdívky bez účtu, které nic neodehrály, nemají uložená data a měsíc se neozvaly, server sám maže. Kdo má účet nebo cokoli odehrál, toho se to netýká.',
      },
      {
        title: 'Vlastní obálka části 4 kurzu',
        text: 'Čtvrtá část kurzu pro pokročilé má vlastní obrázek: šachové hodiny, obětovaná dáma a pěšec před proměnou.',
      },
    ],
  },
  {
    version: '0.98',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Čtvrtá část kurzu pro pokročilé',
        text: 'Osm nových lekcí pro sílu 1900 a víc: přerušení a uvolnění, oběť za útok, dlouhá kombinace, jediná obrana, matové obrazce mistrů, volný pěšec, koncovky figur a zugzwang. Část 4 je otevřená hned, bez procházení předchozích.',
        href: '#/kurz',
      },
      {
        title: 'Silnější soupeři: úrovně 9 a 10',
        text: '„Počítač“ a „Jako člověk“ mají dvě nové úrovně nad dosavadní osmou – plná síla motoru s hlubším propočtem. Maia zůstává u osmi.',
      },
      {
        title: 'Těžké úlohy 2300+',
        text: 'V Úlohách je nový výběr „Těžké úlohy pro pokročilé“: přes 1 500 úloh s ratingem 2300–2900, i s dlouhým řešením. Počítají se do ratingu úloh a silnému řešiteli se přidávají i do mixu.',
      },
      {
        title: 'Plán dne pro pokročilé',
        text: 'Od síly 1900 plán vynechává rychlé rozcvičky očí a dává víc propočtu a strategie. Vstupní test od 2000 zařadí rovnou do části 4 a úvodní průvodce má volbu „Hraju závodně“.',
      },
      {
        title: 'Online: figurky už nezamrznou',
        text: 'Když se zdrželo potvrzení tvého tahu a soupeř mezitím odpověděl, nešlo táhnout, i když ti běžel čas. Teď táhneš hned a opožděná odpověď pozici nevrátí.',
      },
    ],
  },
  {
    version: '0.97',
    date: 'prosinec 2026',
    items: [
      {
        title: 'V seznamu jen hráči s účtem',
        text: 'Seznam „Všichni hráči“ ukazuje už jen ty, kdo mají registrovaný účet. Jednorázové přezdívky bez účtu z něj zmizely.',
        href: '#/online',
      },
      {
        title: 'Výzva cizímu hráči jen s účtem',
        text: 'Hráče, se kterým jsi ještě nehrál, vyzveš jen tehdy, když má účet a nechal se v seznamu. Přátelé z dřívějších partií fungují jako dřív.',
      },
      {
        title: 'Úhlednější řádky seznamu',
        text: 'Tlačítko „Vyzvat“ a nabídka „⋯“ drží na jednom řádku i u hráče s avatarem a dvěma ratingy.',
      },
    ],
  },
  {
    version: '0.96',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Všichni hráči v Online',
        text: 'V Online je nový seznam všech hráčů, kteří si v aplikaci založili přezdívku – s ratingem a tečkou, kdo je právě online. Naposledy aktivní jsou nahoře.',
        href: '#/online',
      },
      {
        title: 'Výzva komukoli ze seznamu',
        text: 'Vyzvat na partii nebo zápas teď můžeš i hráče, se kterým jsi ještě nehrál. Dřív to šlo jen s přáteli po první společné partii.',
      },
      {
        title: 'Kdo nechce být vidět, vypne si to',
        text: 'Pod seznamem je volba „Ukazovat mě ostatním hráčům“. Když ji vypneš, vidí tě jen ti, se kterými jsi už hrál, a cizí hráč tě nevyzve. Blokování platí jako dřív.',
      },
    ],
  },
  {
    version: '0.95',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Slabší první soupeř v měřené partii',
        text: 'Kdo začíná, dostane v měřené partii naostro navrženého soupeře o něco pod svým odhadem. Po výhrách se soupeř sám zvedne – první partie hýbou úrovní rychle.',
        href: '#/profil',
      },
      {
        title: 'Prohra se projeví hned',
        text: 'Už po první měřené partii se návrh řídí i jejím výsledkem. Dřív zůstával první tři partie stejný, i když jsi všechny prohrál.',
      },
      {
        title: 'Rada, když je i nejslabší soupeř silný',
        text: 'Styly soupeřů nezačínají stejně vysoko. Když je i Úroveň 1 zvoleného stylu nad tvé síly, okno nové partie nabídne styl, který začíná níž.',
      },
    ],
  },
  {
    version: '0.94',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Upozornění jen mimo aplikaci',
        text: 'Když máš Šachmat otevřený a vidíš ho – partii, trénink nebo cokoli jiného – žádné upozornění nevyskočí. Tah soupeře se v partii objeví sám.',
        href: '#/online',
      },
      {
        title: 'Platí pro všechna upozornění',
        text: 'Tahy v jiných partiích, výzvy, zápasy i připomínka tréninku. Dřív se schovalo jen upozornění na tah v partii, kterou jsi měl právě otevřenou.',
      },
      {
        title: 'Mimo aplikaci beze změny',
        text: 'Jakmile aplikaci zavřeš nebo přepneš jinam, upozornění chodí jako dřív. Odznak s počtem čekajících partií na ikoně se aktualizuje pořád.',
      },
    ],
  },
  {
    version: '0.93',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Plán dne se přes den nemění',
        text: 'Plán se sestaví ráno jednou a zůstane stejný až do půlnoci. Dřív se přepisoval při každém zobrazení: po první vyřešené úloze se krok „hodnocené úlohy: mix“ změnil na jiné téma a splněná lekce nesla název lekce další.',
        href: '#/',
      },
      {
        title: 'Kroky se plní jen tím, co do nich patří',
        text: 'Krok s úlohami počítá jen úlohy ze svého výběru – ne Bouřku, Woodpecker ani úlohy z kurzu. Opakování jedné lekce už neodškrtne krok „Lekce“ jiné lekce. Měřenou partii nesplní partie s trenérem a krok „Číst“ jen ta kapitola, která v něm je.',
      },
      {
        title: 'Krok „Lekce“ až po testu',
        text: 'Lekce v plánu je splněná dokončeným testem té lekce, ať dopadne jakkoli. Jedna úloha z procvičování ji už neodškrtne.',
      },
      {
        title: 'Stejný plán na telefonu i tabletu',
        text: 'Plán dne se přenáší přes účet, takže na obou zařízeních vidíš tytéž kroky a stejný stav.',
      },
    ],
  },
  {
    version: '0.92',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Spouštěcí obrazovka zůstane o chvilku déle',
        text: 'Animace s lampou teď vždy doběhne celá a hotový obrázek se jménem zůstane necelou vteřinu stát, než se rozplyne do aplikace. Celkem asi tři vteřiny, jen při prvním otevření.',
        href: '#/',
      },
      {
        title: 'Obnovení stránky nezdržuje',
        text: 'Když se stránka obnoví za běhu (nová data z účtu, aktualizace), spouštěcí obrazovka zmizí hned jako dřív.',
      },
      {
        title: 'Omezený pohyb',
        text: 'Kdo má v systému zapnuté omezení pohybu, animaci nevidí a nečeká na ni.',
      },
    ],
  },
  {
    version: '0.91',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Spouštěcí obrazovka ožila',
        text: 'Lampa má při otevření sklopenou hlavu, zvedne ji ke koni a rozsvítí se, kůň pokývne a vyjede jméno Šachmat. Obrazovka je vidět asi dvě vteřiny, jen při prvním otevření.',
        href: '#/',
      },
      {
        title: 'Figurky v zápisu vypadají všude stejně',
        text: 'Zápis tahů figurkami (♞f3) a sebraný materiál kreslí vlastní malé písmo aplikace. Dřív je kreslilo písmo zařízení – na iPhonu jinak než na počítači a pěšec někde jako barevný obrázek.',
      },
      {
        title: 'Medaile ukazují, jak daleko k nim máš',
        text: 'Kolem zamčené medaile na profilu je kolečko: u série dní, počtu úloh a měsíčního plánu ukazuje, kolik už máš splněno.',
      },
    ],
  },
  {
    version: '0.90',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Zápis tahů figurkami',
        text: 'V Nastavení → Vzhled si můžeš zapnout figurky místo písmen: ♞f3 místo Jf3, jak to píšou šachové knihy. Platí pro pás s tahy pod šachovnicí i pro texty trenéra.',
        href: '#/nastaveni',
      },
      {
        title: 'Sebraný materiál v partii s počítačem',
        text: 'Vedle jména soupeře je vidět, co ti sebral, a vpravo, co jsi sebral ty a o kolik vedeš nebo ztrácíš. Online partie to už uměla; teď to vypadá všude stejně.',
      },
      {
        title: 'Přesnost partie jako kolečko',
        text: 'V hodnocení po partii je přesnost kolečkem jako u denního plánu – zelené od 85 %, zlaté od 65 %, jinak červené.',
      },
      {
        title: 'Grafy v jednom stylu',
        text: 'Graf vývoje úrovně, průběh partie i malé grafy mají stejnou tloušťku čáry, stejnou pomocnou čáru a stejné body. Průběh partie používá barvy proužku hodnocení.',
      },
    ],
  },
  {
    version: '0.89',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Průběžné hodnocení partie je čitelnější',
        text: 'Vedle čísla z motoru teď stojí slovo – vyrovnané, mírně lepší, stojíš hůř, vyhraná pozice – a malý graf posledních tahů. Všechno je z tvého pohledu, ne z pohledu bílého. Proužek nad šachovnicí je silnější, má rysku uprostřed a zlatou linku na hranici.',
        href: '#/nastaveni',
      },
      {
        title: 'Každý konec partie je vidět',
        text: 'Cedulka nad šachovnicí se objeví i při remíze, výhře nebo prohře na čas a při vzdání – klidnější než u matu, bez jisker.',
      },
      {
        title: 'Šachovnice v tmavém vzhledu méně svítí',
        text: 'Pole jsou lehce ztlumená, figury zůstávají v plné barvě. Večer už šachovnice není nejjasnější věc na obrazovce.',
      },
      {
        title: 'Zvýraznění v barvách aplikace',
        text: 'Poslední tah, vybraná figura a pole, kam lze táhnout, jsou jantarové místo žlutozelené.',
      },
      {
        title: 'Odměna za vyřešenou úlohu a splněný krok',
        text: 'U vyřešené úlohy se nakreslí zatržítko a změna ratingu poskočí. Kolečko denního plánu se po otevření doplní a čerstvě splněný krok se rozsvítí.',
      },
      {
        title: 'Plynulé načítání',
        text: 'Místo textu „Načítám…“ se při otevření obrazovky ukáže obrys obsahu, takže stránka po načtení nepřeskočí.',
      },
    ],
  },
  {
    version: '0.88',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Mat je vidět',
        text: 'Když v partii padne mat, z pole matovaného krále vyletí zlaté jiskry, rozběhnou se kolem něj kruhy a nad šachovnicí vyskočí cedulka „Mat! Vyhrál jsi“. Po třech vteřinách sama zmizí a nic neblokuje.',
        href: '#/online',
      },
      {
        title: 'Klidnější verze při prohře',
        text: 'Když dostaneš mat ty, jiskry nelétají: kolem tvého krále proběhnou červené kruhy a cedulka řekne, že tentokrát vyhrál soupeř.',
      },
      {
        title: 'V partii s počítačem i online',
        text: 'Oslava funguje v obou. Spustí se jen ve chvíli, kdy mat opravdu padne – při otevření dohrané partie ani při procházení tahů se neopakuje. Divák online partie uvidí, kdo vyhrál.',
      },
    ],
  },
  {
    version: '0.87',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Spouštěcí obrazovka',
        text: 'Při otevření aplikace se rozsvítí lampa nad koněm a vyjede jméno Šachmat. Obrazovka zůstane asi vteřinu a půl a do aplikace se plynule rozplyne. Dřív byla chvíli vidět prázdná obrazovka.',
        href: '#/',
      },
      {
        title: 'Spouštěcí obrázek i na iPadu',
        text: 'Aplikace přidaná na plochu iPadu teď při otevření ukáže stejný obrázek jako na iPhonu, na výšku i na šířku. Dřív tam byla bílá obrazovka.',
      },
      {
        title: 'Plynulé navázání',
        text: 'Obrázek, který ukazuje systém, a spouštěcí obrazovka aplikace mají motiv na stejném místě ve stejné velikosti, takže přechod mezi nimi není vidět.',
      },
    ],
  },
  {
    version: '0.86',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Rychlejší start pro přihlášené',
        text: 'Aplikace při spuštění čekala na data z účtu až 1,8 vteřiny – a když server po pauze spal, dívali jste se tu dobu na prázdnou obrazovku. Teď čeká nejvýš vteřinu od otevření a pak ukáže, co je v zařízení. Data z účtu se doplní hned, jak dorazí.',
        href: '#/',
      },
      {
        title: 'Menší první stažení',
        text: 'Plné texty knížky, kurzu a strategických úloh se stahují až s obrazovkou, která je ukazuje. Úvodní obrazovka si vystačí s jejich názvy.',
      },
      {
        title: 'Méně souborů při startu',
        text: 'Start stahoval kolem 90 drobných souborů, teď necelých 30. Pomůže to hlavně při první návštěvě na pomalém připojení.',
      },
    ],
  },
  {
    version: '0.85',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Deník přehlédnutí: větší šachovnice na tabletu',
        text: 'Na tabletu byla šachovnice u otázky „Co se tu stalo?“ malá a odpovědi vedle ní zbytečně velké. Teď zabírá šachovnice větší díl karty a odpovědi mají menší písmo.',
        href: '#/',
      },
      {
        title: 'Rozložení podle šířky karty',
        text: 'Karta se řídí vlastní šířkou, ne šířkou displeje. V úzké kartě je šachovnice nahoře a odpovědi pod ní, v širší vedle sebe.',
      },
      {
        title: 'Zarovnané odpovědi',
        text: 'Odpovědi vedle šachovnice jsou všechny zarovnané vlevo, i ty jednořádkové.',
      },
    ],
  },
  {
    version: '0.84',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Jednotné ikony místo barevných obrázků',
        text: 'Tlačítka a nadpisy měly vedle sebe tenké čárové ikony a barevné emoji. Teď mají všude stejné čárové ikony, které se řídí světlým i tmavým vzhledem. Emoji zůstaly jen u gratulací a reakcí v online partii.',
        href: '#/online',
      },
      {
        title: 'Kratší texty v kartách',
        text: 'Karta Pozornost, uspěchané chyby, „Co ti pomáhá“ a žebříček teď řeknou závěr jednou větou. Čísla, ze kterých vychází, jsou pod odkazem „Čísla“ nebo „Podrobnosti“.',
      },
      {
        title: 'Počítač: karty bez děr',
        text: 'Na širokém displeji se karty skládají do sloupců těsně pod sebe. Dřív zůstávalo pod kratší kartou prázdné místo.',
      },
      {
        title: 'Tmavý vzhled: čitelnější popisky',
        text: 'Prošel jsem všech 42 obrazovek v tmavém vzhledu. Popisek zamčené lekce v Mé cestě a vybraná volba v Rychlém skenu měly slabý kontrast – opraveno.',
      },
      {
        title: 'Blokování není po ruce',
        text: '„Blokovat“ u kamaráda je schované pod „⋯“, ať se nedá zmáčknout omylem místo „Vyzvat“. U předběžného ratingu s otazníkem je vysvětlení přímo na místě.',
      },
      {
        title: 'Jemnější pohyb a rychlejší start',
        text: 'Obrazovky a rozbalený obsah se objeví plynule (kdo má v systému omezený pohyb, nedostane nic). Soubory potřebné pro start se stahují souběžně, ne jeden po druhém.',
      },
    ],
  },
  {
    version: '0.83',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Větší šachovnice v deníku přehlédnutí',
        text: 'Na telefonu byla šachovnice u otázky „Co se tu stalo?“ vmáčknutá vedle odpovědí a nebylo na ní nic vidět. Teď je nahoře přes celou šířku karty a odpovědi jsou pod ní.',
        href: '#/',
      },
      {
        title: 'Odpovědi ve dvou sloupcích',
        text: 'Pět odpovědí je pod šachovnicí ve dvou sloupcích, takže karta nezabere celou obrazovku.',
      },
      {
        title: 'Oprava popisku',
        text: 'U chyby z partie s trenérem už nestojí „Partie partie s trenérem“.',
      },
    ],
  },
  {
    version: '0.82',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Rychlejší první spuštění',
        text: 'Aplikace si při instalaci stahovala oba šachové motory, i když zařízení použije jen jeden. Teď stáhne jen ten svůj, a to až chvíli po spuštění. První stažení kleslo ze 7,6 na 4,1 MB.',
        href: '#/hra',
      },
      {
        title: 'Hra bez připojení funguje dál',
        text: 'Motor se uloží do zařízení během první chvíle po otevření aplikace, takže partie i úlohy jdou pak hrát bez internetu jako dřív.',
      },
      {
        title: 'Šetrnější online hra',
        text: 'U partie bez hodin, ve které se dlouho nic neděje, se aplikace ptá serveru méně často. O tahu soupeře se dozvíš nejpozději do minuty – a hned upozorněním, pokud ho máš zapnuté.',
      },
    ],
  },
  {
    version: '0.81',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Deník přehlédnutí',
        text: 'Po partii se tě aplikace na úvodní obrazovce zeptá u nejhorší chyby: co se tu stalo? Jedním ťuknutím vybereš z pěti příčin – neviděl jsem hrozbu, špatně jsem to spočítal, hleděl jsem jen na svůj plán, spěchal jsem, nevěděl jsem co hrát.',
        href: '#/',
      },
      {
        title: 'Souhrn v kartě Pozornost',
        text: 'Odpovědi se sčítají. Od šesti odpovědí ti karta Pozornost řekne, která příčina se opakuje nejčastěji, a nabídne k ní cvičení.',
      },
      {
        title: 'Jedna otázka, jde přeskočit',
        text: 'Ptám se jen na chyby z partií za poslední týden, vždy na jednu. Když nevíš, přeskoč – přeskočená se už nevrátí.',
      },
    ],
  },
  {
    version: '0.80',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Graf úrovně za celou dobu',
        text: 'Na profilu je u karty úrovně graf: jedna čára od prvního týdne po dnešek a kolem ní pásmo, které ukazuje, jak moc si je aplikace odhadem jistá.',
        href: '#/profil',
      },
      {
        title: 'Skok není vždy zlepšení',
        text: 'Když připojíš Lichess, uděláš test nebo odehraješ první partie naostro, odhad se může posunout, i když hraješ stejně. Graf takové místo označí svislou čárou a napíše proč.',
      },
      {
        title: 'Klepni na bod',
        text: 'Uvidíš hodnotu a rozsah v daném týdnu. Osa nezačíná u nuly, takže je vidět i změna o pár desítek bodů.',
      },
    ],
  },
  {
    version: '0.79',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Přesnější úroveň z úloh',
        text: 'Rozdíl mezi ratingem úloh a silou v partii už není odhad 300 bodů pro všechny. Změřil jsem ho na 2 773 hráčích Lichess: u slabších je kolem 190 bodů, u silných přes 450. Tvá úroveň z úloh se podle toho přepočítala.',
        href: '#/profil/vypocet',
      },
      {
        title: 'Širší, ale poctivější rozsah',
        text: 'Měření ukázalo, že se hráči v tom rozdílu liší víc, než jsem předpokládal (± 210 bodů místo ± 150). Rozsah úrovně jen z úloh je proto širší; zúží ho partie naostro nebo rating z Lichess.',
      },
      {
        title: 'Méně rozbitého zobrazení',
        text: 'Na 109 místech v aplikaci už dlouhý text nebo pole neroztáhne stránku do strany. Porovnal jsem snímky všech obrazovek před úpravou a po ní – vypadají stejně.',
      },
      {
        title: 'Drobnosti v online hře',
        text: 'Když oba nabídnete remízu, partie skončí remízou. Rozehrané partie jsou v přehledu vždy nahoře. Kdo tě zablokoval, toho nevidíš online.',
      },
    ],
  },
  {
    version: '0.78',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Poctivější „zlepšuješ se“',
        text: 'Šipky u ratingu a hláška o zlepšení se teď ukážou až při rozdílu, který je větší než běžné kolísání ratingu. Změna úrovně se hlásí jen tehdy, když odhad stojí na stejných zdrojích jako minule – připojení Lichess už nevypadá jako tvé zlepšení.',
        href: '#/profil',
      },
      {
        title: 'Slabší téma jen s oporou v datech',
        text: 'Téma úloh a typ přehlédnutí se označí za slabé až při přísnější hranici – dřív ho dostal skoro každý třetí hráč čistě náhodou. Počet úloh za ratingem už nezahrnuje procvičování.',
      },
      {
        title: 'Spolehlivější online hra',
        text: 'Hodinová kontrola se už nezahltí opuštěnými partiemi, zápas se po výpadku sám rozběhne dál, turnaj má vždy limit na tah a upozornění s pozvánkou nejde posílat pořád dokola.',
      },
      {
        title: 'Další opravy z kontroly',
        text: 'Denní plán počítá s ratingem z Lichess, starý vstupní test váží postupně méně, Strategie už neukazuje krajní čísla po pár úlohách a plán se podle „spěchu“ řídí jen tehdy, když ti spěch chyby opravdu přidává.',
      },
    ],
  },
  {
    version: '0.77',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Na telefonu méně posouvání',
        text: 'Nastavení má oddíly sbalené – rozbalíš jen ten, který potřebuješ. Místo tří obrazovek se vejde na jednu.',
        href: '#/nastaveni',
      },
      {
        title: 'Dovednosti na jeden řádek',
        text: 'Karta dovedností v Tréninku je na telefonu sbalená a ukazuje jen tvé slabší místo. Ťuknutím ji rozbalíš.',
      },
      {
        title: 'Kratší Online a Knížka',
        text: 'Formulář nové online partie je sbalený, jakmile máš přátele nebo rozehrané partie. V obsahu Knížky má každá kapitola jen jeden řádek úvodu.',
      },
    ],
  },
  {
    version: '0.76',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Na počítači a tabletu je vidět víc',
        text: 'Trénink, Cesta, Kurz, Pokrok, Profil, Moje partie a Nastavení už nejsou jeden úzký sloupec uprostřed – karty stojí ve dvou sloupcích, na velkém monitoru ve třech.',
        href: '#/trenink',
      },
      {
        title: '„Zastav se!“ už nezakrývá šachovnici',
        text: 'Strážce se ukáže vedle šachovnice (na telefonu pod ní). Když si necháš ukázat proč, nakreslí na šachovnici šipky: červeně co hrozí, zeleně lepší tah.',
      },
      {
        title: 'Partie se vejde na obrazovku',
        text: 'Na počítači je šachovnice velká tak, aby pod ní byla vidět i tlačítka bez posouvání. Rady trenéra a „Naveď mě“ jsou ve sloupci vedle šachovnice a nic nepřekrývají.',
      },
      {
        title: 'Sdílení s obrázkem',
        text: 'Pozvánka do partie, turnaj, výhra i nový milník se dají poslat s obrázkem. Tematické pozice mají obálky a soupeři z aplikace mají tvář i v Mých partiích.',
      },
      {
        title: 'Opravy zobrazení na telefonu',
        text: 'Při zvětšeném písmu už nepřetéká archiv partií ani řádek přítele v online hře.',
      },
    ],
  },
  {
    version: '0.75',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Online hra už neujíždí do strany',
        text: 'Výběr „Začít z pozice“ byl na telefonu širší než displej a celá obrazovka se dala posouvat do strany. Teď se vejde.',
        href: '#/online',
      },
      {
        title: 'Oprava čtyř obrazovek při větším písmu',
        text: 'Rozbor partií odjinud, Plány mistrů, Cesta a Nastavení při zvětšeném písmu v telefonu přetékaly přes pravý okraj. Opraveno.',
      },
      {
        title: 'Kontrola všech obrazovek',
        text: 'Všech 40 obrazovek jsem strojově prošel na rozměru iPhonu 17 při běžném i zvětšeném písmu. Hlídá se přetékání, zalomené štítky, oříznutý text a překryvy.',
      },
    ],
  },
  {
    version: '0.74',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Přehlednější karta dovedností',
        text: 'Štítek „slabší místo“ se na telefonu lámal na dva řádky a přetékal přes okraj. Teď stojí celý u názvu dovednosti a číslo zůstává vpravo.',
        href: '#/trenink',
      },
      {
        title: 'Funguje i se zvětšeným písmem',
        text: 'Při větším písmu v telefonu se štítek posune pod název a číslo se případně zalomí – nic se nepřekrývá.',
      },
      {
        title: 'Větší plocha pro ťuknutí',
        text: 'Každý řádek dovednosti je vysoký aspoň 44 bodů, takže se na něj lépe trefíš.',
      },
    ],
  },
  {
    version: '0.73',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Cesta má krajinu',
        text: 'Každý stupeň Cesty má svůj obrázek: od branky na louce přes strážní věž, můstek a les až na vrchol nad mraky. Zlatý jezdec s lampou jde s tebou.',
        href: '#/cesta',
      },
      {
        title: 'Obrázky u Pozornosti a Prvních kroků',
        text: 'Karta Pozornost ukáže obrázek k tvému nejčastějšímu typu přehlédnutí a ke spěchu nebo časové tísni. První kroky mají obrázek u každého okruhu a diplom za splněnou zkoušku.',
      },
      {
        title: 'Nový náhled odkazu a start na iPhonu',
        text: 'Když někomu pošleš odkaz na aplikaci, ukáže se nový obrázek. Aplikace přidaná na plochu iPhonu se spouští s jezdcem a lampou místo bílé obrazovky.',
      },
    ],
  },
  {
    version: '0.72',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Avatar k přezdívce',
        text: 'V online hře si u svého jména vyber jeden z dvanácti obrázků – šachové figurky nebo zvířata. Soupeři ho uvidí v partii, mezi přáteli i v žebříčku.', href: '#/online' },
      {
        title: 'Soupeři mají tvář',
        text: 'Každá z osmi úrovní má ve všech třech stylech svou postavu: mechanické automaty u Počítače, hráče z klubu u stylu Jako člověk a sovu, která roste, u Maii. Uvidíš ji v okně nové partie a nad šachovnicí.',
        href: '#/hra',
      },
      {
        title: 'Bez avataru se nic nemění',
        text: 'Kdo si nevybere, zůstává jen se jménem. Avatar jde kdykoli změnit nebo zrušit.',
      },
    ],
  },
  {
    version: '0.71',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Přepínač nahoře už se neláme',
        text: 'Popisky „S počítačem“, „S kamarádem“ a „Moje partie“ se na iPhonu se zvětšeným písmem lámaly na dva řádky. Teď se vždy vejdou na jeden.',
        href: '#/online',
      },
      {
        title: 'Písmo se přizpůsobí šířce',
        text: 'Když je v telefonu nastavené větší písmo, popisky v přepínači se zmenší jen o tolik, aby se vešly. Při běžné velikosti se nic nemění.',
      },
      {
        title: 'Platí i v záložce Já',
        text: 'Stejně se chová přepínač Přehled / Podrobnosti / Nastavení.',
      },
    ],
  },
  {
    version: '0.70',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Spěch, nebo časová tíseň?',
        text: 'Karta Pozornost teď rozliší dvě různé věci: jestli chybuješ v rychlých tazích, i když máš na hodinách času dost, nebo jestli se dostáváš do tísně a chybuješ až v ní. Na každé je jiný lék.',
        href: '#/profil',
      },
      {
        title: 'Z hodin tvých partií',
        text: 'U partií z Lichess a Chess.com se ukládá, kolik času jsi měl na hodinách před každým tahem. Za tíseň se počítá méně než desetina základního času, nejmíň 20 vteřin.',
      },
      {
        title: 'Platí pro nově rozebrané partie',
        text: 'Stav hodin se ukládá od této verze. Partie rozebrané dřív ho nemají, takže se věta objeví, až se rozebere aspoň pět nových.',
      },
    ],
  },
  {
    version: '0.69',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Jednotné písmo',
        text: 'Aplikace používala čtyřicet různých velikostí písma. Teď jich má sedm, takže nadpisy, texty a poznámky vypadají na všech obrazovkách stejně.',
        href: '#/',
      },
      {
        title: 'Klidnější vzhled',
        text: 'Drobné rozdíly ve velikosti (třeba 14,4 a 14,7 bodu vedle sebe) zmizely. Nejmenší písmo je 12 bodů, běžný text 16.',
      },
      {
        title: 'Beze změny ovládání',
        text: 'Rozložení obrazovek ani ovládání se nemění, jen velikosti písma se zaokrouhlily na nejbližší stupeň.',
      },
    ],
  },
  {
    version: '0.68',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Pozornost: co přesně přehlížíš',
        text: 'Na profilu je nová karta Pozornost. Z chyb ve tvých partiích pozná, jestli spíš necháváš figury, přehlížíš soupeřovy hrozby, nebo míjíš vlastní šance – a doporučí cvičení, které k tomu patří.',
        href: '#/profil',
      },
      {
        title: 'Zlepšuje se to, nebo ne?',
        text: 'Karta porovná hrubé chyby v posledních deseti partiích s deseti předchozími a řekne „zlepšuje se“ jen tehdy, když je rozdíl větší než běžné kolísání. Stejnou větu najdeš v týdenním přehledu na úvodní obrazovce.',
      },
      {
        title: 'Souvislost s časem',
        text: 'Když máš partie se změřeným časem (z Lichess, Chess.com nebo online), karta ukáže, jestli chybuješ víc v rychlých tazích, nebo tam, kde dlouho počítáš.',
      },
    ],
  },
  {
    version: '0.67',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Kratší profil',
        text: 'Přehled má teď jen to hlavní: úroveň, dovednosti, zprávu trenéra a milníky. Vývoj v čase, srovnání a čísla jsou v Podrobnostech. Na telefonu je profil zhruba poloviční a název úrovně se už neláme uprostřed slova.',
        href: '#/profil',
      },
      {
        title: 'Srozumitelnější názvy a méně vyskakování',
        text: 'Cvičení se jmenují podle toho, co trénují: „Celá varianta zpaměti“, „Taktika, nebo klid?“, „Vyber plán“, „Plány mistrů“. Na konci partie vyskočí jedno okno místo dvou a na menší pomoci už trenér nevyskakuje s pochvalami ani se zásadami zahájení.',
      },
      {
        title: 'Graf času na tah a další drobnosti',
        text: 'Společné shrnutí online partie má graf, kde kdo přemýšlel a kde spěchal. Dovednosti místo „málo dat“ říkají, kolik ještě chybí. Návod k instalaci je sbalený, aby byl dnešní plán hned nahoře, a rozbor nových partií běží dál i po odchodu z úvodní obrazovky.',
      },
    ],
  },
  {
    version: '0.66',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Převod ratingů změřený na skutečných hráčích',
        text: 'Převod blesku, klasického tempa a Chess.com na stupnici tvé úrovně už není odhad. Vychází z ratingů dvou tisíc hráčů Lichess a ukázal, že starý převod byl vedle: blesk bývá o 100–150 bodů pod rapidem, klasické tempo nad ním a Chess.com je u začátečníků níž i o několik set bodů.',
        href: '#/profil/vypocet',
      },
      {
        title: 'Lekce Obrana má vlastní test',
        text: 'Test lekce „Obrana horší pozice“ teď dává šest pozic, kde stojíš hůř a máš najít tah, který je drží. Dřív zkoušel taktické úlohy na obranu, což je něco jiného.',
      },
      {
        title: 'Obtížnost strategických úloh se začíná měřit',
        text: 'První pokus u úlohy „Nejlepší plán“ se (jen hráčům s online účtem) pošle jako součet: úloha, správně nebo špatně a pásmo síly. Z těchto součtů se obtížnost úloh postupně zpřesní; dokud je dat málo, platí odhad podle úrovně úlohy.',
      },
    ],
  },
  {
    version: '0.65',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Nové partie z Lichess se rozeberou samy',
        text: 'Když máš v Rozboru partií odjinud uložené své jméno, aplikace si po otevření sama stáhne tvé nové partie, rozebere nejvýš dvě denně a chyby uloží do Mých chyb. Odtud se ti vracejí jako úlohy v denním plánu – „tady jsi něco přehlédl“.',
        href: '#/trenink/import',
      },
      {
        title: 'Pozornost podle partií proti lidem',
        text: 'Dovednost Pozornost se teď počítá přednostně z partií proti lidem (Lichess, Chess.com, online v aplikaci), jakmile jich máš aspoň osm. Partie proti počítači se berou, jen když jich proti lidem tolik není.',
      },
      {
        title: 'Běží na pozadí a jde vypnout',
        text: 'Rozbor poběží, jen dokud máš otevřenou úvodní obrazovku, a partie na minutu vynechává. Vypneš ho zaškrtávátkem v Rozboru partií odjinud.',
      },
    ],
  },
  {
    version: '0.64',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Online rating začíná podle tvé úrovně',
        text: 'Nový hráč už nezačíná vždy na 1200. Když má aplikace odhad tvé síly, dostaneš podle něj výchozí online rating (v rozmezí 800–2000). Prvních deset partií se pořád počítá jako provizorní.',
        href: '#/online',
      },
      {
        title: 'Blokování platí i pro kód',
        text: 'Zablokovaný hráč se k tobě nepřipojí ani kódem do otevřené pozvánky nebo do zápasu jeden na jednoho. Do turnaje pro víc hráčů se připojit může.',
      },
      {
        title: 'Soupeři úrovní 7 a 8 změření přesněji',
        text: 'Nejsilnější soupeři odehráli další zápasy mezi sebou, takže jejich síla v tabulce měřených partií má užší rozsah.',
      },
    ],
  },
  {
    version: '0.63',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Závěrečná zkouška Prvních kroků',
        text: 'Patnáct úloh ze všeho, co se v Prvních krocích učí – z každého okruhu aspoň jedna. Ke splnění je potřeba dvanáct napoprvé; po zkoušce uvidíš, které okruhy si zopakovat.',
        href: '#/prvni-kroky',
      },
      {
        title: 'První partie tě vede',
        text: 'V první partii z Prvních kroků je nahoře živý seznam tří zásad zahájení. Odškrtávají se podle toho, co opravdu zahraješ: pěšec ve středu, tři vyvedené lehké figury, rošáda.',
      },
      {
        title: 'Jemná rada navíc',
        text: 'Když v zahájení táhneš stejnou figurou podruhé, seznam ti připomene, že je lepší nejdřív dostat do hry ostatní. Po dvanácti tazích nebo po partii seznam zmizí.',
      },
    ],
  },
  {
    version: '0.62',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Zvlášť rating na hodiny a bez spěchu',
        text: 'Partie na tři minuty a partie s týdnem na tah měří něco jiného, proto má teď každý druh svůj rating. Žebříček přepneš mezi „Bez spěchu“ a „Na hodiny“. Na hodinách začínáš se svým dosavadním ratingem.',
        href: '#/online',
      },
      {
        title: 'Čas na tah ve společném shrnutí',
        text: 'Server si ke každému tahu online partie ukládá, jak dlouho trval. Po partii oba vidíte, kolik jste nad tahem obvykle seděli, kde kdo přemýšlel nejdéle a kolik tahů na hodiny padlo do tří vteřin.',
      },
      {
        title: 'Platí pro nové partie',
        text: 'Časy se ukládají od této verze; partie dohrané dřív je nemají a shrnutí času se u nich neukáže.',
      },
    ],
  },
  {
    version: '0.61',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Stupeň 5: Mistrovská třída',
        text: 'Cesta má nový poslední stupeň pro sílu 1900 a víc. Nemá lekce, ale výkonové cíle: plány z mistrovských partií, hádání tahů mistrů, těžké úlohy, měřené partie a mat dvěma střelci.',
        href: '#/cesta',
      },
      {
        title: 'Cíle se plní samy',
        text: 'U každého cíle vidíš, kolik máš splněno a kolik chybí – třeba „Těžké úlohy 12 / 40“. Počítá se to z toho, co v aplikaci děláš, nic se nezaškrtává ručně.',
      },
      {
        title: 'Těžké úlohy do ratingu 2500',
        text: 'Do cíle se počítají úlohy s ratingem 2000 a víc vyřešené naslepo. Sbírka jich má přes tři tisíce nad 2300; výš než 2500 zatím nesahá.',
      },
    ],
  },
  {
    version: '0.60',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Strategie se konečně měří',
        text: 'Šestá dovednost už není prázdná. Počítá se z prvních pokusů u úloh „Nejlepší plán“: každá úloha má obtížnost podle své úrovně a odhad počítá i s tím, že při výběru ze tří plánů se dá uhodnout.',
        href: '#/trenink/plany',
      },
      {
        title: 'Hrubý odhad, a říká to',
        text: 'Obtížnost strategických úloh je odhadnutá, ne změřená na hráčích, proto má strategie širší rozsah než ostatní dovednosti. Je potřeba aspoň 12 úloh řešených poprvé.',
      },
      {
        title: 'Počítá se jen první pokus',
        text: 'U každé strategické úlohy se nově ukládá, jak dopadl první pokus. Úlohy vyřešené před touto verzí se do měření nepočítají – nedá se zjistit, jestli to bylo napoprvé.',
      },
    ],
  },
  {
    version: '0.59',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Po partii jedna hlavní akce',
        text: 'Výsledková karta má jedno hlavní tlačítko – projít klíčové momenty, nebo partii s trenérem. AI trenér, sdílení a stažení partie jsou sbalené pod „Další možnosti“ a „Nová partie“ už po partii není zvýrazněná.',
      },
      {
        title: 'Dovednosti přímo v Tréninku',
        text: 'Přehled Tréninku ukazuje šest dovedností jako řádky: číslo na stupnici tvé úrovně a nálepku „slabší místo“ tam, kde to data unesou. Ťuknutím přejdeš na cvičení.',
        href: '#/trenink',
      },
      {
        title: 'Kurz a Cesta mluví stejně',
        text: 'Kurz má teď části 1–3 a u každé lekce ukazuje, do kterého stupně Cesty patří. Test lekce „Realizace výhody“ nově zkouší výměny a přechod do koncovky, tedy to, co lekce učí.',
      },
    ],
  },
  {
    version: '0.58',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Úroveň podle tvého ratingu z Lichess',
        text: 'Když v Rozboru partií odjinud zadáš své jméno na Lichess nebo Chess.com, aplikace si jednou denně načte tvůj rating a použije ho jako hlavní zdroj odhadu síly. Stačí veřejné jméno, žádné heslo.',
        href: '#/trenink/import',
      },
      {
        title: 'Skutečné partie váží nejvíc',
        text: 'Rating z partií proti lidem je přesnější kotva než partie proti soupeřům v aplikaci. Rozsah tvé úrovně se s ním zúží a profil ho ukazuje mezi zdroji.',
      },
      {
        title: 'Převod je poctivě hrubý',
        text: 'Rapid z Lichess se bere přímo. Blesk, klasické tempo a Chess.com se převádějí jen přibližně, proto mají širší rozsah. Je potřeba aspoň 10 partií v daném tempu.',
      },
    ],
  },
  {
    version: '0.57',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Blokování hráče',
        text: 'V seznamu přátel je u každého hráče „Blokovat“. Zablokovaný ti nemůže poslat výzvu k partii, zápasu, souboji ani odvetu a jeho nevyřízené výzvy zmizí. Rozehrané partie běží dál.',
        href: '#/online',
      },
      {
        title: 'Diskrétně a vratně',
        text: 'Zablokovaný hráč se o blokování nedozví – uvidí jen, že teď výzvy nepřijímáš. V seznamu ti zůstane s tlačítkem „Odblokovat“.',
      },
      {
        title: 'Přezdívka jednou za den',
        text: 'Přezdívka je nadpisem upozornění u soupeře, proto ji jde změnit nejvýš jednou za 24 hodin.',
      },
    ],
  },
  {
    version: '0.56',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Shrnutí online partie pro oba hráče',
        text: 'Po dohrané online partii uvidíš vedle své přesnosti i soupeřovu: přesnost, hrubé chyby, chyby a nepřesnosti obou stran v jedné tabulce.',
        href: '#/online',
      },
      {
        title: 'Klíčové momenty obou stran',
        text: 'Pod tabulkou je až pět největších chyb každého hráče v pořadí partie, s lepším tahem. Ťuknutím skočíš na pozici – hodí se do společného rozboru.',
      },
      {
        title: 'Jak to funguje',
        text: 'Každému rozebere jeho tahy trenér na jeho zařízení a shrnutí pošle soupeři. Soupeřův řádek se proto doplní, až partii po skončení otevře.',
      },
    ],
  },
  {
    version: '0.55',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Přátelská partie',
        text: 'Při zakládání online partie můžeš zaškrtnout „Přátelská partie“. Hraje se normálně a počítá se do vzájemného skóre, rating ale nezmění. Odveta po ní je taky přátelská.',
        href: '#/online',
      },
      {
        title: 'Ztlumení reakcí soupeře',
        text: 'V nabídce reakcí je nové tlačítko „Ztlumit reakce soupeře“. Jeho smajlíky a rychlé zprávy se ti pak neukazují; nastavení platí pro všechny partie na tomto zařízení.',
      },
      {
        title: 'Méně zahlcování',
        text: 'Remízu jde nabídnout znovu až po pěti tazích a visící nabídka se neposílá podruhé. Jednomu hráči můžeš poslat nejvýš tři výzvy, na které neodpověděl, a mít nejvýš deset čekajících partií.',
      },
    ],
  },
  {
    version: '0.54',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Tematická partie s kamarádem',
        text: 'Při zakládání online partie si můžeš vybrat, z jaké pozice se začne: osm zahájení (italská, španělská, sicilská…) nebo čtyři typické koncovky. Hodí se, když chcete oba procvičit totéž.',
        href: '#/online',
      },
      {
        title: 'Cvičení, ne zápas',
        text: 'Tematická partie se nepočítá do ratingu ani do vzájemného skóre a partie to říká oběma hráčům hned od začátku.',
      },
      {
        title: 'Odveta ze stejné pozice',
        text: 'Odveta po tematické partii začne ze stejné pozice s prohozenými barvami, takže si oba vyzkoušíte obě strany.',
      },
    ],
  },
  {
    version: '0.53',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Partie s vypršeným časem skončí samy',
        text: 'Server jednou za hodinu projde rozehrané online partie. Na hodiny ukončí tu, kde někomu došel čas, i když ji nikdo nemá otevřenou. V zápase a turnaji uzavře partii 12 hodin po vypršení limitu na tah, takže jeden nepřítomný hráč už nezablokuje tabulku.',
        href: '#/online',
      },
      {
        title: 'Připomínka, že ti dochází limit na tah',
        text: 'Když ti zbývá méně než pětina limitu na tah, přijde upozornění. Soupeř se dozví, když ti limit vyprší a může si vzít výhru. Každé přijde jednou a jen mezi 8. a 22. hodinou.',
      },
      {
        title: 'Reakce už neshodí tah',
        text: 'Když ti soupeř poslal reakci přesně ve chvíli, kdy jsi táhl, tah se neuložil a musel jsi ho zahrát znovu – s běžícím časem. Teď se tah uloží.',
      },
    ],
  },
  {
    version: '0.52',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Dovednosti na stejné stupnici jako úroveň',
        text: 'Šest čísel 0–100, každé z jiného vzorce, je pryč. Taktika, propočet, koncovky a zahájení teď mají odhad na stupnici Lichess rapid s rozsahem, takže je jde srovnat mezi sebou i s tvou úrovní.',
        href: '#/profil',
      },
      {
        title: '„Slabší místo“ jen tam, kde to data unesou',
        text: 'Nálepku dostane dovednost až při rozdílu větším než běžné kolísání. Počítá se z posledních 400 hodnocených úloh a 10 partií bez pomoci, ne z celoživotních průměrů – čísla se hýbou s tím, jak hraješ teď.',
      },
      {
        title: 'Co se nedá změřit, to se nepředstírá',
        text: 'Strategie o sobě říká, že se na společné stupnici neměří, a ukazuje jen, co máš odcvičeno. Pozornost je počet hrubých chyb na partii bez pomoci. Prokazatelně slabá dovednost se objeví v „Na čem teď pracovat“.',
      },
    ],
  },
  {
    version: '0.51',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Dohraná online partie šetří server',
        text: 'Otevřená dohraná partie se dřív ptala serveru pořád dokola, i když sis jen četl rozbor. Teď s tím po dvou minutách přestane. Dokud čeká nabídka odvety nebo běží společný rozbor, ptá se dál.',
        href: '#/online',
      },
      {
        title: 'Po návratu se stav načte znovu',
        text: 'Když se k dohrané partii vrátíš z jiné aplikace nebo zapneš společný rozbor, dotazování se samo obnoví.',
      },
      {
        title: 'Přehled Online se obnovuje klidněji',
        text: 'Přehled partií, přátel a turnajů se načítá jednou za 45 vteřin místo 15 a hned při návratu na stránku. Tahy v rozehrané partii chodí stejně rychle jako dřív.',
      },
    ],
  },
  {
    version: '0.50',
    date: 'prosinec 2026',
    items: [
      {
        title: 'První partie se třemi zásadami',
        text: 'Na konci Prvních kroků je karta „První partie“: pěšcem do středu, vyveď jezdce a střelce, udělej rošádu. Tlačítko spustí partii s trenérem proti nejslabšímu soupeři, se Strážcem i u obyčejných chyb.',
        href: '#/prvni-kroky',
      },
      {
        title: 'První kroky jsou stupeň 0 na Cestě',
        text: 'Cesta má teď pět stupňů. Úplný začátečník začíná stupněm 0 a pokračuje po okruzích; kdo hrát umí, má ho přeskočený.',
        href: '#/cesta',
      },
      {
        title: 'Začátečníkův plán začíná Prvními kroky',
        text: 'Kdo si při prvním spuštění zvolil „Šachy teprve poznávám“, má jako první krok dnešního tréninku další okruh Prvních kroků, dokud je nedokončí.',
      },
    ],
  },
  {
    version: '0.49',
    date: 'prosinec 2026',
    items: [
      {
        title: 'První kroky: názvy polí',
        text: 'Čtvrtá část Prvních kroků. Ťukneš na pole podle jména – nejdřív s popisky na okraji šachovnice, potom bez nich.',
        href: '#/prvni-kroky',
      },
      {
        title: 'Zápis tahů',
        text: 'Pět otázek na to, jak se tah zapíše: K D V S J, braní „x“, šach „+“, rošáda O-O. Tah vidíš na šachovnici šipkou a vybíráš ze tří zápisů.',
      },
      {
        title: 'Remízy',
        text: 'Pat, trojí opakování a nedostatek materiálu: kdy partie skončí bez vítěze a proč král se střelcem mat nedají, ale král s věží ano.',
      },
    ],
  },
  {
    version: '0.48',
    date: 'prosinec 2026',
    items: [
      {
        title: 'První kroky: rošáda',
        text: 'Třetí část Prvních kroků. Zahraješ malou i velkou rošádu a na třech pozicích si ověříš, kdy se smí: ne ze šachu, ne přes napadené pole – ale napadená věž nevadí.',
        href: '#/prvni-kroky',
      },
      {
        title: 'Braní mimochodem a proměna',
        text: 'Dva zvláštní tahy pěšce si zahraješ na šachovnici: sebereš pěšce, který kolem tebe poskočil, a dovedeš pěšce na poslední řadu, kde si vybereš dámu.',
      },
      {
        title: 'Hodnota figur',
        text: 'Pěšec 1, jezdec 3, střelec 3, věž 5, dáma 9. Čtyři otázky, z toho dvě na pozici: vyplatí se tahle výměna?',
      },
    ],
  },
  {
    version: '0.47',
    date: 'prosinec 2026',
    items: [
      {
        title: 'První kroky: šach, mat a pat',
        text: 'Druhá část Prvních kroků. Čtyři krátké okruhy: poznat šach, tři způsoby, jak z něj (uhnout, zakrýt, sebrat), rozlišit mat a pat a dát mat jedním tahem.',
        href: '#/prvni-kroky',
      },
      {
        title: 'Odpovídáš tlačítkem nebo tahem',
        text: 'Na otázky „je to šach?“ a „mat, nebo pat?“ odpovíš tlačítkem, ze šachu a k matu táhneš na šachovnici. Po odpovědi je vždy jedna věta proč.',
      },
      {
        title: 'Rada místo trestu',
        text: 'Když odpovíš špatně, úloha poradí, na co se dívat, a můžeš to zkusit znovu. Zahraješ-li ze šachu jinou správnou cestou, než se chtělo, řekne ti, že i to platí.',
      },
    ],
  },
  {
    version: '0.46',
    date: 'prosinec 2026',
    items: [
      {
        title: 'První kroky pro úplné začátečníky',
        text: 'Nová část pro ty, kdo šachy teprve poznávají. Na šachovnici je jedna figura a jednoduchý úkol: dojdi na hvězdu, seber soupeřovu figuru. Postupně věž, střelec, dáma, jezdec, král a pěšec.',
        href: '#/prvni-kroky',
      },
      {
        title: 'Učíš se hrou, ne čtením',
        text: 'U první úlohy každé figury vidíš, kam může. Když ťukneš jinam, úloha ti to řekne a ukáže povolená pole. Za nejkratší řešení jsou tři hvězdičky.',
      },
      {
        title: 'Nová volba při prvním spuštění',
        text: 'Úvodní průvodce má první volbu „Šachy teprve poznávám“. Vede rovnou na První kroky a nastaví nejslabšího soupeře a nejlehčí úlohy.',
      },
    ],
  },
  {
    version: '0.45',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Jedna fronta opakování',
        text: 'V Tréninku je nová karta „Opakování na dnes“. Sečte všechno, co je dnes na řadě: pozice z tvých chyb, lekce kurzu k zopakování nebo potvrzení, varianty zahájení a zkažené úlohy.',
        href: '#/trenink',
      },
      {
        title: 'Nemusíš obcházet pět obrazovek',
        text: 'Každý řádek vede rovnou tam, kde se opakuje, a nahoře vidíš počet položek a odhad minut. Když dnes na řadě nic není, karta se neukazuje.',
      },
      {
        title: 'Plánování se nemění',
        text: 'Chyby, lekce i varianty si dál plánují opakování po svém, v prodlužujících se odstupech. Fronta je jen jeden přehled nad nimi.',
      },
    ],
  },
  {
    version: '0.44',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Moje cesta',
        text: 'Nová obrazovka ukazuje čtyři stupně od „Nepřehlížej“ po „Strategii a techniku“. Každý stupeň má své lekce kurzu, kapitoly knížky a koncovky z trenažéru – všechno, co už v aplikaci bylo, jen poskládané za sebou.',
        href: '#/cesta',
      },
      {
        title: 'Co je hotové a co je na řadě',
        text: 'U každého stupně vidíš, kolik máš splněno, a nahoře jedno tlačítko „Na řadě“. Stupeň je hotový, když máš všechny jeho lekce a aspoň čtyři pětiny položek.',
      },
      {
        title: 'Stupeň podle síly',
        text: 'Když odhad tvé síly míří na jiný stupeň, než na kterém pracuješ, cesta ti to řekne. Stupeň 0 pro úplné začátečníky a stupeň 5 pro nejsilnější se připravují.',
      },
    ],
  },
  {
    version: '0.43',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Test lekce zkouší, co lekce učí',
        text: 'Lekce „Pěšcová struktura a slabá pole“ a „Plán ve střední hře“ se dřív testovaly náhodnými pozicemi „kdo stojí lépe“. Teď je testují strategické úlohy na jejich témata: vybíráš nejlepší ze tří plánů.',
        href: '#/kurz',
      },
      {
        title: 'Po odpovědi hned víš proč',
        text: 'U každého plánu se po výběru ukáže, proč funguje nebo nefunguje, a jedna věta, co si zapamatovat.',
      },
      {
        title: 'Další pokus, jiné úlohy',
        text: 'Test bere nejdřív úlohy, které jsi ještě neřešil, a při dalším pokusu je losuje jinak.',
      },
    ],
  },
  {
    version: '0.42',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Potvrzení lekce v dnešním tréninku',
        text: 'Když některá lekce kurzu čeká na druhý úspěšný test, dnešní trénink ti ho zařadí jako krok „Potvrď lekci“. Nemusíš na to myslet ani chodit do kurzu.',
        href: '#/',
      },
      {
        title: 'Opakování má přednost',
        text: 'V den, kdy je na řadě opakování už splněné lekce, potvrzení počká na další den – oba kroky naráz by byly moc.',
      },
      {
        title: 'Měřená partie proti Maie',
        text: 'Když Maia nemůže hrát (model se nestáhl) a tah za ni zahraje jiný soupeř, partie se přestane počítat do úrovně a pokračuje jako tréninková. Trenér ti to řekne.',
      },
    ],
  },
  {
    version: '0.41',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Lekce je splněná až napodruhé',
        text: 'Test lekce má šest až osm úloh a jeden úspěch často vyjde náhodou. Lekce kurzu je proto splněná až druhým úspěšným testem v jiný den. Lekce, které už splněné máš, splněné zůstávají.',
        href: '#/kurz',
      },
      {
        title: 'Nečekáš na další lekci',
        text: 'Další lekce se otevře hned po prvním úspěšném testu. Na potvrzení tě kurz upozorní jiný den kartou „Potvrď lekci“.',
      },
      {
        title: 'V seznamu vidíš, co čeká na potvrzení',
        text: 'U lekce s jedním úspěchem je napsáno „1 ze 2 úspěchů“, a od dalšího dne „potvrď test“.',
        href: '#/kurz',
      },
    ],
  },
  {
    version: '0.40',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Tišší trenér pro pokročilé',
        text: 'Když aplikace odhadne tvou sílu na 1500 a víc, jednou ti sama nastaví „menší pomoc“: Strážce hlídá jen hrubé chyby a trenér se neptá na každou hrozbu. Dá ti o tom vědět na úvodní obrazovce.',
        href: '#/',
      },
      {
        title: 'Dá se to vrátit',
        text: 'U upozornění je „Vrátit zpět“ a míru pomoci změníš kdykoli v Nastavení. Podruhé už ti ji aplikace podle síly sama nezmění – dál rozhodují jen výsledky tvých partií s trenérem.',
        href: '#/nastaveni',
      },
      {
        title: 'Kurz má stupně, úroveň máš ty',
        text: 'Slovo „úroveň“ znamenalo tři věci: tebe, soupeře a část kurzu. V kurzu se teď říká „Stupeň 1–3“.',
        href: '#/kurz',
      },
    ],
  },
  {
    version: '0.39',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Plán podle tvé síly',
        text: 'Denní plán měl dřív jedny váhy pro všechny. Teď má tři šablony podle odhadu síly: základy (pod 1000), střední (1000–1500) a pokročilý (od 1500).',
        href: '#/',
      },
      {
        title: 'Začátečník bez těžkých cvičení',
        text: 'V šabloně základy je hlavně pozornost a jednoduchá taktika. Cvičení na dlouhý propočet a strategii (Varianta naráz, Jak to skončí?, Najdi plán, Hodnocení pozice, Ubraň horší pozici) do plánu nechodí – v Tréninku jsou dostupná dál.',
      },
      {
        title: 'Pokročilý víc počítá a plánuje',
        text: 'Od 1500 má plán víc propočtu a strategie a míň rozcviček pozornosti. Dokud aplikace tvou sílu nezná, platí střední šablona jako dosud. Tvoje chyby z partií váhy dál posouvají.',
      },
    ],
  },
  {
    version: '0.38',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Hodnocené úlohy v plánu',
        text: 'Úlohy na téma jsou trénink bez hodnocení, takže se při tréninku podle plánu rating úloh skoro nehýbal. Dnešní trénink teď jednou za pár dní zařadí „hodnocené úlohy: mix“ – úlohy naslepo podle tvého ratingu.',
        href: '#/',
      },
      {
        title: 'Z nich se počítá úroveň',
        text: 'Právě z hodnocených úloh se počítá rating úloh, odhad síly v profilu i to, ve kterém tématu jsi pod svým průměrem. Nápověda a přeskočení se v nich počítají jako nevyřešená.',
      },
      {
        title: 'Měsíční plán má přednost',
        text: 'Když běží měsíční plán s jedním zaměřením, mix přijde méně často – až po třech dnech bez hodnocené úlohy.',
      },
    ],
  },
  {
    version: '0.37',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Trénink doporučuje jedno cvičení',
        text: 'Dřív svítilo „doporučuji“ ve všech čtyřech skupinách najednou, takže nevybíralo nic. Teď ho má jen skupina, do které patří krok dnešního plánu, nebo ta, na které máš podle změřených výsledků pracovat. U ostatních skupin vidíš jen důvod, proč zrovna tohle cvičení.',
        href: '#/trenink',
      },
      {
        title: 'Moje partie pod záložkou Hrát',
        text: 'Archiv partií s rozborem je třetí část záložky Hrát. Odkazy na profil a pokrok z Tréninku zmizely – jsou pod záložkou Já.',
        href: '#/partie',
      },
      {
        title: 'Datel místo Woodpeckeru',
        text: 'Cvičení „stejná sada úloh dokola“ se jmenuje česky Datel.',
      },
    ],
  },
  {
    version: '0.36',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Nová partie na dvě ťuknutí',
        text: 'Okno nové partie se dřív ptalo na sedm věcí najednou a tlačítko „Začít“ bylo až pod okrajem. Teď vybereš jen, jestli hraješ s trenérem, nebo naostro, a můžeš začít.',
        href: '#/hra',
      },
      {
        title: 'Shrnutí místo formuláře',
        text: 'Pod volbou režimu je jedna věta, s čím se partie spustí: soupeř, barva, hodiny a jestli se počítá do úrovně.',
      },
      {
        title: 'Upravit volby',
        text: 'Barvu, sílu a styl soupeře, hodiny i Strážce najdeš pod „Upravit volby“. Aplikace si je pamatuje jako dřív.',
      },
    ],
  },
  {
    version: '0.35',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Pět záložek místo šesti',
        text: 'Dole je teď Domů, Hrát, Trénink, Knížka a Já. Při větším písmu se šestá záložka nevešla a profil s pokrokem neměly vlastní místo.',
      },
      {
        title: 'Hrát: s počítačem i s kamarádem',
        text: 'Online hra je součást záložky Hrát. Nahoře přepneš mezi partií s počítačem a hrou s kamarádem.',
        href: '#/hra',
      },
      {
        title: 'Já: přehled, podrobnosti, nastavení',
        text: 'Profil, Můj pokrok a Nastavení jsou pohromadě pod záložkou Já. Přehled je profil s úrovní, Podrobnosti grafy a tabulka partií.',
        href: '#/profil',
      },
    ],
  },
  {
    version: '0.34',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Na čem teď pracovat',
        text: 'Profil dřív radil trénovat dovednost s nejnižším číslem – jenže ta čísla se mezi sebou nedají srovnávat. Teď radí jen z toho, co je změřené bez pomoci: nejdřív hrubé chyby v partiích naostro a online, potom téma úloh, ve kterém jsi prokazatelně pod svým průměrem. Když nic takového není, neradí nic.',
        href: '#/profil',
      },
      {
        title: 'Plán a Trénink míří na změřenou slabinu',
        text: 'Denní plán i přehled Tréninku berou slabé téma úloh ze stejného měření jako profil a u kroku napíšou, o kolik bodů pod průměrem jsi. Dokud změřené není, platí dosavadní pravidlo podle úspěšnosti.',
      },
      {
        title: 'AI trenér ví o změřené slabině',
        text: 'Do krátkého profilu, který dostává AI trenér, jde místo „nejslabšího tématu podle úspěšnosti“ téma změřené proti tvému průměru.',
      },
    ],
  },
  {
    version: '0.33',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Témata úloh proti tvému průměru',
        text: 'Profil nově ukazuje, ve kterých tématech úloh hraješ prokazatelně líp nebo hůř než jinde, a o kolik bodů: třeba „Vidličky: o 110 ± 70 bodů pod tvým průměrem“. Samotná úspěšnost to neřekne – úlohy dostáváš podle svého ratingu, takže každému vyjde kolem poloviny.',
        href: '#/profil',
      },
      {
        title: 'Počítá se z hodnocených úloh',
        text: 'Měří se jen na úlohách naslepo a napoprvé, z posledních čtyř set. U každé se porovná výsledek s tím, co se podle obtížnosti čeká. Čísla se začnou plnit od této verze; na téma je potřeba aspoň 12 úloh.',
      },
      {
        title: 'Mix úloh míří na změřenou slabinu',
        text: 'Když je některé téma prokazatelně slabší, dostaneš z něj v mixu víc úloh. Dokud to změřené není, platí dosavadní výběr.',
        href: '#/ulohy',
      },
    ],
  },
  {
    version: '0.32',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Spěch: rychlé tahy proti pomalým',
        text: '„75 % chyb jsi zahrál do 5 vteřin“ samo nic neříká – v rychlé partii je do 5 vteřin většina tahů. Profil teď porovná, jak často chybuješ v rychlých tazích a jak často v pomalých, a řekne, jestli spěch chyby opravdu přidává. Potřebuje k tomu aspoň 15 chyb z nových partií se změřeným časem.',
        href: '#/profil',
      },
      {
        title: 'Úspěšnost v tématech jen napoprvé',
        text: 'Do úspěšnosti v tématech úloh se počítá jen první pokus. Opakovaná úloha a další kola Datla, kde řešení znáš, by ji zkreslovaly směrem nahoru.',
      },
      {
        title: 'Týdenní cíl jen z partií bez pomoci',
        text: 'Hrubé chyby a přesnost v týdenním přehledu a cíl „nejvýš X hrubých chyb na partii“ se počítají jen z partií naostro, online a hraných jinde. S trenérem Strážce chyby zastaví, takže by se cíl plnil sám.',
      },
    ],
  },
  {
    version: '0.31',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Vstupní test se ti přizpůsobuje',
        text: 'Po vyřešené úloze přijde těžší, po chybě lehčí. Test tak najde tvou sílu, ať jsi nováček nebo silný hráč. Dřívější test měl pevnou sadu úloh a uměl vrátit jen čísla mezi 850 a 1750 – začátečníka od průměrného hráče nerozlišil.',
        href: '#/kurz/test',
      },
      {
        title: 'Výsledek testu je rozsah',
        text: 'Místo jednoho čísla dostaneš rozsah, třeba 1320–1610. Test má 12 až 18 úloh; skončí dřív, když je odhad dost přesný. Hodnocení pozic se ukazuje zvlášť a do odhadu se nepočítá.',
      },
      {
        title: 'Srovnání testů a medaile poctivě',
        text: 'Zlepšení mezi dvěma testy se hlásí, až když nový rozsah leží celý nad minulým odhadem. Podle stejného pravidla se dává medaile. Starší testy měřily jinak, proto se s novými nesrovnávají.',
      },
    ],
  },
  {
    version: '0.30',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Šipky jen u skutečné změny',
        text: 'Stejný hráč má jeden týden lepší výsledky a druhý horší. Šipky „lepší / horší“ v profilu, Mém pokroku a měsíční zprávě dřív svítily i tehdy, když se nic nezměnilo. Teď je dostane jen změna aspoň dvakrát větší než běžné kolísání a jen když je za ní dost partií. Jinak uvidíš „beze změny, kterou by šlo odlišit od náhody“.',
        href: '#/profil',
      },
      {
        title: 'Srovnávají se jen partie bez pomoci',
        text: 'Trendy hrubých chyb a přesnosti a dovednost Pozornost se počítají jen z partií naostro, online a hraných jinde. V partii s trenérem Strážce chyby zastaví, takže by čísla vycházela lepší, než jaká jsou.',
      },
      {
        title: 'Slabé téma a „co ti pomáhá“ přísněji',
        text: 'Za slabé téma úloh se bere jen to, ve kterém jsi prokazatelně horší než v ostatních – ne to, které náhodou vyšlo nejhůř z pár pokusů. Cvičení dostane „vypadá to, že pomáhá“, jen když jsi ho dělal víc než dřív a chyb v partiích ubylo výrazně.',
      },
      {
        title: 'Medaile za zlepšení v testu',
        text: 'Medaili za zlepšení v kontrolním testu dostaneš za výsledek aspoň o 100 bodů lepší; pár bodů navíc je v rámci kolísání testu. Už získanou medaili ti nikdo nebere.',
      },
    ],
  },
  {
    version: '0.29',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Soupeř „Jako člověk“ už neopisuje od trenéra',
        text: 'V partii s trenérem si soupeř „Jako člověk“ mohl přečíst trenérův hlubší rozbor pozice z paměti motoru a hrát silněji než naostro. Před jeho tahem se teď paměť maže, stejně jako u soupeře „Počítač“.',
      },
      {
        title: 'Stejná síla na rychlém i pomalém telefonu',
        text: 'Soupeř „Jako člověk“ na úrovních 7 a 8 dřív na pomalejším zařízení nestihl svůj rozbor dopočítat a hrál slabší. Teď o jeho síle rozhoduje hloubka propočtu, ne rychlost telefonu – na pomalém zařízení jen chvilku déle přemýšlí.',
      },
      {
        title: 'Maia popsaná poctivě',
        text: 'Okno nové partie u Maii říká, jakému soupeři „Počítač“ na zvolené úrovni odpovídá. Maia je slabší, než říká číslo úrovně: i na úrovni 8 hraje nejvýš jako „Počítač“ na úrovni 4.',
        href: '#/hra',
      },
    ],
  },
  {
    version: '0.28',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Soupeři změření podle stylu',
        text: 'Nechali jsme všech 24 soupeřů (tři styly, osm úrovní) odehrát přes 1100 partií proti sobě. Ukázalo se, že stejné číslo úrovně neznamená stejnou sílu: „Jako člověk“ je na úrovních 1–3 silnější než „Počítač“ a od úrovně 6 slabší, Maia je slabší skoro všude. Rating z měřených partií teď počítá se změřenou silou konkrétního soupeře.',
      },
      {
        title: 'Navržený soupeř podle stylu',
        text: 'V měřené partii aplikace navrhuje soupeře podle změřené síly zvoleného stylu, takže proti Maie ti nabídne vyšší úroveň než proti „Počítači“. Je to síla soupeřů mezi sebou, ne lidský rating – proto u úrovní dál nejsou čísla.',
        href: '#/hra?rezim=naostro',
      },
      {
        title: 'Co měření ukázalo o Maie',
        text: 'Zkušební soupeř Maia s úrovní skoro nesílí: na úrovni 8 hraje zhruba jako „Počítač“ na úrovni 4. Rating už s tím počítá. Jak Maiu v nabídce upravit, rozhodneme v další verzi.',
      },
    ],
  },
  {
    version: '0.27',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Měřená partie',
        text: 'Do úrovně se teď počítá jen měřená partie: naostro, barvu losuje aplikace, hraje se na čas a soupeře navrhuje aplikace podle tvé síly (můžeš o úroveň níž nebo výš). Kdyby sis podmínky vybíral sám, číslo by měřilo hlavně ten výběr. V okně nové partie ji najdeš pod „Naostro“.',
        href: '#/hra?rezim=naostro',
      },
      {
        title: 'Tréninková partie naostro',
        text: 'Chceš hrát bez rad, ale za bílé, bez hodin nebo proti silnějšímu soupeři? Vyber „Tréninková“. Rozbor po partii dostaneš stejný, jen se nepočítá do úrovně.',
      },
      {
        title: 'Krátká prohra se počítá',
        text: 'Měřená partie platí od tvého druhého tahu – vzdání nebo opuštění partie je od té chvíle prohra. Dřív se partie do deseti tahů nepočítala vůbec, takže se prohra dala zahodit a výhra ne.',
      },
      {
        title: 'Měřená partie v plánu',
        text: 'Dnešní trénink zařadí měřenou partii, když jsi žádnou tři dny nehrál. Jinak zůstává partie s trenérem.',
      },
    ],
  },
  {
    version: '0.26',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Úroveň jako rozsah, ne jedno číslo',
        text: 'Profil teď ukazuje odhad síly jako rozsah, třeba 990–1450, na stupnici Lichess (rapid). Jedno číslo tvrdilo víc, než aplikace ví. Rozsah se zužuje s každou partií naostro a úlohou naslepo. Dokud nemáš test, tři partie naostro nebo deset úloh, aplikace úroveň netvrdí vůbec.',
        href: '#/profil',
      },
      {
        title: 'Jak se to počítá',
        text: 'Nová stránka vysvětlí, z čeho odhad je, jakou má který zdroj nejistotu a co se do něj nepočítá. Najdeš ji v profilu pod odhadem síly.',
        href: '#/profil/vypocet',
      },
      {
        title: 'Zlepšení jen tehdy, když je skutečné',
        text: 'U odhadu síly profil hlásí zlepšení nebo pokles, až když je změna větší než běžné kolísání. Když se partie a úlohy výrazně rozcházejí, řekne ti to místo tichého průměru. Čísla v grafu vývoje se přepočítala na novou stupnici, takže na sebe navazují.',
      },
    ],
  },
  {
    version: '0.25',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Rating úloh měří, co vyřešíš sám',
        text: 'V hodnocené úloze se nápověda, ukázané řešení i přeskočení počítají jako nevyřešená – stejně jako na Lichess. Dřív šlo těžkou úlohu přeskočit nebo si nechat poradit bez následků, a rating pak vycházel vyšší, než odpovídá skutečnosti. Aplikace se před tím vždy zeptá.',
        href: '#/ulohy',
      },
      {
        title: 'Úlohy na zvolené téma jsou bez hodnocení',
        text: 'Když víš předem, že hledáš vidličku nebo mat prvním tahem, je úloha lehčí, než říká její rating. Proto se rating mění jen v mixu a v taktice dne; úlohy na téma jsou trénink. U každé úlohy vidíš, jestli je hodnocená.',
      },
      {
        title: 'Procvičování bez hodnocení',
        text: 'Pod úlohou je nový přepínač „Procvičování bez hodnocení“: rating se nemění a nápověda i přeskočení nic nestojí.',
        href: '#/ulohy',
      },
      {
        title: 'Úloha v plánu se počítá, až v ní táhneš',
        text: 'Krok dnešního tréninku „N úloh“ už nejde splnit samým ťukáním na „Ukaž řešení“ – úloha se započítá, až v ní zahraješ tah.',
      },
    ],
  },
  {
    version: '0.24',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Rating se počítá ze záznamu výkonů',
        text: 'Každá partie naostro a každá úloha vyřešená (nebo zkažená) napoprvé se teď ukládá jako řádek záznamu: kdy, proti komu, jak dopadla. Rating z partií i rating úloh se z něj přepočítávají. Na číslech se tím dnes nic nemění – dosavadní rating je výchozím bodem.',
        href: '#/pokrok',
      },
      {
        title: 'Dvě zařízení, jeden rating',
        text: 'Když hraješ na telefonu i na tabletu, synchronizace oba záznamy spojí a započítají se výsledky z obou. Dřív platil rating jen z jednoho zařízení a výsledky z druhého se z něj ztrácely. Aby to fungovalo, aktualizuj aplikaci na všech zařízeních.',
      },
      {
        title: 'Bilance partií naostro',
        text: 'V Mém pokroku je u ratingu z partií nově vidět, kolik partií naostro jsi vyhrál, remizoval a prohrál.',
        href: '#/pokrok',
      },
    ],
  },
  {
    version: '0.23',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Soupeři jdou konečně po sobě',
        text: 'Všech osm úrovní soupeře „Počítač“ teď opravdu sílí jedna po druhé – dřív byly úrovně 5–7 slabší než úroveň 4. Úrovně 1–4 hrají jako dřív, úrovně 5–8 jsou silnější. U úrovní už nejsou čísla ratingu: dokud soupeře nezměříme proti skutečným hráčům, byla by jen hádáním. Vyber si úroveň, se kterou hraješ vyrovnaně.',
      },
      {
        title: 'Hodnocení partie říká, co ji rozhodlo',
        text: 'Místo „91 % – výborná partie“ po třech hrubých chybách teď první věta řekne, co partii rozhodlo. Ťuknutím na přesnost zjistíš, co číslo znamená. Jedna partie naostro už nepřepíše výchozí režim z Nastavení.',
      },
      {
        title: 'Kontrolní test s novými úlohami',
        text: 'Vstupní i kontrolní test má pokaždé jiné úlohy a pozice, takže měří, co umíš, a ne co si pamatuješ. Po chybě jdeš rovnou dál. Úroveň zvolená při prvním spuštění nastaví i obtížnost úloh.',
        href: '#/kurz/test',
      },
      {
        title: 'Férovější online hra',
        text: 'Partii, která ještě nezačala, může kdokoli zrušit; v partii na hodiny je na první tah 10 minut. Do ratingu a skóre se počítají jen skutečné partie (aspoň 10 tahů, mat, pat nebo čas), nejvýš 5 denně se stejným soupeřem. Odveta začne, až ji soupeř přijme.',
        href: '#/online',
      },
    ],
  },
  {
    version: '0.22',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Rating z partií jen z partií naostro',
        text: 'Partie s trenérem (nápověda, braní tahů zpět, Strážce) se do ratingu už nepočítají – rating teď ukazuje, jak hraješ sám. Dosavadní rating se jednou přepočítal jen z tvých partií naostro; výchozí bod je odhad z úloh a vstupního testu.',
        href: '#/profil',
      },
      {
        title: 'Opuštěná partie naostro je prohra',
        text: 'Když začneš novou partii, zatímco partie naostro ještě běží, počítá se rozehraná jako prohra – stejně jako na Lichess. Aplikace se nejdřív zeptá.',
      },
      {
        title: 'Poctivější rating úloh',
        text: 'Do ratingu úloh se počítá jen první pokus o novou úlohu. Opakovaná úloha (řešení už znáš) a úloha vyřešená s nápovědou rating nemění – u úlohy uvidíš proč.',
        href: '#/ulohy',
      },
    ],
  },
  {
    version: '0.21',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Medaile za milníky',
        text: 'V profilu je nová karta Milníky: osm medailí za sérii tréninku (7, 30 a 100 dní v řadě), 100 a 1000 vyřešených úloh, první výhru naostro, splněný měsíční plán a zlepšení v kontrolním testu. U nezískaných vidíš, kolik ti chybí. Nová medaile se jednou ohlásí na úvodní obrazovce.',
        href: '#/profil',
      },
      {
        title: 'Obrázky typů chyb a odznaky úrovní',
        text: 'Každý typ chyby (nekrytá figura, přehlédnutý šach, vidlička, spěch…) má vlastní obrázek – v Pokroku, v Mých chybách, v měsíční zprávě i v rozboru tahu v partii. Tvoje úroveň má odznak v profilu i na úvodní obrazovce.',
      },
      {
        title: 'Obálky Kurzu a Knížky, nová ikona',
        text: 'Úrovně Kurzu a oddíly Knížky mají obálky, prázdné Moje partie a Online hra mají vlastní obrázek. Aplikace má novou ikonu se zlatým jezdcem a hezký náhled, když pošleš odkaz kamarádovi.',
        href: '#/kurz',
      },
      {
        title: 'Nové figury „Ilustrované“',
        text: 'V Nastavení → Vzhled → Figury si můžeš vybrat novou sadu figur ve stylu ilustrací aplikace. Fungují i bez připojení.',
        href: '#/nastaveni',
      },
    ],
  },
  {
    version: '0.20',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Ilustrace v Tréninku',
        text: 'Skupiny cvičení (pozornost, taktika, strategie, zahájení a koncovky) mají vedle nadpisu malý obrázek, stejně jako Propočet, Koncovky a Ubraň horší pozici. Obrázky se načítají, až když jsou vidět, takže aplikaci nezpomalí.',
        href: '#/trenink',
      },
      {
        title: 'Nový vzhled úvodního průvodce',
        text: 'První kroky průvodce pro nové hráče doprovázejí ilustrace – fungují i bez připojení.',
      },
      {
        title: 'Obrázky ke splněnému plánu a dalším chvílím',
        text: 'Ilustraci uvidíš u splněného denního plánu, v měsíční zprávě, v prázdných Mých chybách a když je zařízení odhlášené. Online hra bez připojení teď místo červené chyby klidně řekne, že se partie načtou, až budeš zase online.',
        href: '#/trenink/chyby',
      },
    ],
  },
  {
    version: '0.19',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Denní plán na míru',
        text: 'Plán má teď délku, jakou opravdu trénuješ (nebo si ji zvolíš: 10, 20, 30, 45 minut), a skládá se podle tvých potřeb: nejvíc času dostane to, kde v partiích chybuješ nejčastěji, a propočet se strategií se pravidelně střídají. V záhlaví plánu je napsané proč.',
        href: '#/',
      },
      {
        title: 'Co ti pomáhá',
        text: 'V profilu nová karta: aplikace porovná tvoje chyby v partiích s tím, co trénuješ, a ukáže, které cvičení vypadá, že pomáhá, a které zatím nezabírá. Denní plán a Trénink se podle toho přizpůsobí – cvičení, která nepoužíváš, jsou schovaná pod „Další“.',
        href: '#/profil',
      },
      {
        title: 'Měsíční zpráva o pokroku',
        text: 'Na začátku měsíce tě čeká přehled: hrubé chyby na partii, přesnost, rating, nejčastější typy chyb a co dál trénovat – vše ve srovnání s předchozím měsícem.',
        href: '#/profil',
      },
      {
        title: 'Najdi plán: 32 úloh',
        text: '16 nových úloh z mistrovských partií (Karpov, Kasparov, Carlsen, Anand, Korčnoj…). Každá pěšcová struktura teď má své úlohy a všechny jsou ověřené motorem.',
        href: '#/trenink/najdi-plan',
      },
      {
        title: 'Zařízení a smazání účtu',
        text: 'V Nastavení → Účet vidíš, kde všude jsi přihlášený, a jednotlivá zařízení můžeš odhlásit. Účet jde také celý smazat. Když tě někdo odhlásí odjinud, aplikace to hned při spuštění řekne.',
        href: '#/nastaveni',
      },
    ],
  },
  {
    version: '0.18',
    date: 'prosinec 2026',
    items: [
      {
        title: 'Účet a přihlášení',
        text: 'Založ si účet (jméno a heslo) a otevři svoje data na jakémkoli zařízení – stačí se přihlásit. Postup, statistiky, chyby i nastavení se načtou a dál se samy synchronizují. Účet je dobrovolný, bez něj aplikace funguje jako dřív. Najdeš ho nahoře v Nastavení.',
        href: '#/nastaveni',
      },
      {
        title: 'Zapomenuté heslo',
        text: 'Při založení účtu dostaneš záchranný kód. Ulož si ho – když zapomeneš heslo, nastavíš si s ním nové.',
        href: '#/nastaveni',
      },
      {
        title: 'Hraní na cizím počítači',
        text: 'Na půjčeném počítači se na konci odhlas: data aplikace z něj zmizí, v účtu zůstanou. Na novém zařízení se dá přihlásit hned v úvodním průvodci.',
        href: '#/nastaveni',
      },
    ],
  },
  {
    version: '0.17',
    date: 'prosinec 2026',
    items: [
      { title: 'Rychlý sken', text: 'Pár vteřin na pozici: ťukni na všechny nekryté figury obou stran, nebo na všechny figury, které můžou dát šach či něco sebrat. Trénuje rozhlédnutí po šachovnici před tahem.', href: '#/trenink/sken' },
      { title: 'Kontrola před tahem', text: 'V rozhodující chvíli partie s trenérem se tah hned nezahraje: nejdřív ukážeš, co by soupeř odpověděl, a trenér řekne, jestli jsi hrozbu viděl. Pak tah zahraješ, nebo vybereš jiný. Jde vypnout v Nastavení.', href: '#/hra' },
      { title: 'Po prohře nejdřív krátký rozbor', text: 'Po prohrané partii nebo partii se dvěma hrubými chybami tě další partie nepustí hned: nejdřív dvě pozice, nejlépe z právě dohrané partie. Hraní „na vztek“ přidává chyby.', href: '#/hra' },
      { title: 'Zapiš celou variantu', text: 'V Úlohách můžeš zapnout režim, kdy nejdřív zapíšeš celé řešení i s odpověďmi soupeře a teprve potom hraješ. Aplikace ukáže, ve kterém tahu se tvůj výpočet rozešel se skutečností.', href: '#/ulohy' },
      { title: 'Jak to skončí?', text: 'Vidíš pozici a vynucenou variantu, ale ne konec. Odhadni, kdo má víc materiálu, jestli je mat a jestli něco visí – a pak se podívej.', href: '#/trenink/propocet/konec' },
      { title: 'Ubraň horší pozici', text: '48 horších, ale udržitelných pozic proti silnému enginu. Cíl: vydržet, nebo se vyrovnat. Po nezdaru uvidíš, kde se obrana zlomila a co bylo lepší.', href: '#/trenink/obrana' },
      { title: 'Najdi plán', text: 'Pozice z mistrovské partie a tři plány. Vyber ten pravý, přečti si proč, a pak si projdi, jak to v partii skutečně pokračovalo.', href: '#/trenink/najdi-plan' },
      { title: 'Moje typické pozice', text: 'Aplikace projde tvoje partie a zjistí, do jakých pěšcových struktur se nejčastěji dostáváš. Ke každé plány pro obě strany, tvoje partie a cvičení.', href: '#/trenink/struktury' },
    ],
  },
  {
    version: '0.16',
    date: 'prosinec 2026',
    items: [
      { title: 'Opakování lekcí', text: 'Splněnou lekci ti trenér připomene po 3, 10 a 30 dnech: tři krátké úlohy bez nápověd. Když to uteklo, připomene ji znovu za tři dny.', href: '#/kurz' },
      { title: 'Moje zásady', text: 'Vyber si nejvýš tři zásady (třeba „Jaké šachy má soupeř po mém tahu?“). Připomenou se před partií a po partii uvidíš, jestli jsi je dodržel.', href: '#/trenink/zasady' },
      { title: 'Pomoc, která ubývá', text: 'Když pět partií s trenérem půjde skoro bez hrubých chyb, trenér pomoc ubere – až k partiím bez Strážce a naostro. Změna se dá vrátit a v Nastavení vypnout.', href: '#/nastaveni' },
      { title: 'Projevuje se trénink v partiích?', text: 'Profil porovná posledních 30 dní s předchozími: kolikrát na partii se chyba objevila a kolik úloh jsi na ni vyřešil. Když úlohy nezabírají, plán přesune trénink do hry.', href: '#/profil' },
      { title: 'Přehraj si zlom znovu', text: 'Z klíčového momentu partie (v Mých partiích) dohraješ pozici znovu proti soupeři tvé síly: udrž výhodu, nebo se ubraň. Teprve potom uvidíš, co jsi zahrál a co bylo nejlepší.', href: '#/partie' },
      { title: 'Čas tam, kde se rozhoduje', text: 'Hodnocení partie řekne, jestli jsi v rozhodujících chvílích přemýšlel déle než u klidných tahů. V partii s trenérem tě na takovou chvíli upozorní značka ⚑ – postupně jen tehdy, když v nich chybuješ.', href: '#/hra' },
      { title: 'Vysvětlení úloh slovy', text: 'Po vyřešení úlohy (nebo ukázání řešení) ti trenér řekne, proč to funguje: která figura byla nekrytá, kterou dvojici napadla vidlička, kam nemůže král. Bez AI a bez připojení.', href: '#/ulohy' },
      { title: 'Co hrají hráči tvé úrovně', text: 'V Trenažéru zahájení uvidíš, jak na tvůj repertoár odpovídají hráči tvé síly na Lichess, na co ještě nemáš připravenou odpověď a kde soupeři často sahají k tahu, po kterém se jim nedaří.', href: '#/trenink/repertoar' },
      { title: 'Měsíční plán', text: 'Čtyři týdny s jedním zaměřením podle vstupního testu: poznat, opakovat, přenést do partií, upevnit. Na konci kontrolní test ukáže, co se zlepšilo.', href: '#/profil' },
    ],
  },
  {
    version: '0.15',
    date: 'prosinec 2026',
    items: [
      { title: 'Maia na iPhonu a iPadu', text: 'Soupeř Maia a odhad „jak častá je tahle chyba“ se na iPhonu nespustily – běhové prostředí chtělo víc paměti, než Safari dovolí. Opraveno ve verzi 0.15.1.', href: '#/zarizeni' },
      { title: 'Přehlednější Trénink a úvodní obrazovka', text: 'Trénink má čtyři skupiny podle toho, co chceš zlepšit, a v každé jedno doporučené cvičení. Úvod ukazuje plán na dnes a jen pár karet; zbytek je sbalený.', href: '#/trenink' },
      { title: 'Plán podle toho, jak chybuješ', text: 'Když většinu chyb hraješ ve spěchu, plán nabídne „Je tu vůbec něco?“. Když chybuješ i po rozmyslu, nabídne propočet variant.', href: '#/' },
      { title: '„Zpomal“ v partii', text: 'Slabší tah zahraný do tří vteřin dostane v partii s trenérem krátké upozornění. Jde vypnout v Nastavení.', href: '#/hra' },
      { title: 'Čas na tah i z Lichess a Chess.com', text: 'Importované partie nesou údaje z hodin, takže uspěchané chyby uvidíš i ze skutečných partií. Importované partie se ukládají do Mých partií.', href: '#/trenink/import' },
      { title: 'Větší archiv partií', text: 'Místo 30 partií jich archiv drží 200, dá se v něm hledat a filtrovat.', href: '#/partie' },
      { title: 'Koncovky z tvých partií', text: 'Aplikace najde ve tvých partiích koncovky, kde jsi pustil výhru nebo remízu, a udělá z nich cvičení.', href: '#/trenink/koncovky' },
      { title: 'Jak častá je tvoje chyba', text: 'U chyby v rozboru partie se dozvíš, kolik hráčů tvé úrovně ji dělá také (potřebuje staženou Maiu).', href: '#/partie' },
      { title: 'Výběr tématu strategických úloh', text: 'Úlohy na plán si vybereš podle tématu, nebo necháš namíchat.', href: '#/trenink/plany' },
      { title: 'Zkouška zařízení', text: 'Jedna obrazovka ověří, co na tvém telefonu funguje (motor, Maia, úložiště, upozornění), a výsledek pošle k nahlédnutí.', href: '#/zarizeni' },
    ],
  },
  {
    version: '0.14',
    date: 'prosinec 2026',
    items: [
      { title: 'Čas na tah', text: 'Po partii uvidíš, kolik chyb vzniklo ze spěchu.', href: '#/profil' },
      { title: 'Je tu vůbec něco?', text: 'Deset pozic, kde nejdřív rozhodneš, jestli tam kombinace je.', href: '#/trenink/jetu' },
      { title: 'Varianta naráz', text: 'Celou variantu zadáš najednou, výsledek až potom.', href: '#/trenink/propocet/varianta' },
      { title: 'Vlastní partie a repertoár', text: 'Partii odjinud vložíš zápisem; vlastní varianty si uložíš do repertoáru.', href: '#/trenink/import/vlastni' },
      { title: 'Soupeř Maia (zkušební)', text: 'Hraje jako člověk zvolené síly, včetně typických chyb.', href: '#/hra' },
      { title: 'Souboj v úlohách', text: 'Stejných deset úloh pro tebe i kamaráda.', href: '#/online/s' },
      { title: 'Vzorové partie a nové úlohy na plán', text: 'Osm partií podle strategických témat a dvacet nových strategických úloh.', href: '#/knizka/partie' },
      { title: 'Bezpečnější ukládání', text: 'Automatická týdenní záloha v zařízení a varování při plném úložišti.', href: '#/nastaveni' },
      { title: 'Nahlásit problém', text: 'Když něco nefunguje, pošli popis přímo z aplikace.', href: '#/problem' },
    ],
  },
];
