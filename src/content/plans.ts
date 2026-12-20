// Strategické úlohy „Vyber nejlepší plán“. Texty jsou původní, psané pro tuto aplikaci.
// Pozice vznikly z běžných zahájení nebo jsou typické koncovky. Každou jsme prověřili
// Stockfishem (hloubka 18): první tah správného plánu patří mezi nejlepší tahy a v pozici
// není kombinace, která by otázku po plánu zbytečně přebila. První tahy chybných plánů
// jsou podle motoru znatelně horší.

export interface PlanOption {
  text: string;
  correct: boolean;
  why: string;
  /** první tah plánu v anglické SAN – podle něj úlohu kontroluje scripts/check-plans.mjs (jen u novějších úloh) */
  first?: string;
}

/** strategické téma úlohy – podle něj si hráč úlohy vybírá */
export type PlanTheme = 'prulomy' | 'vymeny' | 'figury' | 'profylaxe' | 'kridlo' | 'sloupce' | 'pesci' | 'kral' | 'koncovka';

export const PLAN_THEMES: { id: PlanTheme; label: string; hint: string }[] = [
  { id: 'prulomy', label: 'Pěšcové údery a průlomy', hint: 'kterým pěšcem otevřít hru' },
  { id: 'vymeny', label: 'Výměny figur', hint: 'co vyměnit a co si nechat' },
  { id: 'figury', label: 'Nejhorší figura', hint: 'najdi ji a zapoj do hry' },
  { id: 'profylaxe', label: 'Profylaxe', hint: 'co chce soupeř a jak mu to překazit' },
  { id: 'kridlo', label: 'Hra na křídle', hint: 'kde útočit a čím' },
  { id: 'sloupce', label: 'Otevřené sloupce a opěrné body', hint: 'věže na sloupce, jezdci na silná pole' },
  { id: 'pesci', label: 'Slabí pěšci', hint: 'izolovaný, zaostalý a zdvojený pěšec' },
  { id: 'kral', label: 'Bezpečnost krále', hint: 'kdy útočit, kdy nejdřív zajistit krále' },
  { id: 'koncovka', label: 'Zjednodušení a koncovka', hint: 'kdy měnit a co dělat po výměnách' },
];

export interface PlanPuzzle {
  id: string;
  /** strategické téma (viz PLAN_THEMES); vyplněné u všech úloh */
  theme?: PlanTheme;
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
    theme: 'prulomy',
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
    theme: 'vymeny',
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
    theme: 'prulomy',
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
    theme: 'koncovka',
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
    theme: 'koncovka',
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
    theme: 'kral',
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
    theme: 'profylaxe',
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
    theme: 'profylaxe',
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
    theme: 'kridlo',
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
    theme: 'pesci',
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
    theme: 'pesci',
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
    theme: 'pesci',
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
    theme: 'kridlo',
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
    theme: 'kridlo',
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
    theme: 'kral',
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
    theme: 'kral',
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
    theme: 'figury',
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
    theme: 'kridlo',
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
    theme: 'sloupce',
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
    theme: 'kral',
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
    theme: 'kral',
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
    theme: 'figury',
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
    theme: 'sloupce',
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
    theme: 'vymeny',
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
    theme: 'vymeny',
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
    theme: 'koncovka',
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
    theme: 'koncovka',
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
    theme: 'kridlo',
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

  // ---------- v0.14: 20 úloh na témata, kterých bylo málo ----------
  // Pěšcové údery, výměny, nejhorší figura, profylaxe, hra na správném křídle, otevřený sloupec,
  // opěrné body, slabí pěšci, bezpečí krále a zjednodušení. U každé možnosti je první tah plánu
  // (pole first) – podle něj úlohy kontroluje skript scripts/check-plans.mjs.
  {
    id: 'meranska-uder-c5',
    theme: 'prulomy',
    fen: 'r2qkb1r/1b1n1ppp/p1p1pn2/1p6/3PP3/2NB1N2/PP3PPP/R1BQ1RK1 b kq - 0 10',
    side: 'b',
    title: 'Uvolni střelce úderem …c5',
    question: 'Meranská varianta. Bílý právě zahrál e4 a hrozí e5. Černý střelec b7 je zavřený za pěšcem c6. Jaký plán zvolíš?',
    options: [
      {
        text: '…c5 – napadnout střed a otevřít diagonálu střelci b7.',
        correct: true,
        first: 'c5',
        why: 'Úder …c5 je smysl celé varianty: střelec b7 ožije, pěšec d4 je pod tlakem a černý má protihru dřív, než bílý stihne zaútočit tahem e5.',
      },
      {
        text: '…Se7 a rošáda – nejdřív dokončit vývin.',
        correct: false,
        first: 'Be7',
        why: 'Přirozené, ale pomalé: po e5 musí jezdec na d5, bílý ho vymění a černému zůstane střelec b7 zavřený za vlastními pěšci. Bílý má prostor a volnou hru na královském křídle.',
      },
      {
        text: '…b4 – zahnat jezdce c3 od pěšce e4.',
        correct: false,
        first: 'b4',
        why: 'Jezdec v klidu ustoupí na a4 a pěšec b4 už nehlídá pole c4. Černý ztratil tah: bílý stihne e5, zažene jezdce f6 a jeho figury jsou u černého krále dřív, než střelec b7 ožije.',
      },
    ],
    idea: 'Když máš figuru zavřenou za vlastním pěšcem, hledej **pěšcový úder**, který jí otevře cestu. V zavřených hrách bývá …c5 nebo …e5 důležitější než další vývinový tah.',
    arrows: [
      ['c6', 'c5'],
      ['b7', 'e4'],
    ],
    level: 2,
  },
  {
    id: 'stredova-vetsina-prulom-d5',
    theme: 'prulomy',
    fen: '2rq1rk1/pb3ppp/1pn1p3/8/2BPP3/5N2/P2Q1PPP/3RR1K1 w - - 4 15',
    side: 'w',
    title: 'Průlom středových pěšců',
    question: 'Bílý má dva pěšce ve středu (d4, e4), černý má převahu pěšců na dámském křídle. Bílé věže už stojí za pěšci. Co teď?',
    options: [
      {
        text: 'd5 – průlom, dokud jsou figury připravené.',
        correct: true,
        first: 'd5',
        why: 'Věže stojí za pěšci a střelec c4 míří na e6. Průlom vyžene jezdce c6 ze středu a otevře linie pro bílé figury – středoví pěšci se promění v útok.',
      },
      {
        text: 'a4–a5 – postup na dámském křídle.',
        correct: false,
        first: 'a4',
        why: 'Na dámském křídle má převahu černý (dva pěšci proti jednomu). Bílý by hrál tam, kde je slabší, a černý mezitím zahraje …Ja5 a …Jc4 a střed zablokuje.',
      },
      {
        text: 'e5 – získat prostor pro útok na krále.',
        correct: false,
        first: 'e5',
        why: 'Pěšec e5 odevzdá černému pole d5: jezdec tam přes e7 dojde a už ho nikdo nevyžene, střelec b7 dostane celou diagonálu a pěšec d4 zůstane stát jako terč.',
      },
    ],
    idea: 'Hraj tam, kde máš převahu. Středová pěšcová většina se využívá **průlomem** (d4–d5), ale až když stojí věže za pěšci. Postup jen jednoho pěšce (e5) nechá díru, kterou soupeř obsadí.',
    arrows: [['d4', 'd5']],
    level: 3,
  },
  {
    id: 'francouzska-vymena-strelcu-e5',
    theme: 'vymeny',
    fen: 'r1bq1rk1/pp4pp/2nbpn2/3p4/3P4/3B1N2/PP2NPPP/R1BQ1RK1 w - - 4 12',
    side: 'w',
    title: 'Kterého střelce vyměnit?',
    question: 'Francouzská obrana po výměně na f6. Černý má zaostalého pěšce e6 a pole e5 před ním už nehlídá žádný pěšec – jen střelec d6. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'Sf4 – vyměnit černopolné střelce a potom obsadit pole e5.',
        correct: true,
        first: 'Bf4',
        why: 'Střelec d6 je nejlepší černá figura: hlídá pole e5 a míří na h2. Po jeho výměně zůstane černému střelec c8 zavřený za pěšcem e6 a bílý jezdec se usadí na e5.',
      },
      {
        text: 'Jg5 – napadnout pěšce e6 a h7.',
        correct: false,
        first: 'Ng5',
        why: 'Jezdec na g5 nic nezíská: po …h6 musí zpátky na kraj a bílý ztratil dva tahy. Hrozby jednou figurou se dají snadno odrazit.',
      },
      {
        text: 'Se3 – pevně krýt pěšce d4.',
        correct: false,
        first: 'Be3',
        why: 'Pasivní tah, který navíc naráží na …Jg4: černý vymění jezdce za střelce e3 a bílému zůstanou slabí pěšci. O poli e5 si pak může nechat jen zdát.',
      },
    ],
    idea: 'Vyměňuj soupeřovu figuru, která hlídá tvoje budoucí **silné pole**. Bonus: soupeři zůstane špatný střelec zavřený za vlastními pěšci.',
    arrows: [
      ['c1', 'f4'],
      ['f3', 'e5'],
    ],
    level: 3,
  },
  {
    id: 'nestejnopolni-strelci-zachrana',
    theme: 'koncovka',
    fen: '6k1/pp3ppp/3b1n2/8/4N3/2PB4/PP3PPP/6K1 b - - 0 1',
    side: 'b',
    title: 'Bez pěšce: co vyměnit?',
    question: 'Černý má o pěšce méně a bílý jezdec napadl jeho jezdce i střelce. Jak se má černý bránit?',
    options: [
      {
        text: '…Jxe4 – vyměnit jezdce a hrát koncovku nestejnopolných střelců.',
        correct: true,
        first: 'Nxe4',
        why: 'Po Sxe4 zůstane bělopolný střelec proti černopolnému. Takové koncovky bývají remízové i s pěšcem méně: černý postaví pěšce a krále na černá pole, kam bílý střelec nikdy nedosáhne.',
      },
      {
        text: '…Se7 – ustoupit střelcem a nechat si jezdce.',
        correct: false,
        first: 'Be7',
        why: 'Bílý se výměně vyhne (Jd2) a se dvěma lehkými figurami na každé straně má pěšec navíc mnohem větší cenu. Černého by čekala dlouhá a těžká obrana.',
      },
      {
        text: '…Se5 – postavit střelce do středu.',
        correct: false,
        first: 'Be5',
        why: 'Stejný problém: bílý jezdce nevymění (Jd2) a pěšec navíc zůstává pěšcem navíc. Aktivní střelec tu nepomůže – pomůže jen správná výměna.',
      },
    ],
    idea: 'Kdo má méně materiálu, hledá **nestejnopolné střelce**: je to nejremízovější koncovka. Naopak s pěšcem navíc se jim vyhýbej.',
    arrows: [['f6', 'e4']],
    level: 2,
  },
  {
    id: 'dg-strelec-c8-na-b7',
    theme: 'figury',
    fen: 'rnbq1rk1/ppp1bpp1/4pn1p/3p4/2PP3B/2N1PN2/PP3PPP/R2QKB1R b KQ - 1 7',
    side: 'b',
    title: 'Nejhorší figura: střelec c8',
    question: 'Odmítnutý dámský gambit. Černý je po rošádě, ale střelec c8 stojí za pěšcem e6 a nemá kam jít. Jaký plán zvolíš?',
    options: [
      {
        text: '…b6 a …Sb7 – dostat střelce na dlouhou diagonálu, potom …c5.',
        correct: true,
        first: 'b6',
        why: 'Střelec se z b7 dívá na střed a po …c5 nebo …dxc4 se mu diagonála otevře. Je to klidný plán, který řeší hlavní problém černé pozice a nic neoslabuje.',
      },
      {
        text: '…g5 a …Jh5 – zahnat a vyměnit střelce h4.',
        correct: false,
        first: 'g5',
        why: 'Pěšci před vlastním králem se nevracejí. Po Sg3 a h4 se bílému otevře sloupec h a černý král bude v nebezpečí – a střelec c8 pořád stojí doma.',
      },
      {
        text: '…Jh5 – nabídnout výměnu střelců hned.',
        correct: false,
        first: 'Nh5',
        why: 'Jezdec odejde od pěšce d5 a ten padne: Sxe7 Dxe7, cxd5 a po …exd5 bere jezdec c3 na d5. Než figurou táhneš, podívej se, co všechno kryje.',
      },
    ],
    idea: 'Najdi svou **nejhorší figuru** a vymysli, jak ji zapojit. V dámském gambitu je to střelec c8: buď ho vyvedeš přes b7, nebo mu otevřeš cestu úderem …e5.',
    arrows: [
      ['b7', 'b6'],
      ['c8', 'b7'],
    ],
    level: 2,
  },
  {
    id: 'jezdec-na-blokadu-f3',
    theme: 'sloupce',
    fen: 'r3k2r/pp1bb1pp/1q2pn2/3pB3/1P6/2PB4/P4PPP/RN1Q1RK1 w kq - 1 13',
    side: 'w',
    title: 'Blokáda středu figurami',
    question: 'Pozice z partie Nimcovič–Salwe (1911). Bílý vyměnil své středové pěšce, ale jeho střelec na e5 drží černé pěšce d5 a e6 na místě. Jak pokračovat?',
    options: [
      {
        text: 'Jd2–f3 – přivést jezdce k polím d4 a e5.',
        correct: true,
        first: 'Nd2',
        why: 'Jezdec b1 je poslední nevyvinutá figura. Z f3 podepře střelce e5 a hlídá pole d4: černí pěšci d5 a e6 se nepohnou a střelec d7 za nimi zůstane zavřený.',
      },
      {
        text: 'Sxf6 a Dh5+ – honit černého krále.',
        correct: false,
        first: 'Bxf6',
        why: 'Bílý by vyměnil svou nejlepší figuru – střelce, který blokuje střed. Po …Sxf6 Dh5+ g6 útok nic nepřinese, černý má dvojici střelců a jeho pěšci d5 a e6 se dají do pohybu.',
      },
      {
        text: 'Dc2 – baterie dámy a střelce na h7.',
        correct: false,
        first: 'Qc2',
        why: 'Černý ještě nerošoval, takže na h7 není co napadat. Mezitím zahraje …Sd6, vymění střelce e5 a blokáda je pryč.',
      },
    ],
    idea: 'Soupeřovy středové pěšce nemusíš dobývat – stačí je **zablokovat figurami**. Figura na poli před pěšcem stojí bezpečně a soupeřovy figury za pěšci se dusí.',
    arrows: [
      ['b1', 'd2'],
      ['d2', 'f3'],
    ],
    level: 3,
  },
  {
    id: 'benoni-profylaxe-a4',
    theme: 'profylaxe',
    fen: 'rnbq1rk1/1p3pbp/p2p1np1/2pP4/4P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 10',
    side: 'w',
    title: 'Zastav …b5',
    question: 'Moderní Benoni. Černý právě zahrál …a6. Co chystá a co s tím uděláš?',
    options: [
      {
        text: 'a4 – nepustit pěšce na b5, potom Jd2–c4.',
        correct: true,
        first: 'a4',
        why: 'Černý chce …b5: získal by prostor na dámském křídle a hrozil by zahnat jezdce c3 od pěšce e4. Po a4 mu tahle protihra chybí a bílý v klidu přivede jezdce přes d2 na c4, odkud míří na d6.',
      },
      {
        text: 'Jd2 a Jc4 hned – jezdec na nejlepší pole.',
        correct: false,
        first: 'Nd2',
        why: 'Správný nápad ve špatném pořadí: po …b5! hlídá pole c4 černý pěšec a jezdec se tam nedostane. Nejdřív zastav soupeřův plán, potom hraj svůj.',
      },
      {
        text: 'Sg5 – vazba jezdce f6.',
        correct: false,
        first: 'Bg5',
        why: 'Vazba tu nic nehrozí: po …h6 se střelec buď vymění za jezdce a černý získá dvojici střelců, nebo ustoupí a ztratí čas. A černý pořád chystá …b5.',
      },
    ],
    idea: '**Profylaxe**: zeptej se, jaký pěšcový úder soupeř chystá, a zabraň mu dřív, než začneš vlastní plán. Jediný tah pěšcem může soupeři vzít celou protihru.',
    arrows: [
      ['a2', 'a4'],
      ['f3', 'd2'],
      ['d2', 'c4'],
    ],
    level: 2,
  },
  {
    id: 'scheveningen-zastav-g5',
    theme: 'profylaxe',
    fen: 'rnbqkb1r/pp3ppp/3ppn2/8/3NP1P1/2N5/PPP2P1P/R1BQKB1R b KQkq - 0 6',
    side: 'b',
    title: 'Pěšec g4 chce dál',
    question: 'Sicilská obrana, Keresův útok. Bílý zahrál g4 a chce tahem g5 vyhnat jezdce f6 – hlavního obránce středu. Jak odpovíš?',
    options: [
      {
        text: '…h6 – zastavit pěšce g, potom …Jc6 a …Se7.',
        correct: true,
        first: 'h6',
        why: 'Po …h6 nemůže pěšec na g5 bez přípravy a jezdec f6 zůstane tam, kde hlídá pole d5 a e4. Bílý musí útok připravovat (Vg1, h4) a černý mezitím dokončí vývin.',
      },
      {
        text: '…Se7 a rošáda – vývin má přednost.',
        correct: false,
        first: 'Be7',
        why: 'Po g5 musí jezdec na d7, kde překáží vlastním figurám, a bílý má zadarmo prostor na královském křídle. Rošáda přímo proti postupujícím pěšcům je navíc nebezpečná.',
      },
      {
        text: '…d5 – na útok z křídla odpovědět úderem ve středu.',
        correct: false,
        first: 'd5',
        why: 'Poučka je správná, ale tady ji nejde provést: po exd5 Jxd5 Sb5+ má bílý velký náskok ve vývinu a černý král ve středu se dostane do potíží. Úder ve středu musí být připravený.',
      },
    ],
    idea: 'Malý tah pěšcem často zastaví velký plán. Když soupeř hrozí zahnat tvou důležitou figuru, zabraň tomu – **profylaxe** je lepší než ústup.',
    arrows: [['h7', 'h6']],
    level: 3,
  },
  {
    id: 'caro-kann-ustup-pro-strelce',
    theme: 'profylaxe',
    fen: 'rn1qkbnr/pp2pppp/2p5/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR b KQkq - 0 4',
    side: 'b',
    title: 'Co hrozí střelci f5?',
    question: 'Obrana Caro-Kann. Bílý zahrál h4. Než uděláš „normální“ tah, zeptej se: co bílý chce?',
    options: [
      {
        text: '…h5 – zastavit pěšce g a zajistit střelci ústup.',
        correct: true,
        first: 'h5',
        why: 'Bílý hrozí g4 a h5 a střelec by neměl kam ustoupit. Po …h5 nemůže pěšec na g4 a střelec má jistá pole g6 a h7. Podobně funguje i …h6.',
      },
      {
        text: '…e6 – vývin jako vždycky.',
        correct: false,
        first: 'e6',
        why: 'Tady to stojí figuru: po g4 Sg6 h5 Se4 f3 je střelec chycený, protože pěšec e6 mu zavřel cestu zpátky na d7. Do téhle pasti se chytají i zkušení hráči.',
      },
      {
        text: '…c5 – hned napadnout střed.',
        correct: false,
        first: 'c5',
        why: 'Úder na střed je v téhle variantě správný plán, ale ne teď: po dxc5 má bílý pěšce navíc a hrozba g4 pořád trvá. Nejdřív vyřeš hrozbu, potom útoč.',
      },
    ],
    idea: 'Před každým tahem se zeptej, **co soupeř hrozí**. Figura, která vyšla před vlastní pěšce, potřebuje ústupové pole – jinak ji pěšci chytí.',
    arrows: [['h7', 'h5']],
    level: 1,
  },
  {
    id: 'zavrena-sicilska-damske-kridlo',
    theme: 'kridlo',
    fen: 'r1bq1rk1/pp2npbp/2npp1p1/2p5/4PP2/2NPBNP1/PPP3BP/R2Q1RK1 b - - 5 9',
    side: 'b',
    title: 'Zavřená sicilská: kde hrát?',
    question: 'Bílý staví pěšce a figury proti královskému křídlu. Střed je pevný. Kde má hrát černý?',
    options: [
      {
        text: '…Vb8 a …b5–b4 – postup na dámském křídle, jezdec na d4.',
        correct: true,
        first: 'Rb8',
        why: 'Na dámském křídle má černý prostor (pěšec c5) a střelec g7 tam míří po celé diagonále. Pěšec b zažene jezdce c3 a otevře linie dřív, než bílý rozjede útok na druhé straně.',
      },
      {
        text: '…d5 – otevřít střed.',
        correct: false,
        first: 'd5',
        why: 'Pěšec d5 přestal krýt pěšce c5 a bílý ho prostě sebere: Sxc5. Než táhneš pěšcem, zkontroluj, co za ním zůstane nekryté.',
      },
      {
        text: '…e5 – postavit se bílému ve středu.',
        correct: false,
        first: 'e5',
        why: 'Po fxe5 se bílému otevře sloupec f pro věž a pole d5 už nemá kdo hlídat, protože pěšec e6 odešel. Černý tím pomáhá bílému útoku a vlastní hru na dámském křídle neposunul.',
      },
    ],
    idea: 'V zavřených pozicích hraj na křídle, kde máš víc prostoru a kam míří tvoje figury. Postup pěšce b (…Vb8, …b5–b4) je typická protihra proti útoku na královském křídle.',
    arrows: [
      ['a8', 'b8'],
      ['b7', 'b5'],
      ['b5', 'b4'],
    ],
    level: 2,
  },
  {
    id: 'kralovsky-indicky-utok-kridlo',
    theme: 'kridlo',
    fen: 'r1bq1rk1/p2nbppp/2n1p3/1pppP3/8/3P1NP1/PPPN1PBP/R1BQR1K1 w - - 1 10',
    side: 'w',
    title: 'Klín na e5 ukazuje směr',
    question: 'Královský indický útok proti francouzské výstavbě. Bílý pěšec e5 zahnal jezdce z f6, černý postupuje na dámském křídle. Jaký plán zvolí bílý?',
    options: [
      {
        text: 'Jf1, h4 a Jh2–g4 (střelec na f4) – útok na královském křídle.',
        correct: true,
        first: 'Nf1',
        why: 'Pěšec e5 dává bílému prostor u černého krále a bere obráncům pole f6. Figury se přesunou za něj – jezdec přes f1 a h2 na g4, pěšec h dopředu – a na královském křídle bude mít bílý převahu.',
      },
      {
        text: 'c4 – bojovat o dámské křídlo.',
        correct: false,
        first: 'c4',
        why: 'Tam je silnější černý: po …bxc4 dxc4 se mu otevře sloupec b pro věž a bílý svůj útok na druhém křídle ani nezačal. Nehraj tam, kde má soupeř víc figur i prostoru.',
      },
      {
        text: 'd4 – obsadit střed pěšcem.',
        correct: false,
        first: 'd4',
        why: 'Pěšec d4 se stane terčem: po …Db6 a výměně na d4 ho černý prostě sebere, protože na něj útočí víc figur, než ho brání.',
      },
    ],
    idea: 'Pěšec na e5 je **klín**: ukazuje, na kterém křídle máš prostor. Tam přesuň figury – a nenech se vtáhnout do boje na straně, kde je silnější soupeř.',
    arrows: [
      ['d2', 'f1'],
      ['h2', 'h4'],
      ['f1', 'h2'],
      ['h2', 'g4'],
    ],
    level: 2,
  },
  {
    id: 'vez-na-sedmou-radu',
    theme: 'sloupce',
    fen: 'r4rk1/pp3ppp/5n2/3p4/3N4/4P3/PP3PPP/2R2RK1 w - - 0 1',
    side: 'w',
    title: 'Otevřený sloupec vede na sedmou řadu',
    question: 'Koncovka bez dam. Černý má izolovaného pěšce d5, bílá věž stojí na jediném otevřeném sloupci. Jaký plán je nejlepší?',
    options: [
      {
        text: 'Vc7 – věž na sedmou řadu, potom Vfc1.',
        correct: true,
        first: 'Rc7',
        why: 'Otevřený sloupec není cíl, ale cesta: věž na c7 napadá pěšce b7 a váže černou věž k jeho obraně. Druhá věž ji na sloupci c podpoří a černé figury zůstanou pasivní.',
      },
      {
        text: 'f4 a g4 – postup pěšci na královském křídle.',
        correct: false,
        first: 'f4',
        why: 'Pěšec f4 přestane krýt pěšce e3: po …Vfe8 z něj bude zaostalý pěšec na otevřeném sloupci a černý jezdec dostane pole e4. Bílý by si sám vyrobil slabiny a výhodu otevřeného sloupce nechal ležet.',
      },
      {
        text: 'b4–b5 – postup pěšci na dámském křídle.',
        correct: false,
        first: 'b4',
        why: 'Pěšci tu nic nenapadají a černá věž mezitím obsadí sloupec c (…Vfc8) a z pole c4 na pěšce b4 sama zaútočí. Nejdřív aktivní figury, potom pěšci.',
      },
    ],
    idea: 'Věž na otevřeném sloupci má jít dál – na **sedmou řadu**, kde napadá pěšce zezadu a váže soupeřovy figury. Kdo sloupec ovládne první, ten ho využije.',
    arrows: [
      ['c1', 'c7'],
      ['f1', 'c1'],
    ],
    level: 2,
  },
  {
    id: 'nimcovic-opora-pro-jezdce-e4',
    theme: 'sloupce',
    fen: 'rn1qk2r/pbpp1ppp/1p2p3/8/1bPPn3/2NBPN2/PP3PPP/R1BQ1RK1 b kq - 5 7',
    side: 'b',
    title: 'Opora pro jezdce na e4',
    question: 'Nimcovičova indická obrana. Černý jezdec skočil na e4. Spočítej jeho útočníky a obránce a vyber plán.',
    options: [
      {
        text: '…f5 – podepřít jezdce pěšcem a hrát na královském křídle.',
        correct: true,
        first: 'f5',
        why: 'Jezdce e4 napadají dvě bílé figury (Jc3, Sd3) a kryje ho jen střelec b7. Pěšec f5 přidá druhého obránce a z e4 se stane **opěrný bod**: když bílý vezme, pěšec vezme zpět a otevře sloupec f.',
      },
      {
        text: '…O-O – nejdřív král do bezpečí.',
        correct: false,
        first: 'O-O',
        why: 'Rošáda nechá jezdce napospas: Jxe4 Sxe4 Sxe4 a černý ztratil figuru (bílý střelec navíc napadá věž a8). Dva útočníci na jednoho obránce – to se musí vyřešit hned.',
      },
      {
        text: '…d5 – podepřít jezdce středovým pěšcem.',
        correct: false,
        first: 'd5',
        why: 'Pěšec d5 zavře diagonálu vlastnímu střelci b7 a hlavně dovolí Da4+: šach, který zároveň napadá střelce b4. Po …Jc6 je jezdec svázaný, bílý vezme na e4 a černý ztratí figuru.',
      },
    ],
    idea: 'Jezdec uprostřed šachovnice potřebuje **oporu pěšce**. A než zahraješ „přirozený“ tah, spočítej, kolikrát je tvoje figura napadená a kolikrát krytá.',
    arrows: [['f7', 'f5']],
    level: 2,
  },
  {
    id: 'maroczy-jezdec-na-c5',
    theme: 'sloupce',
    fen: 'r2q1rk1/pp2ppbp/2bp1np1/8/2PBP3/2N2P2/PP1QB1PP/R4RK1 b - - 0 12',
    side: 'b',
    title: 'Jezdec míří na c5',
    question: 'Bílí pěšci c4 a e4 (Maróczyho výstavba) berou černému prostor: údery …d5 ani …b5 teď nejdou. Jaký plán zvolí černý?',
    options: [
      {
        text: '…a5 a …Jd7–c5 – jezdec na c5, pěšec a5 ho tam udrží.',
        correct: true,
        first: 'a5',
        why: 'Pole c5 je pro jezdce ideální: tlačí na e4 a b3 a bílý ho nevyžene tahem b4, protože to pěšec a5 nedovolí. Ústup …Jd7 navíc nabídne výměnu černopolných střelců a oslabí černá pole v bílém táboře.',
      },
      {
        text: '…e5 – zahnat střelce a získat prostor.',
        correct: false,
        first: 'e5',
        why: 'Černý by si sám vyrobil zaostalého pěšce d6 a díru na d5, kam se postaví bílý jezdec. Střelec g7 navíc zůstane zavřený za pěšcem e5.',
      },
      {
        text: '…e6 a připravit …d5.',
        correct: false,
        first: 'e6',
        why: 'Úder …d5 se neprosadí – pole d5 hlídají pěšci c4 a e4 i jezdec c3. Pěšec d6 mezitím přišel o ochranu pěšce e7 a na sloupci d z něj bude terč.',
      },
    ],
    idea: 'Když máš méně prostoru, najdi **opěrný bod** pro jezdce a zajisti ho pěšcem (…a5 proti b4). Figura na dobrém poli vydá za chybějící prostor.',
    arrows: [
      ['a7', 'a5'],
      ['f6', 'd7'],
      ['d7', 'c5'],
    ],
    level: 3,
  },
  {
    id: 'nimcovic-zdvojeny-pesec-c4',
    theme: 'pesci',
    fen: 'r1bqnrk1/p2p1ppp/1pn1p3/2p5/2PPP3/P1PB4/4NPPP/R1BQ1RK1 b - - 2 10',
    side: 'b',
    title: 'Útok na zdvojeného pěšce',
    question: 'Nimcovičova indická, Sämischova varianta. Bílý má dvojici střelců a silný střed, ale zdvojené pěšce na sloupci c. Jaký plán má černý?',
    options: [
      {
        text: '…Sa6, …Ja5 a …Vc8 – útok na pěšce c4.',
        correct: true,
        first: 'Ba6',
        why: 'Předního zdvojeného pěšce c4 nemůže krýt žádný pěšec. Střelec z a6 a jezdec z a5 na něj zaútočí a bílé figury ho budou muset bránit, místo aby útočily na krále.',
      },
      {
        text: '…d5 – napadnout střed.',
        correct: false,
        first: 'd5',
        why: 'Výměny ve středu otevřou pozici, a to chtějí bílí střelci. Bílý se navíc výměnou cxd5 zbaví své jediné slabiny – zdvojeného pěšce.',
      },
      {
        text: '…f5 – zastavit bílé pěšce hned.',
        correct: false,
        first: 'f5',
        why: 'Myšlenka je dobrá, ale předčasná: po exf5 exf5 se otevře sloupec e i diagonály pro bílé střelce a černý je pozadu ve vývinu. Tah …f5 přijde až jako odpověď na f4.',
      },
    ],
    idea: '**Zdvojení pěšci** jsou slabí hlavně tehdy, když je nejde krýt pěšcem. Zaútoč na předního z nich figurami a drž pozici zavřenou, aby soupeřovi střelci neměli volné diagonály.',
    arrows: [
      ['c8', 'a6'],
      ['c6', 'a5'],
      ['a6', 'c4'],
    ],
    level: 3,
  },
  {
    id: 'zaostaly-pesec-c6',
    theme: 'pesci',
    fen: '2r2rk1/p2bqppp/2p2n2/3p4/3P4/2N1PN2/P1Q2PPP/1RR3K1 w - - 0 20',
    side: 'w',
    title: 'Zaostalý pěšec: nejdřív zablokovat',
    question: 'Po minoritním útoku zůstal černému zaostalý pěšec c6 na polootevřeném sloupci. Jak ho má bílý využít?',
    options: [
      {
        text: 'Ja4–c5 – zablokovat pěšce jezdcem, potom věž na b7.',
        correct: true,
        first: 'Na4',
        why: 'Slabý pěšec se nejdřív **zastaví**, potom napadne. Jezdec na c5 nedovolí osvobozující …c5, stojí na poli, odkud ho žádný pěšec nevyžene, a podpoří vpád věže na b7.',
      },
      {
        text: 'e4 – otevřít střed.',
        correct: false,
        first: 'e4',
        why: 'Po …dxe4 se černé figury uvolní a slabý bude naopak bílý pěšec d4, který zůstane izolovaný. Proti slabinám se hraje klidně – otevření hry pomáhá tomu, kdo se brání.',
      },
      {
        text: 'h4–h5 – útok pěšci na královském křídle.',
        correct: false,
        first: 'h4',
        why: 'Bílý tím dá černému čas na …c5!: zaostalý pěšec se vymění a s ním zmizí celá výhoda. Když má soupeř slabinu, nenech ho, aby se jí zbavil.',
      },
    ],
    idea: 'Zaostalý pěšec je slabý, jen když **nemůže postoupit**. Postav na pole před ním figuru (nejlépe jezdce) a teprve pak na něj útoč.',
    arrows: [
      ['c3', 'a4'],
      ['a4', 'c5'],
      ['b1', 'b7'],
    ],
    level: 2,
  },
  {
    id: 'utok-na-kridle-uder-ve-stredu',
    theme: 'prulomy',
    fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P1P1/2PP1N1P/PP3P2/RNBQK2R b KQ - 0 7',
    side: 'b',
    title: 'Na útok z křídla odpověz ve středu',
    question: 'Italská hra. Bílý zahrál g4 a chce pěšci zaútočit na tvého krále. Jeho král je ale ještě ve středu a figury na dámském křídle stojí doma. Jak odpovíš?',
    options: [
      {
        text: '…d5 – úder ve středu.',
        correct: true,
        first: 'd5',
        why: 'Střed není zavřený, a tak má úder plnou sílu: otevřou se linie k bílému králi, který nerošoval, a pěšec g4 se z útočníka změní ve slabinu. Černé figury jsou vyvinuté lépe.',
      },
      {
        text: '…h6 – zastavit pěšce g.',
        correct: false,
        first: 'h6',
        why: 'Pěšec h6 dá bílému přesně to, co potřebuje – terč: po g5 se před černým králem otevřou linie. Před králem, na kterého soupeř útočí pěšci, se zbytečně pěšci nehýbe.',
      },
      {
        text: '…Ja5 – vyměnit střelce c4.',
        correct: false,
        first: 'Na5',
        why: 'Jezdec odejde ze středu na okraj a po Sb5 tam zůstane stát mimo hru. Černý ztratí čas, který měl využít k úderu ve středu.',
      },
    ],
    idea: 'Útok na křídle se nejlépe odráží **protiúderem ve středu** – pokud střed není zavřený a soupeřův král v něm ještě stojí. Vždy to ale propočítej: úder musí opravdu jít provést.',
    arrows: [['d6', 'd5']],
    level: 2,
  },
  {
    id: 'winawer-nerosuj-do-obeti',
    theme: 'kral',
    fen: 'r1bqk2r/pp2nppp/2n1p3/2ppP3/3P4/P1PB1N2/2P2PPP/R1BQK2R b KQkq - 4 8',
    side: 'b',
    title: 'Rošáda, nebo ještě ne?',
    question: 'Francouzská obrana. Černý má vyvinuté jezdce a může rošovat. Bílý střelec d3 ale míří na h7 a na f6 nestojí žádný černý jezdec. Jaký plán zvolíš?',
    options: [
      {
        text: '…Da5 a …c4 – hrát na dámském křídle, s rošádou počkat.',
        correct: true,
        first: 'Qa5',
        why: 'Dáma napadá pěšce c3 a po …c4 zmizí střelec d3 z nebezpečné diagonály. Černý král zatím stojí ve středu bezpečně, protože pozice je zavřená – rošovat může později, třeba i na dámskou stranu.',
      },
      {
        text: '…O-O – král do bezpečí.',
        correct: false,
        first: 'O-O',
        why: 'Tady rošáda není bezpečí, ale past: Sxh7+! Kxh7 Jg5+ a útok dámou, jezdcem a pěšcem h je rozhodující. Tahle oběť („řecký dar“) funguje, když na f6 chybí jezdec a bílý má střelce na d3, jezdce na f3 a pěšce na e5.',
      },
      {
        text: '…Jg6 – jezdec na obranu krále.',
        correct: false,
        first: 'Ng6',
        why: 'Jezdec na g6 je terč: pěšec h poběží na h4 a h5, jezdce zažene a bílý získá prostor u černého krále zadarmo.',
      },
    ],
    idea: 'Rošáda není vždy nejbezpečnější tah. Než zarošuješ, podívej se, **kolik soupeřových figur míří na tvoje královské křídlo** a kolik obránců tam máš ty.',
    arrows: [
      ['d8', 'a5'],
      ['c5', 'c4'],
    ],
    level: 2,
  },
  {
    id: 'vymena-dam-s-pescem-navic',
    theme: 'koncovka',
    fen: '2r3k1/pp3p1p/4b1p1/2q1Q3/4P3/P4N2/1P3PPP/5RK1 w - - 1 23',
    side: 'w',
    title: 'Pěšec navíc: vyměnit dámy?',
    question: 'Pozice z partie Marshall–Rubinstein (1908). Bílý má pěšce navíc a černý nabízí výměnu dam. Co uděláš?',
    options: [
      {
        text: 'Dxc5 – vyměnit dámy a hrát koncovku s pěšcem navíc.',
        correct: true,
        first: 'Qxc5',
        why: 'Bez dam nemá černý žádnou protihru a pěšec navíc se v klidu prosadí: jezdec půjde na d4, král do středu a pěšci e a f vpřed. S materiálem navíc platí: měň figury.',
      },
      {
        text: 'Df4 – nechat si dámy a útočit na krále.',
        correct: false,
        first: 'Qf4',
        why: 'Útok tu není – černého krále kryjí pěšci i střelec. Zato černá dáma vnikne na c2, napadne pěšce b2 a bílý bude muset bránit, místo aby využil pěšce navíc.',
      },
      {
        text: 'Dg3 – ustoupit a držet všechno pod kontrolou.',
        correct: false,
        first: 'Qg3',
        why: 'Pasivní ústup přenechá černému sloupec c i iniciativu: po …Dc2 padne pěšec b2 a převaha je pryč. Výměně, která ti pomáhá, se nevyhýbej.',
      },
    ],
    idea: 'Máš-li materiál navíc, **měň figury** (hlavně dámy) – soupeř ztratí protihru a tvoje převaha poroste. Pěšce naopak neměň.',
    arrows: [['e5', 'c5']],
    level: 1,
  },
  {
    id: 'vymena-dam-aktivni-dama',
    theme: 'vymeny',
    fen: '4r1k1/pp4pp/2n5/2Ppq3/8/P1PPB1Q1/6PP/5RK1 w - - 0 22',
    side: 'w',
    title: 'Dámy stojí proti sobě',
    question: 'Pozice z partie Smyslov–Botvinnik (zápas o titul mistra světa 1957). Bílý má pěšce navíc – i když zdvojeného – a černá dáma se postavila proti bílé. Vyměnit, nebo uhnout?',
    options: [
      {
        text: 'Dxe5 – vyměnit dámy, střelec proti jezdci s pěšcem navíc.',
        correct: true,
        first: 'Qxe5',
        why: 'Černá dáma ve středu je nejaktivnější černá figura: napadá pěšce c3 a c5 i střelce e3. Po výměně zůstane střelec proti jezdci, bílá věž má otevřený sloupec f a černý nemá žádnou protihru.',
      },
      {
        text: 'Sd4 – napadnout dámu střelcem.',
        correct: false,
        first: 'Bd4',
        why: 'Černý vymění dámy sám, ale výhodněji: po …Dxg3 hxg3 vnikne jeho věž na e2 a bílý má zdvojené pěšce i na sloupci g. Když už výměna přijde, proveď ji za svých podmínek.',
      },
      {
        text: 'Sf2 – ustoupit střelcem a dámy nechat.',
        correct: false,
        first: 'Bf2',
        why: 'Dáma sebere pěšce c3 a pěšec navíc je pryč. Černá dáma ve středu ovládá šachovnici – právě proto se měla vyměnit.',
      },
    ],
    idea: 'Soupeřovu **nejaktivnější figuru** se vyplatí vyměnit – zvlášť když máš pěšce navíc. Sleduj ale, kdo výměnu provede: braní může změnit pěšcovou strukturu.',
    arrows: [['g3', 'e5']],
    level: 2,
  },
];
