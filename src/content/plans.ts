// Strategické úlohy „Vyber nejlepší plán“. Texty jsou původní, psané pro tuto aplikaci.
// Pozice vznikly z běžných zahájení nebo jsou typické koncovky. Každou jsme prověřili
// Stockfishem (hloubka 18): první tah správného plánu patří mezi nejlepší tahy a v pozici
// není kombinace, která by otázku po plánu zbytečně přebila. První tahy chybných plánů
// jsou podle motoru znatelně horší.

export interface PlanOption {
  text: string;
  correct: boolean;
  why: string;
}

export interface PlanPuzzle {
  id: string;
  fen: string;
  side: 'w' | 'b';
  title: string;
  question: string;
  options: PlanOption[];
  idea: string;
  arrows?: [string, string][];
  level: 1 | 2 | 3;
}

const Q = 'Jaký plán je tu nejlepší?';

export const PLAN_PUZZLES: PlanPuzzle[] = [
  // ---------- úroveň 1 ----------
  {
    id: 'francouzska-zakladna-retezce',
    fen: 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3',
    side: 'b',
    title: 'Útok na základnu řetězu',
    question: 'Bílý postoupil pěšcem na e5 a vytvořil řetěz d4–e5. Jak má černý hrát?',
    options: [
      {
        text: '…c5, potom …Jc6 a …Db6 – tlak na pěšce d4.',
        correct: true,
        why: 'Pěšec d4 je **základna** bílého řetězu. Když ho černý vymění nebo získá, ztratí pěšec e5 oporu a bílý střed se rozpadne.',
      },
      {
        text: '…f6 hned teď – napadnout pěšce e5.',
        correct: false,
        why: 'Útok na hlavu řetězu je předčasný. Po exf6 Jxf6 má černý slabého pěšce e6 a otevřenou diagonálu ke králi. Tah …f6 má přijít až po přípravě.',
      },
      {
        text: '…g5 a útok pěšci na královském křídle.',
        correct: false,
        why: 'Na královském křídle má víc prostoru bílý (pěšec e5). Útok tam, kde je soupeř silnější, jen oslabí vlastního krále.',
      },
    ],
    idea: 'Pěšcový řetěz se napadá u **základny**, ne u hlavy. Ve francouzské obraně je základnou pěšec d4, proto černý hraje …c5 a staví figury proti d4.',
    arrows: [
      ['c7', 'c5'],
      ['c5', 'd4'],
    ],
    level: 1,
  },
  {
    id: 'londyn-vymena-dobreho-strelce',
    fen: 'rn1qkb1r/ppp2ppp/4pn2/3p1b2/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq - 0 5',
    side: 'w',
    title: 'Vyměň soupeřovu dobrou figuru',
    question: 'Černý vyvedl střelce na f5 ještě před …e6. Jaký plán je pro bílého nejlepší?',
    options: [
      {
        text: 'Sd3 – nabídnout výměnu střelců a dámu vyvinout na d3.',
        correct: true,
        why: 'Černý střelec f5 je jeho nejlepší figura – stojí mimo řetězec pěšců. Po výměně zůstanou černému méně aktivní figury a bílá dáma se vyvine bez ztráty času.',
      },
      {
        text: 'Jh4 a honit střelce f5 jezdcem.',
        correct: false,
        why: 'Jezdec na kraji šachovnice a další tah figurou, která už táhla. Střelec v klidu ustoupí na g6 a bílý jen ztratil čas.',
      },
      {
        text: 'h3 a g4 – zahnat střelce pěšci.',
        correct: false,
        why: 'Pěšci g4 a h3 trvale oslabí bílého krále, který ještě nemá rošádu. Střelec si najde jiné pole a bílý má díry na královském křídle.',
      },
    ],
    idea: 'Vyměňuj soupeřovy **dobré** figury a nech mu ty špatné. Černý střelec, který vyšel ven před …e6, je jeho chlouba – nabídni mu výměnu.',
    arrows: [['f1', 'd3']],
    level: 1,
  },
  {
    id: 'proti-londynu-uder-c5',
    fen: 'rnbq1rk1/ppp2ppp/3bpn2/3p4/3P4/3BPNB1/PPP2PPP/RN1QK2R b KQ - 5 6',
    side: 'b',
    title: 'Proti pyramidě potřebuješ úder',
    question: 'Bílý hraje Londýnský systém s pevnou pyramidou pěšců. Jaký plán zvolí černý?',
    options: [
      {
        text: '…c5, potom …Jc6 a …Db6 – úder na d4 a tlak na b2.',
        correct: true,
        why: 'Úder …c5 napadá střed, otevírá sloupec c pro věže a dává figurám prostor. Je to nejpřirozenější plán proti sestavě d4–e3.',
      },
      {
        text: '…e5 hned teď.',
        correct: false,
        why: 'Pole e5 je napadené třikrát (d4, Jf3, Sg3) a kryté jen jednou (Sd6). Po dxe5 Sxe5 Jxe5 ztratí černý figuru. Úder …e5 je potřeba připravit (…Jbd7, …De7).',
      },
      {
        text: '…h6, …a6 a čekat, co udělá bílý.',
        correct: false,
        why: 'Bez pěšcového úderu nemá černý plán. Bílý mezitím v klidu postaví jezdce na e5, zahraje f4 a zaútočí na krále.',
      },
    ],
    idea: 'Proti pevné pyramidě c3–d4–e3 potřebuje černý pěšcový úder. Nejčastěji …c5, protože napadá d4 a otevírá sloupec c.',
    arrows: [['c7', 'c5']],
    level: 1,
  },
  {
    id: 'kral-do-stredu',
    fen: '6k1/1p3ppp/p1p1bn2/4p3/4P3/2N1B3/PPP2PPP/6K1 w - - 0 20',
    side: 'w',
    title: 'Král v koncovce',
    question: 'Dámy i věže jsou pryč, materiál je vyrovnaný. Jaký plán zvolíš?',
    options: [
      {
        text: 'f3 a král přes f2 a e2 do středu.',
        correct: true,
        why: 'Bez dam už králi mat nehrozí a stává se z něj silná figura. Pěšec f3 navíc kryje e4 a bere pole g4 černým figurám.',
      },
      {
        text: 'g4–g5 a zahnat černého jezdce.',
        correct: false,
        why: 'Pěšci odejdou dopředu a zůstanou za nimi slabá pole (f4, h4). Černý jezdec si najde jiné místo a bílí pěšci budou terčem.',
      },
      {
        text: 'Ja4 a Jc5 – jezdec na útok proti pěšci b7.',
        correct: false,
        why: 'Jezdec c3 kryl pěšce e4. Po Ja4? vezme černý …Jxe4 a bílý je o pěšce slabší. Navíc jezdec na kraji šachovnice nic neohrožuje.',
      },
    ],
    idea: 'V koncovce je král útočná figura. Prvním plánem skoro vždy bývá přivést ho do středu, kde pomáhá pěšcům a hlídá vstupní pole.',
    arrows: [
      ['g1', 'f2'],
      ['f2', 'e2'],
      ['e2', 'd3'],
    ],
    level: 1,
  },
  {
    id: 'vymena-do-pescove-koncovky',
    fen: '3r4/4kppp/8/8/8/P7/5PPP/3R1K2 w - - 0 30',
    side: 'w',
    title: 'Vyměnit, nebo ne?',
    question: 'Máš pěšce navíc a věže stojí proti sobě. Co uděláš?',
    options: [
      {
        text: 'Vxd8 – vyměnit věže a hrát pěšcovou koncovku.',
        correct: true,
        why: 'Pěšec a je **vzdálený volný pěšec**: černý král za ním musí běžet a bílý král mezitím sebere pěšce na královském křídle. Pěšcová koncovka je vyhraná.',
      },
      {
        text: 'Ve1+ – uhnout věží a výměně se vyhnout.',
        correct: false,
        why: 'Věžové koncovky s pěšcem navíc bývají často remízové, protože aktivní soupeřova věž dokáže hodně pokazit. Vyhranou pěšcovku nevynechávej.',
      },
      {
        text: 'Va1 a tlačit pěšce a s věžemi na šachovnici.',
        correct: false,
        why: 'Černá věž se postaví před pěšce nebo za něj a bílý bude mít s proměnou potíže. Výhra je mnohem jednodušší bez věží.',
      },
    ],
    idea: 'Když máš víc materiálu, měň figury – ne pěšce. Pěšcová koncovka se vzdáleným volným pěšcem je skoro vždy vyhraná.',
    arrows: [['d1', 'd8']],
    level: 1,
  },
  {
    id: 'nejdriv-okenko',
    fen: '2r3k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 25',
    side: 'w',
    title: 'Věž na sedmou řadu?',
    question: 'Bílý může vtrhnout věží na d7. Jaký plán je nejlepší?',
    options: [
      {
        text: 'Nejdřív okénko pro krále (h3 nebo g3), potom Vd7.',
        correct: true,
        why: 'Bílý král nemá kam uhnout. Jeden tah pěšcem odstraní hrozbu matu na základní řadě a teprve potom je věž na sedmé řadě silná.',
      },
      {
        text: 'Vd7 hned – napadnout pěšce b7.',
        correct: false,
        why: 'Po …Vc1+ Vd1 Vxd1# je to mat na základní řadě! Typická chyba z nepozornosti: před útokem zkontroluj vlastního krále.',
      },
      {
        text: 'Vd2 – krýt druhou řadu proti …Vc2.',
        correct: false,
        why: 'Taky prohrává: …Vc1+ Vd1 Vxd1#. Věž na d2 základní řadu nehlídá.',
      },
    ],
    idea: 'Než pošleš věž do útoku, zkontroluj vlastní základní řadu. Okénko pro krále (h3, g3) stojí jeden tah a ušetří partii.',
    arrows: [
      ['h2', 'h3'],
      ['d1', 'd7'],
    ],
    level: 1,
  },

  // ---------- úroveň 2 a 3 ----------
  {
    id: 'italska-profylaxe-h3',
    fen: 'r1bq1rk1/bpp2ppp/p1np1n2/4p3/4P3/1BPP1N2/PP3PPP/RNBQR1K1 w - - 2 9',
    side: 'w',
    title: 'Co chce soupeř?',
    question: 'Černý chce zahrát …Jg4 (útok na f2 spolu se střelcem a7) nebo …Sg4 s vazbou. Jaký plán zvolíš?',
    options: [
      {
        text: 'h3, potom Jbd2–f1–g3.',
        correct: true,
        why: 'Malý tah h3 vezme černému pole g4 pro jezdce i střelce. Pak může bílý v klidu přivést jezdce b1 přes d2 a f1 na g3.',
      },
      {
        text: 'Jg5 a útok na f7.',
        correct: false,
        why: 'Pole f7 je kryté věží i králem a po …h6 musí jezdec zpátky. Bílý ztratí dva tahy a nevyvinul ani jezdce b1.',
      },
      {
        text: 'd4 hned – otevřít střed.',
        correct: false,
        why: 'Bílý ještě nemá vyvinutého jezdce b1 ani střelce c1. Po otevření středu by aktivnější byly černé figury – hlavně střelec a7 mířící na f2.',
      },
    ],
    idea: 'Než začneš vlastní plán, zeptej se: **co chce soupeř?** Tahu, který mu sebere nejlepší pole, se říká profylaxe.',
    arrows: [
      ['h2', 'h3'],
      ['b1', 'd2'],
      ['d2', 'f1'],
      ['f1', 'g3'],
    ],
    level: 2,
  },
  {
    id: 'najdorf-nejdriv-f3',
    fen: 'rn1qkb1r/1p3ppp/p2pbn2/4p3/4P3/1NN1B3/PPP2PPP/R2QKB1R w KQkq - 2 8',
    side: 'w',
    title: 'Anglický útok: nejdřív f3',
    question: 'Sicilská obrana, Najdorfova varianta. Bílý chce útočit na královském křídle. Jak začít?',
    options: [
      {
        text: 'f3, potom Dd2, dlouhá rošáda a g4–g5.',
        correct: true,
        why: 'f3 sebere černému jezdci pole g4 (odkud by napadl střelce e3), zpevní pěšce e4 a připraví útok pěšci g4–g5.',
      },
      {
        text: 'Sc4 a tlak na f7.',
        correct: false,
        why: 'Střelec na c4 není ničím krytý a černý ho prostě sebere: …Sxc4. Než postavíš figuru na nové pole, zkontroluj, jestli ji tam něco nenapadá.',
      },
      {
        text: 'g4 hned teď.',
        correct: false,
        why: 'Bez přípravy pěšec g4 visí (…Jxg4) a pole f3 a h3 zůstanou slabá. Nejdřív f3, pak g4.',
      },
    ],
    idea: 'Útok pěšci se připravuje: nejdřív zpevni střed a seber soupeři pole pro protiútok (f3 proti …Jg4), teprve potom vyraz pěšci.',
    arrows: [
      ['f2', 'f3'],
      ['g2', 'g4'],
      ['g4', 'g5'],
    ],
    level: 2,
  },
  {
    id: 'carlsbad-minoritni-utok',
    fen: 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBPN2/PPQ2PPP/R4RK1 w - - 9 11',
    side: 'w',
    title: 'Minoritní útok',
    question: 'Typická struktura z odmítnutého dámského gambitu. Kde má bílý hrát?',
    options: [
      {
        text: 'Vab1, b4 a b5 – po výměně na c6 vznikne černému slabý pěšec.',
        correct: true,
        why: 'Dva bílí pěšci (a, b) útočí proti třem černým (a, b, c). Po b5 a bxc6 zůstane černému slabý pěšec c6 nebo d5, na který pak bílý tlačí figurami.',
      },
      {
        text: 'g4–g5 a útok pěšci na královském křídle.',
        correct: false,
        why: 'Pěšec g4 je nekrytý a černý ho sebere střelcem c8. I s přípravou by pěšci g a h odkryli bílého krále – v této struktuře bílý hraje na dámském křídle.',
      },
      {
        text: 'e4 hned teď – otevřít střed.',
        correct: false,
        why: 'Po …dxe4 napadne černý pěšec zároveň střelce d3 a jezdce f3 – vidlička a bílý ztratí figuru. Otevírat střed se dá až po pečlivé přípravě.',
      },
    ],
    idea: 'Minoritní útok: menšina pěšců útočí na většinu, aby v ní vytvořila slabinu. Typický plán bílého v karlovarské struktuře (pěšci d4, e3 proti c6, d5).',
    arrows: [
      ['a1', 'b1'],
      ['b2', 'b4'],
      ['b4', 'b5'],
    ],
    level: 2,
  },
  {
    id: 'izolovany-pesec-utok',
    fen: 'r2q1rk1/pb2bppp/1pn1pn2/8/3P4/P1N2N2/1PB2PPP/R1BQR1K1 w - - 2 13',
    side: 'w',
    title: 'Hra s izolovaným pěšcem',
    question: 'Bílý má izolovaného dámského pěšce d4. Jaký plán zvolí?',
    options: [
      {
        text: 'Dd3 – baterie dámy a střelce na h7, potom Sh6 nebo Sg5 a útok na krále.',
        correct: true,
        why: 'Izolovaný pěšec dává bílému prostor a otevřené linie. Ty je potřeba využít hned: baterie Dd3 + Sc2 míří na h7 a černý musí oslabit krále.',
      },
      {
        text: 'Vyměňovat figury a přejít do koncovky.',
        correct: false,
        why: 'S izolovaným pěšcem se nevyplácí měnit: v koncovce je d4 slabina, kterou nemůže krýt žádný pěšec. Figury mají hrát aktivně, dokud jsou na šachovnici.',
      },
      {
        text: 'd5 hned teď.',
        correct: false,
        why: 'Úder d4–d5 je hlavní zbraň izolovaného pěšce, ale teď je d5 napadené třikrát (e6, Jf6, Dd8) a kryté jen dvakrát. Bílý by přišel o pěšce.',
      },
    ],
    idea: 'S izolovaným pěšcem hraj na **útok**: baterie na h7, věž na sloupci e, jezdec na e5 a ve vhodnou chvíli úder d4–d5. V koncovce je izolovaný pěšec slabý.',
    arrows: [
      ['d1', 'd3'],
      ['c2', 'h7'],
    ],
    level: 3,
  },
  {
    id: 'izolovany-pesec-blokada',
    fen: 'r1bq1rk1/pp2bppp/2n1p3/3n4/3P4/2NB1N2/PP3PPP/R1BQR1K1 b - - 4 10',
    side: 'b',
    title: 'Blokáda izolovaného pěšce',
    question: 'Bílý má izolovaného pěšce d4. Jak proti němu hrát?',
    options: [
      {
        text: '…Sf6, …Jce7 nebo …Jcb4 – udržet jezdce na d5, měnit lehké figury a potom napadnout d4.',
        correct: true,
        why: 'Jezdec na d5 pěšce blokuje a nikdo ho odtud nevyžene. Každá výměna lehkých figur přibližuje koncovku, ve které je d4 slabý.',
      },
      {
        text: '…Jxc3 – vyměnit jezdce na c3.',
        correct: false,
        why: 'Po bxc3 už pěšec d4 není izolovaný – kryje ho pěšec c3. Černý sám opravil bílému strukturu a vzdal se blokády.',
      },
      {
        text: '…f5 – zpevnit jezdce a útočit na královském křídle.',
        correct: false,
        why: 'Pěšec f5 oslabí pole e5 a pěšce e6. Bílý jezdec skočí na e5 a černý má najednou víc slabin než bílý.',
      },
    ],
    idea: 'Proti izolovanému pěšci: **zablokuj** pole před ním (nejlépe jezdcem), měň lehké figury a v koncovce pěšce napadni.',
    arrows: [
      ['e7', 'f6'],
      ['c6', 'b4'],
    ],
    level: 2,
  },
  {
    id: 'izolovany-pesec-koncovka',
    fen: '3r2k1/pp3ppp/4pn2/8/3P4/5N2/PP3PPP/3R2K1 b - - 0 20',
    side: 'b',
    title: 'Izolovaný pěšec v koncovce',
    question: 'Zbyly věž a jezdec na každé straně. Jaký plán má černý?',
    options: [
      {
        text: '…Jd5, král přes f8 a e7 do středu, potom tlak na d4.',
        correct: true,
        why: 'Jezdec na d5 pěšce zablokuje, král se přiblíží a věž s jezdcem budou pěšce d4 napadat víckrát, než ho bílý stihne krýt.',
      },
      {
        text: '…e5 – vyměnit pěšce ve středu.',
        correct: false,
        why: 'Pěšec e5 nic nekryje: po Jxe5 (ne dxe5?? Vxd1+) je černý o pěšce slabší a cíl na d4 mu zůstane.',
      },
      {
        text: '…g5 a …h5 – postup pěšci na královském křídle.',
        correct: false,
        why: 'Bez dam nemá útok na krále smysl, pěšci jen zeslábnou. Cílem černého je pěšec d4, ne bílý král.',
      },
    ],
    idea: 'V koncovce je izolovaný pěšec **terč**. Zablokuj ho, přiveď krále a napadni ho víckrát, než ho soupeř stihne krýt.',
    arrows: [
      ['f6', 'd5'],
      ['g8', 'f8'],
      ['f8', 'e7'],
    ],
    level: 2,
  },
  {
    id: 'kralovska-indicka-f5',
    fen: 'r1bq1rk1/ppp1npbp/3p1np1/3Pp3/2P1P3/2N5/PP2BPPP/R1BQNRK1 b - - 2 9',
    side: 'b',
    title: 'Hraj tam, kam míří pěšci',
    question: 'Královská indická obrana se zavřeným středem. Kde má černý hrát?',
    options: [
      {
        text: '…Jd7 nebo …Je8 a potom …f5 – útok na královském křídle.',
        correct: true,
        why: 'Černý řetěz d6–e5 míří na královské křídlo, tam má černý víc prostoru. Jezdec uvolní cestu pěšci f a úder …f5 otevře linie proti bílému králi.',
      },
      {
        text: '…b5 – protiútok na dámském křídle.',
        correct: false,
        why: 'Na dámském křídle je silnější bílý. Po cxb5 černý jen ztratí pěšce.',
      },
      {
        text: '…Jh5 a …Jf4 hned teď.',
        correct: false,
        why: 'Po Sxh5 gxh5 Dxh5 ztratí černý pěšce a jeho král zůstane bez pěšcového krytu. Jezdec má uvolnit cestu pěšci f, ne útočit sám.',
      },
    ],
    idea: 'Kde hrát? Tam, kam míří tvoji pěšci. V zavřeném středu královské indické hraje černý …f5 na královském křídle a bílý c4–c5 na dámském.',
    arrows: [
      ['f6', 'd7'],
      ['f7', 'f5'],
    ],
    level: 2,
  },
  {
    id: 'kralovska-indicka-b4',
    fen: 'r1bq1rk1/ppp1npbp/3p1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 1 9',
    side: 'w',
    title: 'Bílý útočí na dámském křídle',
    question: 'Stejná struktura z pohledu bílého. Kde má bílý hrát?',
    options: [
      {
        text: 'b4 a potom c5 – útok pěšci na dámském křídle.',
        correct: true,
        why: 'Bílí pěšci d5 a e4 míří na dámské křídlo, tam má bílý prostor. Úder c5 otevře sloupec c a napadne černý střed u základny d6.',
      },
      {
        text: 'g4 a útok na černého krále.',
        correct: false,
        why: 'Na královském křídle je silnější černý. Pěšec g4 jen oslabí bílého krále a černý ho napadne …h5 nebo …Jxg4.',
      },
      {
        text: 'Jh4 a f4 – otevřít sloupec f.',
        correct: false,
        why: 'Hra na královském křídle nahrává černému: po f4 exf4 dostane černý pole e5 pro figury a bílý král se otevře.',
      },
    ],
    idea: 'Při zavřeném středu útočí každá strana tam, kam míří její pěšci. Rozhoduje, kdo je rychlejší – zbytečné tahy na „cizím“ křídle jsou ztráta času.',
    arrows: [
      ['b2', 'b4'],
      ['c4', 'c5'],
    ],
    level: 2,
  },
  {
    id: 'draci-utok-bily',
    fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 3 9',
    side: 'w',
    title: 'Dračí varianta: útok na krále',
    question: 'Sicilská obrana, dračí varianta. Jaký plán je pro bílého nejlepší?',
    options: [
      {
        text: 'Dlouhá rošáda, potom Sh6 (výměna draka) a h4–h5.',
        correct: true,
        why: 'Králové budou na opačných stranách, takže bílý může vrhnout pěšce na černého krále bez rizika pro vlastního. Výměna střelce g7 oslabí černou obranu.',
      },
      {
        text: 'Se2 a krátká rošáda, klidná hra.',
        correct: false,
        why: 'Král na g1 by stál proti střelci g7 a pěšci f3 by ho oslabili. Bílý by se vzdal útoku a černý by získal pohodlnou hru.',
      },
      {
        text: 'Jxc6 bxc6 a potom e5.',
        correct: false,
        why: 'Výměna na c6 posílí černý střed (pěšec b7 přijde na c6 a podpoří …d5) a otevře černé věži sloupec b proti bílé dlouhé rošádě.',
      },
    ],
    idea: 'Při opačných rošádách rozhoduje rychlost. Posouvej pěšce proti soupeřovu králi a otevírej linie – vlastní pěšce před králem nech na místě.',
    arrows: [
      ['e1', 'c1'],
      ['e3', 'h6'],
      ['h2', 'h4'],
    ],
    level: 2,
  },
  {
    id: 'draci-utok-cerny',
    fen: 'r2q1rk1/pp1bppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/2KR3R b - - 6 10',
    side: 'b',
    title: 'Dračí varianta: protiútok černého',
    question: 'Bílý udělal dlouhou rošádu a chystá útok. Co má dělat černý?',
    options: [
      {
        text: '…Vc8, …Je5–c4 a …Da5 – útok po sloupci c na bílého krále.',
        correct: true,
        why: 'Sloupec c míří přímo na bílého krále a střelec g7 na b2. Černý musí být rychlejší: každý tah má přivést další figuru k útoku.',
      },
      {
        text: '…e5 – zahnat jezdce d4.',
        correct: false,
        why: 'Po Jxc6 Sxc6 Dxd6 přijde černý o pěšce d6. Navíc by …e5 zavřelo diagonálu jeho nejlepšímu střelci g7 a pole d5 by zůstalo slabé.',
      },
      {
        text: '…a6 a pomalu …b5.',
        correct: false,
        why: 'Příliš pomalé: bílý mezitím zahraje h4–h5 a Sh6. Při opačných rošádách prohraje ten, kdo ztrácí tempa.',
      },
    ],
    idea: 'Proti útoku na krále se při opačných rošádách často nebrání, ale **protiútočí**. Otevřený sloupec proti soupeřovu králi je tvá hlavní zbraň.',
    arrows: [
      ['a8', 'c8'],
      ['c6', 'e5'],
      ['e5', 'c4'],
    ],
    level: 3,
  },
  {
    id: 'spanelska-nejhorsi-figura',
    fen: 'r1b2rk1/2q1bppp/p2p1n2/npp1p3/3PP3/2P2N1P/PPB2PP1/RNBQR1K1 w - - 1 12',
    side: 'w',
    title: 'Zlepši nejhorší figuru',
    question: 'Zavřená španělská hra. Která figura bílého stojí nejhůř a co s ní?',
    options: [
      {
        text: 'Jbd2–f1–g3: přivést jediného nevyvinutého jezdce.',
        correct: true,
        why: 'Jezdec b1 nemá pole c3 (stojí tam pěšec), proto jde dlouhou cestou přes d2 a f1 na g3, odkud míří na f5 a h5. Ostatní figury už stojí dobře.',
      },
      {
        text: 'dxe5 dxe5 a hrát proti slabinám.',
        correct: false,
        why: 'Výměna uvolní napětí ve středu a černé figury dostanou pole c4 a d4. Bílý tím ztratí prostorovou převahu.',
      },
      {
        text: 'g4 a útok pěšci na královském křídle.',
        correct: false,
        why: 'Pěšci před vlastním králem se nedají vrátit zpět. Bez jezdce b1 ve hře není útok čím podpořit.',
      },
    ],
    idea: 'Když nevíš, co hrát, najdi svou **nejhorší figuru** a zlepši ji. Často je to figura, která ještě netáhla.',
    arrows: [
      ['b1', 'd2'],
      ['d2', 'f1'],
      ['f1', 'g3'],
    ],
    level: 2,
  },
  {
    id: 'caro-vymenna-minoritni-utok',
    fen: 'r4rk1/pp3ppp/2nqpn2/3p4/3P2b1/1QPB1N2/PP1N1PPP/4RRK1 b - - 3 12',
    side: 'b',
    title: 'Minoritní útok za černé',
    question: 'Výměnná varianta Caro-Kann. Jaký plán má černý?',
    options: [
      {
        text: '…Vab8 a …b5–b4 – minoritní útok na dámském křídle.',
        correct: true,
        why: 'Je to karlovarská struktura s obrácenými barvami: černý má na dámském křídle dva pěšce proti třem a útokem …b5–b4 vytvoří bílému slabého pěšce c3 nebo d4.',
      },
      {
        text: '…e5 – otevřít střed.',
        correct: false,
        why: 'Po dxe5 Jxe5 Jxe5 nemůže černý brát dámou (…Dxe5?? Vxe5) – věž e1 stojí za jezdcem. Černý ztratí figuru, protože otevřel sloupec e proti vlastní dámě.',
      },
      {
        text: '…Jh5 a …f5 – útok na královském křídle.',
        correct: false,
        why: 'Jezdec na h5 nic nehrozí a pěšec f5 oslabí e5 a e6. Bílý skočí jezdcem na e5 a černý má díry ve vlastním táboře.',
      },
    ],
    idea: 'Plány patří ke struktuře, ne k barvě. Když máš na křídle menšinu proti většině, posuň ji vpřed a vytvoř soupeři slabého pěšce.',
    arrows: [
      ['a8', 'b8'],
      ['b7', 'b5'],
      ['b5', 'b4'],
    ],
    level: 3,
  },
  {
    id: 'otevreny-sloupec-c',
    fen: 'r4rk1/pp3ppp/2nqpn2/3p4/3P4/2NQPN2/PP3PPP/R4RK1 w - - 2 12',
    side: 'w',
    title: 'Otevřený sloupec',
    question: 'Symetrická pozice s jediným otevřeným sloupcem. Jaký plán zvolíš?',
    options: [
      {
        text: 'Vac1 a Vfc1 – obsadit sloupec c a zdvojit věže.',
        correct: true,
        why: 'Jediný otevřený sloupec patří tomu, kdo ho obsadí první. Zdvojené věže pak hrozí vpádem na c7 a černý se musí bránit.',
      },
      {
        text: 'g4–g5 – útok pěšci na krále.',
        correct: false,
        why: 'Ve vyrovnané symetrické pozici útok pěšci jen odkryje bílého krále. Černý odpoví úderem …e5 nebo …Jb4 a bílý bude mít slabiny.',
      },
      {
        text: 'e4 – otevřít střed.',
        correct: false,
        why: 'Po …Jxe4 Jxe4 dxe4 Dxe4 zůstane bílému izolovaný pěšec d4 a figury se vymění. Bílý tím nic nezíská.',
      },
    ],
    idea: 'Věže patří na **otevřené sloupce**. Kdo první obsadí a zdvojí jediný otevřený sloupec, často pronikne na sedmou řadu.',
    arrows: [
      ['a1', 'c1'],
      ['f1', 'c1'],
    ],
    level: 2,
  },
  {
    id: 'otevri-stred',
    fen: 'r1b1kb1r/ppppnp2/2n2q1p/4p1p1/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w kq - 0 7',
    side: 'w',
    title: 'Král uprostřed',
    question: 'Černý vyvedl dámu příliš brzy a jeho král je pořád ve středu. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'd4 (případně nejdřív Se3) – otevřít střed.',
        correct: true,
        why: 'Bílý má vyvinuté figury a král je v bezpečí, černý ne. Otevřené linie ve středu využije ten, kdo má víc figur ve hře – a to je bílý.',
      },
      {
        text: 'h3 a klidné manévrování.',
        correct: false,
        why: 'Klidná hra dá černému čas na …d6, …Sg7 a rošádu. Výhoda ve vývinu je dočasná – když se nevyužije, zmizí.',
      },
      {
        text: 'Jxg5 – sebrat pěšce.',
        correct: false,
        why: 'Po …hxg5 má bílý za jezdce jen jednoho pěšce a navíc se otevře sloupec h, na kterém už stojí černá věž. Oběť nemá dost síly.',
      },
    ],
    idea: 'Kdo je napřed ve vývinu, má **otevírat** hru – dokud je soupeřův král ve středu a jeho figury se pletou.',
    arrows: [['d3', 'd4']],
    level: 2,
  },
  {
    id: 'pozadu-ve-vyvinu',
    fen: 'r1b1kb1r/ppppnpp1/2n2q1p/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 b kq - 1 6',
    side: 'b',
    title: 'Pozadu ve vývinu',
    question: 'Černý je pozadu ve vývinu a jeho král je ve středu. Jaký plán zvolí?',
    options: [
      {
        text: '…d6, …Jg6, …Se7 a co nejdřív rošáda.',
        correct: true,
        why: 'Nejdřív figury ven a král do bezpečí. Pevný pěšec d6 drží střed zavřený, takže bílé figury nemají kudy proniknout.',
      },
      {
        text: '…d5 – otevřít střed a uvolnit figury.',
        correct: false,
        why: 'Otevřený střed využije ten, kdo má víc figur ve hře. Po exd5 musí jezdec c6 uhnout a bílé figury vtrhnou do středu (Ve1, Je4) dřív, než se černý král schová. Černý přijde o pěšce a král zůstane v ohrožení.',
      },
      {
        text: '…g5–g4 a útok na bílého krále.',
        correct: false,
        why: 'Útok bez vyvinutých figur nemá sílu a oslabí vlastního krále, který ještě nemá rošádu.',
      },
    ],
    idea: 'Když jsi pozadu ve vývinu, **neotevírej** hru. Nejdřív vývin a rošáda, aktivita až potom.',
    arrows: [
      ['d7', 'd6'],
      ['e7', 'g6'],
    ],
    level: 2,
  },
  {
    id: 'dg-uvolni-strelce',
    fen: 'r1b2rk1/pp1nqppp/2p1p3/8/2BP4/2R1PN2/PP3PPP/3Q1RK1 b - - 0 12',
    side: 'b',
    title: 'Osvoboď nejhorší figuru',
    question: 'Odmítnutý dámský gambit po výměnách. Co je největší problém černého a jak ho vyřešit?',
    options: [
      {
        text: '…e5 – otevřít diagonálu střelci c8.',
        correct: true,
        why: 'Střelec c8 je za pěšcem e6 zavřený a je to nejhorší figura černého. Úder …e5 mu otevře cestu a uvolní celou pozici.',
      },
      {
        text: '…f5 – zpevnit střed a útočit na královském křídle.',
        correct: false,
        why: 'Pěšec f5 trvale oslabí pole e5 a pěšce e6 a střelec c8 zůstane zavřený ještě víc.',
      },
      {
        text: '…g5 a …g4 – vyhnat jezdce f3.',
        correct: false,
        why: 'Postup pěšci před vlastním králem otevře černou rošádu a střelce c8 nijak nevyvine.',
      },
    ],
    idea: 'Najdi svou nejhorší figuru. V dámském gambitu je to často střelec c8 a pomůže mu pěšcový úder …e5 nebo …c5.',
    arrows: [
      ['e6', 'e5'],
      ['c8', 'g4'],
    ],
    level: 2,
  },
  {
    id: 'najdorf-pole-d5',
    fen: 'rn1q1rk1/1p2bppp/p2pbn2/4p3/4P3/1NN1B3/PPP1BPPP/R2Q1RK1 w - - 6 10',
    side: 'w',
    title: 'Díra na d5',
    question: 'Černý zahrál …e5 a pole d5 už nekryje žádný jeho pěšec. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'Boj o d5: Jd5, Dd3, Vfd1 – ovládnout pole figurami.',
        correct: true,
        why: 'Pole d5 je **díra**: černý pěšec ho už nikdy nebude hlídat. Bílý ho ovládne figurami a usadí na něm jezdce.',
      },
      {
        text: 'Jd2 a Jc4 – útok na pěšce d6.',
        correct: false,
        why: 'Jezdec z b3 přes d2 pole d5 nekontroluje a na c4 ho černý vymění střelcem e6. Pěšec d6 je dobře krytý a bílý jen ztratí čas.',
      },
      {
        text: 'g4–g5 – vyhnat jezdce f6.',
        correct: false,
        why: 'Bílý král je na g1 – pěšci g a h by ho odkryli. Pole d5 se dá získat figurami, bez oslabení vlastního krále.',
      },
    ],
    idea: 'Díra je pole, které soupeřův pěšec už nemůže hlídat. Obsaď ho figurou – nejlépe jezdcem, kterého odtud nic nevyžene.',
    arrows: [
      ['c3', 'd5'],
      ['d1', 'd3'],
    ],
    level: 3,
  },
  {
    id: 'odstran-obrance-d5',
    fen: '2r2rk1/1p2bppp/p2p1n2/4p3/4P3/2N1B3/PPP2PPP/2RR2K1 w - - 0 18',
    side: 'w',
    title: 'Odstraň obránce',
    question: 'Bílý by rád postavil jezdce na d5, ale hlídá ho černý jezdec f6. Jaký plán zvolí?',
    options: [
      {
        text: 'Sg5, Sxf6 a potom Jd5.',
        correct: true,
        why: 'Výměnou střelce za jezdce f6 odstraní bílý jediného obránce pole d5. Pak tam postaví jezdce, který bude silnější než černý střelec e7.',
      },
      {
        text: 'f4 – otevřít sloupec f.',
        correct: false,
        why: 'Po …exf4 Sxf4 dostane černý pole e5 a pěšec e4 zeslábne. Navíc bílý nijak neřeší pole d5.',
      },
      {
        text: 'g4–g5 – zahnat jezdce pěšcem.',
        correct: false,
        why: 'Pěšec g4 je nekrytý a černý ho sebere jezdcem. A i s přípravou by pěšci g a h odkryli bílého krále – pole d5 se dá získat bez takového oslabení.',
      },
    ],
    idea: 'Když silné pole hlídá soupeřova figura, **vyměň ji**. Výměna střelce za jezdce se vyplatí, když potom tvůj jezdec obsadí silné pole.',
    arrows: [
      ['e3', 'g5'],
      ['g5', 'f6'],
      ['c3', 'd5'],
    ],
    level: 3,
  },
  {
    id: 'jezdec-proti-spatnemu-strelci',
    fen: '2r2k2/1p1b1p2/p3p1p1/3p4/3N4/P3P3/1P1K1PPP/2R5 w - - 0 25',
    side: 'w',
    title: 'Jezdec proti špatnému střelci',
    question: 'Černí pěšci stojí na bílých polích, stejně jako jeho střelec. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'Vxc8+ – vyměnit věže, pak král do středu.',
        correct: true,
        why: 'Bez věží zůstane koncovka jezdce proti **špatnému střelci**: střelec naráží do vlastních pěšců a jezdec i bílý král vniknou po černých polích (c5, e5).',
      },
      {
        text: 'g4 a h4 – útok pěšci na královském křídle.',
        correct: false,
        why: 'Postup pěšci vytvoří slabiny na bílých polích – přesně tam, kde je černý střelec silný. Bílý by tak špatnému střelci sám nabídl cíle.',
      },
      {
        text: 'Vh1 – vyhnout se výměně a hrát s věží.',
        correct: false,
        why: 'Černá věž obsadí sloupec c a vnikne na c2 nebo c4. Bílý tím dá soupeři aktivitu a vzdá se výhodné koncovky.',
      },
    ],
    idea: 'Střelec je **špatný**, když jeho vlastní pěšci stojí na polích jeho barvy. Proti němu se hodí jezdec a cílem je vyměnit vše ostatní.',
    arrows: [
      ['c1', 'c8'],
      ['d2', 'd3'],
    ],
    level: 3,
  },
  {
    id: 'vez-za-volneho-pesce',
    fen: 'r5k1/5ppp/8/P7/8/8/5PPP/4R1K1 w - - 0 30',
    side: 'w',
    title: 'Kam s věží?',
    question: 'Bílý má volného pěšce a. Kam patří bílá věž?',
    options: [
      {
        text: 'Va1 – věž za volného pěšce, potom tlačit pěšce.',
        correct: true,
        why: 'Věž za pěšcem ho podporuje na každém kroku a s každým jeho postupem je aktivnější. Černá věž před pěšcem je naopak čím dál pasivnější.',
      },
      {
        text: 'Ve7 – věž na sedmou řadu.',
        correct: false,
        why: 'Na sedmé řadě nejsou pěšci k sebrání. Černý zahraje …f6 (okénko pro krále) a potom …Vxa5 – volný pěšec je pryč a s ním i výhra.',
      },
      {
        text: 'Vc1 – obsadit otevřený sloupec c.',
        correct: false,
        why: 'Na sloupci c není co napadat a věž pěšce nijak nepodporuje. V koncovce s volným pěšcem nepatří věž na libovolný otevřený sloupec, ale za pěšce.',
      },
    ],
    idea: 'Tarraschovo pravidlo: věž patří **za volného pěšce** – za vlastního i za soupeřova.',
    arrows: [
      ['e1', 'a1'],
      ['a5', 'a6'],
    ],
    level: 2,
  },
  {
    id: 'vzdaleny-volny-pesec',
    fen: '8/1p3ppp/4k3/8/8/4K3/PP4PP/8 w - - 0 1',
    side: 'w',
    title: 'Pěšcová většina',
    question: 'Pěšcová koncovka s vyrovnaným materiálem. Bílý má na dámském křídle dva pěšce proti jednomu. Jaký plán zvolí?',
    options: [
      {
        text: 'Kd4 a potom a4 a b4–b5 – vytvořit volného pěšce na dámském křídle.',
        correct: true,
        why: 'Volný pěšec daleko od králů odláká černého krále. Bílý král pak vnikne na královské křídlo a sebere tamní pěšce.',
      },
      {
        text: 'Kf4 – nejdřív zastavit černé pěšce na královském křídle.',
        correct: false,
        why: 'Král tam nic nezíská a černý král se dostane do středu. Bílý ztrácí čas místo toho, aby využil svou většinu.',
      },
      {
        text: 'g4 a h4 – postup na královském křídle.',
        correct: false,
        why: 'Tam má většinu černý: bílí pěšci se jen vymění a z bílé převahy nic nezbude.',
      },
    ],
    idea: 'V pěšcové koncovce je **vzdálený volný pěšec** obrovská výhoda: soupeřův král ho musí hlídat a druhé křídlo zůstane bez obrany. Král patří do středu.',
    arrows: [
      ['e3', 'd4'],
      ['a2', 'a4'],
      ['b2', 'b4'],
    ],
    level: 2,
  },
  {
    id: 'londyn-jezdec-na-e5',
    fen: 'r1bq1rk1/pp3ppp/2nbpn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 1 8',
    side: 'w',
    title: 'Londýn: plán na královském křídle',
    question: 'Typická pozice Londýnského systému. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'Je5, potom Df3 nebo Dh5 a útok na královském křídle.',
        correct: true,
        why: 'Jezdec na e5 je silný a kryje ho pěšec d4. Spolu se střelcem d3 a dámou míří na černého krále.',
      },
      {
        text: 'a3 a b4 – útok pěšci na dámském křídle.',
        correct: false,
        why: 'Pěšci odejdou od pyramidy c3–d4 a po …cxb4 cxb4 zůstanou slabá pole na c3 a c4. Bílý král je navíc pořád ve středu.',
      },
      {
        text: 'e4 – otevřít střed.',
        correct: false,
        why: 'Pěšec e3 kryje střelce f4. Po e4? vezme černý …Sxf4 a bílý ztratí figuru. Než táhneš pěšcem, podívej se, co všechno kryje.',
      },
    ],
    idea: 'V Londýnském systému bílý hraje na královském křídle: jezdec na e5, střelec d3 na h7, dáma do útoku. Dámské křídlo drží pyramida c3–d4–e3.',
    arrows: [
      ['f3', 'e5'],
      ['d3', 'h7'],
    ],
    level: 2,
  },
];
