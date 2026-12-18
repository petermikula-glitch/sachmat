// Knížka „Šachmat – můj trenér“. Texty jsou původní, psané pro tuto aplikaci.
// Pozice na diagramech se zadávají buď tahy od základního postavení (moves),
// nebo zápisem FEN. Tahy v `moves` a `line` jsou v anglické notaci (kvůli knihovně chess.js),
// v aplikaci se zobrazují česky.

import { ZAHAJENI, MATY, KOMBINACE, STRUKTURA, PRAKTICKA } from './book-extra';
import { ITALSKA, LONDYN, OBRANA_E4, OBRANA_D4, VEZOVE_KONCOVKY, PLANY, UTOK_NA_KRALE } from './book-extra2';
import { PREHLED_ZAHAJENI } from './book-extra3';

export type Block =
  | { t: 'h'; text: string }
  | { t: 'p'; text: string }
  | { t: 'list'; items: string[]; ordered?: boolean }
  | { t: 'tip'; text: string }
  | {
      t: 'board';
      fen?: string;
      moves?: string[];
      /** varianta, kterou si čtenář může „přehrát“ */
      line?: string[];
      arrows?: [string, string, ('green' | 'red' | 'blue' | 'yellow')?][];
      marks?: string[];
      caption: string;
      orientation?: 'white' | 'black';
      /** nabídnout „Zahraj si tuto pozici s trenérem“ */
      play?: boolean;
    }
  | { t: 'go'; label: string; to: string }
  /**
   * Kvízová pozice: čtenář musí na desce zahrát řešení.
   * `solution` jsou tahy v SAN; sudé indexy hraje čtenář, liché odpoví soupeř automaticky.
   */
  | {
      t: 'quiz';
      fen?: string;
      moves?: string[];
      question: string;
      solution: string[];
      explanation: string;
      orientation?: 'white' | 'black';
    }
  /** Otázka s výběrem odpovědi (volitelně s diagramem). */
  | {
      t: 'choice';
      question: string;
      options: string[];
      correct: number;
      explanation: string;
      fen?: string;
      moves?: string[];
      arrows?: [string, string, ('green' | 'red' | 'blue' | 'yellow')?][];
      orientation?: 'white' | 'black';
    };

export interface Chapter {
  id: string;
  title: string;
  lead: string;
  minutes: number;
  blocks: Block[];
}

const BASE: Chapter[] = [
  {
    id: 'jak-trenovat',
    title: 'Jak s touto aplikací trénovat',
    lead: 'Krátký plán, jak se zlepšovat každý den – i když máš jen čtvrt hodiny.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'Když umíš pravidla a chceš hrát lépe, nejvíc ti pomůže **méně chybovat**, ne naučit se další zahájení. Partie hráčů do zhruba 1600 bodů ratingu obvykle nerozhodne hluboká strategie, ale přehlédnutá figura nebo nevšimnutá hrozba. Proto je tahle aplikace postavená kolem pozornosti a taktiky. Strategie přijde na řadu potom.',
      },
      { t: 'h', text: 'Denní plán (15–40 minut)' },
      {
        t: 'list',
        ordered: true,
        items: [
          '**Úlohy (10 minut).** Řeš pomalu. Nejdřív v hlavě propočítej celé řešení, teprve potom táhni. Úloha vyřešená napoprvé má větší cenu než deset vyřešených hádáním.',
          '**Partie s trenérem (15–20 minut).** Nech zapnutého „Strážce pozornosti“. Když tě zastaví, neber hned tah zpět – nejdřív zkus sám najít, co jsi přehlédl.',
          '**Rozbor (5 minut).** Po partii projdi tahy označené ?, ?! a ??. U každé chyby si řekni jednou větou, *proč* vznikla: „Nepodíval jsem se, co hrozí“, „Spěchal jsem“…',
          '**Čtení (5 minut).** Jedna kapitola nebo její část. Diagramy si přehraj.',
        ],
      },
      {
        t: 'tip',
        text: 'Zlepšení nepřijde rovnoměrně. Několik týdnů se může zdát, že se nic neděje, a pak najednou začneš vidět věci, které jsi dřív přehlížel. Vydrž.',
      },
      { t: 'go', label: 'Začít úlohou', to: '/ulohy' },
    ],
  },
  {
    id: 'pozornost',
    title: 'Myšlenkový postup: jak přestat přehlížet',
    lead: 'Nepozornost není vlastnost, ale chybějící zvyk. Tady je postup, který si zautomatizuješ.',
    minutes: 10,
    blocks: [
      {
        t: 'p',
        text: 'Většina hrubých chyb vzniká stejně: hráč se soustředí na svůj plán a nezeptá se, co dělá soupeř. Nebo najde dobrý tah a zahraje ho, aniž by zkontroloval, co tím tahem pokazil. Obojí se dá napravit **pevným postupem, který opakuješ u každého tahu**, dokud se z něj nestane zvyk.',
      },
      { t: 'h', text: 'Krok 1: Co chtěl soupeř?' },
      {
        t: 'p',
        text: 'Po každém soupeřově tahu se zeptej: *Co teď napadá? Co odkryl? Co přestal hlídat?* Soupeřův tah je informace – nejčastěji právě o tom, co chystá.',
      },
      {
        t: 'board',
        moves: ['e4', 'e5', 'Qh5'],
        arrows: [
          ['h5', 'e5', 'red'],
          ['h5', 'f7', 'red'],
        ],
        caption: 'Bílý vytáhl dámu na h5. Co chce? Napadá nekrytého pěšce e5 a míří na slabé pole f7, které hlídá jen král.',
      },
      {
        t: 'board',
        moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'],
        line: ['Nf6', 'Qxf7#'],
        arrows: [
          ['c4', 'f7', 'red'],
          ['h5', 'f7', 'red'],
        ],
        caption: 'Teď je na f7 namířená dáma i střelec. Hrozí Dxf7 mat! Kdo se nezeptá „co chce soupeř?“, zahraje přirozené Jf6?? a dostane mat. Správně je g6 nebo De7.',
        play: true,
        orientation: 'black',
      },
      { t: 'h', text: 'Krok 2: Šachy, braní, hrozby' },
      {
        t: 'p',
        text: 'Projdi **všechny** šachy, všechna braní a všechny hrozby – nejdřív pro soupeře (co by mohl udělat, kdyby byl na tahu), pak pro sebe. Jsou to tzv. vynucující tahy: soupeř na ně musí reagovat, a proto se v nich skrývá skoro veškerá taktika. Tenhle krok trvá pár vteřin a zachrání víc partií než jakékoliv zahájení.',
      },
      {
        t: 'tip',
        text: 'V partii s trenérem ti pomůže tlačítko „⚠️ Co hrozí?“. Ukáže, co by soupeř udělal, kdyby byl na tahu znovu. Zkus ale vždycky nejdřív odpovědět sám.',
      },
      { t: 'h', text: 'Krok 3: Kandidátní tahy' },
      {
        t: 'p',
        text: 'Nehraj první tah, který tě napadne. Najdi **dva až tři kandidáty** a porovnej je. Velmistr Alexandr Kotov to popsal jako „strom variant“: nejdřív vyjmenuj kandidáty, teprve pak každého propočítej. Neskákej mezi nimi.',
      },
      { t: 'h', text: 'Krok 4: Kontrola před tahem' },
      {
        t: 'p',
        text: 'Než pustíš figuru, podívej se na pozici **po svém tahu očima soupeře**: jaký má šach, braní nebo hrozbu? Co jsem tímto tahem přestal krýt? Nezůstala nějaká moje figura bez ochrany? Tohle je nejdůležitější krok proti nepozornosti.',
      },
      {
        t: 'board',
        fen: 'r5k1/6pp/8/8/8/8/6PP/3Q2K1 w - - 0 1',
        line: ['Qd5+', 'Kf8', 'Qxa8+'],
        arrows: [
          ['d5', 'g8', 'red'],
          ['d5', 'a8', 'red'],
        ],
        marks: ['a8'],
        caption: 'Nekryté figury padají. Černá věž a8 nemá žádnou ochranu, a tak stačí jediný dvojitý útok: Dd5+ a věž je ztracená.',
      },
      {
        t: 'p',
        text: 'Anglický velmistr John Nunn to shrnul zkratkou *„loose pieces drop off“* – nekryté figury padají. Když máš figuru bez ochrany, soupeř nepotřebuje nic geniálního. Stačí mu tah, který napadne ji a ještě něco dalšího. Snaž se, aby tvé figury byly kryté, a hledej nekryté figury u soupeře.',
      },
      { t: 'h', text: 'Praktické návyky' },
      {
        t: 'list',
        items: [
          '**Sedni si na ruce.** Doslova: dokud nemáš tah zkontrolovaný, ruka nejde k šachovnici.',
          '**Dívej se na celou šachovnici.** Nejčastěji se přehlíží dlouhé tahy: diagonála střelce přes celou šachovnici, dáma z druhé strany, věž po otevřeném sloupci.',
          '**Zpomal v klidných pozicích.** Chyby vznikají paradoxně hlavně tam, kde se „nic neděje“, a těsně po získání výhody.',
          '**Po výměně se znovu rozhlédni.** Výměnou se mění, co kdo hlídá.',
        ],
      },
      { t: 'go', label: 'Vyzkoušet v partii se Strážcem pozornosti', to: '/hra' },
    ],
  },
  {
    id: 'taktika',
    title: 'Taktika: základní motivy',
    lead: 'Vidlička, vazba, odtažení… Kombinace se skládají z několika opakujících se vzorů.',
    minutes: 12,
    blocks: [
      {
        t: 'p',
        text: 'Kombinace vypadá jako kouzlo, ale skoro vždy se skládá z malého počtu **motivů**. Když je umíš poznat, začneš je vidět ve vlastních partiích. A taky si všimneš, když je chystá soupeř. Nejlepší cesta, jak motivy dostat do hlavy, jsou úlohy.',
      },
      { t: 'h', text: 'Dvojitý útok a vidlička' },
      {
        t: 'p',
        text: 'Jeden tah napadne dvě věci najednou a soupeř stihne zachránit jen jednu. Když dvojitý útok provede jezdec nebo pěšec, říká se mu **vidlička**. Jezdcové vidličky jsou nejzrádnější, protože jezdec útočí „za roh“ a lidské oko to snadno přehlédne.',
      },
      {
        t: 'board',
        fen: 'q3k3/pp3ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1',
        line: ['Nc7+', 'Kd8', 'Nxa8'],
        arrows: [
          ['b5', 'c7', 'green'],
          ['c7', 'e8', 'red'],
          ['c7', 'a8', 'red'],
        ],
        caption: 'Jc7+ napadá krále i dámu. Pole c7 (u bílého c2) je klasické místo pro vidličku – hlídej ho!',
      },
      { t: 'h', text: 'Vazba' },
      {
        t: 'p',
        text: '**Vazba** nastává, když figura nemůže (nebo nechce) ustoupit, protože by odkryla cennější figuru za sebou. Je-li za ní král, jde o vazbu *absolutní* a figura se pohnout nesmí vůbec. Na svázanou figuru je dobré útočit dalšími figurami, ideálně pěšcem.',
      },
      {
        t: 'board',
        fen: '4k3/pp3ppp/2n5/1B6/3P4/8/PP3PPP/6K1 w - - 0 1',
        line: ['d5', 'Kd7', 'dxc6+'],
        arrows: [
          ['b5', 'e8', 'red'],
          ['d4', 'd5', 'green'],
        ],
        caption: 'Jezdec c6 je svázaný ke králi. Tah d5 ho napadne a jezdec nemá kam utéct.',
      },
      { t: 'h', text: 'Obrácená vazba (rentgen)' },
      {
        t: 'p',
        text: 'Je to opak vazby: **cennější figura stojí vepředu**. Když ji napadneš (často šachem), musí uhnout a odkryje figuru za sebou.',
      },
      {
        t: 'board',
        fen: '8/pp6/8/8/4k2q/8/5PPP/R5K1 w - - 0 1',
        line: ['Ra4+', 'Kd5', 'Rxh4'],
        arrows: [['a1', 'a4', 'green']],
        caption: 'Va4+ – král musí z 4. řady pryč a věž sebere dámu na h4.',
      },
      { t: 'h', text: 'Odtažený útok a dvojšach' },
      {
        t: 'p',
        text: 'Figura stojí v cestě jiné vlastní figuře. Když odtáhne, „otevře“ útok té zadní, a sama přitom může napadnout něco dalšího. Soupeř tak čelí dvěma útokům najednou. Pokud dávají šach obě figury, jde o **dvojšach**. Proti němu se nedá bránit braním ani zakrytím, jen ústupem krále.',
      },
      {
        t: 'board',
        fen: '8/3q2pk/7p/8/4N3/8/5PPP/1B4K1 w - - 0 1',
        line: ['Nf6+', 'Kh8', 'Nxd7'],
        arrows: [
          ['b1', 'h7', 'red'],
          ['e4', 'f6', 'green'],
        ],
        caption: 'Jezdec e4 blokuje střelce b1. Jf6+ je dvojšach (střelec i jezdec) a jezdec navíc napadá dámu d7.',
      },
      { t: 'h', text: 'Odlákání, vlákání a přetížení' },
      {
        t: 'list',
        items: [
          '**Odlákání:** donutíš obránce opustit důležité pole nebo linii (třeba obětí, kterou musí vzít).',
          '**Vlákání:** naopak vlákáš soupeřovu figuru (často krále) na pole, kde ji zasáhne další úder.',
          '**Přetížení:** jedna figura musí hlídat dvě věci zároveň. Napadni jednu z nich a druhá padne.',
          '**Odstranění obránce:** sebereš (nebo vyměníš) figuru, která něco kryje.',
        ],
      },
      {
        t: 'board',
        fen: '5r1k/6pp/7N/3Q4/8/8/6PP/6K1 w - - 0 1',
        line: ['Qg8+', 'Rxg8', 'Nf7#'],
        arrows: [['d5', 'g8', 'green']],
        caption: 'Vlákání: Dg8+! vláká věž na g8, kde zablokuje vlastního krále. Po Vxg8 přijde Jf7 – dušený mat.',
      },
      { t: 'h', text: 'Mezitah' },
      {
        t: 'p',
        text: 'Při výměnách se „automaticky“ bere zpět. Silní hráči se ale vždy zeptají: *Musím brát hned? Nemám nejdřív silnější tah, třeba šach nebo hrozbu?* Takovému vloženému tahu se říká **mezitah** a často obrátí výsledek výměny.',
      },
      { t: 'h', text: 'Matové obrazce' },
      {
        t: 'p',
        text: 'Opakující se matové sítě je dobré znát nazpaměť: **mat na základní řadě** (král zamčený vlastními pěšci), **dušený mat** (jezdec proti obklopenému králi), **arabský mat** (věž a jezdec v rohu). Všechny najdeš v úlohách.',
      },
      {
        t: 'board',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        line: ['Rd8#'],
        caption: 'Mat na základní řadě. Obrana: včas si udělej „okénko“ (h3/h6), nebo hlídej základní řadu.',
      },
      { t: 'go', label: 'Procvičit motivy v úlohách', to: '/ulohy' },
    ],
  },
  {
    id: 'propocet',
    title: 'Jak počítat varianty',
    lead: 'Logické myšlení u šachovnice: počítání útočníků, vynucující tahy a hodnocení konečné pozice.',
    minutes: 8,
    blocks: [
      { t: 'h', text: 'Počítej útočníky a obránce' },
      {
        t: 'p',
        text: 'Než něco sebereš nebo necháš figuru stát, spočítej, kolikrát je pole **napadené** a kolikrát **kryté**. Když je útočníků víc než obránců, figura je v ohrožení. Pozor ale na hodnotu: když pěšcem napadneš jezdce, nepomůže, že jezdec je krytý – výměnu pěšce za jezdce prohraješ.',
      },
      {
        t: 'board',
        moves: ['e4', 'e5', 'Nf3'],
        arrows: [['f3', 'e5', 'red']],
        caption: 'Jezdec f3 napadá pěšce e5, a ten není krytý (1 útočník : 0 obránců). Proto černý obvykle hraje Jc6, aby ho kryl.',
        orientation: 'black',
      },
      {
        t: 'p',
        text: 'Hodnoty figur jako vodítko: pěšec 1, jezdec 3, střelec 3, věž 5, dáma 9. Nejsou to zákony – aktivní jezdec může být lepší než pasivní věž – ale při počítání výměn jsou to dobrá čísla.',
      },
      { t: 'h', text: 'Začni vynucujícími tahy' },
      {
        t: 'p',
        text: 'Propočet je snazší, když soupeř má málo možností. Proto nejdřív počítej **šachy, braní a hrozby**. Po šachu má soupeř často jen jednu či dvě odpovědi a variantu tak spočítáš do hloubky. Po klidném tahu může soupeř zahrát cokoliv.',
      },
      { t: 'h', text: 'Počítej soupeřovu nejlepší odpověď' },
      {
        t: 'p',
        text: 'Nejčastější chyba v propočtu je takzvané „šachy s nadějí“: hráč počítá, co se stane, když soupeř zahraje to, co by se mu hodilo. Vždy hledej **nejsilnější odpověď soupeře** – nejlépe zase šach, braní nebo hrozbu.',
      },
      { t: 'h', text: 'Zhodnoť konečnou pozici' },
      {
        t: 'p',
        text: 'Na konci každé varianty se zastav a zhodnoť: Kdo má víc materiálu? Nehrozí něco? Je můj král v bezpečí? Varianta, ve které vyhraješ pěšce, ale soupeř má hned mat, není dobrá varianta.',
      },
      {
        t: 'tip',
        text: 'Cvičení na představivost: u úloh se nejdřív nedotýkej figur. Projdi celé řešení v hlavě až do konce a teprve pak ho zahraj. Ze začátku to bude pomalé – právě to je trénink.',
      },
      { t: 'go', label: 'Trénovat na úlohách', to: '/ulohy' },
    ],
  },
  {
    id: 'strategie',
    title: 'Strategie: co dělat, když není taktika',
    lead: 'Zásady zahájení, aktivita figur, pěšcová struktura a jak si udělat plán.',
    minutes: 12,
    blocks: [
      { t: 'h', text: 'Zásady zahájení' },
      {
        t: 'list',
        items: [
          '**Ovládni střed** pěšci a figurami (pole e4, d4, e5, d5).',
          '**Vyviň lehké figury** (jezdce a střelce), než začneš útočit.',
          '**Udělej rošádu** – král je v bezpečí a věž se dostane do hry.',
          '**Netahej v zahájení jednou figurou dvakrát** bez dobrého důvodu.',
          '**Nevytahuj dámu brzy** – soupeř ji bude honit a přitom se vyvíjet.',
          '**Propoj věže** – když mezi nimi na základní řadě nic nestojí, vývin je hotový.',
        ],
      },
      {
        t: 'board',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'O-O'],
        caption: 'Italská hra po deseti půltazích. Obě strany mají vyvinuté jezdce a střelce a udělaly rošádu, pěšci drží střed. Takhle vypadá zdravé zahájení.',
        play: true,
      },
      { t: 'h', text: 'Nejhorší figura' },
      {
        t: 'p',
        text: 'Když nevíš, co hrát, najdi svou **nejhůř postavenou figuru** a zlepši ji. Typicky jde o střelce zablokovaného vlastními pěšci, věž, která ještě nevstoupila do hry, nebo jezdce na okraji šachovnice. Malá zlepšení se sčítají.',
      },
      { t: 'h', text: 'Aktivita figur' },
      {
        t: 'list',
        items: [
          '**Věže** patří na otevřené sloupce (bez pěšců) a později na 7. řadu, kde napadají pěšce a svírají krále.',
          '**Jezdec** je nejsilnější na „předsunutém poli“ – v soupeřově polovině, kde ho nemůže vyhnat pěšec.',
          '**Střelec** potřebuje otevřené diagonály. Střelec, jehož vlastní pěšci stojí na polích jeho barvy, je „špatný střelec“.',
        ],
      },
      { t: 'h', text: 'Pěšcová struktura' },
      {
        t: 'p',
        text: 'Pěšci se nemohou vracet, proto jejich postavení určuje charakter celé partie. Slabiny ve struktuře zůstávají často až do koncovky.',
      },
      {
        t: 'board',
        fen: '4k3/p4p1p/5p2/3P4/8/1P6/P5PP/4K3 w - - 0 1',
        marks: ['f7', 'f6', 'a7', 'd5'],
        caption: 'Černý má zdvojené pěšce na sloupci f (f7, f6) a izolované pěšce a7 a h7. Bílý má na d5 volného pěšce – před ním ani na sousedních sloupcích nestojí žádný soupeřův pěšec.',
      },
      {
        t: 'list',
        items: [
          '**Izolovaný pěšec** nemá vedle sebe vlastního pěšce, a tak ho musí krýt figury.',
          '**Zdvojení pěšci** stojí na stejném sloupci a navzájem si překážejí.',
          '**Opožděný pěšec** zůstal pozadu za sousedy a pole před ním bývá slabé.',
          '**Volný pěšec** nemá před sebou soupeřovy pěšce. V koncovce je to často rozhodující výhoda – „volné pěšce je třeba tlačit“.',
        ],
      },
      { t: 'h', text: 'Jak si udělat plán' },
      {
        t: 'list',
        ordered: true,
        items: [
          '**Zhodnoť pozici:** materiál, bezpečnost králů, aktivita figur, pěšcová struktura, slabá pole.',
          '**Najdi cíl:** slabého pěšce, slabé pole, nechráněného krále, otevřený sloupec.',
          '**Přesuň figury k cíli** – jednu po druhé, nejdřív tu nejhorší.',
          '**Po každém soupeřově tahu** se vrať ke kroku 1 z kapitoly o pozornosti: nezměnil soupeř situaci?',
        ],
      },
      {
        t: 'p',
        text: 'Už první mistr světa Wilhelm Steinitz učil, že výhoda se většinou buduje **hromaděním malých předností**. Útok má smysl, až když pozice útok „unese“. Bez důvodu útočit vede obvykle k oslabení vlastní pozice.',
      },
    ],
  },
  {
    id: 'koncovky',
    title: 'Koncovky: první kroky',
    lead: 'Aktivní král, pravidlo čtverce a opozice – základy, které rozhodují vyrovnané partie.',
    minutes: 8,
    blocks: [
      { t: 'h', text: 'Aktivní král' },
      {
        t: 'p',
        text: 'Ve střední hře se král schovává, v koncovce se z něj stává silná figura. Jakmile zmizí dámy, **pošli krále do středu**. Často rozhoduje, čí král je blíž k pěšcům.',
      },
      { t: 'h', text: 'Pravidlo čtverce' },
      {
        t: 'p',
        text: 'Dožene král volného pěšce? Představ si čtverec, jehož jedna strana vede od pěšce k poli proměny. Pokud král **na tahu** může vstoupit do čtverce, pěšce chytí. Jinak pěšec projde.',
      },
      {
        t: 'board',
        fen: '8/8/8/8/P4k2/8/8/7K b - - 0 1',
        line: ['Ke5', 'a5', 'Kd6', 'a6', 'Kc7', 'a7', 'Kb7'],
        marks: ['a4', 'e4', 'e8', 'a8'],
        caption: 'Čtverec pěšce a4 má rohy a4–e4–e8–a8. Černý je na tahu a vstoupí do něj (Ke5), takže pěšce chytí. Kdyby byl na tahu bílý, po a5 se čtverec zmenší a král už nestihne.',
      },
      { t: 'h', text: 'Opozice' },
      {
        t: 'p',
        text: 'Když stojí králové proti sobě s jedním polem mezi sebou, říká se tomu **opozice**. Ten, kdo musí táhnout, musí ustoupit a pustit soupeřova krále dopředu. V koncovce král a pěšec proti králi často rozhoduje právě to, kdo má opozici.',
      },
      {
        t: 'board',
        fen: '8/4k3/8/4K3/4P3/8/8/8 b - - 0 1',
        line: ['Kd7', 'Kf6', 'Ke8', 'e5', 'Kf8', 'e6', 'Ke8', 'e7'],
        arrows: [
          ['e5', 'e7', 'yellow'],
        ],
        caption: 'Králové stojí proti sobě (e5 a e7). Na tahu je černý, a proto musí ustoupit – bílý král pronikne a pěšec projde. Kdyby byl na tahu bílý, byla by to remíza.',
        play: true,
      },
      { t: 'h', text: 'Základní maty' },
      {
        t: 'p',
        text: '**Dáma a král proti králi:** dámou zmenšuj prostor soupeřova krále, ale pozor na pat – vždy mu nech aspoň jedno pole, dokud nepřijde tvůj král. **Věž a král proti králi:** věž odřízne krále na okraji a tvůj král se postaví naproti (opozice!). Pak šach věží na okraji dá mat.',
      },
      {
        t: 'board',
        fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
        caption: 'Zkus si dát mat dámou proti trenérovi. Postupně zmenšuj „krabici“, ve které je černý král.',
        play: true,
      },
    ],
  },
];

// Pořadí kapitol: základy → zahájení → taktika a maty → kombinace → propočet → strategie → koncovky → praxe.
const byId = (id: string) => BASE.find((c) => c.id === id)!;
export const BOOK: Chapter[] = [
  byId('jak-trenovat'),
  byId('pozornost'),
  ZAHAJENI,
  PREHLED_ZAHAJENI,
  ITALSKA,
  LONDYN,
  OBRANA_E4,
  OBRANA_D4,
  byId('taktika'),
  MATY,
  KOMBINACE,
  UTOK_NA_KRALE,
  byId('propocet'),
  byId('strategie'),
  PLANY,
  STRUKTURA,
  byId('koncovky'),
  VEZOVE_KONCOVKY,
  PRAKTICKA,
];

/** Části knížky pro přehledný obsah. */
export const PARTS: { title: string; ids: string[] }[] = [
  { title: 'Základy tréninku', ids: ['jak-trenovat', 'pozornost'] },
  { title: 'Zahájení', ids: ['zahajeni', 'prehled-zahajeni', 'italska', 'londynsky-system', 'obrana-e4', 'obrana-d4'] },
  { title: 'Taktika a útok', ids: ['taktika', 'maty', 'kombinace', 'utok-na-krale', 'propocet'] },
  { title: 'Strategie', ids: ['strategie', 'plany-stredni-hry', 'struktura'] },
  { title: 'Koncovky a praxe', ids: ['koncovky', 'vezove-koncovky', 'prakticka-hra'] },
];
