// Další kapitoly knížky (v0.6). Texty jsou původní, psané pro tuto aplikaci.
// Tahy v `moves` a `line` jsou v anglické notaci kvůli chess.js, v aplikaci se zobrazují česky.
import type { Chapter } from './book';

export const ZAHAJENI: Chapter = {
  id: 'zahajeni',
  title: 'Zahájení: zásady a nejčastější pasti',
  lead: 'Nemusíš se učit varianty nazpaměť. Stačí pět zásad a znát pár pastí, do kterých se padá nejčastěji.',
  minutes: 9,
  blocks: [
    {
      t: 'p',
      text: 'V zahájení se rozhoduje o tom, jestli budeš mít figury ve hře dřív než soupeř. Hráči, kteří se naučí dlouhé varianty, ale nerozumí jejich smyslu, se ztratí hned, jak soupeř zahraje něco jiného. Proto nejdřív **zásady**, varianty až mnohem později.',
    },
    { t: 'h', text: 'Pět zásad' },
    {
      t: 'list',
      ordered: true,
      items: [
        '**Střed.** Pěšci na e4 a d4 (nebo e5 a d5) zabírají prostor a dávají figurám pole.',
        '**Vývin.** Nejdřív jezdce, potom střelce. Každým tahem přiveď do hry novou figuru.',
        '**Rošáda.** Schovej krále, obvykle do 10. tahu. Král uprostřed je terč.',
        '**Netahej dvakrát stejnou figurou**, pokud k tomu nemáš dobrý důvod (braní, hrozba).',
        '**Dámu nevyváděj brzy.** Soupeř ji bude honit a s každým útokem na ni vyvine další figuru.',
      ],
    },
    {
      t: 'tip',
      text: 'Po každém tahu soupeře v zahájení se zeptej: *Co hrozí?* Většina krátkých partií neskončí kvůli špatnému zahájení, ale kvůli přehlédnuté hrozbě na f7 (u bílého f2).',
    },
    { t: 'h', text: 'Past 1: útok na f7 (školácký mat)' },
    {
      t: 'p',
      text: 'Pole f7 hlídá na začátku partie jen černý král. Když na něj zamíří dáma a střelec zároveň, stačí jedna nepozornost.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'],
      line: ['Nf6', 'Qxf7#'],
      arrows: [
        ['h5', 'f7', 'red'],
        ['c4', 'f7', 'red'],
      ],
      caption: 'Dáma a střelec míří na f7. Jf6?? napadne dámu, ale nebrání – Dxf7 je mat.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'],
      line: ['g6', 'Qf3', 'Nf6'],
      arrows: [['g7', 'g6', 'green']],
      caption: 'Správná obrana: g6 zažene dámu. Když se vrátí na f3 a znovu míří na f7, kryje ho Jf6. Černý vyvíjí a bílá dáma ztratila čas.',
      play: true,
    },
    { t: 'h', text: 'Past 2: vazba, která není vazba' },
    {
      t: 'p',
      text: 'Vazba jezdce k dámě (ne ke králi) není absolutní. Jezdec se smí pohnout, i když za ním stojí dáma – a když tím dá mat, na dámě nezáleží. Takhle vypadá jedna z nejstarších pastí:',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6'],
      line: ['Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
      arrows: [
        ['f3', 'e5', 'green'],
        ['g4', 'd1', 'red'],
      ],
      caption: 'Jxe5! „Pustí“ dámu. Po Sxd1 přijde Sxf7+ Ke7 a Jd5 mat. Černý měl místo braní dámy zahrát dxe5 a byl by jen o pěšce slabší.',
    },
    {
      t: 'tip',
      text: 'Ponaučení pro obě strany: **před každým braním se podívej, co soupeř chystá**. Velký zisk, který přijde příliš snadno, bývá past.',
    },
    { t: 'h', text: 'Co hrát' },
    {
      t: 'p',
      text: 'Bílými zkus 1.e4 a pak Jf3, Sc4 nebo Sb5, rošádu a d3/d4. Černými proti 1.e4 odpovídej 1…e5 a vyvíjej se podobně. Proti 1.d4 hraj 1…d5 a Jf6. Je to jednoduché, ale zdravé – a hlavně se tak v partiích naučíš, *proč* se hraje to, co se hraje.',
    },
    { t: 'go', label: 'Zahrát partii s trenérem', to: '/hra' },
  ],
};

export const MATY: Chapter = {
  id: 'maty',
  title: 'Matové obrazce',
  lead: 'Mat se dá skoro vždy poskládat z několika známých obrazců. Kdo je pozná, najde mat i v zamotané pozici.',
  minutes: 8,
  blocks: [
    {
      t: 'p',
      text: 'Silní hráči nepočítají každý mat od nuly. Vidí na šachovnici **obrazec**, který už znají, a teprve potom ověří, jestli opravdu funguje. Tady je pět nejdůležitějších.',
    },
    { t: 'h', text: 'Mat na základní řadě' },
    {
      t: 'p',
      text: 'Král za třemi vlastními pěšci nemá kam utéct. Stačí věž nebo dáma na základní řadě. Je to nejčastější mat v partiích začátečníků i pokročilých – na obou stranách šachovnice.',
    },
    {
      t: 'board',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      line: ['Rd8#'],
      arrows: [['d1', 'd8', 'green']],
      caption: 'Vd8 je mat. Černý král je uvězněný vlastními pěšci.',
    },
    {
      t: 'tip',
      text: 'Obrana je jednoduchá: když je klid, zahraj h3 (černý h6). Král dostane „okénko“. Před každým tahem věží pryč ze základní řady se ujisti, že ti tam nehrozí mat.',
    },
    { t: 'h', text: 'Polibek smrti' },
    {
      t: 'p',
      text: 'Dáma těsně u krále, krytá jinou figurou (tady pěšcem). Král ji nemůže vzít, protože by vstoupil do šachu.',
    },
    {
      t: 'board',
      fen: '6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1',
      line: ['Qg7#'],
      arrows: [
        ['h6', 'g7', 'green'],
        ['f6', 'g7', 'yellow'],
      ],
      caption: 'Dg7 mat – dámu kryje pěšec f6.',
    },
    { t: 'h', text: 'Dušený mat' },
    {
      t: 'p',
      text: 'Král je obklopený vlastními figurami a mat dá jezdec, kterého nejde zablokovat. Typicky v rohu: král h8, věž g8, pěšci g7 a h7.',
    },
    {
      t: 'board',
      fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
      line: ['Nf7#'],
      arrows: [['g5', 'f7', 'green']],
      caption: 'Jf7 mat. Všechna pole kolem krále jsou obsazená jeho vlastními figurami.',
    },
    { t: 'h', text: 'Arabský mat' },
    {
      t: 'p',
      text: 'Věž a jezdec spolupracují: jezdec kryje věž a zároveň hlídá úniková pole.',
    },
    {
      t: 'board',
      fen: '7k/1R6/5N2/8/8/8/8/6K1 w - - 0 1',
      line: ['Rh7#'],
      arrows: [
        ['b7', 'h7', 'green'],
        ['f6', 'h7', 'yellow'],
      ],
      caption: 'Vh7 mat. Jezdec f6 kryje věž i pole g8, věž hlídá g7.',
    },
    { t: 'h', text: 'Mat dvěma věžemi („schody“)' },
    {
      t: 'p',
      text: 'Věže se střídají: jedna hlídá řadu, druhá dává šach o řadu dál. Král je zatlačený na okraj. Funguje i s dámou a věží.',
    },
    {
      t: 'board',
      fen: '7K/8/3k4/8/8/8/7R/6R1 w - - 0 1',
      line: ['Rg6+', 'Kc5', 'Rh5+', 'Kb4', 'Rg4+', 'Kb3', 'Rh3+', 'Kb2', 'Rg2+', 'Kb1', 'Rh1#'],
      arrows: [
        ['g1', 'g6', 'green'],
        ['h2', 'h5', 'green'],
      ],
      caption: 'Věže se střídají a král couvá až na okraj. Věže drž daleko od krále, aby je nemohl sebrat. Přehraj si to a pak zkus mat sám proti trenérovi.',
      play: true,
    },
    { t: 'go', label: 'Trénovat maty v úlohách', to: '/ulohy' },
  ],
};

export const KOMBINACE: Chapter = {
  id: 'kombinace',
  title: 'Kombinace: když se oběť vyplatí',
  lead: 'Oběť není hazard, ale výpočet. Jak poznat, že v pozici je kombinace, a jak ji najít.',
  minutes: 10,
  blocks: [
    {
      t: 'p',
      text: '**Kombinace** je vynucená řada tahů, často s obětí, která vede k zisku materiálu nebo k matu. Slovo „vynucená“ je důležité: soupeř musí mít co nejméně možností. Proto kombinace skoro vždy začínají **šachem, braním nebo hrozbou**.',
    },
    { t: 'h', text: 'Kdy hledat kombinaci' },
    {
      t: 'list',
      items: [
        'Soupeřův král je **bez ochrany** nebo bez únikových polí.',
        'Soupeřova figura je **nekrytá** (visí) nebo krytá jen jednou figurou.',
        'Soupeřova figura **kryje dvě věci** najednou (je přetížená).',
        'Tvoje figury míří na stejné místo – **sbíhají se** u krále.',
      ],
    },
    {
      t: 'tip',
      text: 'Když vidíš některý z těchto znaků, dej si minutu navíc a projdi **všechny šachy a všechna braní**, i ta, která vypadají nesmyslně.',
    },
    { t: 'h', text: 'Odstranění obránce' },
    {
      t: 'p',
      text: 'Když soupeřovu důležitou figuru nebo pole hlídá jen jedna figura, sebereš ji – klidně i za cenu materiálu – a cíl zůstane bez ochrany.',
    },
    {
      t: 'board',
      fen: 'r1b2rk1/ppp1qppp/5n2/6N1/8/3Q3P/PB3PP1/R4RK1 w - - 0 1',
      line: ['Bxf6', 'Qxf6', 'Qxh7#'],
      arrows: [
        ['b2', 'f6', 'green'],
        ['d3', 'h7', 'red'],
        ['g5', 'h7', 'yellow'],
      ],
      caption: 'Jezdec f6 je jediný obránce pole h7. Sxf6! ho odstraní a po Dxf6 přijde Dxh7 mat (dámu kryje jezdec g5).',
    },
    { t: 'h', text: 'Oběť na základní řadě' },
    {
      t: 'p',
      text: 'Obětí donutíš soupeřovu figuru vstoupit na pole, kde překáží nebo kde ji jiná tvoje figura sebere s matem.',
    },
    {
      t: 'board',
      fen: '3rr1k1/5ppp/1q6/8/8/8/4QPPP/4R1K1 w - - 0 1',
      line: ['Qxe8+', 'Rxe8', 'Rxe8#'],
      arrows: [
        ['e2', 'e8', 'green'],
        ['e1', 'e8', 'yellow'],
      ],
      caption: 'Dxe8+! Věž d8 musí brát a věž e1 dá mat na základní řadě. Dáma za věž – a partie je u konce.',
    },
    { t: 'h', text: 'Přetížená figura' },
    {
      t: 'p',
      text: 'Figura, která hlídá dvě věci, nemůže splnit obě úlohy. Napadni jednu z nich – po braní zůstane druhá bez ochrany.',
    },
    {
      t: 'board',
      fen: '2r3k1/5ppp/2n5/8/7q/5Q1P/5PP1/1B2R1K1 w - - 0 1',
      line: ['Qxc6', 'Rxc6', 'Re8#'],
      arrows: [
        ['f3', 'c6', 'green'],
        ['e1', 'e8', 'yellow'],
      ],
      caption: 'Věž c8 hlídá jezdce c6 i základní řadu. Dxc6! Když věž bere, Ve8 je mat. Když nebere, je černý o jezdce slabší.',
    },
    { t: 'h', text: 'Tichý tah' },
    {
      t: 'p',
      text: 'Ne každá kombinace začíná šachem. **Tichý tah** nic nebere ani nešachuje, ale vytvoří hrozbu, proti které není obrana. Hledej ho, když je soupeřův král v síti a žádný šach nefunguje.',
    },
    {
      t: 'board',
      fen: '2r3k1/5p1p/3p1Pp1/4P3/q7/8/3Q2PP/5RK1 w - - 0 1',
      line: ['Qh6', 'Qd4+', 'Kh1', 'Qxe5', 'Qg7#'],
      arrows: [
        ['d2', 'h6', 'green'],
        ['h6', 'g7', 'red'],
      ],
      caption: 'Dh6! Žádný šach, žádné braní – ale hrozí Dg7 mat (dámu kryje pěšec f6) a černý proti tomu nemá obranu. Šach …Dd4+ mat jen o tah oddálí.',
    },
    { t: 'h', text: 'Přerušení' },
    {
      t: 'p',
      text: 'Obránce často kryje figuru nebo pole **na dálku** – po sloupci, řadě nebo diagonále. Když na tu linii postavíš svou figuru (nejlépe se šachem nebo jinou hrozbou), spojení se přeruší a cíl zůstane bez ochrany.',
    },
    {
      t: 'board',
      fen: '3rk3/pp3ppp/8/n7/3bN3/B7/PP3PPP/3R2K1 w - - 0 1',
      line: ['Nd6+', 'Ke7', 'Rxd4'],
      arrows: [
        ['e4', 'd6', 'green'],
        ['d8', 'd4', 'red'],
        ['d1', 'd4', 'yellow'],
      ],
      caption: 'Střelce d4 kryje jen věž d8. Jd6+! dává šach a zároveň se postaví mezi věž a střelce. Po ústupu krále bere bílý Vxd4. Když černý vezme …Vxd6, po Sxd6 ztratí kvalitu.',
    },
    { t: 'h', text: 'Uvolnění pole' },
    {
      t: 'p',
      text: 'Někdy by mat nebo vidlička fungovaly, jen na potřebném poli stojí **tvoje vlastní figura**. Řešení: uhni s ní tak, aby soupeř neměl čas – šachem, braním nebo obětí.',
    },
    {
      t: 'board',
      fen: '5r1k/5ppB/1q6/7Q/8/8/5PPP/6K1 w - - 0 1',
      line: ['Bg6+', 'Kg8', 'Qh7#'],
      arrows: [
        ['h7', 'g6', 'green'],
        ['h5', 'h7', 'yellow'],
      ],
      caption: 'Dáma by dala mat na h7, ale stojí tam vlastní střelec. Sg6+! pole uvolní odtaženým šachem (pěšec f7 střelce vzít nestihne) a po Kg8 přijde Dh7 mat – dámu kryje střelec g6.',
    },
    { t: 'h', text: 'Jak kombinaci propočítat' },
    {
      t: 'list',
      ordered: true,
      items: [
        'Najdi **cíl**: mat, nekrytou figuru, přetíženého obránce.',
        'Vyjmenuj **vynucené tahy**: šachy, braní, hrozby.',
        'Po každém svém tahu najdi **všechny** soupeřovy odpovědi, ne jen tu, kterou chceš.',
        'Na konci varianty si řekni, **co máš navíc**. Když nevíš, kombinace pravděpodobně nefunguje.',
      ],
    },
    { t: 'go', label: 'Úlohy na kombinace', to: '/ulohy' },
  ],
};

export const STRUKTURA: Chapter = {
  id: 'struktura',
  title: 'Pěšci a slabá pole',
  lead: 'Pěšci se nevracejí. Proto jejich rozestavění určuje, kam patří figury a jaký plán zvolit.',
  minutes: 8,
  blocks: [
    {
      t: 'p',
      text: 'Figury se dají přestavit, pěšci ne. **Pěšcová struktura** proto říká, kde jsou slabiny na obou stranách a kam patří tvoje figury. Pár pojmů ti pomůže najít plán i v pozici bez taktiky.',
    },
    { t: 'h', text: 'Volný pěšec' },
    {
      t: 'p',
      text: 'Pěšec, před kterým – na jeho sloupci ani na sousedních sloupcích – nestojí žádný soupeřův pěšec. Čím blíž je k proměně, tím víc soupeřových sil váže. Pravidlo: **volný pěšec musí jít dopředu**, a figura, která ho blokuje, by měla být co nejméně cenná (soupeř ideálně blokuje jezdcem).',
    },
    {
      t: 'board',
      fen: '7k/6p1/7p/3P4/8/8/5PPP/6K1 w - - 0 1',
      line: ['d6', 'Kg8', 'd7', 'Kf7', 'd8=Q'],
      arrows: [['d5', 'd8', 'green']],
      caption: 'Pěšec d5 je volný a černý král ho nestihne dohnat (pravidlo čtverce). Ve skutečných partiích se o volné pěšce bojuje celou koncovku.',
    },
    { t: 'h', text: 'Izolovaný a zdvojený pěšec' },
    {
      t: 'p',
      text: '**Izolovaný pěšec** nemá na sousedních sloupcích žádného vlastního pěšce, takže ho mohou krýt jen figury. Pole před ním je ideální pro soupeřova jezdce. **Zdvojení pěšci** (dva na stejném sloupci) se navzájem nekryjí a jsou pomalí. Obojí je slabina – ale ne vždy rozhodující: často za ni dostaneš otevřený sloupec nebo aktivní figury.',
    },
    {
      t: 'board',
      fen: '2r3k1/pp3ppp/4pn2/8/3P4/2N5/PP3PPP/2R3K1 w - - 0 1',
      marks: ['d4', 'd5'],
      caption: 'Bílý pěšec d4 je izolovaný. Pole d5 před ním je pro černého jezdce výborné místo – pěšec ho odtud nikdy nevyžene.',
    },
    { t: 'h', text: 'Silné pole (opěrný bod)' },
    {
      t: 'p',
      text: 'Pole, odkud tvou figuru soupeř nemůže vyhnat pěšcem, je **opěrný bod**. Jezdec na opěrném bodě hluboko v soupeřově táboře má někdy cenu věže. Když hledáš plán, zeptej se: *Kde je díra v soupeřových pěšcích a jak tam dostanu jezdce?*',
    },
    {
      t: 'board',
      fen: '2rb1rk1/pp3ppp/3p4/3Np3/4P3/8/PPP2PPP/2KR3R w - - 0 1',
      marks: ['d5'],
      caption: 'Jezdec d5 stojí na opěrném bodě: černí pěšci c a e už ho nevyženou. Kryje ho pěšec e4 a odtud útočí na c7, e7, f6 i b6. Černý střelec d8 proti němu jen pasivně hlídá.',
    },
    { t: 'h', text: 'Pravidla pro pěšce' },
    {
      t: 'list',
      items: [
        'Netahej pěšci před rošádou bez důvodu – každý tah tam je díra navždy.',
        'Útoč pěšci tam, kde máš **víc prostoru** nebo kde máš pěšcovou **převahu**.',
        'Proti izolovanému pěšci: **blokuj** pole před ním a vyměňuj figury, v koncovce bývá slabý.',
        'Když máš pěšcovou převahu na křídle (3 proti 2), vytvoř z ní **volného pěšce**.',
      ],
    },
  ],
};

export const PRAKTICKA: Chapter = {
  id: 'prakticka-hra',
  title: 'Praktická hra: čas, nervy a horší pozice',
  lead: 'Partie se prohrávají i v hlavě. Jak hrát, když vedeš, když prohráváš a když se ti nedaří.',
  minutes: 6,
  blocks: [
    {
      t: 'p',
      text: 'Šachy nejsou jen výpočet. Velká část chyb vzniká, protože jsme unavení, rozladění nebo příliš sebejistí. Tahle kapitola je o tom, jak takové chyby omezit.',
    },
    { t: 'h', text: 'Když vedeš' },
    {
      t: 'list',
      items: [
        '**Zpomal.** Vyhraná pozice svádí k rychlým tahům. Přitom právě teď stačí jedna nepozornost.',
        '**Vyměňuj figury**, ne pěšce. Čím méně soupeřových figur, tím méně protišancí.',
        '**Nejdřív bezpečnost, potom zisk.** Než sebereš dalšího pěšce, zkontroluj, jestli tvůj král nebo základní řada nejsou v ohrožení.',
      ],
    },
    { t: 'h', text: 'Když prohráváš' },
    {
      t: 'list',
      items: [
        '**Nevzdávej se v duchu.** Soupeři, kteří vyhrávají, často polevují.',
        '**Komplikuj.** Hledej tahy, kde musí soupeř přemýšlet: hrozby, aktivní figury, útok na krále.',
        '**Hledej remízové zbraně:** věčný šach, pat, koncovky s nestejnopolnými střelci.',
      ],
    },
    {
      t: 'tip',
      text: 'Obranu horší pozice si můžeš vyzkoušet: u diagramů v knížce klepni na „Zahrát si tuto pozici s trenérem“, nebo v rozboru partie na „Zahrát si tuto pozici znovu“, a zkus pozici udržet proti počítači.',
    },
    { t: 'h', text: 'Čas na přemýšlení' },
    {
      t: 'p',
      text: 'Nejvíc času si nech na **kritické chvíle**: když soupeř udělá nečekaný tah, když se otevírá pozice, když se rozhoduje o výměně dam nebo před každou obětí. Naopak jasné odpovědi (dobrat figuru, jediný tah z šachu) hraj rychle – ale i tak s krátkou kontrolou „Co hrozí?“.',
    },
    { t: 'h', text: 'Po prohře' },
    {
      t: 'list',
      ordered: true,
      items: [
        'Nehraj hned další partii „na odvetu“. Dej si pár minut pauzu.',
        'Projdi partii s trenérem a najdi **jednu** hlavní chybu. Napiš si, proč vznikla.',
        'Chyba se ti vrátí v sekci **Moje chyby** jako úloha. Vyřeš ji, až přijde.',
      ],
    },
    {
      t: 'p',
      text: 'Hráči, kteří se zlepšují nejrychleji, nejsou ti, kdo nejvíc hrají, ale ti, kdo se **ze svých partií nejvíc učí**.',
    },
    { t: 'go', label: 'Otevřít Moje chyby', to: '/trenink' },
  ],
};
