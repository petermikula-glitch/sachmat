import type { PlanTheme } from './plans';
// Učební osnova (kurz) – původní texty psané pro tuto aplikaci. Kurz má 3 úrovně po 8 lekcích
// po vzoru postupných učebnic (krok za krokem): výklad, ukázka, procvičení a test, který odemkne další lekci.
// Ukázkové pozice jsou původní a každou jsme prověřili Stockfishem (hloubka 18): u taktických lekcí
// je první tah jasně nejlepší, u matů jde o vynucený mat, u strategických lekcí tahy nezhoršují hodnocení.
// Tahy v `example.moves` jsou v anglické notaci SAN kvůli chess.js; aplikace je zobrazí česky.

export interface Lesson {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  goal: string;
  text: string;
  steps: string[];
  example: {
    fen: string;
    moves: string[];
    caption: string;
    orientation?: 'white' | 'black';
  };
  read?: { chapter: string; label: string };
  practice:
    | { kind: 'puzzles'; themes: string[]; count: number }
    | { kind: 'drill'; href: string; label: string; note: string };
  test:
    | { kind: 'puzzles'; themes: string[]; count: number; pass: number }
    | { kind: 'eval'; count: number; pass: number }
    /** strategické úlohy „Vyber nejlepší plán“ na témata lekce (content/plans) */
    | { kind: 'plans'; themes: PlanTheme[]; count: number; pass: number }
    /** horší pozice, ve kterých má hráč najít tah, který je drží (content/defendTest) */
    | { kind: 'defend'; count: number; pass: number };
  rating: [number, number];
}

export const LEVELS: { level: 1 | 2 | 3; title: string; desc: string; rating: [number, number] }[] = [
  {
    level: 1,
    title: 'Pozornost a základní taktika',
    desc: 'Pevný myšlenkový postup před každým tahem a základní taktické motivy: visící figury, vidlička, vazba a jednoduché maty. Cíl: přestat přehlížet.',
    rating: [700, 1300],
  },
  {
    level: 2,
    title: 'Kombinace a propočet',
    desc: 'Složitější taktické motivy a jejich spojování do kombinací. Naučíš se počítat varianty až do konce a hodnotit pozici, ve které skončí.',
    rating: [1200, 1700],
  },
  {
    level: 3,
    title: 'Strategie a technika',
    desc: 'Pěšcová struktura, plán, útok na krále, realizace výhody, obrana a základní koncovky. Jak hrát, když žádná taktika není.',
    rating: [1500, 2000],
  },
];

export const LESSONS: Lesson[] = [
  // ---------------- Úroveň 1: Pozornost a základní taktika ----------------
  {
    id: 'myslenkovy-postup',
    level: 1,
    title: 'Myšlenkový postup před tahem',
    goal: 'Po lekci budeš umět před každým tahem projít šachy, braní a hrozby – svoje i soupeřovy.',
    text:
      'Většina prohraných partií na začátečnické a klubové úrovni nekončí krásnou kombinací, ale přehlédnutím. Proti tomu nepomáhá talent, ale **pevný postup**, který opakuješ u každého tahu.\n\n' +
      '1. **Co chtěl soupeř?** Co jeho poslední tah napadá, co odkryl a co přestal krýt?\n' +
      '2. **Vynucující tahy.** Projdi všechny šachy, všechna braní a všechny hrozby – nejdřív soupeřovy, potom svoje. Skrývá se v nich skoro všechna taktika.\n' +
      '3. **Kandidáti.** Vyber dva až tři tahy a porovnej je.\n' +
      '4. **Kontrola před tahem.** Co mi soupeř může udělat po tomhle tahu? Co moje figura přestane krýt?\n\n' +
      'Typická chyba je najít dobrý tah a zahrát ho okamžitě – bez poslední kontroly. Právě čtvrtý krok chrání před nepozorností nejvíc.',
    steps: [
      'Co chtěl soupeř posledním tahem? Co napadá, co odkryl?',
      'Projdi šachy, braní a hrozby – nejdřív soupeřovy, pak svoje.',
      'Najdi 2–3 kandidátní tahy a porovnej je.',
      'Před tahem kontrola: co mi soupeř odpoví šachem nebo braním?',
    ],
    example: {
      fen: 'rn2k2r/ppq1nppp/4p3/8/6b1/2N2N2/PP3PPP/R1BQKB1R w KQkq - 0 1',
      moves: ['Qa4+', 'Nbc6', 'Qxg4'],
      caption:
        'Projdi nejdřív šachy! Da4+ napadá krále a zároveň po 4. řadě nekrytého střelce na g4. Černý musí řešit šach a střelec padne. Kdo šachy nekontroluje, takový tah nikdy nenajde.',
    },
    read: { chapter: 'pozornost', label: 'Kapitola: Myšlenkový postup' },
    practice: { kind: 'puzzles', themes: ['hangingPiece', 'defensiveMove'], count: 8 },
    test: { kind: 'puzzles', themes: ['hangingPiece', 'defensiveMove'], count: 6, pass: 5 },
    rating: [700, 1100],
  },
  {
    id: 'visici-figury',
    level: 1,
    title: 'Visící figury',
    goal: 'Po lekci budeš umět rychle najít nekryté figury – soupeřovy i vlastní.',
    text:
      'Figura „visí“, když ji soupeř může sebrat a ty ji nemůžeš výhodně vzít zpět. Nejčastěji visí figura, která se právě pohnula, nebo figura, kterou dosud krylo něco, co se pohnulo. Zvykni si po každém tahu **spočítat útočníky a obránce** napadených figur: když je útočníků víc než obránců, nebo útočí levnější figura na dražší, je to problém. Pozor na **dlouhé vzdálenosti** – dámy, věže a střelci napadají přes celou šachovnici a právě takové útoky se přehlížejí nejčastěji. Stejnou kontrolu dělej i u svých figur: nekrytá figura je slabina, i když zrovna napadená není. Šachisté tomu říkají „nekryté figury padají“.',
    steps: [
      'Která figura se právě pohnula a co přestala krýt?',
      'Spočítej útočníky a obránce u napadených figur.',
      'Zkontroluj dlouhé diagonály a otevřené sloupce.',
      'Nenech vlastní figuru bez krytí, pokud to není nutné.',
    ],
    example: {
      fen: 'rnbqkb1r/p1p2ppp/4pn2/1p6/2pP4/2N3P1/PP2PPBP/R1BQK1NR w KQkq - 0 6',
      moves: ['Bxa8'],
      caption:
        'Černý zahrál b5, aby udržel pěšce c4, a přehlédl dlouhou diagonálu. Střelec z g2 vidí přes celou šachovnici až na věž a8, kterou nic nekryje. Sxa8 vyhrává celou věž.',
    },
    read: { chapter: 'pozornost', label: 'Kapitola: Myšlenkový postup' },
    practice: { kind: 'puzzles', themes: ['hangingPiece'], count: 8 },
    test: { kind: 'puzzles', themes: ['hangingPiece'], count: 6, pass: 5 },
    rating: [700, 1150],
  },
  {
    id: 'mat-jednim-tahem',
    level: 1,
    title: 'Mat jedním tahem',
    goal: 'Po lekci budeš umět rychle poznat, kdy má soupeřův král málo volných polí a dá se zamatovat.',
    text:
      'Mat jedním tahem se hledá podle krále, ne podle vlastních figur. Podívej se, **která pole kolem soupeřova krále jsou volná** a které tvé figury na ně útočí. Král schovaný za vlastními pěšci (bez „okénka“) je zranitelný na základní řadě i z diagonály. Častý vzor je dáma krytá jinou figurou těsně u krále – král ji nemůže sebrat a nemá kam utéct. U každého šachu zkontroluj tři únikové cesty: utéct, sebrat útočníka, nebo se zakrýt. Typická chyba: najdeš šach, který vypadá silně, ale přehlédneš, že ho soupeř může zakrýt nebo útočníka sebrat.',
    steps: [
      'Spočítej volná pole kolem soupeřova krále.',
      'Najdi všechny šachy, i ty „nesmyslné“.',
      'U každého šachu: může král utéct, sebrat, nebo se zakrýt?',
      'Nezapomeň, že i soupeř může hrozit matem.',
    ],
    example: {
      fen: '1q4k1/5n1p/6p1/8/3Q4/8/1B3PPP/6K1 w - - 0 1',
      moves: ['Qg7#'],
      caption:
        'Dáma vnikne na g7 a kryje ji střelec z b2 po dlouhé diagonále. Král nemůže dámu sebrat a všechna pole kolem něj jsou napadená nebo obsazená. Dh8+ by nestačilo – na h8 hlídá jezdec z f7.',
    },
    read: { chapter: 'maty', label: 'Kapitola: Matové obrazce' },
    practice: { kind: 'puzzles', themes: ['mateIn1'], count: 10 },
    test: { kind: 'puzzles', themes: ['mateIn1'], count: 6, pass: 5 },
    rating: [700, 1150],
  },
  {
    id: 'vidlicka',
    level: 1,
    title: 'Vidlička',
    goal: 'Po lekci budeš umět najít tah, který napadne dvě figury najednou.',
    text:
      'Vidlička je nejběžnější podoba dvojího úderu a nejčastější taktický motiv vůbec. Jedna figura napadne dvě soupeřovy figury a soupeř zachrání jen jednu. Nejsilnější je vidlička **se šachem**, protože soupeř musí řešit krále a na druhou figuru nemá čas. Hledej ji tak, že si všimneš dvou cenných a nekrytých cílů – krále, dámy, věží – a zeptáš se, jestli existuje pole, ze kterého na ně útočí jedna tvoje figura. Jezdec je mistr vidliček, protože jeho útok nejde zakrýt; dáma zase napadá na všechny strany. Typická chyba: vidlička na pole, které soupeř kryje – nejdřív zkontroluj, jestli tvá figura na cílovém poli přežije.',
    steps: [
      'Najdi soupeřovy cenné nebo nekryté figury.',
      'Hledej pole, odkud je napadne jedna tvá figura.',
      'Ověř, že tvá figura na tom poli není ztracená.',
      'Hlídej i vidličky soupeře – hlavně jezdcem na tvého krále a dámu.',
    ],
    example: {
      fen: '2r2rk1/pp3ppp/2q1b3/3N4/8/8/PPP1QPPP/3R1RK1 w - - 0 1',
      moves: ['Ne7+', 'Kh8', 'Nxc6'],
      caption:
        'Je7+ dává šach a současně napadá dámu na c6. Černý musí ustoupit králem a jezdec sebere dámu. Všimni si, že pole e7 nic nekryje.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['fork'], count: 10 },
    test: { kind: 'puzzles', themes: ['fork'], count: 6, pass: 5 },
    rating: [750, 1200],
  },
  {
    id: 'vazba',
    level: 1,
    title: 'Vazba',
    goal: 'Po lekci budeš umět poznat svázanou figuru a využít toho, že se nemůže hnout.',
    text:
      'Vazba vzniká, když figura stojí na přímce mezi útočníkem a cennější figurou za sebou. Pokud je za ní král, je to **absolutní vazba** – svázaná figura se nesmí pohnout vůbec. Pokud je za ní třeba dáma, figura se hnout smí, ale soupeř tím ztratí to, co je za ní. Svázaná figura je bezbranná: **napadni ji znovu**, třeba pěšcem, a soupeř ji neodvede. Pozor také na to, že svázaná figura přestává krýt pole, která zdánlivě hlídá. Vazby dávají střelci, věže a dámy, proto po každém tahu zkontroluj, jestli tvůj král nebo dáma nestojí na stejné přímce se soupeřovou dalekonosnou figurou.',
    steps: [
      'Stojí soupeřův král nebo dáma na přímce s jinou jeho figurou?',
      'Můžeš tu přímku obsadit střelcem, věží či dámou?',
      'Svázanou figuru napadni znovu, nejlépe pěšcem.',
      'Kontroluj, jestli tvůj král a dáma nestojí na jedné přímce.',
    ],
    example: {
      fen: 'r4rk1/pp4pp/2pb1n2/3q1p2/8/1P3N2/P1PQBPPP/R3R1K1 w - - 0 1',
      moves: ['Bc4', 'Qxc4', 'bxc4'],
      caption:
        'Pěšec f7 odtáhl na f5 a diagonála a2–g8 zůstala otevřená. Sc4 váže dámu ke králi – dáma se nemůže uhnout, a když střelce sebere, pěšec b3 bere zpět. Černý ztrácí dámu za střelce.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['pin'], count: 10 },
    test: { kind: 'puzzles', themes: ['pin'], count: 6, pass: 5 },
    rating: [800, 1250],
  },
  {
    id: 'mat-na-zakladni-rade',
    level: 1,
    title: 'Mat na základní řadě',
    goal: 'Po lekci budeš umět využít krále bez okénka a včas udělat okénko vlastnímu králi.',
    text:
      'Král, který se schoval za trojici pěšců f, g, h a nemá žádné volné pole, je ohrožený na základní řadě. Stačí, aby se tam dostala věž nebo dáma a nikdo ji nemohl sebrat ani zakrýt – a je mat. Hledej, **kolik figur soupeřovu základní řadu hlídá**. Když jen jedna, často ji můžeš obětí odlákat nebo vyměnit. Typický vzorec: oběť na poli, které hlídá jediný obránce, a po jeho braní přijde mat druhou těžkou figurou. Opačná rada pro vlastní partii: jakmile se hra otevře, udělej si včas **okénko** (h3 nebo g3) – jeden klidný tah tě ochrání před celou řadou nehod.',
    steps: [
      'Má soupeřův král volné pole? Pokud ne, hlídej základní řadu.',
      'Kolik figur kryje jeho základní řadu? Jde jedna odlákat?',
      'Zdvojené věže nebo dáma s věží na otevřeném sloupci = nebezpečí.',
      'Vlastnímu králi udělej okénko, než bude pozdě.',
    ],
    example: {
      fen: '6k1/ppqb1ppp/8/8/8/8/PP2QPPP/4R1K1 w - - 0 1',
      moves: ['Qe8+', 'Bxe8', 'Rxe8#'],
      caption:
        'Pole e8 hlídá jen střelec d7. Bílý obětuje dámu – po Sxe8 přijde Vxe8 mat, protože černý král nemá žádné volné pole.',
    },
    read: { chapter: 'maty', label: 'Kapitola: Matové obrazce' },
    practice: { kind: 'puzzles', themes: ['backRankMate'], count: 8 },
    test: { kind: 'puzzles', themes: ['backRankMate'], count: 6, pass: 5 },
    rating: [800, 1250],
  },
  {
    id: 'co-hrozi-obrana',
    level: 1,
    title: 'Co hrozí? Obrana',
    goal: 'Po lekci budeš umět najít soupeřovu hrozbu a vybrat obranu, která ji opravdu zastaví.',
    text:
      'Nejlepší útočník prohraje, když přehlédne soupeřovu hrozbu. Po každém soupeřově tahu si proto představ, že je **soupeř na tahu znovu**: co by zahrál? Šach, braní, mat, vidlička? Když hrozbu najdeš, vyjmenuj všechny obrany: **uhnout, krýt, zakrýt, sebrat útočníka, nebo protiútok** silnější než hrozba. Nejlepší obrana často řeší hrozbu a zároveň něco získá – napadne útočníka nebo vyvine figuru. Typická chyba je zablokovat jednu hrozbu a přehlédnout druhou, proto si po vybrané obraně znovu polož otázku „co hrozí teď?“. A nespěchej se ztracenou figurou: někdy je lepší obětovat pěšce než dovolit útok na krále.',
    steps: [
      'Představ si, že soupeř táhne znovu: co by zahrál?',
      'Vyjmenuj obrany: uhnout, krýt, zakrýt, sebrat, protiútok.',
      'Dej přednost obraně, která zároveň něco získává.',
      'Po zvolené obraně se znovu zeptej: co hrozí teď?',
    ],
    example: {
      fen: 'rnb1kbnr/pp1pq1pp/2p2p2/4N2Q/3PP3/8/PPP2PPP/RNB1KB1R b KQkq - 2 5',
      moves: ['g6', 'Qh4', 'fxe5'],
      caption:
        'Bílý dal šach Dh5+ a jezdec e5 hrozí vniknout na f7. Zakrýt dámou na f7 nebo uhnout králem prohrává. Správně g6!: zakryje šach s tempem na dámu a po jejím ústupu černý sebere jezdce.',
      orientation: 'black',
    },
    read: { chapter: 'pozornost', label: 'Kapitola: Myšlenkový postup' },
    practice: {
      kind: 'drill',
      href: '#/trenink/strazce',
      label: 'Strážce',
      note: 'Rozhodni, jestli je tah bezpečný a co soupeř hrozí. Cvič, dokud tě otázka „co hrozí?“ nenapadne sama.',
    },
    test: { kind: 'puzzles', themes: ['defensiveMove'], count: 6, pass: 5 },
    rating: [850, 1300],
  },
  {
    id: 'mat-dvema-tahy',
    level: 1,
    title: 'Mat dvěma tahy',
    goal: 'Po lekci budeš umět spočítat krátkou vynucenou variantu s obětí až do matu.',
    text:
      'U matu dvěma tahy už nestačí jeden pohled – musíš si představit pozici po soupeřově odpovědi. Pomáhá **začít od konce**: jak by vypadal matový obrazec a co tomu teď brání? Často je to jediný obránce nebo vlastní pěšec, který zavírá cestu. První tah pak bývá **vynucující** – šach, braní nebo oběť, na kterou má soupeř jen jednu či dvě odpovědi. Projdi všechny jeho odpovědi, ne jen tu, kterou by sis přál. Typická chyba: najdeš krásnou oběť a nezkontroluješ, že soupeř místo braní může uhnout králem.',
    steps: [
      'Představ si matový obrazec a najdi, co mu brání.',
      'Začni šachy a obětmi, které soupeři berou možnosti.',
      'Projdi všechny soupeřovy odpovědi, ne jen jednu.',
      'Ověř, že druhý tah je opravdu mat.',
    ],
    example: {
      fen: 'r4r1k/pp4pp/7N/8/8/1Q6/PP3PPP/6K1 w - - 0 1',
      moves: ['Qg8+', 'Rxg8', 'Nf7#'],
      caption:
        'Dáma se obětuje na g8, kde ji kryje jezdec, takže král ji vzít nemůže. Po Vxg8 je král sevřený vlastními figurami a Jf7 dává dušený mat.',
    },
    read: { chapter: 'maty', label: 'Kapitola: Matové obrazce' },
    practice: { kind: 'puzzles', themes: ['mateIn2'], count: 8 },
    test: { kind: 'puzzles', themes: ['mateIn2'], count: 6, pass: 5 },
    rating: [900, 1300],
  },

  // ---------------- Úroveň 2: Kombinace a propočet ----------------
  {
    id: 'odtazeny-utok',
    level: 2,
    title: 'Odtažený útok a dvojšach',
    goal: 'Po lekci budeš umět využít figuru, která uhne a otevře útok figury za sebou.',
    text:
      'Při odtaženém útoku táhne přední figura a tím odkryje útok dalekonosné figury za sebou. Soupeř tak dostane **dvě hrozby najednou**: od figury, která táhla, a od té, kterou odkryla. Nejsilnější je **odtažený šach** – přední figura si může dělat, co chce (brát, napadat dámu), protože soupeř musí řešit šach. Když dává šach i táhnoucí figura, vzniká **dvojšach**: ten nejde zakrýt ani sebrat, král musí utéct. Hledej proto své figury, které stojí na přímce mezi vlastní věží, střelcem či dámou a soupeřovým králem nebo dámou. Typická chyba: přehlédnout, že soupeř má takovou „nabitou baterii“ proti tvému králi.',
    steps: [
      'Hledej svou figuru mezi vlastní dalekonosnou figurou a soupeřovým králem či dámou.',
      'Kam může přední figura táhnout s největším účinkem?',
      'Odtažený šach = přední figura smí sebrat cokoli.',
      'Hlídej i soupeřovy baterie proti svému králi.',
    ],
    example: {
      fen: 'r3k2r/ppq2ppp/2n2n2/4B3/8/2N5/PPP2PPP/R2QR1K1 w kq - 0 1',
      moves: ['Bxc7+', 'Kf8'],
      caption:
        'Střelec e5 stojí na sloupci e mezi věží e1 a černým králem. Sxc7+ sebere dámu a zároveň odkryje šach věží – černý nemá čas dámu pomstít.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['discoveredAttack', 'doubleCheck', 'discoveredCheck'], count: 8 },
    test: { kind: 'puzzles', themes: ['discoveredAttack', 'doubleCheck', 'discoveredCheck'], count: 6, pass: 5 },
    rating: [1200, 1600],
  },
  {
    id: 'obracena-vazba-rentgen',
    level: 2,
    title: 'Obrácená vazba a rentgen',
    goal: 'Po lekci budeš umět napadnout dvě figury na jedné přímce tak, aby ta přední musela uhnout.',
    text:
      'Obrácená vazba (anglicky skewer) je vazba naruby: vpředu stojí **cennější figura** – často král – a za ní levnější. Když napadneš přední figuru, musí uhnout a ty sebereš tu za ní. Typicky šach králi, za kterým stojí dáma nebo věž. Rentgen je příbuzný motiv: tvá dalekonosná figura působí „skrz“ jinou figuru na pole za ní, a jakmile se přímka uvolní, útok platí. Hledej proto **dvě soupeřovy figury na stejné řadě, sloupci nebo diagonále**. V koncovkách je obrácená vazba obzvlášť častá, protože králové a těžké figury stojí v otevřeném prostoru.',
    steps: [
      'Najdi dvě soupeřovy figury na jedné přímce.',
      'Můžeš napadnout tu přední (ideálně šachem)?',
      'Ověř, že tvoje figura nebude po útoku sebrána.',
      'Nestav krále a dámu na jednu přímku proti soupeřovým figurám.',
    ],
    example: {
      fen: '8/5q2/4k3/8/8/8/5PPP/5BK1 w - - 0 1',
      moves: ['Bc4+', 'Kd6', 'Bxf7'],
      caption:
        'Král e6 a dáma f7 stojí na stejné diagonále. Sc4+ napadne krále, ten musí z diagonály odejít a střelec sebere dámu, která stála za ním.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['skewer', 'xRayAttack'], count: 8 },
    test: { kind: 'puzzles', themes: ['skewer', 'xRayAttack'], count: 6, pass: 5 },
    rating: [1200, 1600],
  },
  {
    id: 'odlakani-vlakani',
    level: 2,
    title: 'Odlákání a vlákání',
    goal: 'Po lekci budeš umět odlákat obránce z důležitého pole nebo vlákat soupeřovu figuru na špatné pole.',
    text:
      'Mnoho figur má v pozici **důležitou úlohu**: kryje pole, hlídá základní řadu, brání proměně. Když takového obránce přinutíš odejít – šachem, obětí nebo útokem –, jeho úloha zůstane nesplněná. To je **odlákání**. **Vlákání** je opak: obětí přinutíš soupeřovu figuru (často krále) vstoupit na pole, kde ji stihne vidlička, vazba nebo mat. Při hledání si u každé soupeřovy figury polož otázku: *Co tahle figura hlídá? Co se stane, když zmizí?* Přetížená figura, která hlídá dvě věci najednou, je nejlepší kandidát. Typická chyba: oběť, která obránce odláká, ale soupeř ji nemusí přijmout.',
    steps: [
      'U soupeřových figur zjisti, co hlídají.',
      'Najdi přetíženého obránce s dvěma úkoly.',
      'Vynucující tah (šach, oběť) ho odvede z místa.',
      'Ověř, že soupeř nemá jinou rozumnou odpověď.',
    ],
    example: {
      fen: '5rk1/pb4pp/qp6/4pN2/8/1P6/P1PQ2PP/5RK1 w - - 0 1',
      moves: ['Ne7+', 'Kh8', 'Rxf8#'],
      caption:
        'Věž f8 kryje jen král. Je7+ krále odláká do rohu – na f7 nesmí, tam útočí věž f1 – a Vxf8 je mat na základní řadě.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['deflection', 'attraction'], count: 8 },
    test: { kind: 'puzzles', themes: ['deflection', 'attraction'], count: 6, pass: 5 },
    rating: [1250, 1650],
  },
  {
    id: 'odstraneni-obrance',
    level: 2,
    title: 'Odstranění obránce',
    goal: 'Po lekci budeš umět sebrat figuru, která chrání klíčové pole, a pak toto pole využít.',
    text:
      'Když chceš něco napadnout a soupeř to kryje jedinou figurou, zeptej se: *Můžu toho obránce prostě sebrat?* Klidně i za cenu výměny dražší figury za levnější. Klasický příklad: jezdec f6 chrání pole h7 před matem a bílý ho sebere střelcem. Postup je vždy stejný: najdi cíl (mat, nekrytou figuru, pole proměny), zjisti, **kdo ho brání**, a toho obránce odstraň braním nebo výměnou. Často pomůže počítat útočníky a obránce: odstraněním jednoho obránce se rovnováha překlopí v tvůj prospěch. Pozor, aby si soupeř po tvém braní nemohl vybrat jiné, lepší vzetí zpět.',
    steps: [
      'Najdi cíl: matové pole, nekrytou figuru, slabého pěšce.',
      'Zjisti, která figura ho brání.',
      'Můžeš obránce sebrat nebo vyměnit?',
      'Zkontroluj všechna soupeřova vzetí zpět.',
    ],
    example: {
      fen: 'rnbqk1nr/ppp2pbp/6p1/3Q4/5B2/2N1P3/PP3PPP/R3KBNR b KQkq - 0 6',
      moves: ['Bxc3+', 'bxc3', 'Qxd5'],
      caption:
        'Bílou dámu d5 kryje jen jezdec c3. Hned Dxd5 by po Jxd5 dámy jen vyměnilo a jezdec by ještě hrozil vidličkou na c7. Černý proto nejdřív obránce odstraní: Sxc3+ je šach, takže bílý musí brát zpět. Po bxc3 už dámu nic nekryje a Dxd5 ji vyhraje.',
      orientation: 'black',
    },
    read: { chapter: 'kombinace', label: 'Kapitola: Kombinace' },
    practice: { kind: 'puzzles', themes: ['capturingDefender'], count: 8 },
    test: { kind: 'puzzles', themes: ['capturingDefender'], count: 6, pass: 5 },
    rating: [1250, 1650],
  },
  {
    id: 'mezitah',
    level: 2,
    title: 'Mezitah',
    goal: 'Po lekci budeš umět před „samozřejmým“ braním zpět najít silnější vložený tah.',
    text:
      'Když soupeř něco sebere, ruka automaticky bere zpět. Silní hráči se ale nejdřív zeptají: *Musím brát hned? Nemám silnější tah?* **Mezitah** je vložený vynucující tah – nejčastěji šach nebo hrozba –, po kterém se braní zpět neuteče, ale pozice se mezitím změní v tvůj prospěch. Typicky odstraní obránce, vyžene krále na horší pole nebo získá tempo. Nejčastěji se mezitah objevuje při výměnách, proto se před každým braním zpět na chvilku zastav a projdi šachy. Pozor také na soupeřovy mezitahy: když počítáš výměnu, nepočítej s tím, že soupeř bude brát vždy hned.',
    steps: [
      'Před braním zpět se zastav: nemám šach nebo silnější hrozbu?',
      'Utíká mi něco, když braní o tah odložím?',
      'Při počítání výměn hledej i soupeřovy mezitahy.',
    ],
    example: {
      fen: '4r1k1/ppp2pp1/7p/8/3q4/5N1P/PPP2PP1/4R1K1 w - - 0 1',
      moves: ['Rxe8+', 'Kh7', 'Nxd4'],
      caption:
        'Černý právě vzal dámu na d4 a čeká Jxd4. Jeho dáma tím ale přestala krýt věž e8. Bílý proto nebere hned: nejdřív mezitah Vxe8+ (šach) a teprve po Kh7 vezme dámu Jxd4. Má navíc věž i jezdce. Po automatickém Jxd4 by černý sám vzal Vxe1+.',
    },
    read: { chapter: 'taktika', label: 'Kapitola: Taktické motivy' },
    practice: { kind: 'puzzles', themes: ['intermezzo'], count: 8 },
    test: { kind: 'puzzles', themes: ['intermezzo'], count: 6, pass: 5 },
    rating: [1300, 1700],
  },
  {
    id: 'tichy-tah',
    level: 2,
    title: 'Tichý tah',
    goal: 'Po lekci budeš umět najít i tah bez šachu a braní, který vytvoří nekrytelnou hrozbu.',
    text:
      'Většina kombinací se skládá ze šachů a braní, ale ty nejkrásnější obsahují **tichý tah** – tah, který nic nebere a nedává šach, a přesto je nejsilnější. Obvykle vytvoří hrozbu, proti které soupeř nemá obranu, nebo připraví vynucující pokračování. Lidé je přehlížejí, protože jejich hledání končí u šachů a braní. Když tedy vidíš, že soupeřův král je slabý, ale žádný šach nefunguje, zeptej se: *Kterým tahem bych vytvořil hrozbu matem?* A pak projdi všechny soupeřovy obrany – nejčastěji jsou to jeho šachy. Tichý tah je dobrý, jen když soupeř nemá čas na protiútok.',
    steps: [
      'Šachy a braní nefungují? Hledej tah, který vytvoří hrozbu.',
      'Kde by stála figura, kdyby hrozila matem?',
      'Projdi všechny soupeřovy obrany, hlavně jeho šachy.',
    ],
    example: {
      fen: 'r1q1r1k1/pp3p1p/6pB/8/7Q/8/PPP2PPP/3R2K1 w - - 0 1',
      moves: ['Qf6', 'Re1+', 'Rxe1'],
      caption:
        'Df6 nic nebere ani nedává šach, ale hrozí Dg7 mat a černý se nemá jak bránit. Po šachu Ve1+ bílý bere a mat přijde stejně – černý by musel dát dámu.',
    },
    read: { chapter: 'kombinace', label: 'Kapitola: Kombinace' },
    practice: { kind: 'puzzles', themes: ['quietMove'], count: 8 },
    test: { kind: 'puzzles', themes: ['quietMove'], count: 6, pass: 5 },
    rating: [1300, 1700],
  },
  {
    id: 'propocet-do-konce',
    level: 2,
    title: 'Propočet do konce',
    goal: 'Po lekci budeš umět spočítat vynucenou variantu na tři tahy a představit si pozici na jejím konci.',
    text:
      'Kombinace je řada vynucujících tahů, kterou musíš spočítat **v hlavě, bez posouvání figur**. Postupuj systematicky: napiš si (v duchu) kandidáty, u každého projdi soupeřovy odpovědi a pokračuj, dokud nedojdeš do **klidné pozice**, kterou umíš ohodnotit – mat, výhra materiálu, nebo nic. Nejtěžší je udržet obraz šachovnice: kde teď stojí která figura, co se uvolnilo, co zmizelo. Pomáhá říkat si tahy nahlas a na konci varianty si pozici „vyfotit“ – které figury útočí na krále? Typická chyba: skončit s počítáním v půlce varianty, protože „to už nějak vyjde“. Druhá chyba: zapomenout, že figura, která táhla, už na původním poli nestojí.',
    steps: [
      'Vyjmenuj kandidáty a začni tím, který soupeře nutí nejvíc (šach, braní).',
      'U každého tahu projdi všechny soupeřovy odpovědi.',
      'Počítej, dokud nedojdeš do klidné pozice.',
      'Na konci si pozici „vyfoť“ a ohodnoť.',
    ],
    example: {
      fen: '1q3rk1/1p3ppp/8/p2N3Q/8/3R4/PP3PPP/6K1 w - - 0 1',
      moves: ['Ne7+', 'Kh8', 'Qxh7+', 'Kxh7', 'Rh3#'],
      caption:
        'Tři tahy, které je třeba vidět najednou: Je7+ zažene krále do rohu, oběť dámy Dxh7+ otevře sloupec h a Vh3 dává mat. Jezdec e7 hlídá g8 i g6, takže král nemá kam.',
    },
    read: { chapter: 'propocet', label: 'Kapitola: Propočet variant' },
    practice: {
      kind: 'drill',
      href: '#/trenink/propocet/zakryte',
      label: 'Kombinace naslepo',
      note: 'Vidíš pozici a pak se figury zakryjí – celou kombinaci musíš spočítat v hlavě.',
    },
    test: { kind: 'puzzles', themes: ['mateIn3', 'long'], count: 6, pass: 5 },
    rating: [1300, 1700],
  },
  {
    id: 'hodnoceni-pozice',
    level: 2,
    title: 'Hodnocení pozice',
    goal: 'Po lekci budeš umět říct, kdo stojí lépe a proč, podle materiálu, aktivity, krále a struktury.',
    text:
      'Na konci každé varianty musíš pozici ohodnotit, jinak nevíš, jestli jsi něco získal. Postupuj podle pevného pořadí. **1. Materiál** – spočítej figury (pěšec 1, jezdec a střelec 3, věž 5, dáma 9). **2. Bezpečnost králů** – kdo má krále otevřeného nebo bez obránců? **3. Aktivita figur** – kdo ovládá otevřené sloupce, silná pole, kdo má „špatného střelce“ zablokovaného vlastními pěšci? **4. Pěšcová struktura** – izolovaní, zdvojení, opoždění pěšci, volní pěšci. Materiál není všechno: aktivní figury a slabý soupeřův král často vyváží i pěšce či figuru. Z hodnocení pak plyne plán – kdo stojí lépe, má hrát aktivně, kdo hůř, má se zpevnit a hledat protišance.',
    steps: [
      'Spočítej materiál.',
      'Porovnej bezpečnost obou králů.',
      'Porovnej aktivitu figur: sloupce, silná pole, špatní střelci.',
      'Zhodnoť pěšcovou strukturu a urči, kdo má hrát aktivně.',
    ],
    example: {
      fen: '2b3k1/5ppp/p3p3/3pP3/3N1P2/1P6/P5PP/6K1 w - - 0 1',
      moves: ['Kf1', 'Kf8', 'Ke2', 'Ke7', 'Kd3'],
      caption:
        'Materiál je vyrovnaný, ale bílý stojí jasně lépe: jezdce d4 už žádný černý pěšec nevyžene, kdežto černý střelec c8 je „špatný“ – blokují ho vlastní pěšci na bílých polích. Bílý přivede krále do středu, kde bude v koncovce aktivní.',
    },
    read: { chapter: 'strategie', label: 'Kapitola: Strategie' },
    practice: {
      kind: 'drill',
      href: '#/trenink/hodnoceni',
      label: 'Hodnocení pozice',
      note: 'Odhadni, kdo stojí lépe a proč. Pak porovnej svůj odhad s hodnocením motoru.',
    },
    test: { kind: 'eval', count: 6, pass: 4 },
    rating: [1300, 1700],
  },

  // ---------------- Úroveň 3: Strategie a technika ----------------
  {
    id: 'pescova-struktura',
    level: 3,
    title: 'Pěšcová struktura a slabá pole',
    goal: 'Po lekci budeš umět najít slabé pole v soupeřově pěšcové struktuře a obsadit ho figurou.',
    text:
      'Pěšci se nemůžou vracet, proto každý tah pěšcem zanechá **trvalé změny**: pole, která už žádný pěšec nikdy nebude hlídat. Takovému poli se říká slabé pole nebo díra, a když na něj hluboko v soupeřově táboře postavíš jezdce, kterého nejde vyhnat pěšcem, má někdy cenu věže. Typický příklad: černý zahraje e5 a pole d5 už nemůže krýt pěšcem. Plán je pak jednoduchý: **vyměň soupeřovy figury, které díru hlídají**, a obsaď ji. Sleduj také slabé pěšce – izolované, zdvojené a opožděné – a postav figury tak, aby na ně tlačily. Z druhé strany: než táhneš pěšcem, zeptej se, jaká pole tím navždy oslabíš.',
    steps: [
      'Najdi pole, která soupeř už nemůže krýt pěšcem.',
      'Které jeho figury taková pole hlídají? Vyměň je.',
      'Obsaď slabé pole jezdcem.',
      'Před vlastním tahem pěšcem zvaž, co oslabíš.',
    ],
    example: {
      fen: 'rn1q1rk1/1p2bppp/p2pbn2/4p1B1/4P3/1NN5/PPP1BPPP/R2Q1RK1 w - - 6 10',
      moves: ['Bxf6', 'Bxf6', 'Nd5'],
      caption:
        'Po černém e5 je pole d5 slabé. Bílý vymění jezdce f6, který d5 hlídal, a obsadí díru jezdcem. Černý ho může vyměnit jen střelcem e6.',
    },
    read: { chapter: 'struktura', label: 'Kapitola: Pěšcová struktura' },
    practice: {
      kind: 'drill',
      href: '#/trenink/typicke',
      label: 'Typické pozice',
      note: 'Projdi typické struktury a jejich plány – izolovaný pěšec, díra na d5, minoritní útok.',
    },
    test: { kind: 'plans', themes: ['sloupce', 'pesci', 'figury'], count: 6, pass: 4 },
    rating: [1500, 1900],
  },
  {
    id: 'utok-na-krale',
    level: 3,
    title: 'Útok na krále',
    goal: 'Po lekci budeš umět poznat, kdy je útok na krále oprávněný, a vést ho s převahou figur.',
    text:
      'Útok na krále se vyplácí, když máš u něj **víc figur než soupeř obránců**. Než začneš, spočítej útočníky a obránce v okolí krále. Typické znaky slabého krále: chybí jezdec na f6 (u černého), pěšcový štít je oslabený tahy jako h6 nebo g6, otevřený sloupec směřuje na krále, střed je zavřený, takže soupeř nemá protiútok. Útok pak vede **přivedením dalších figur** (věž po třetí řadě, dáma na h5), otevřením linií pěšci a často i obětí, která rozbije štít – například klasická oběť střelce na h7. Typická chyba: útočit dvěma figurami, když soupeř brání třemi. Druhá chyba: obětovat dřív, než jsou ostatní figury připravené.',
    steps: [
      'Spočítej útočníky a obránce u soupeřova krále.',
      'Je střed zavřený? Pak je útok na křídle bezpečnější.',
      'Přiveď další figury, než začneš obětovat.',
      'Oběť na h7, g6 nebo f7 propočítej až do konce.',
    ],
    example: {
      fen: 'r1bq1rk1/pp1n1ppp/1bn1p3/2ppP3/3P4/2PB1N2/PP3PPP/RNBQK2R w KQ - 0 8',
      moves: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'],
      caption:
        'Klasická oběť střelce: chybí obránce f6, pěšec e5 drží černé figury mimo hru a jezdec i dáma se k černému králi dostanou rychle. Po Kg8 Dh5 hrozí Dh7 mat; lepší obrana Kg6 vede po h4 k silnému útoku.',
    },
    read: { chapter: 'utok-na-krale', label: 'Kapitola: Útok na krále' },
    practice: { kind: 'puzzles', themes: ['kingsideAttack', 'exposedKing', 'attackingF2F7'], count: 8 },
    test: { kind: 'puzzles', themes: ['kingsideAttack', 'exposedKing', 'attackingF2F7'], count: 8, pass: 6 },
    rating: [1500, 1950],
  },
  {
    id: 'plan-ve-stredni-hre',
    level: 3,
    title: 'Plán ve střední hře',
    goal: 'Po lekci budeš umět z pěšcové struktury odvodit, na kterém křídle a jakým způsobem hrát.',
    text:
      'Když není taktika, hraj podle plánu, ne náhodnými tahy. Plán se dá **vyčíst ze struktury pěšců**: hraj tam, kam ukazují tvoji pěšci, a útoč pěšci tam, kde máš převahu prostoru. Klasický příklad je **minoritní útok**: bílý s pěšci a a b útočí proti černým pěšcům a, b, c, aby v černém táboře vytvořil slabého pěšce. Dobrý plán má cíl (slabý pěšec, otevřený sloupec, slabé pole) a konkrétní kroky (přesunout věž, připravit postup pěšce). Nejdřív **zlepši nejhorší figuru**, pak teprve zahajuj akci. Typická chyba: měnit plán každý tah, nebo útočit na křídle, kde má soupeř převahu.',
    steps: [
      'Podívej se na pěšce: kde mám prostor, kde má soupeř slabiny?',
      'Vyber cíl: slabý pěšec, sloupec, pole.',
      'Zlepši nejhorší figuru.',
      'Proveď plán krok za krokem a neměň ho bez důvodu.',
    ],
    example: {
      fen: 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBPN2/PPQ2PPP/R4RK1 w - - 8 11',
      moves: ['Rab1', 'Ng6', 'b4'],
      caption:
        'Typická struktura z dámského gambitu. Bílý zahájí minoritní útok: věž na b1 podpoří postup b4–b5, po výměně na c6 vznikne černému slabý pěšec.',
    },
    read: { chapter: 'plany-stredni-hry', label: 'Kapitola: Plány ve střední hře' },
    practice: {
      kind: 'drill',
      href: '#/trenink/plany',
      label: 'Vyber plán',
      note: 'Ze tří plánů vyber ten nejlepší a přečti si, proč ostatní nefungují.',
    },
    test: { kind: 'plans', themes: ['prulomy', 'kridlo', 'profylaxe', 'vymeny'], count: 6, pass: 4 },
    rating: [1500, 1950],
  },
  {
    id: 'realizace-vyhody',
    level: 3,
    title: 'Realizace výhody',
    goal: 'Po lekci budeš umět převést vyhranou pozici do vítězství bez zbytečného rizika.',
    text:
      'Vyhraná pozice ještě není vyhraná partie. Při realizaci výhody platí několik pravidel. **Vyměňuj figury, ne pěšce** – čím méně figur, tím méně protišancí má soupeř a tím víc váží tvůj materiál navíc. **Nespěchej**: nejdřív zabezpeč krále a slabé pěšce, pak teprve postupuj. Před každým tahem se ptej, **co soupeř chce** – v horší pozici bude hledat šachy, pasti a pat. Volného pěšce podporuj králem a věží zezadu. Nejjednodušší technikou je **zjednodušení**: s figurou navíc nabídni nebo vynuť výměnu dam a věží – v koncovce se materiál navíc prosadí sám. Typická chyba: polevit v pozornosti, protože „už je to vyhrané“.',
    steps: [
      'Vyměňuj figury, pěšce si nech.',
      'Zabezpeč krále a slabiny, pak postupuj.',
      'Ptej se, jakou past nebo pat soupeř chystá.',
      'Volného pěšce podporuj králem a figurami.',
    ],
    example: {
      fen: '3r2k1/pp3ppp/3q4/8/8/5N2/PP2QPPP/4R1K1 w - - 0 1',
      moves: ['Qe8+', 'Rxe8', 'Rxe8+', 'Qf8', 'Rxf8+', 'Kxf8'],
      caption:
        'Bílý má jezdce navíc, ale na šachovnici jsou dámy a věže – a s nimi i protišance černého. De8+! Po Vxe8 Vxe8+ Df8 Vxf8+ Kxf8 zmizí všechny těžké figury; kdyby černý místo toho představil dámu (…Df8), vymění se aspoň dámy. Zbyla koncovka jezdce a pěšců proti samotným pěšcům, kterou bílý v klidu vyhraje.',
    },
    read: { chapter: 'prakticka-hra', label: 'Kapitola: Praktická hra' },
    practice: {
      kind: 'drill',
      href: '#/trenink/technika',
      label: 'Technika',
      note: 'Dotáhni vyhranou pozici do vítězství proti počítači.',
    },
    // test (0.59): strategické úlohy na výměny a přechod do koncovky – to, co lekce učí. Dřív taktické úlohy
    // z koncovek, které zkoušely něco jiného.
    test: { kind: 'plans', themes: ['vymeny', 'koncovka'], count: 5, pass: 4 },
    rating: [1500, 1950],
  },
  {
    id: 'obrana-horsi-pozice',
    level: 3,
    title: 'Obrana horší pozice',
    goal: 'Po lekci budeš umět v horší pozici hledat záchranné zdroje: věčný šach, pevnost a protiútok.',
    text:
      'Každý hráč se někdy dostane do horší pozice a umění bránit se rozhoduje mnoho partií. První pravidlo: **nevzdávej se v duchu** – soupeř je taky člověk a pod tlakem chybuje. Hledej **záchranné zdroje**: věčný šach, pat, pevnost (pozici, kterou soupeř nedokáže prolomit), výměnu do remízové koncovky, například s nestejnopolnými střelci. Bráníš se nejlépe **aktivně** – pasivní obránce bývá pomalu udušen, aktivní figura i za cenu pěšce dává protišance. Vyměňuj útočící figury soupeře a s každým tahem se ptej, co soupeř chce. Typická chyba: v horší pozici hrát rychle a rezignovaně, místo abys přemýšlel nejdéle.',
    steps: [
      'Nevzdávej se v duchu, hledej záchranné zdroje.',
      'Věčný šach, pat, pevnost, remízová koncovka?',
      'Braň se aktivně, i za cenu pěšce.',
      'Vyměňuj soupeřovy útočící figury.',
    ],
    example: {
      fen: 'Q7/1R4pk/7p/8/2q5/7P/5PPK/8 b - - 0 1',
      moves: ['Qf4+', 'Kg1', 'Qc1+', 'Kh2', 'Qf4+'],
      caption:
        'Černý má o věž méně, ale bílý král je bez obránců. Dáma střídá šachy z f4 a c1 a bílý král se před nimi nemá kam schovat – věčný šach a remíza.',
      orientation: 'black',
    },
    read: { chapter: 'prakticka-hra', label: 'Kapitola: Praktická hra' },
    practice: {
      kind: 'drill',
      href: '#/trenink/technika',
      label: 'Technika',
      note: 'Udrž remízu v horší pozici proti počítači.',
    },
    // test (0.66): horší pozice, kde se hledá tah, který je drží – to, co lekce učí. Dřív taktické úlohy na obranu.
    test: { kind: 'defend', count: 6, pass: 4 },
    rating: [1500, 2000],
  },
  {
    id: 'pescove-koncovky',
    level: 3,
    title: 'Pěšcové koncovky',
    goal: 'Po lekci budeš umět použít opozici, klíčová pole a průlom pěšců.',
    text:
      'V pěšcové koncovce rozhoduje každé tempo, a proto se v ní dá – a musí – počítat přesně.\n\n' +
      '**Opozice.** Králové stojí proti sobě s jedním polem mezi sebou. Výhodu má ten, kdo **není** na tahu: soupeř musí ustoupit a pustit tvého krále dopředu.\n\n' +
      '**Klíčová pole.** Každý pěšec má před sebou pole, na která když dojde tvůj král, pěšec se promění, ať je na tahu kdokoli. Proto jde král **před** pěšce, ne za něj.\n\n' +
      '**Vzdálený volný pěšec.** Volný pěšec daleko od ostatních odláká soupeřova krále. Tvůj král mezitím sebere pěšce na druhém křídle.\n\n' +
      '**Průlom.** Oběť jednoho nebo dvou pěšců, po které další pěšec projde do dámy – jako v ukázce.\n\n' +
      '**Zugzwang.** Někdy by bylo nejlepší netáhnout vůbec: vyhraje ten, komu zbyl čekací tah, zatímco soupeř musí svou pozici zhoršit.\n\n' +
      'Typická chyba: dojít králem k pěšci a teprve tam zjistit, že opozici má soupeř. Tempa si spočítej předem.',
    steps: [
      'Spočítej tempa obou stran: kdo dřív promění?',
      'Je král soupeře ve čtverci pěšce?',
      'Využij opozici a klíčová pole.',
      'Hledej průlom a čekací tahy (zugzwang).',
    ],
    example: {
      fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1',
      moves: ['b6', 'cxb6', 'a6', 'bxa6', 'c6'],
      caption:
        'Průlom! Králové jsou daleko, a tak bílý obětuje dva pěšce, aby třetí prošel: po b6 a následném a6 nebo c6 už černí pěšci jednoho bílého nezastaví.',
    },
    read: { chapter: 'koncovky', label: 'Kapitola: Koncovky' },
    practice: { kind: 'puzzles', themes: ['pawnEndgame', 'zugzwang'], count: 8 },
    test: { kind: 'puzzles', themes: ['pawnEndgame', 'zugzwang'], count: 8, pass: 6 },
    rating: [1500, 2000],
  },
  {
    id: 'vezove-koncovky',
    level: 3,
    title: 'Věžové koncovky',
    goal: 'Po lekci budeš umět základní věžové koncovky: aktivní věž, věž za volným pěšcem a typické triky.',
    text:
      'Věžové koncovky jsou nejčastější koncovky vůbec, a proto se je vyplatí znát nejlépe. Hlavní pravidlo: **aktivní věž je víc než pěšec**. Věž patří **za volného pěšce** – za svého, aby ho podporovala, i za soupeřova, aby ho zezadu brzdila. Věží odřízni soupeřova krále od pěšce a vlastním králem pěšce doprovázej. Znej dvě klíčové pozice: Lucenovu (vyhrává se stavbou mostu) a Philidorovu (bránící strana drží remízu věží na třetí řadě). A pamatuj na trik s obrácenou vazbou: když stojí pěšec na 7. řadě a věž před ním, odtáhne věž stranou a po braní pěšce dá šach, který získá soupeřovu věž.',
    steps: [
      'Aktivuj věž, i za cenu pěšce.',
      'Věž patří za volného pěšce.',
      'Odřízni soupeřova krále.',
      'Znej Lucenovu a Philidorovu pozici a trik s obrácenou vazbou.',
    ],
    example: {
      fen: 'R7/P4k2/8/8/8/7K/r5P1/8 w - - 0 1',
      moves: ['Rh8', 'Rxa7', 'Rh7+'],
      caption:
        'Černý král stojí na f7 místo na g7 nebo h7, a to je chyba. Vh8! – když černý sebere pěšce, Vh7+ obrácenou vazbou získá věž a7. Když nebere, pěšec se promění.',
    },
    read: { chapter: 'vezove-koncovky', label: 'Kapitola: Věžové koncovky' },
    practice: { kind: 'puzzles', themes: ['rookEndgame'], count: 8 },
    test: { kind: 'puzzles', themes: ['rookEndgame'], count: 8, pass: 6 },
    rating: [1500, 2000],
  },
  {
    id: 'obet-a-utok',
    level: 3,
    title: 'Oběť a útok: mat třemi tahy',
    goal: 'Po lekci budeš umět obětovat materiál pro vynucený mat a spočítat ho až do konce.',
    text:
      'Na konci kurzu spojíš všechno dohromady: útok na krále, oběť a propočet. Oběť na krále má smysl, jen když **vede k matu nebo k rozhodující výhodě** a ty to umíš spočítat. Pomáhají známé matové obrazce: věž a jezdec (Anastasiin mat), věž na sloupci h s podporou střelce, dáma a jezdec u krále. Postup: najdi obrazec, který by fungoval, a zeptej se, **která figura mu brání** – často je to pěšec ve štítu krále nebo obránce, kterého jde obětí odstranit. Pak počítej jen vynucující tahy a u každého projdi všechny soupeřovy odpovědi. Typická chyba: oběť „na efekt“, po které soupeřův král uteče, protože jsi přehlédl jediné volné pole.',
    steps: [
      'Najdi matový obrazec, který se nabízí.',
      'Která figura nebo pěšec mu brání? Jde ji obětovat?',
      'Počítej jen šachy a braní, všechny soupeřovy odpovědi.',
      'Na konci ověř, že král nemá žádné volné pole.',
    ],
    example: {
      fen: 'r4rk1/pp3p1p/1q4p1/8/7Q/3R4/PB3PPP/6K1 w - - 0 1',
      moves: ['Qxh7+', 'Kxh7', 'Rh3+', 'Kg8', 'Rh8#'],
      caption:
        'Dáma se obětuje na h7, aby otevřela sloupec h. Věž dá šach z h3 a pak mat na h8 – kryje ji střelec b2 po dlouhé diagonále, který hlídá i únikové pole g7.',
    },
    read: { chapter: 'utok-na-krale', label: 'Kapitola: Útok na krále' },
    practice: { kind: 'puzzles', themes: ['mateIn3', 'sacrifice'], count: 8 },
    test: { kind: 'puzzles', themes: ['mateIn3', 'sacrifice'], count: 8, pass: 6 },
    rating: [1600, 2000],
  },
];
