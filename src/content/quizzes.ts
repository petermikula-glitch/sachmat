// Kvízy na konec kapitol. Texty jsou původní, psané pro tuto aplikaci.
// `quiz`: čtenář hraje řešení na desce (SAN, sudé indexy hraje čtenář, liché soupeř).
// `choice`: otázka s výběrem odpovědi. Všechny pozice jsou ověřené enginem.
import type { Block } from './book';
import { PREHLED_QUIZ } from './book-extra3';

export const QUIZZES: Record<string, Block[]> = {
  'jak-trenovat': [
    {
      t: 'choice',
      question: 'Strážce pozornosti tě v partii zastavil. Co uděláš nejdřív?',
      options: [
        'Hned vezmu tah zpět a zahraju něco jiného.',
        'Zkusím sám najít, co jsem přehlédl.',
        'Strážce vypnu, jen mě zdržuje.',
      ],
      correct: 1,
      explanation: 'Nejvíc se naučíš, když chybu najdeš sám. Nápovědu si ukaž, až když ji opravdu nevidíš.',
    },
    {
      t: 'choice',
      question: 'Jak správně řešit úlohu?',
      options: [
        'Zkoušet tahy, dokud aplikace neřekne „správně“.',
        'Nejdřív propočítat celé řešení v hlavě, teprve potom táhnout.',
        'Zahrát první šach, který vidím.',
      ],
      correct: 1,
      explanation: 'Úloha vyřešená napoprvé a s propočtem trénuje představivost. Hádání trénuje jen hádání.',
    },
    {
      t: 'quiz',
      fen: '6k1/1r3ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
      question: 'Rozcvička: bílý na tahu dá mat jedním tahem. Nejdřív ho najdi v hlavě, pak táhni.',
      solution: ['Re8#'],
      explanation: 'Ve8 je mat na základní řadě – černého krále zamykají jeho vlastní pěšci f7, g7 a h7.',
    },
    {
      t: 'choice',
      question: 'Co je nejlepší udělat po partii?',
      options: [
        'Hned hrát další partii.',
        'Projít tahy označené ?, ?! a ?? a jednou větou si říct, proč chyba vznikla.',
        'Nic – hlavní je hrát co nejvíc.',
      ],
      correct: 1,
      explanation: 'Krátký rozbor je nejrychlejší cesta ke zlepšení. Chyba, kterou pochopíš, se ti tak snadno nezopakuje.',
    },
  ],

  pozornost: [
    {
      t: 'choice',
      fen: 'r2q1rk1/pp2bppp/2n1p3/8/2P3Q1/4PN2/PB3PPP/R4RK1 b - - 0 1',
      orientation: 'black',
      question: 'Černý na tahu. Co bílý hrozí?',
      options: ['Dxe6 a zisk pěšce', 'Dxg7 mat', 'Jg5 s útokem na h7'],
      correct: 1,
      explanation: 'Dáma g4 a střelec b2 míří z dálky na pole g7, které kryje jen král. Dxg7 by byl mat – černý musí hrozbu odrazit, nejlépe tahem …g6. Po …f6? by padl pěšec e6 se šachem.',
    },
    {
      t: 'quiz',
      fen: 'r5k1/p2q1p1p/6p1/8/4N3/8/P4PPP/2R3K1 w - - 0 1',
      question: 'Bílý na tahu. Jedna černá figura nemá žádnou ochranu. Využij to.',
      solution: ['Nf6+', 'Kg7', 'Nxd7'],
      explanation: 'Jf6+ je vidlička: šach králi a zároveň útok na nekrytou dámu d7. Nekryté figury padají.',
    },
    {
      t: 'choice',
      question: 'Který krok myšlenkového postupu je proti nepozornosti nejdůležitější?',
      options: [
        'Najít co nejvíc kandidátních tahů.',
        'Před tahem se podívat na pozici po svém tahu očima soupeře.',
        'Hrát rychle, aby zbyl čas na konec.',
      ],
      correct: 1,
      explanation: 'Kontrola před tahem odhalí, co jsi svým tahem pokazil: co přestalo být kryté a jaký šach, braní nebo hrozbu soupeř dostane.',
    },
    {
      t: 'choice',
      question: 'Kdy podle kapitoly vzniká nejvíc hrubých chyb?',
      options: [
        'V ostrých pozicích plných taktiky.',
        'V klidných pozicích a těsně po získání výhody.',
        'V zahájení, které znám z teorie.',
      ],
      correct: 1,
      explanation: 'Když se „nic neděje“ nebo když už vyhráváme, polevíme v pozornosti. Právě tehdy je potřeba zpomalit.',
    },
  ],

  zahajeni: [
    {
      t: 'quiz',
      moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1'],
      question: 'Černý právě sebral bílou dámu. Bílý na tahu dá mat ve dvou tazích.',
      solution: ['Bxf7+', 'Ke7', 'Nd5#'],
      explanation: 'Sxf7+ vyžene krále na e7 a Jd5 je mat: všechna pole kolem krále hlídají střelec f7 a jezdci e5 a d5.',
    },
    {
      t: 'choice',
      moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5'],
      question: 'Černý nechal střelce b4 napadeného pěšcem. Co má bílý hrát?',
      options: ['axb4 – vezmu střelce', 'Jxe5 – vyměním jezdce e5', 'h3 – udělám králi okénko'],
      correct: 1,
      explanation: 'Dar zadarmo bývá past. Černý hrozí Jd3 mat: pěšec e2 je svázaný dámou e7 a bílý král je obklopený vlastními figurami. Po axb4?? i h3?? přijde mat. Správně je Jxe5 Jxe5 a potom e3 – teprve když pole d3 hlídá střelec f1, dá se střelec vzít.',
    },
    {
      t: 'choice',
      moves: ['e4', 'e5', 'Bc4', 'Bc5', 'Nc3', 'Qh4'],
      question: 'Stejný útok z druhé strany: černá dáma a střelec míří na f2. Jak se má bílý bránit?',
      options: ['Jf3 – napadnu dámu', 'De2 – pokryji f2', 'd3 – vyvinu se'],
      correct: 1,
      explanation: 'Po Jf3?? i d3?? přijde Dxf2 mat. De2 kryje f2 podruhé, a až jezdec skočí na f3, černá dáma bude muset ustoupit a ztratí čas.',
    },
    {
      t: 'choice',
      question: 'Která zásada zahájení platí?',
      options: [
        'Vytáhni dámu brzy, ať soupeře ohrožuje.',
        'Vyviň lehké figury a udělej rošádu.',
        'Táhni hlavně okrajovými pěšci.',
      ],
      correct: 1,
      explanation: 'Jezdci a střelci patří do hry co nejdřív, král do bezpečí rošádou. Brzy vytažená dáma se stane terčem.',
    },
  ],

  taktika: [
    {
      t: 'quiz',
      fen: 'r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/4K2R w Kkq - 0 1',
      question: 'Bílý na tahu. Najdi vidličku.',
      solution: ['Nxc7+', 'Kd7', 'Nxa8'],
      explanation: 'Jxc7+ bere pěšce a napadá krále e8 i věž a8. Král musí ustoupit a věž padne.',
    },
    {
      t: 'quiz',
      fen: 'r7/8/8/3k4/8/8/4B1PP/6K1 w - - 0 1',
      question: 'Bílý na tahu vyhraje věž. Jak?',
      solution: ['Bf3+', 'Kc5', 'Bxa8'],
      explanation: 'Sf3+ je obrácená vazba: střelec šachuje krále a za ním na stejné diagonále stojí věž a8. Král uhne a věž padne.',
    },
    {
      t: 'quiz',
      fen: '3q2k1/5ppp/8/8/8/3B4/5PPP/3R2K1 w - - 0 1',
      question: 'Bílý na tahu. Za střelcem d3 stojí věž. Využij to.',
      solution: ['Bxh7+', 'Kxh7', 'Rxd8'],
      explanation: 'Odtažený útok: Sxh7+ dává šach a zároveň otevírá věži cestu na d8. Černý musí řešit šach a dáma je ztracená.',
    },
    {
      t: 'choice',
      fen: 'rnbk1b1r/pp3ppp/2p5/4q3/4n3/8/PPPB1PPP/2KR1BNR w - - 0 10',
      question: 'Bílý zahraje Sg5+. Jak se tomu úderu říká?',
      options: ['Vazba', 'Dvojšach (odtažený šach)', 'Obrácená vazba'],
      correct: 1,
      explanation: 'Střelec odtáhne ze sloupce d a šach dává on i věž d1. Proti dvojšachu nepomůže braní ani zakrytí – král musí ustoupit. Po Kc7 přijde Sd8 mat, po Ke8 Vd8 mat (partie Réti–Tartakower, 1910).',
    },
  ],

  maty: [
    {
      t: 'quiz',
      fen: 'r5rk/6pp/8/4N3/8/8/5PPP/6K1 w - - 0 1',
      question: 'Mat jedním tahem.',
      solution: ['Nf7#'],
      explanation: 'Jf7 je dušený mat: černý král je obklopený vlastními figurami (věž g8, pěšci g7 a h7) a šach jezdcem nejde zakrýt.',
    },
    {
      t: 'quiz',
      fen: 'r6k/6pp/5N2/8/8/8/6P1/6KR w - - 0 1',
      question: 'Mat jedním tahem: věž a jezdec spolupracují.',
      solution: ['Rxh7#'],
      explanation: 'Vxh7 je arabský mat. Věž kryje jezdec f6, který zároveň hlídá pole g8. Pole g7 blokuje černý pěšec.',
    },
    {
      t: 'quiz',
      fen: '5rk1/5pp1/8/6NQ/8/8/5PPP/6K1 w - - 0 1',
      question: 'Mat jedním tahem.',
      solution: ['Qh7#'],
      explanation: 'Dh7 je „polibek smrti“: dáma stojí těsně u krále a kryje ji jezdec g5. Pole f8 zabírá vlastní věž.',
    },
    {
      t: 'choice',
      question: 'Jak se nejlépe předem bránit matu na základní řadě?',
      options: [
        'Okénkem pro krále: h3 (černý h6), když je v pozici klid.',
        'Nechat dámu celou partii na základní řadě.',
        'Nedělat rošádu.',
      ],
      correct: 0,
      explanation: 'Jeden klidný tah pěšcem dá králi únikové pole a mat na základní řadě přestane hrozit.',
    },
  ],

  kombinace: [
    {
      t: 'quiz',
      fen: '4r1k1/p4ppp/1p3q2/n6Q/8/2N5/P4PPP/2R3K1 b - - 0 1',
      orientation: 'black',
      question: 'Černý na tahu. Jedna bílá figura musí krýt dvě věci najednou. Najdi kombinaci.',
      solution: ['Qxc3', 'Rxc3', 'Re1#'],
      explanation: 'Věž c1 kryje jezdce c3 i pole e1. Po Dxc3! nesmí brát: Vxc3 Ve1 je mat na základní řadě. Když nebere, je bílý o figuru slabší.',
    },
    {
      t: 'choice',
      question: 'Čím kombinace skoro vždy začíná?',
      options: ['Klidným tahem pěšcem', 'Šachem, braním nebo hrozbou', 'Výměnou dam'],
      correct: 1,
      explanation: 'Kombinace musí být vynucená. Soupeř má po šachu, braní nebo hrozbě málo možností, a tak se varianta dá propočítat.',
    },
    {
      t: 'choice',
      question: 'Který znak napovídá, že v pozici může být kombinace?',
      options: [
        'Soupeřova figura kryje dvě věci najednou.',
        'Obě strany mají stejně pěšců.',
        'Soupeř už udělal rošádu.',
      ],
      correct: 0,
      explanation: 'Přetížená figura nemůže splnit oba úkoly. Napadni jeden z nich a druhý zůstane bez ochrany.',
    },
    {
      t: 'choice',
      question: 'Propočítal jsi oběť a na konci varianty nevíš, co máš navíc. Co to znamená?',
      options: [
        'Oběť zahraju, nějak to dopadne.',
        'Kombinace pravděpodobně nefunguje – hledám dál.',
        'Soupeř to určitě neuvidí.',
      ],
      correct: 1,
      explanation: 'Na konci každé varianty musí být jasný zisk: mat, materiál nebo rozhodující útok. Když ho nevidíš, oběť je hazard.',
    },
  ],

  propocet: [
    {
      t: 'choice',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
      orientation: 'black',
      question: 'Kolikrát je teď černý pěšec e5 napadený a kolikrát krytý?',
      options: ['1× napadený, 1× krytý', '2× napadený, 1× krytý', '2× napadený, 2× krytý'],
      correct: 1,
      explanation: 'Napadá ho jezdec f3 a pěšec d4, kryje ho jen jezdec c6. Dva útočníci na jednoho obránce – proto černý nečeká a bere sám: 3…exd4.',
    },
    {
      t: 'choice',
      question: 'Vyměnil jsi věž za střelce a pěšce. Jak jsi dopadl podle hodnot figur?',
      options: ['Získal jsem 1 bod.', 'Vyrovnaně.', 'Ztratil jsem 1 bod.'],
      correct: 2,
      explanation: 'Věž má hodnotu 5, střelec 3 a pěšec 1. Dal jsi 5 a dostal 4 – pokud za to nemáš aktivitu nebo útok, je to ztráta.',
    },
    {
      t: 'quiz',
      fen: '4r1k1/5ppp/8/3Q4/8/1B6/5PPP/6K1 w - - 0 1',
      question: 'Bílý na tahu. Začni vynucujícím tahem a dej mat ve dvou.',
      solution: ['Qxf7+', 'Kh8', 'Qxe8#'],
      explanation: 'Dxf7+ je šach i braní zároveň – dámu kryje střelec b3 a černý má jedinou odpověď Kh8. Pak Dxe8 je mat na základní řadě.',
    },
    {
      t: 'choice',
      question: 'Co znamená hrát „šachy s nadějí“?',
      options: [
        'Hrát na výhru i v horší pozici.',
        'Počítat s tím, že soupeř zahraje to, co se mi hodí.',
        'Dávat co nejvíc šachů.',
      ],
      correct: 1,
      explanation: 'V propočtu vždy hledej nejsilnější odpověď soupeře, ideálně jeho šach, braní nebo hrozbu.',
    },
  ],

  strategie: [
    {
      t: 'choice',
      question: 'Kam patří věže?',
      options: ['Na otevřené sloupce a později na 7. řadu.', 'Do rohu, kde jsou v bezpečí.', 'Před vlastní pěšce.'],
      correct: 0,
      explanation: 'Věž potřebuje volné linie. Na otevřeném sloupci a na 7. řadě napadá pěšce a svírá soupeřova krále.',
    },
    {
      t: 'choice',
      moves: ['e4', 'e6', 'd4', 'd5', 'e5'],
      orientation: 'black',
      question: 'Který černý střelec je „špatný“?',
      options: ['Střelec c8', 'Střelec f8'],
      correct: 0,
      explanation: 'Černí pěšci e6 a d5 stojí na bílých polích, stejně jako střelec c8 – ten je proto zablokovaný. Střelec f8 má diagonály na černých polích volné.',
    },
    {
      t: 'choice',
      question: 'Nic nehrozí a nevíš, co hrát. Co je dobrá rada?',
      options: [
        'Zaútočit pěšci na krále.',
        'Najít nejhůř postavenou figuru a zlepšit ji.',
        'Vyměnit dámy.',
      ],
      correct: 1,
      explanation: 'Malá zlepšení se sčítají. Figura, která nic nedělá, je jako figura, kterou nemáš.',
    },
    {
      t: 'choice',
      question: 'Co je volný pěšec?',
      options: [
        'Pěšec, který ještě netáhl.',
        'Pěšec, před kterým – na jeho sloupci ani na sousedních sloupcích – nestojí žádný soupeřův pěšec.',
        'Pěšec, kterého nic nekryje.',
      ],
      correct: 1,
      explanation: 'Volného pěšce nemůže zastavit žádný soupeřův pěšec, jen figury. V koncovce je to často rozhodující výhoda.',
    },
  ],

  struktura: [
    {
      t: 'quiz',
      fen: '8/ppp5/8/PPP5/8/8/5k2/7K w - - 0 1',
      question: 'Bílý na tahu. Tři pěšci proti třem – a přesto jeden bílý projde. Jak?',
      solution: ['b6', 'axb6', 'c6', 'bxc6', 'a6'],
      explanation: 'Průlom b6! Po axb6 přijde c6! bxc6 a a6 – pěšce a už nikdo nezastaví. (Po 1…cxb6 rozhodne 2.a6! bxa6 3.c6.)',
    },
    {
      t: 'choice',
      fen: '6k1/pp3ppp/8/3p4/8/4P3/PP3PPP/6K1 w - - 0 1',
      question: 'Který černý pěšec je izolovaný?',
      options: ['a7', 'd5', 'f7'],
      correct: 1,
      explanation: 'Na sloupcích c a e nemá černý žádného pěšce, takže d5 mohou krýt jen figury. Pěšci a7 a f7 mají sousedy.',
    },
    {
      t: 'choice',
      fen: '3r2k1/pp3ppp/4b3/3p4/8/2N1P3/PP3PPP/3R2K1 w - - 0 1',
      question: 'Černý má izolovaného pěšce d5. Kam se proti němu nejlépe hodí bílý jezdec?',
      options: ['Na d4 (přes e2) – pole před pěšcem', 'Na a4 – na okraj', 'Na b1 – zpátky do obrany'],
      correct: 0,
      explanation: 'Pole d4 žádný černý pěšec nikdy nenapadne. Jezdec tam pěšce zablokuje a stojí aktivně ve středu. Pěšec d5 se už nepohne a zůstane terčem.',
    },
    {
      t: 'choice',
      question: 'Co je opěrný bod (silné pole)?',
      options: [
        'Pole, odkud tvou figuru soupeř nemůže vyhnat pěšcem.',
        'Pole, na kterém stojí tvůj král.',
        'Jakékoli pole ve středu.',
      ],
      correct: 0,
      explanation: 'Na opěrném bodě v soupeřově polovině vydrží figura (hlavně jezdec) celou partii a soupeře velmi omezuje.',
    },
  ],

  koncovky: [
    {
      t: 'quiz',
      fen: '8/8/8/4k3/8/8/4PK2/8 w - - 0 1',
      question: 'Bílý na tahu. Jediný tah vyhrává – najdi ho.',
      solution: ['Ke3'],
      explanation: 'Ke3! zaujme opozici: králové stojí proti sobě s jedním polem mezi sebou a černý musí ustoupit. Po Kf3? by opozici získal černý (…Kf5) a udržel remízu.',
    },
    {
      t: 'choice',
      fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1',
      question: 'Bílý je na tahu a hraje a5. Chytí černý král pěšce?',
      options: ['Ano', 'Ne'],
      correct: 1,
      explanation: 'Po a5 má čtverec pěšce rohy a5–d5–d8–a8. Černý král z f4 do něj jedním tahem nevstoupí, takže pěšce nedožene.',
    },
    {
      t: 'choice',
      fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1',
      question: 'Bílý na tahu. Který tah je pat?',
      options: ['Df8', 'Df7', 'Dh3'],
      correct: 1,
      explanation: 'Po Df7 není černý král v šachu, ale nemá žádný tah – to je pat a remíza. Df8 je naopak mat.',
    },
    {
      t: 'choice',
      question: 'Z šachovnice zmizely dámy. Co s králem?',
      options: ['Schovat ho za pěšce.', 'Poslat ho do středu.', 'Nechat ho na místě.'],
      correct: 1,
      explanation: 'V koncovce je král silná figura. Často rozhoduje, čí král je blíž k pěšcům.',
    },
  ],

  'prakticka-hra': [
    {
      t: 'choice',
      question: 'Máš vyhranou pozici. Jak hrát dál?',
      options: [
        'Rychle, ať to mám za sebou.',
        'Zpomalit, vyměňovat figury a hlídat bezpečnost.',
        'Brát všechny pěšce, které jdou.',
      ],
      correct: 1,
      explanation: 'Vyhraná pozice svádí k rychlým tahům. Výměny figur berou soupeři protišance a kontrola bezpečnosti chrání před zvratem.',
    },
    {
      t: 'choice',
      question: 'Prohráváš. Co pomáhá?',
      options: [
        'Komplikovat a hledat remízové zbraně (věčný šach, pat).',
        'Vyměnit co nejvíc figur.',
        'V duchu se vzdát a partii dohrát.',
      ],
      correct: 0,
      explanation: 'Soupeř, který vyhrává, často poleví. Hrozby a aktivní figury ho nutí přemýšlet a chybovat.',
    },
    {
      t: 'choice',
      question: 'Kdy si nechat nejvíc času na přemýšlení?',
      options: [
        'Na jasné tahy, třeba dobrání figury.',
        'Na kritické chvíle: nečekaný tah, otevírání pozice, oběť.',
        'Rovnoměrně na každý tah.',
      ],
      correct: 1,
      explanation: 'Jasné odpovědi hraj rychle (s krátkou kontrolou „Co hrozí?“) a ušetřený čas dej do rozhodujících okamžiků.',
    },
    {
      t: 'choice',
      question: 'Co udělat hned po prohrané partii?',
      options: [
        'Hned hrát odvetu.',
        'Dát si pauzu a najít v partii jednu hlavní chybu.',
        'Partii smazat a zapomenout na ni.',
      ],
      correct: 1,
      explanation: 'Partie „na odvetu“ se hrají ve spěchu. Jedna pochopená chyba má větší cenu než tři další prohry.',
    },
  ],

  italska: [
    {
      t: 'quiz',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7'],
      orientation: 'black',
      question: 'Bílý chamtivě sebral na e5 i na f7. Černý na tahu – potrestej to!',
      solution: ['Qxg2'],
      explanation: 'Dxg2 napadá věž h1 a připravuje Dxe4+ a Jf3 mat. Bílý ztratí věž, nebo dostane mat.',
    },
    {
      t: 'choice',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5'],
      orientation: 'black',
      question: 'Jak má černý pokračovat?',
      options: ['Jxd5 – vezmu pěšce zpět', 'Ja5 – napadnu střelce', 'Dxd5 – vezmu dámou'],
      correct: 1,
      explanation: 'Po 5…Jxd5? přijde 6.Jxf7! (smažená játra) nebo 6.d4 se silným útokem. Po 5…Ja5! získá černý tempo a za pěšce rychlý vývin.',
    },
    {
      t: 'choice',
      question: 'K čemu slouží tah c3 v Giuoco piano?',
      options: [
        'Připravuje d4, aby bílý mohl po výměně brát zpět pěšcem.',
        'Chrání krále před šachy.',
        'Otevírá dámě cestu na a4.',
      ],
      correct: 0,
      explanation: 'Pěšec c3 kryje pole d4. Po d4 exd4 cxd4 má bílý dva pěšce ve středu.',
    },
    {
      t: 'choice',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4'],
      orientation: 'black',
      question: 'Kam má ustoupit černý střelec c5?',
      options: ['Sb6', 'Sb4+', 'Se7'],
      correct: 1,
      explanation: 'Sb4+ ustoupí s tempem a po Sd2 Sxd2+ přijde protiúder …d5. Po Sb6? nebo Se7? zahraje bílý d5 nebo e5 a jeho pěšci vyženou černé figury.',
    },
  ],

  'londynsky-system': [
    {
      t: 'quiz',
      moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Qb6', 'Nc3', 'Qxb2'],
      question: 'Černý sebral pěšce b2. Bílý na tahu – najdi nejsilnější tah.',
      solution: ['Nxd5'],
      explanation: 'Jxd5! bere pěšce a hrozí Jc7+ s vidličkou na krále a věž. Černá dáma je daleko od boje a bílý má obrovský náskok ve vývinu.',
    },
    {
      t: 'choice',
      moves: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Nc6', 'c3', 'Qb6'],
      question: 'Černá dáma napadá b2. Jaká je nejjednodušší dobrá odpověď?',
      options: ['Db3 – kryji b2 a nabízím výměnu dam', 'Sc7 – napadnu dámu', 'e4 – otevřu střed'],
      correct: 0,
      explanation: 'Db3 kryje pěšce a pozice zůstane pevná. Sc7? prohraje střelce (Dxc7) a po e4? padne pěšec b2 nebo d4.',
    },
    {
      t: 'choice',
      question: 'Proč bílý v Londýně hraje Sf4 dřív než e3?',
      options: [
        'Aby střelec nezůstal zavřený za pěšcem e3.',
        'Aby mohl dřív udělat rošádu.',
        'Protože e3 je špatný tah.',
      ],
      correct: 0,
      explanation: 'Po e3 by střelec c1 už nemohl ven. Takhle stojí aktivně před pěšcovým řetězem.',
    },
    {
      t: 'choice',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Nh5'],
      question: 'Jezdec h5 napadl střelce f4. Který tah je dobrý?',
      options: ['Sg5 – napadnu dámu d8', 'Sc7 – napadnu dámu', 'g4 – napadnu jezdce'],
      correct: 0,
      explanation: 'Sg5 ustoupí s tempem, protože pole e7 je prázdné. Sc7? prohraje střelce a g4? po …Jxf4 exf4 oslabí bílého krále.',
    },
  ],

  'obrana-e4': [
    {
      t: 'quiz',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4'],
      orientation: 'black',
      question: 'Bílý vzal dámou na d4. Černý na tahu – připrav past na střelce b3.',
      solution: ['c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7'],
      explanation: 'c5! zažene dámu, Se6 a Sd7 odrazí její útoky na věž a8 a pak přijde …c4 – střelec b3 nemá kam ustoupit (Noemova archa).',
    },
    {
      t: 'quiz',
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6'],
      question: 'Černý zahrál 5…Jgf6?? Bílý na tahu dá mat.',
      solution: ['Nd6#'],
      explanation: 'Jd6 je dušený mat: pěšec e7 je svázaný dámou e2 a nesmí jezdce vzít, král nemá žádné volné pole.',
    },
    {
      t: 'choice',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'Nxe5'],
      orientation: 'black',
      question: 'Bílý sebral pěšce e5. Co hraje černý?',
      options: ['Dd4 – dvojí úder na jezdce a pěšce e4', 'f6 – napadnu jezdce', 'Jf6 – vyvinu se'],
      correct: 0,
      explanation: 'Dd4 napadá jezdce e5 i pěšce e4 a černý pěšce získá zpět. Po f6? ustoupí bílý jezdcem na f3, zůstane o pěšce víc a černý si navíc oslabil krále.',
    },
    {
      t: 'choice',
      question: 'Jaká je hlavní myšlenka obrany Caro-Kann?',
      options: [
        'Vyvést střelce c8 ven dřív, než zahraji …e6.',
        'Co nejdřív vytáhnout dámu.',
        'Útočit pěšci g a h.',
      ],
      correct: 0,
      explanation: 'Po …e6 by střelec c8 zůstal zavřený. Proto nejdřív …Sf5 (nebo …Sg4) a teprve potom …e6.',
    },
  ],

  'obrana-d4': [
    {
      t: 'quiz',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'],
      orientation: 'black',
      question: 'Bílý sebral pěšce d5 jezdcem. Černý na tahu – potrestej to.',
      solution: ['Nxd5', 'Bxd8', 'Bb4+'],
      explanation: 'Jxd5! obětuje dámu jen naoko: po Sxd8 přijde Sb4+ a bílý musí dámu vrátit (Dd2 Sxd2+ Kxd2 Kxd8). Černý vyhraje figuru.',
    },
    {
      t: 'quiz',
      moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5'],
      question: 'Černý se snaží udržet pěšce c4. Bílý na tahu – jak to potrestat?',
      solution: ['Qf3'],
      explanation: 'Df3! napadá věž a8 po dlouhé diagonále. Po …Jc6 přijde Dxc6+ a černý ztratí figuru.',
    },
    {
      t: 'choice',
      question: 'Jaký plán je pro černého proti londýnskému systému osvědčený?',
      options: [
        '…c5, …Jc6 a …Db6 – tlak na d4 a b2.',
        '…h5 a …g5 – útok pěšci na krále.',
        '…a5 a …a4 – zisk prostoru.',
      ],
      correct: 0,
      explanation: 'Po Sf4 nikdo nekryje b2 a pěšec d4 je hlavní opora bílé pozice. Proto tam černý tlačí.',
    },
    {
      t: 'choice',
      question: 'Co je hlavní starostí černého v odmítnutém dámském gambitu?',
      options: ['Zavřený střelec c8.', 'Slabý král.', 'Izolovaný pěšec d5.'],
      correct: 0,
      explanation: 'Pěšec e6 zavírá střelce c8. Černý ho uvolní tahy …b6 a …Sb7, nebo po …dxc4 a …e5.',
    },
  ],

  'vezove-koncovky': [
    {
      t: 'quiz',
      fen: 'R7/P4k2/8/8/8/8/r7/6K1 w - - 0 1',
      question: 'Černý král stojí na f7, a ne na g7 či h7. Bílý na tahu vyhraje – jak?',
      solution: ['Rh8', 'Rxa7', 'Rh7+', 'Ke6', 'Rxa7'],
      explanation: 'Vh8! hrozí proměnou a8. Když černý vezme Vxa7, přijde Vh7+ a po ústupu krále bílý sebere věž a7 po 7. řadě.',
    },
    {
      t: 'choice',
      fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1',
      question: 'Lucenova pozice o dva sloupce vedle. Jak bílý vyhraje?',
      options: [
        'Vf4 – postaví most: věž na 4. řadě později zakryje šachy.',
        'Vf8 – zažene černého krále.',
        'Vc1 – nabídne výměnu věží.',
      ],
      correct: 0,
      explanation: 'Myšlenka je stejná na každém sloupci: po Vf4 vyleze bílý král přes e7 ven, a když dojdou šachy, věž se postaví mezi krále a černou věž. Vf8? věž prostě ztratí (…Kxf8 a je z toho pat), po Vc1?? Vxc1 je výhra pryč – bílý už zachrání jen remízu (Ke7!).',
    },
    {
      t: 'choice',
      question: 'Kde má stát věž obránce ve Philidorově pozici, dokud pěšec nepostoupí?',
      options: [
        'Na třetí řadě od vlastního okraje (černý: 6. řada).',
        'Pasivně na základní řadě.',
        'Za útočníkovým králem.',
      ],
      correct: 0,
      explanation: 'Věž na třetí řadě nepustí soupeřova krále dopředu. Až pěšec postoupí, jde věž dolů a šachuje zezadu.',
    },
    {
      t: 'choice',
      question: 'Kam patří věž podle Tarraschova pravidla?',
      options: ['Před volného pěšce.', 'Za volného pěšce – vlastního i soupeřova.', 'Vedle volného pěšce.'],
      correct: 1,
      explanation: 'Za pěšcem je věž s každým jeho krokem aktivnější. Před pěšcem jen pasivně blokuje.',
    },
  ],

  'plany-stredni-hry': [
    {
      t: 'choice',
      moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2'],
      orientation: 'black',
      question: 'Caro-Kann, postupová varianta. Kam má černý v této struktuře mířit svou hru?',
      options: [
        'Na královské křídlo, kde má bílý víc prostoru.',
        'Na základnu bílého řetězu – pěšce d4 (tahem …c5).',
        'Figurami zepředu na pěšce e5.',
      ],
      correct: 1,
      explanation: 'Stejná struktura jako ve francouzské obraně, stejný plán: pěšcový řetěz se napadá u základny. Pěšec d4 drží celý řetěz, proto přijde …c5, …Jc6 a …Db6.',
    },
    {
      t: 'choice',
      question: 'Co je minoritní útok?',
      options: [
        'Útok menšiny pěšců proti většině s cílem vytvořit slabinu.',
        'Útok lehkými figurami na krále.',
        'Útok s materiální nevýhodou.',
      ],
      correct: 0,
      explanation: 'Typicky bílý se dvěma pěšci (a, b) proti třem černým (a, b, c) táhne b4–b5 a po výměně vznikne slabý pěšec c6.',
    },
    {
      t: 'choice',
      moves: ['d4', 'd5', 'e3', 'Nf6', 'Bd3', 'c5', 'c3', 'Nc6', 'f4'],
      orientation: 'black',
      question: 'Bílý postavil pěšce d4, e3 a f4 (sestava Stonewall). Které pole je teď díra v jeho táboře?',
      options: ['e4 – bílý pěšec ho už nikdy nepokryje.', 'e5 – stojí před pěšcem e3.', 'c4 – je blízko středu.'],
      correct: 0,
      explanation: 'Pěšci d a f už pole e4 minuli, takže ho žádný bílý pěšec nenapadne. Černý jezdec tam najde opěrný bod. Pole e5 naopak bílý pevně drží pěšci d4 a f4. Díry vznikají tam, kde pěšci postoupili vedle sebe.',
    },
    {
      t: 'choice',
      question: 'Nevíš, co hrát. Která otázka ti nejspíš pomůže najít plán?',
      options: ['Která moje figura je nejhorší?', 'Kolik času zbývá soupeři?', 'Jak dlouho už hrajeme?'],
      correct: 0,
      explanation: 'Zlepšení nejhorší figury je skoro vždy rozumný plán – a často vede k dalším nápadům.',
    },
  ],

  'utok-na-krale': [
    {
      t: 'quiz',
      fen: 'rnbq1rk1/pp1n1ppp/4p3/2ppP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1',
      question: 'Bílý na tahu. Ověř podmínky: střelec míří na h7, jezdec může na g5, dáma na h5 a černý nemá jezdce na f6. Zaútoč!',
      solution: ['Bxh7+', 'Kxh7', 'Ng5+'],
      explanation: 'Řecký dar: Sxh7+ Kxh7 Jg5+. Po Kg8 přijde Dh5 s hrozbou matu na h7 a černý musí dát dámu za jezdce. Po Kg6 rozhodne h4 s hrozbou h5+, po Kh6 odtažený šach Jxf7+ sebere dámu.',
    },
    {
      t: 'choice',
      question: 'Králové stojí na opačných křídlech. Co obvykle platí?',
      options: [
        'Je to závod – pěšcová bouře a rychlost rozhodují.',
        'Útočit pěšci je chyba.',
        'Nejdřív je třeba vyměnit dámy.',
      ],
      correct: 0,
      explanation: 'Pěšci před vlastním králem nejsou na druhém křídle potřeba, a tak mohou jít do útoku. Kdo otevře linie první, obvykle vyhraje.',
    },
    {
      t: 'choice',
      question: 'Kdy útok na krále obvykle nemá smysl?',
      options: [
        'Když soupeř může udeřit ve středu a u jeho krále je víc obránců než mých útočníků.',
        'Když má soupeř rošádu.',
        'Když mám vyvinuté všechny figury.',
      ],
      correct: 0,
      explanation: 'Útok potřebuje převahu u krále a klidný střed. Jinak soupeř odpoví protiúderem a tvůj král zůstane oslabený.',
    },
    {
      t: 'choice',
      fen: 'r1bq1rk1/pp1nbppp/2n1p3/2ppP3/3P4/2PB1N2/PP3PPP/RNBQ1RK1 w - - 0 1',
      question: 'Bílý zvažuje řecký dar Sxh7+. Vyplatí se tady?',
      options: [
        'Ano – po Kxh7 Jg5+ přijde Dh5 a mat.',
        'Ne – jezdce na g5 sebere střelec e7.',
        'Ano – černý střelce na h7 vzít nesmí.',
      ],
      correct: 1,
      explanation: 'Jedna podmínka chybí: pole g5 hlídá střelec e7. Po Sxh7+? Kxh7 Jg5+ Sxg5 útok končí a bílý zůstane nejméně o figuru slabší. Před každou obětí si podmínky projdi jednu po druhé.',
    },
  ],
  'prehled-zahajeni': PREHLED_QUIZ,
};
