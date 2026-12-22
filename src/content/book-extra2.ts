// Další kapitoly knížky: zahájení, věžové koncovky, plány a útok na krále.
// Texty jsou původní, psané pro tuto aplikaci.
// Tahy v `moves` a `line` jsou v anglické notaci kvůli chess.js, v aplikaci se zobrazují česky.
import type { Chapter } from './book';

export const ITALSKA: Chapter = {
  id: 'italska',
  title: 'Italská hra bílými',
  lead: 'Rychlý vývin, střelec mířící na f7 a čitelné plány. Zahájení, na kterém se naučíš hrát otevřené pozice.',
  minutes: 9,
  blocks: [
    {
      t: 'p',
      text: 'Italská hra vzniká po tazích 1.e4 e5 2.Jf3 Jc6 3.Sc4. Bílý vyvíjí figury do středu, chystá rošádu a střelcem míří na **f7** – nejslabší pole černého, které zatím kryje jen král. Hraje se už od 16. století a dodnes ji používají nejlepší hráči světa. Pro hráče do 1600 je ideální: figury jdou přirozeně do hry a plány jsou snadno pochopitelné.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
      arrows: [
        ['c4', 'f7', 'red'],
        ['f3', 'e5', 'yellow'],
      ],
      caption: 'Výchozí pozice italské hry. Jezdec f3 napadá e5, střelec c4 míří na f7. Černý teď nejčastěji volí mezi 3…Sc5 a 3…Jf6.',
    },
    { t: 'h', text: 'Čtyři myšlenky bílého' },
    {
      t: 'list',
      items: [
        '**Rošáda brzy.** V italské hře se otevírají linie a král uprostřed je terč – pro obě strany.',
        '**Pěšci c3 a d4.** Bílý chce dva pěšce ve středu. Tah c3 připravuje d4, aby po výměně mohl brát pěšcem zpět.',
        '**Střelec na b3.** Na c4 ho může černý napadnout tahy …d5, …Ja5 nebo …b5. Z b3 dál míří na f7 a je v bezpečí.',
        '**Pozor na vlastní f2.** Černý má proti tvému f2 stejné zbraně jako ty proti f7.',
      ],
    },
    { t: 'h', text: 'Giuoco piano: c3 a d4' },
    {
      t: 'p',
      text: 'Po 3…Sc5 je nejostřejší okamžitý boj o střed: 4.c3 Jf6 5.d4. Bílý napadá pěšce e5 a chce postavit pěšce na e4 a d4. Černý musí reagovat přesně: 5…exd4 6.cxd4 Sb4+ a potom protiúder …d5, který bílý střed rozbije.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'],
      line: ['Bd2', 'Bxd2+', 'Nbxd2', 'd5', 'exd5', 'Nxd5'],
      arrows: [['b4', 'e1', 'red']],
      caption: 'Po 6…Sb4+ 7.Sd2 Sxd2+ 8.Jbxd2 d5! černý střed rozbije. Po 9.exd5 Jxd5 má bílý izolovaného pěšce d4, ale volnou hru. Pozice je vyrovnaná.',
    },
    {
      t: 'tip',
      text: 'Kdyby černý místo šachu ustoupil 6…Sb6?, přijde 7.d5! nebo 7.e5 a pěšci s tempem vyženou černé jezdce. Pěšcový střed je síla – když ho soupeř nechá v klidu stát.',
    },
    { t: 'h', text: 'Giuoco pianissimo: pomalé d3' },
    {
      t: 'p',
      text: 'Kdo nechce ostrou hru, zahraje 4.c3 Jf6 5.d3 (nebo hned 4.d3). Střed se zatím neotevírá a obě strany manévrují. Typický plán bílého: rošáda, Ve1, Sb3 a přesun jezdce **b1–d2–f1–g3**, odkud míří na f5 a h5. Až je všechno připravené, přijde úder d3–d4.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O', 'Re1', 'a6', 'Bb3', 'Ba7', 'Nbd2'],
      arrows: [
        ['d2', 'f1', 'green'],
        ['f1', 'g3', 'green'],
        ['g3', 'f5', 'yellow'],
      ],
      caption: 'Pianissimo po 9.Jbd2. Jezdec půjde přes f1 na g3 a uvolní cestu střelci c1. Oba střelci ustoupili na b3 a a7, aby je soupeř nemohl napadnout s tempem.',
      play: true,
    },
    { t: 'h', text: 'Obrana dvou jezdců: 3…Jf6' },
    {
      t: 'p',
      text: 'Odpověď 3…Jf6 napadá pěšce e4 a svádí bílého k útoku **4.Jg5**: jezdec a střelec teď napadají f7 dohromady. Černý se brání 4…d5 5.exd5 a přichází klíčový okamžik.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'],
      line: ['d5', 'exd5', 'Na5'],
      arrows: [
        ['g5', 'f7', 'red'],
        ['c4', 'f7', 'red'],
      ],
      caption: 'Po 4.Jg5 hrozí Jxf7 s vidličkou na dámu a věž. Správně je 4…d5 5.exd5 Ja5! – jezdec napadne střelce. Černý obětoval pěšce, ale získá tempa a rychlý vývin.',
    },
    {
      t: 'p',
      text: 'Když černý zahraje přirozené 5…Jxd5?, vzniká slavná varianta **„smažená játra“**: 6.Jxf7! Kxf7 7.Df3+ Ke6 8.Jc3. Černý král stojí uprostřed šachovnice a obrana je v praxi velmi těžká. Silné je i klidnější 6.d4.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6', 'Nc3'],
      arrows: [
        ['f3', 'd5', 'red'],
        ['c4', 'd5', 'red'],
        ['c3', 'd5', 'red'],
      ],
      marks: ['e6'],
      caption: 'Smažená játra po 8.Jc3. Jezdec d5 je svázaný ke králi a napadený třikrát. Bílý dal jezdce za trvalý útok na krále, který nemůže na rošádu.',
    },
    {
      t: 'tip',
      text: 'Nechceš-li se učit ostré varianty, hraj proti 3…Jf6 klidně **4.d3**. Kryješ e4, připravíš rošádu a pozice se podobá pianissimu.',
    },
    { t: 'h', text: 'Past pro chamtivé: 3…Jd4' },
    {
      t: 'p',
      text: 'Občas černý zahraje 3…Jd4 a pěšec e5 zůstane bez ochrany. Vypadá to jako chyba, ale je to léčka.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4'],
      line: ['Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
      arrows: [['d4', 'f3', 'red']],
      caption: '4.Jxe5? Dg5! napadá jezdce i pěšce g2. Po 5.Jxf7?? Dxg2 6.Vf1 Dxe4+ 7.Se2 přijde Jf3 mat. Správně je 4.Jxd4 exd4 5.O-O nebo 4.c3 a bílý stojí dobře.',
    },
    {
      t: 'tip',
      text: 'Ponaučení: **podivný tah soupeře se nejdřív snaž pochopit**. Když figura odejde od obrany pěšce, zeptej se proč – a co tím chystá.',
    },
    { t: 'go', label: 'Zahraj si partii s trenérem', to: '/hra' },
  ],
};

export const LONDYN: Chapter = {
  id: 'londynsky-system',
  title: 'Londýnský systém bílými',
  lead: 'Stejné rozestavění proti skoro všemu, pevná pozice a jasné plány. Jak ho hrát a na co si dát pozor.',
  minutes: 8,
  blocks: [
    {
      t: 'p',
      text: 'Londýnský systém začíná 1.d4 a 2.Sf4. Bílý pak staví figury pořád stejně: pěšci **d4, e3 a c3** tvoří pevný trojúhelník, jezdci jdou na f3 a d2, střelec na d3, následuje rošáda a často h3. Výhoda: nemusíš se učit spoustu teorie a dostaneš pevnou pozici, kterou dobře znáš. Nevýhoda: kdo hraje „automaticky“, přehlédne soupeřovy hrozby. Systém neznamená přestat přemýšlet.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
      marks: ['c3', 'd4', 'e3'],
      caption: 'Typický Londýn po 8.Sd3. Pěšci c3–d4–e3 drží střed. Na …Sd6 bílý ustoupil Sg3: kdyby černý bral na g3, bílý vezme hxg3 a dostane polootevřený sloupec h.',
    },
    { t: 'h', text: 'Proč Sf4 dřív než e3' },
    {
      t: 'p',
      text: 'Kdyby bílý zahrál nejdřív e3, zavřel by si střelce c1 za vlastními pěšci a udělal by z něj „špatného střelce“. Proto střelec vyjde ven **ještě před e3**. Na pořadí tahů si v Londýně dej pozor hlavně tady.',
    },
    { t: 'h', text: 'Plány bílého' },
    {
      t: 'list',
      ordered: true,
      items: [
        '**Je5 a f4.** Jezdec skočí na e5, podepře ho pěšec f4 a dáma s věží jdou na královské křídlo (Df3, Vf3–h3). Útok na černého krále.',
        '**Řecký dar.** Střelec d3 míří na h7. Jakmile černý jezdec opustí f6, hledej oběť Sxh7+ (víc v kapitole o útoku na krále).',
        '**Úder e3–e4.** Když je vše vyvinuté, bílý otevře střed tahem e4 a jeho figury jsou najednou aktivnější.',
        '**Hra na dámském křídle** (dxc5, b4), když černý otevře sloupec c.',
      ],
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3', 'b6', 'Ne5', 'Bb7', 'f4'],
      arrows: [
        ['d1', 'f3', 'green'],
        ['d3', 'h7', 'red'],
      ],
      caption: 'Plán Je5 a f4. Jezdec e5 je pevně podepřený, dáma půjde na f3 nebo h5 a střelec d3 míří na h7. Černý se brání výměnami: …Je7–f5 nebo …Jd7. Zkus si pozici zahrát.',
      play: true,
    },
    { t: 'h', text: 'Past 1: …Db6 a pěšec b2' },
    {
      t: 'p',
      text: 'Střelec opustil c1, a tak pěšce **b2** nikdo nekryje. Černý toho využívá tahem …Db6, často spolu s …c5 a tlakem na d4. Klidné řešení je **Db3** (nabídka výměny dam) nebo Dc2 či Dc1. Když dámy vyměníš, černý bere axb6 a otevře si sloupec a, ale jeho pěšcová struktura se zhorší.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Nc6', 'c3', 'Qb6'],
      line: ['Qb3', 'c4', 'Qc2'],
      arrows: [
        ['b6', 'b2', 'red'],
        ['c5', 'd4', 'red'],
      ],
      caption: 'Černá dáma napadá b2, pěšec c5 tlačí na d4. 5.Db3 kryje b2; po 5…c4 dáma ustoupí na c2 a bílý později podkope černého pěšce tahem b3 nebo připraví e4.',
    },
    {
      t: 'p',
      text: 'A co když černý pěšce b2 sebere bez rozmyslu? Pokud už bílý vyvinul jezdce na c3, bývá to pro černého velmi nebezpečné:',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Qb6', 'Nc3', 'Qxb2'],
      line: ['Nxd5'],
      arrows: [
        ['c3', 'd5', 'green'],
        ['d5', 'c7', 'red'],
      ],
      caption: 'Po 4.Jc3 Dxb2? 5.Jxd5! hrozí Jc7+ s vidličkou na krále a věž a černá dáma na b2 má málo místa. Materiál je vyrovnaný, ale bílý má rozhodující převahu ve vývinu.',
    },
    { t: 'h', text: 'Past 2: …Jh5 proti střelci' },
    {
      t: 'p',
      text: 'Černý se rád zbaví aktivního střelce f4 tahem …Jh5. Nepanikař, máš tři dobré odpovědi: **Sg5** (když je pole e7 volné, napadne dámu), **Se5**, nebo klidné **Sg3** – po …Jxg3 hxg3 má bílý polootevřený sloupec h a pevnou kontrolu pole f4. Proto zkušení hráči často hrají včas h3, aby měl střelec ústup na h2.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Nh5'],
      line: ['Bg5', 'f6', 'Bh4'],
      arrows: [
        ['h5', 'f4', 'red'],
        ['f4', 'g5', 'green'],
      ],
      caption: 'Jezdec h5 napadá střelce. 7.Sg5! napadne dámu d8 (pole f6 i e7 jsou prázdná) a po 7…f6 8.Sh4 si černý oslabil pole e6 i diagonálu ke králi.',
    },
    { t: 'h', text: 'Úder …c5 a výměna na d4' },
    {
      t: 'p',
      text: 'Nejčastější plán černého je **…c5**, …Jc6 a …Db6: tlak na d4 a b2. Odpověď je pevná: pěšec c3 drží d4, a když černý vymění cxd4, ber zpět většinou **exd4**. Střed zůstane pevný, bílý ovládá pole e5 a věž dostane polootevřený sloupec e.',
    },
    {
      t: 'tip',
      text: 'Londýn je pohodlný, ale **neodpouští automatické tahy**. Po každém tahu soupeře se zeptej: Co napadá? Není nekrytý b2? Nehrozí …Jh5 nebo …e5 s útokem na střelce?',
    },
    { t: 'go', label: 'Zahraj si Londýn s trenérem', to: '/hra' },
  ],
};

export const OBRANA_E4: Chapter = {
  id: 'obrana-e4',
  title: 'Černými proti 1.e4',
  lead: 'Jednoduchý a zdravý repertoár: 1…e5 a klíčové myšlenky proti italské, španělské a skotské hře. Navíc Caro-Kann jako pevná alternativa.',
  minutes: 10,
  blocks: [
    {
      t: 'p',
      text: 'Proti 1.e4 doporučuji **1…e5**. Je to klasická odpověď, vede k otevřeným pozicím s rychlým vývinem a naučí tě taktiku – přesně to, co hráč do 1600 potřebuje. Nemusíš znát dlouhé varianty. Stačí vědět, **co chce bílý** v každém zahájení a jak na to odpovědět.',
    },
    {
      t: 'list',
      items: [
        '**Drž pěšce e5.** Většina bílých plánů je útok na e5 (Jf3, d4). Proto 2…Jc6.',
        '**Hlídej f7.** Dokud nemáš rošádu, je to tvé nejslabší pole.',
        '**Rošáda do 8.–10. tahu.** Král uprostřed otevřené pozice je terč.',
        '**Protiúder …d5.** Kdykoli můžeš bezpečně zahrát …d5, obvykle tím hru vyrovnáš.',
      ],
    },
    { t: 'h', text: 'Proti italské hře (3.Sc4)' },
    {
      t: 'p',
      text: 'Hraj **3…Sc5** a pak …Jf6, …d6 a …O-O. Na 4.c3 a 5.d4 ber exd4 a po cxd4 dej šach Sb4+, následovat má …d5 (podrobně v kapitole Italská hra). Proti pomalému d3 se vyvíjej stejně a zahraj včas …a6 a …Sa7, aby tvého střelce nikdo nenapadl s tempem tahem d4 nebo Ja4.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a6'],
      arrows: [
        ['c5', 'a7', 'green'],
        ['a7', 'f2', 'yellow'],
      ],
      caption: 'Pianissimo z pohledu černého. Tahem …a6 si černý připravil ústup Sa7, odkud střelec dál míří na f2. Plán: …O-O, …Se6 (výměna bílého střelce) nebo …Je7–g6.',
      orientation: 'black',
    },
    {
      t: 'tip',
      text: 'Zvolíš-li 3…Jf6 (obrana dvou jezdců), musíš znát odpověď na 4.Jg5: **4…d5 5.exd5 Ja5!**, ne 5…Jxd5?.',
    },
    { t: 'h', text: 'Proti španělské hře (3.Sb5)' },
    {
      t: 'p',
      text: 'Ve španělské hře bílý napadá jezdce c6, který kryje e5. Hraj **3…a6** a zeptej se střelce, co chce dělat. Po 4.Sxc6 dxc6 to vypadá, že pěšec e5 visí. Není to tak:',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'Nxe5'],
      line: ['Qd4', 'Nf3', 'Qxe4+'],
      arrows: [
        ['d4', 'e5', 'red'],
        ['d4', 'e4', 'red'],
      ],
      caption: '5.Jxe5? Dd4! napadá jezdce i pěšce e4 a černý získá pěšce zpět. Má dva střelce a pohodlnou hru.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Hlavní cesta je 4.Sa4 Jf6 5.O-O Se7 6.Ve1 b5 7.Sb3 d6 8.c3 O-O. Černý má pevný střed a plány …Ja5 (výměna střelce b3), …c5 nebo …Sb7 s tlakem na e4.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
      arrows: [
        ['c6', 'a5', 'green'],
        ['a5', 'b3', 'yellow'],
      ],
      caption: 'Zavřená španělská po 8…O-O. Klidná pozice, ve které rozhoduje porozumění: černý chce …Ja5 a …c5, bílý h3 a d4.',
      orientation: 'black',
      play: true,
    },
    {
      t: 'p',
      text: 'Jedna past ve španělské stojí za zapamatování. Když bílý pospíchá s braním na d4, může přijít o střelce – říká se jí **Noemova archa**:',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4'],
      line: ['c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4'],
      arrows: [
        ['c7', 'c5', 'green'],
        ['c5', 'c4', 'green'],
      ],
      marks: ['b3'],
      caption: '8.Dxd4? c5! 9.Dd5 Se6 10.Dc6+ Sd7 11.Dd5 c4 a střelec b3 je chycený v „arše“ z pěšců. Bílý za něj dostane nanejvýš dva pěšce.',
      orientation: 'black',
    },
    { t: 'h', text: 'Proti skotské hře (3.d4)' },
    {
      t: 'p',
      text: 'Bílý hned otevře střed: 3.d4 exd4 4.Jxd4. Hraj **4…Jf6** – vývin s útokem na pěšce e4. Hlavní varianta je 5.Jxc6 bxc6 6.e5 De7! (pěšec e5 je teď svázaný ke králi, takže jezdce f6 vzít nesmí) 7.De2 Jd5. Jezdec stojí ve středu a černý se dál vyvíjí …Jb6 nebo …Sa6. Na klidné 5.Jc3 odpověz 5…Sb4. Myšlenka: **útoč na pěšce e4**, ať se bílý musí bránit. Stejnou variantu najdeš i v trenažéru zahájení.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5'],
      arrows: [
        ['e7', 'e5', 'red'],
        ['d5', 'b6', 'green'],
      ],
      marks: ['e5'],
      caption: 'Skotská po 7…Jd5. Tah 6…De7 svázal pěšce e5 ke králi, takže jezdec f6 stihl odskočit do středu. Když ho bílý zažene tahem c4, ustoupí na b6 nebo přijde …Sa6 s tlakem na pěšce c4.',
      orientation: 'black',
    },
    {
      t: 'tip',
      text: 'Proti ostatním tahům (2.Jc3, 2.f4, 2.Sc4…) platí zásady: vyvíjej jezdce, hlídej f7, udělej rošádu. Když nevíš, zahraj …Jf6 a připrav …d5.',
    },
    { t: 'h', text: 'Alternativa: Caro-Kann' },
    {
      t: 'p',
      text: 'Pokud nemáš rád otevřené pozice, zkus **1…c6** a 2…d5. Černý napadne pěšce e4 a dostane pevnou strukturu bez slabin. Hlavní myšlenka: **střelce c8 vyveď ven (na f5 nebo g4) dřív, než zahraješ …e6** – jinak zůstane zavřený za vlastními pěšci.',
    },
    {
      t: 'board',
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
      arrows: [['g6', 'c2', 'yellow']],
      caption: 'Klasická Caro-Kann. Střelec stojí venku na g6, teprve teď přijdou …e6, …Jd7 a …Jgf6. Černá pozice je pevná.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Pozor na jednu slavnou past, ve které se černý „vyvíjí“ bez kontroly:',
    },
    {
      t: 'board',
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2'],
      line: ['Ngf6', 'Nd6#'],
      arrows: [['e2', 'e7', 'red']],
      caption: 'Po 5.De2 přirozené 5…Jgf6?? prohraje okamžitě: 6.Jd6 je dušený mat, protože pěšec e7 je svázaný dámou e2. Správně je 5…Jdf6.',
      orientation: 'black',
    },
    {
      t: 'tip',
      text: 'Ať hraješ cokoliv, uč se **myšlenky, ne tahy**. Když soupeř uhne z teorie, zeptej se: Kde je střed? Co ohrožuje f7? Kdy udělám rošádu?',
    },
    { t: 'go', label: 'Zahraj si černými s trenérem', to: '/hra' },
  ],
};

export const OBRANA_D4: Chapter = {
  id: 'obrana-d4',
  title: 'Černými proti 1.d4',
  lead: 'Odmítnutý dámský gambit: pevný střed, jasné plány a dvě pasti. A co dělat proti londýnskému systému.',
  minutes: 8,
  blocks: [
    {
      t: 'p',
      text: 'Proti 1.d4 hraj **1…d5**. Po 2.c4 (dámský gambit) doporučuji **2…e6** – odmítnutý dámský gambit. Černý drží pěšce d5, otevírá cestu střelci f8 a rychle udělá rošádu. Je to jedna z nejspolehlivějších obran vůbec.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7'],
      marks: ['c8'],
      caption: 'Odmítnutý dámský gambit. Černý má pevný střed (d5, e6), vyvinuté figury a rošádu. Jediná starost: střelec c8 je zatím zavřený za pěšcem e6.',
      orientation: 'black',
    },
    { t: 'h', text: 'Proč nebrát na c4?' },
    {
      t: 'p',
      text: 'Brát 2…dxc4 je možné (přijatý dámský gambit), ale pěšce si udržet nejde. Kdo se o to snaží, často dopadne špatně:',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5'],
      line: ['Qf3'],
      arrows: [['f3', 'a8', 'red']],
      caption: 'Po 3…b5? 4.a4 c6 5.axb5 cxb5 6.Df3! napadne dáma věž a8 po dlouhé diagonále. Po 6…Jc6 7.Dxc6+ černý ztratí figuru. Pěšec c4 se v dámském gambitu nedrží za každou cenu.',
    },
    { t: 'h', text: 'Hlavní plány černého' },
    {
      t: 'list',
      items: [
        '**Uvolňující úder …c5 nebo …e5.** Černý má méně prostoru, a proto potřebuje jedním z pěšců zpochybnit bílý střed.',
        '**Problém střelce c8.** Řeší se buď …b6 a …Sb7, nebo po …dxc4 a …e5, kdy se diagonála otevře.',
        '**Výměny.** Kdo má méně prostoru, tomu výměny ulevují. Proto černý často hraje …Je4 nebo …Jd5 a mění lehké figury.',
        '**Pozor na minoritní útok.** Ve výměnné variantě (cxd5 exd5) bílý často táhne pěšci b4–b5. Víc v kapitole o plánech.',
      ],
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6', 'Bd3', 'dxc4', 'Bxc4', 'Nd5'],
      arrows: [
        ['d5', 'c3', 'yellow'],
        ['e7', 'g5', 'yellow'],
      ],
      caption: 'Klasický manévr: …dxc4 a …Jd5. Černý nabízí výměny, aby si ulevil, a potom zahraje …e5 nebo …c5 – a střelec c8 se dostane ke slovu.',
      orientation: 'black',
    },
    { t: 'h', text: 'Sloní past' },
    {
      t: 'p',
      text: 'Nejznámější past v dámském gambitu vypadá jako snadný zisk pěšce pro bílého:',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'],
      line: ['Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'],
      arrows: [
        ['f6', 'd5', 'green'],
        ['f8', 'b4', 'green'],
      ],
      caption: '6.Jxd5? Jxd5! 7.Sxd8 Sb4+ 8.Dd2 Sxd2+ 9.Kxd2 Kxd8. Bílý vzal dámu, ale vrátil ji zpět a černý má o figuru víc. Jezdec f6 nebyl svázaný – za ním stojí dáma, ne král.',
      orientation: 'black',
    },
    { t: 'h', text: 'Proti londýnskému systému' },
    {
      t: 'p',
      text: 'Proti Londýnu nemusíš nic memorovat. Osvědčený plán: **…d5, …Jf6, …c5, …Jc6 a …Db6**. Tlačíš na d4 a napadáš b2, který bílý po Sf4 přestal krýt. Další dobré myšlenky:',
    },
    {
      t: 'list',
      items: [
        '**…Sd6** nabízí výměnu bílého aktivního střelce. Bez něj je bílá pozice mnohem méně nebezpečná.',
        '**…Jh5** napadne střelce f4, hlavně když bílý ještě nezahrál h3 a střelec nemá ústup na h2.',
        '**Pozor na Je5 a Sxh7+.** Když bílý postaví jezdce na e5 a střelce na d3, hlídej pole h7 a nenechávej ho bez jezdce na f6.',
      ],
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'Qb6'],
      arrows: [
        ['b6', 'b2', 'red'],
        ['c5', 'd4', 'red'],
        ['c6', 'd4', 'red'],
      ],
      caption: 'Černý proti Londýnu: dáma b6 napadá b2, pěšec c5 a jezdec c6 tlačí na d4. Bílý obvykle odpoví 6.Db3 a pozice je vyrovnaná.',
      orientation: 'black',
      play: true,
    },
    {
      t: 'tip',
      text: 'Když bílý na …Db6 odpoví Db3, máš dvě dobré cesty: …c4 (dáma musí ustoupit a ty získáš prostor na dámském křídle), nebo výměnu dam. Po Dxb6 axb6 se ti otevře sloupec a.',
    },
    { t: 'go', label: 'Zahraj si černými s trenérem', to: '/hra' },
  ],
};

export const VEZOVE_KONCOVKY: Chapter = {
  id: 'vezove-koncovky',
  title: 'Věžové koncovky pro pokročilé',
  lead: 'Lucena, Philidor, věž za volným pěšcem a odříznutý král. Myšlenky, které rozhodují nejčastější koncovky v šachu.',
  minutes: 10,
  blocks: [
    {
      t: 'p',
      text: 'Věžové koncovky jsou ze všech koncovek nejčastější. Stará šachová moudrost tvrdí, že *„všechny věžovky jsou remíza“*. Není to pravda, ale dobře to vystihuje, jak houževnatě se v nich dá bránit. Kdo zná následující pozice, zachrání spoustu půlbodů – a vyhraje ty, které vyhrát jdou.',
    },
    { t: 'h', text: 'Lucenova pozice: stavění mostu' },
    {
      t: 'p',
      text: 'Bílý má pěšce na 7. řadě a krále na poli proměny před ním. Černý král je **odříznutý** po sloupci, černá věž hlídá ze strany. Bílý král nemůže ven, protože by ho věž šachovala. Řešení: **postavit most** – věž přejde na 4. řadu, aby později zakryla šachy.',
    },
    {
      t: 'board',
      fen: '1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1',
      line: ['Rd4', 'Ra1', 'Kc7', 'Rc1+', 'Kb6', 'Rb1+', 'Kc6', 'Rc1+', 'Kb5', 'Rb1+', 'Rb4'],
      arrows: [
        ['d1', 'd4', 'green'],
        ['d4', 'b4', 'yellow'],
      ],
      caption: 'Vd4! staví most. Král vyleze ven (Kc7, Kb6…), a když dojdou šachy, věž se postaví na b4 a zakryje je. Pěšec se promění.',
    },
    {
      t: 'tip',
      text: 'Zapamatuj si: **nejdřív odřízni krále, pak věž na čtvrtou řadu**. Most se staví tam, kam se tvůj král po šachách dostane.',
    },
    { t: 'h', text: 'Philidorova pozice: obrana na třetí řadě' },
    {
      t: 'p',
      text: 'Obránce má krále na poli před pěšcem. Jeho věž stojí na **třetí řadě** od vlastního okraje (pro černého je to 6. řada) a nepustí bílého krále dopředu. Jakmile bílý postoupí pěšcem na 6. řadu, věž se vrátí dozadu a šachuje zezadu. Bílý král se před šachy nemá kam schovat, protože pěšec už mu nedělá úkryt.',
    },
    {
      t: 'board',
      fen: '4k3/1R6/r7/4PK2/8/8/8/8 b - - 0 1',
      line: ['Rc6', 'e6', 'Rc1', 'Kf6', 'Rf1+', 'Ke5', 'Re1+'],
      arrows: [['a6', 'h6', 'yellow']],
      caption: 'Černá věž drží 6. řadu, bílý král nemůže na f6 ani e6. Po e6 jde věž dolů (Vc1) a šachuje zezadu. Remíza.',
    },
    {
      t: 'tip',
      text: 'Nejčastější chyba obránce: věž opustí 6. řadu příliš brzy, nebo se postaví pasivně na 8. řadu. Dokud pěšec nepostoupí, **drž řadu**.',
    },
    { t: 'h', text: 'Věž patří za volného pěšce' },
    {
      t: 'p',
      text: 'Pravidlo připisované Siegbertu Tarraschovi: **věž patří za volného pěšce** – za vlastního i za soupeřova. Za vlastním pěšcem jeho postup podporuje a s každým krokem pěšce se stává aktivnější. Před pěšcem naopak s každým krokem ztrácí prostor a jen blokuje.',
    },
    {
      t: 'board',
      fen: 'r5k1/5ppp/8/8/8/p5P1/5P1P/R5K1 w - - 0 1',
      arrows: [['a8', 'a3', 'green']],
      marks: ['a1'],
      caption: 'Černá věž stojí za volným pěšcem, bílá před ním. Bílá věž je přikovaná k blokádě, černý král si může dojít pro pěšce na královském křídle. Černý vyhrává.',
    },
    {
      t: 'board',
      fen: '6k1/R4ppp/8/8/8/p5P1/5PKP/r7 b - - 0 1',
      arrows: [['a7', 'a3', 'green']],
      marks: ['a1'],
      caption: 'Stejný materiál, role se ale otočily: bílá věž je za pěšcem a3, černá před ním. Černá věž nemůže opustit pole před pěšcem a černý král musí jít krýt pěšce sám. Bílý drží remízu.',
    },
    { t: 'h', text: 'Aktivní věž' },
    {
      t: 'p',
      text: 'Ve věžovkách je aktivita často cennější než pěšec. Věž, která šachuje, napadá pěšce zezadu nebo stojí na 7. řadě, je silná. Věž, která jen pasivně kryje pěšce, je slabá a svazuje i vlastního krále. Když máš na výběr, **raději obětuj pěšce, než abys nechal věž pasivní**.',
    },
    { t: 'h', text: 'Odříznutý král' },
    {
      t: 'p',
      text: 'Věž výborně **odřízne krále** po sloupci nebo po řadě. Když je bránící král odříznutý od pěšce o dva sloupce, útočník obvykle vyhraje. O jeden sloupec to často nestačí. Čím dál je pěšec, tím méně stačí: s pěšcem na 5. řadě už jeden sloupec.',
    },
    {
      t: 'board',
      fen: '7r/8/5k2/8/2P5/2K5/8/4R3 w - - 0 1',
      arrows: [['e1', 'e8', 'yellow']],
      caption: 'Bílá věž na sloupci e odřízla černého krále od pěšce c4 o dva sloupce. Bílý král s pěšcem postupuje a samotná černá věž je nezastaví. Bílý vyhrává.',
      play: true,
    },
    {
      t: 'board',
      fen: '7r/8/3k4/8/2P5/2K5/8/4R3 w - - 0 1',
      caption: 'Černý král stojí na sloupci d, hned vedle pěšce, a věž e1 ho od pěšce neodřízla. Černý se snadno ubrání: remíza.',
    },
    { t: 'h', text: 'Vančurova pozice' },
    {
      t: 'p',
      text: 'Proti pěšci a na 6. řadě (s bílou věží před ním na a8) se černý brání zvláštně: věž stojí na 6. řadě a **napadá pěšce ze strany**, král je na g7 nebo h7. Bílá věž nemůže pěšce opustit, a když se k němu vydá bílý král, černá věž ho šachuje zezadu. Pozice je remízová.',
    },
    {
      t: 'board',
      fen: 'R7/6k1/P4r2/8/8/8/5K2/8 w - - 0 1',
      arrows: [['f6', 'a6', 'red']],
      caption: 'Vančurova pozice. Věž f6 napadá pěšce a6 zboku. Když pěšec postoupí na a7, černá věž přejde za něj a černý král zůstane na g7 nebo h7. Remíza.',
    },
    {
      t: 'tip',
      text: 'Proti pěšci na a7 (s bílou věží na a8) patří černý král **na g7 nebo h7**. Když stojí jinde, třeba na f7, přijde trik Vh8! a po …Vxa7 šach Vh7+ – a černá věž padne.',
    },
    { t: 'go', label: 'Procvičit koncovky', to: '/trenink/koncovky' },
  ],
};

export const PLANY: Chapter = {
  id: 'plany-stredni-hry',
  title: 'Plány ve střední hře',
  lead: 'Jak si v klidné pozici udělat plán: slabá pole, nejhorší figura, otevřené sloupce a pěšcové zlomy. Minoritní útok a hra tam, kde máš víc prostoru.',
  minutes: 9,
  blocks: [
    {
      t: 'p',
      text: 'Ve střední hře často přijde chvíle, kdy nic nehrozí a nejde nic sebrat. Tehdy slabší hráči tahají „nějak“ a silnější hledají **plán**. Plán nemusí být geniální. Stačí, když tvoje tahy táhnou za jeden provaz.',
    },
    { t: 'h', text: 'Jak plán najít: čtyři otázky' },
    {
      t: 'list',
      ordered: true,
      items: [
        '**Kde jsou slabá pole?** Pole, která soupeř nemůže krýt pěšcem, jsou ideální pro tvé figury – hlavně pro jezdce.',
        '**Která moje figura je nejhorší?** Zlepši ji. Často je to celý plán.',
        '**Kde je otevřený sloupec?** Věže potřebují sloupce bez pěšců. Kdo první obsadí otevřený sloupec, obvykle ho ovládne.',
        '**Jaký pěšcový zlom mám?** Tah pěšcem, který otevře hru tam, kde jsi silnější (třeba …f5, c5 nebo b4–b5).',
      ],
    },
    {
      t: 'tip',
      text: 'Když nevíš, který plán vybrat, zeptej se, **co chce soupeř**, a zvol plán, který mu to zároveň překazí.',
    },
    { t: 'h', text: 'Hraj tam, kam míří tví pěšci' },
    {
      t: 'p',
      text: 'Pěšcové řetězy ukazují směr. Když tvůj řetěz míří ke královskému křídlu (třeba d4–e5 u bílého), máš tam víc prostoru a tam patří tvůj útok. Soupeř naopak útočí na **základnu řetězu** – na pěšce d4, kde je řetěz nejslabší.',
    },
    {
      t: 'board',
      moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3'],
      arrows: [
        ['c5', 'd4', 'red'],
        ['c6', 'd4', 'red'],
        ['b6', 'd4', 'red'],
      ],
      marks: ['d4', 'e5'],
      caption: 'Francouzská obrana, postupová varianta. Bílý řetěz d4–e5 míří ke královskému křídlu, kde má bílý víc prostoru. Černý proto útočí na základnu d4 – pěšcem c5, jezdcem c6 a dámou b6.',
    },
    {
      t: 'board',
      moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
      arrows: [
        ['f7', 'f5', 'green'],
        ['c4', 'c5', 'blue'],
      ],
      caption: 'Královská indická. Bílí pěšci d5 a e4 míří k dámskému křídlu, černí d6 a e5 ke královskému. Bílý proto hraje c4–c5, černý …Je8 a …f5 s útokem na krále. Kdo bude rychlejší?',
      play: true,
    },
    { t: 'h', text: 'Minoritní útok' },
    {
      t: 'p',
      text: '**Minoritní útok** je útok menšiny pěšců proti většině. Typická situace: bílý má na dámském křídle dva pěšce (a, b), černý tři (a, b, c). Bílý táhne b4–b5 a po výměně na c6 zůstane černému **slabý opožděný pěšec c6** nebo izolovaný pěšec d5. Na tuto slabinu pak bílý míří figurami.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'Be7', 'e3', 'c6', 'Bd3', 'Nbd7', 'Qc2', 'O-O', 'Nf3', 'Re8', 'O-O', 'Nf8', 'Rab1'],
      arrows: [
        ['b2', 'b4', 'green'],
        ['b4', 'b5', 'green'],
      ],
      marks: ['c6'],
      caption: 'Karlovarská struktura (po výměně na d5). Bílý zahrál Vab1 a chystá b4–b5. Cílem je pěšec c6: po b5 a výměně na c6 vznikne slabina, na kterou bílý namíří věže po sloupci c.',
      play: true,
    },
    { t: 'h', text: 'Nejhorší figura' },
    {
      t: 'p',
      text: 'Rada „zlepši nejhorší figuru“ funguje skoro vždy. Najdi figuru, která nic nedělá, a vymysli pro ni lepší pole – i kdyby to trvalo tři tahy. Typické příklady: jezdec na okraji, věž zavřená v rohu, střelec za vlastními pěšci.',
    },
    {
      t: 'board',
      moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'e5', 'Nfd7', 'f4', 'c5', 'Nf3', 'Nc6', 'Be3'],
      arrows: [
        ['b7', 'b6', 'green'],
        ['c8', 'a6', 'green'],
      ],
      marks: ['c8'],
      caption: 'Francouzská obrana. Černý střelec c8 je zavřený za pěšci e6 a d5 – je to nejhorší černá figura. Typický plán: …b6 a …Sa6, aby se vyměnil za dobrého bílého střelce f1.',
      orientation: 'black',
    },
    { t: 'h', text: 'Opěrný bod' },
    {
      t: 'p',
      text: 'Silné pole v soupeřově polovině, odkud tvou figuru nevyžene pěšec, je **opěrný bod**. Jezdec na opěrném bodě hluboko v soupeřově táboře má někdy cenu věže. Hledej díry v soupeřově pěšcové struktuře – vznikají hlavně tam, kde soupeř posunul pěšce vedle sebe (třeba …e5 a …d6 nechají slabé pole d5).',
    },
    {
      t: 'board',
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2', 'e5', 'Nb3', 'Be7', 'O-O', 'O-O', 'Be3', 'Be6'],
      arrows: [
        ['c3', 'd5', 'green'],
        ['f6', 'd5', 'red'],
        ['e6', 'd5', 'red'],
      ],
      marks: ['d5'],
      caption: 'Sicilská Najdorf. Po …e5 je pole d5 díra: černý ho už nikdy nebude krýt pěšcem. Bílý ho chce obsadit jezdcem, černý ho hlídá jezdcem f6 a střelcem e6. Celá střední hra se točí kolem jediného pole.',
    },
    { t: 'h', text: 'Otevřený sloupec' },
    {
      t: 'p',
      text: 'Sloupec bez pěšců je dálnice pro věže. Obsaď ho, zdvoj na něm věže a pronikni na 7. řadu. Pozor: obsadit sloupec nestačí, když soupeř hlídá všechna vstupní pole. Pak musíš průnik připravit – třeba vyměnit obránce.',
    },
    {
      t: 'board',
      fen: '2r2rk1/pp3ppp/2n1pn2/8/3P4/P1N2N2/1P3PPP/2R2RK1 w - - 0 1',
      arrows: [['c1', 'c8', 'yellow']],
      caption: 'Sloupec c je otevřený a obě strany na něm mají věž. Kdo zdvojí věže dřív a vytlačí soupeře, získá vstupní pole c7 nebo c2. Zkus si to zahrát proti trenérovi.',
      play: true,
    },
    {
      t: 'tip',
      text: 'Řekni si plán jednou větou: „Přesunu jezdce na d5 a pak zdvojím věže na sloupci c.“ Když se pozice změní (výměna, hrozba), plán přehodnoť.',
    },
    { t: 'go', label: 'Vyzkoušet plán v partii', to: '/hra' },
  ],
};

export const UTOK_NA_KRALE: Chapter = {
  id: 'utok-na-krale',
  title: 'Útok na krále',
  lead: 'Rošády na stejnou a na opačnou stranu, pěšcová bouře, řecký dar a oběti na g7 a h6. A také kdy neútočit.',
  minutes: 9,
  blocks: [
    {
      t: 'p',
      text: 'Útok na krále je nejrychlejší cesta k výhře – a když se nepovede, často i k prohře. Dobrý útok se proto nezačíná z nálady, ale tehdy, když ho pozice **unese**: u krále máš víc figur, než kolik ho brání, soupeřův úkryt je oslabený a soupeř nemá protihru ve středu.',
    },
    { t: 'h', text: 'Pravidlo počítání' },
    {
      t: 'p',
      text: 'Před útokem spočítej, kolik tvých figur se během dvou tří tahů dostane ke králi a kolik figur ho brání. **Útok potřebuje víc útočníků než obránců.** Dva útočníci proti třem obráncům obvykle nestačí, ať vypadají jakkoli hrozivě. Pěšci před králem se počítají jako obránci.',
    },
    { t: 'h', text: 'Rošády na opačné strany' },
    {
      t: 'p',
      text: 'Když králové stojí na opačných křídlech, začíná **závod**. Pěšci před tvým králem nejsou na soupeřově křídle potřeba, a tak se mohou vrhnout dopředu: **pěšcová bouře** otevírá linie k soupeřovu králi. Rozhoduje rychlost – tempo je tu cennější než pěšec. Typickým příkladem je jugoslávský útok proti dračí variantě sicilské obrany.',
    },
    {
      t: 'board',
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O'],
      arrows: [
        ['h2', 'h4', 'green'],
        ['h4', 'h5', 'green'],
        ['e3', 'h6', 'green'],
      ],
      caption: 'Jugoslávský útok. Bílý udělal dlouhou rošádu a chystá h4–h5 (otevření sloupce h) a Sh6 (výměna střelce g7, který krále brání). Černý odpoví vlastním útokem: …Sd7, …Vc8 a …Je5–c4.',
      play: true,
    },
    {
      t: 'tip',
      text: 'Při opačných rošádách nehraj „na jistotu“. Kdo jen brání, toho soupeřova bouře zastihne první. Útoč a braň se jen tehdy, když je to opravdu nutné.',
    },
    { t: 'h', text: 'Rošády na stejnou stranu' },
    {
      t: 'p',
      text: 'Když jsou oba králové na stejném křídle, pěšcová bouře oslabuje i tvého krále. Útočí proto hlavně **figury**: jezdec na f5 nebo g5, dáma na h5, věž zvednutá po třetí řadě (Ve3–g3). Pěšci jdou dopředu, jen když je střed zavřený a soupeř nemá protiúder.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O', 'Re1', 'a6', 'Bb3', 'Ba7', 'Nbd2', 'Be6', 'Nf1'],
      arrows: [
        ['f1', 'g3', 'green'],
        ['g3', 'f5', 'green'],
        ['d1', 'h5', 'yellow'],
      ],
      caption: 'Italská hra s rošádami na stejnou stranu. Bílý vede jezdce přes g3 na f5 a figury se pomalu shromažďují u černého krále, aniž by bílý oslabil svého.',
    },
    { t: 'h', text: 'Řecký dar: Sxh7+' },
    {
      t: 'p',
      text: 'Nejslavnější oběť na rošádu. Střelec se obětuje na h7, jezdec skočí se šachem na g5 a dáma přijde na h5. Funguje, když: **střelec míří na h7 a jezdec může na g5**, **dáma se dostane na h5** a **černý nemá jezdce na f6** (často ho vyhnal pěšec e5). Navíc nesmí jít jezdce na g5 jednoduše sebrat – pozor třeba na černého střelce e7.',
    },
    {
      t: 'board',
      fen: 'r1bq1rk1/pp1n1ppp/2n1p3/2ppP3/1b1P4/2NB1N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
      line: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'],
      arrows: [
        ['d3', 'h7', 'green'],
        ['f3', 'g5', 'green'],
        ['d1', 'h5', 'green'],
      ],
      caption: 'Sxh7+! Kxh7 Jg5+ Kg8 Dh5 a hrozí Dh7 mat. Černý musí vrátit dámu za jezdce (…Dxg5 Sxg5) a bílý vyhrává. Ústupy krále na g6 nebo h6 jsou ještě horší.',
    },
    { t: 'h', text: 'Oběti na g7 a h6' },
    {
      t: 'p',
      text: 'Když černý zahrál …h6, pěšec h6 je terč: oběť **Sxh6** nebo **Dxh6** rozbije úkryt. Podobně funguje **Vxg7+**, když dáma a další figury čekají na h-sloupci nebo na diagonále b1–h7. Smysl je pořád stejný: **odstranit pěšce, kteří krále kryjí**, a dostat k němu figury dřív, než dorazí obrana.',
    },
    {
      t: 'board',
      fen: 'r2q1rk1/pb2bpp1/1pn1p2p/8/3P4/2PB1NR1/P2Q1PPP/R1B3K1 w - - 0 1',
      line: ['Rxg7+', 'Kxg7', 'Qxh6+', 'Kg8', 'Qh7#'],
      arrows: [
        ['g3', 'g7', 'green'],
        ['d2', 'h6', 'green'],
        ['d3', 'h7', 'yellow'],
      ],
      caption: 'Vxg7+! Kxg7 Dxh6+ Kg8 Dh7 mat. Věž odstranila pěšce g7, dáma se střelcem d3 dokončily dílo. (Vyhrává i 1.Dxh6.)',
    },
    { t: 'h', text: 'Otevírání linií' },
    {
      t: 'p',
      text: 'Útok potřebuje otevřené linie: sloupec pro věže, diagonálu pro střelce a dámu. Proto se útočník nebojí obětovat pěšce, aby linii otevřel – třeba g4–g5 proti jezdci f6, nebo h4–h5 a výměnu na g6. Zavřená pozice u krále útočníkovi nepomůže, i kdyby tam měl všechny figury.',
    },
    { t: 'h', text: 'Kdy neútočit' },
    {
      t: 'list',
      items: [
        '**Střed je otevřený nebo vratký.** Nejlepší odpovědí na útok na křídle je protiúder ve středu. Když ho soupeř může provést, tvůj útok se zhroutí a vlastní král zůstane oslabený.',
        '**Máš u krále méně figur, než kolik ho brání.** Pravidlo počítání.',
        '**Nemáš vyvinuté figury.** Útok s polovinou armády je hazard.',
        '**Soupeř má na druhém křídle rychlejší protihru.**',
      ],
    },
    {
      t: 'tip',
      text: 'Před každou obětí na krále si udělej kontrolu: *Co když soupeř oběť nepřijme? Co když po přijetí uteče králem jinam?* Spočítej všechny ústupy krále, ne jen ten, který se ti hodí.',
    },
    { t: 'go', label: 'Zaútoč v partii s trenérem', to: '/hra' },
  ],
};
