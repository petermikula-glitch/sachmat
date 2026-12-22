// Kapitola „Přehled zahájení“: mapa nejdůležitějších zahájení s kvízem a pojmy do slovníčku.
// Texty jsou původní, psané pro tuto aplikaci.
// Tahy v `moves`, `line` a `solution` jsou v anglické notaci kvůli chess.js, v aplikaci se zobrazují česky.
// Pasti a kvízové tahy jsou ověřené Stockfishem (hloubka 18).
import type { Chapter, Block } from './book';
import type { Term } from './glossary';

export const PREHLED_ZAHAJENI: Chapter = {
  id: 'prehled-zahajeni',
  title: 'Přehled zahájení',
  lead: 'Mapa nejdůležitějších zahájení: výchozí tahy, typická struktura, plány obou stran, známé pasti a komu které zahájení sedí.',
  minutes: 14,
  blocks: [
    {
      t: 'p',
      text: 'Teorie zahájení se píše přes sto let a celou ji nezná nikdo. Nemusíš umět dvacet tahů každé varianty. Důležité je **poznat, kde jsi**: jaké zahájení soupeř zvolil, jaká vznikne pěšcová struktura a co se v ní obvykle hraje. Tahle kapitola je mapa. U každého zahájení najdeš výchozí tahy, plány obou stran, známou past a komu se hodí. Italskou hru, londýnský systém a obrany proti 1.e4 a 1.d4 rozebírají samostatné kapitoly.',
    },
    {
      t: 'list',
      items: [
        '**1.e4 e5 – otevřené hry.** Rychlý vývin, otevřené linie a hodně taktiky.',
        '**1.e4 a jiná odpověď – polootevřené hry.** Černý se vyhne symetrii a od prvního tahu hraje o nerovnováhu.',
        '**1.d4 d5 – zavřené hry.** Pomalejší boj o střed a víc manévrování.',
        '**1.d4 Jf6 – indické obrany.** Černý zatím nestaví pěšce do středu a ovládá ho figurami.',
        '**1.c4 a 1.Jf3 – křídelní zahájení.** Bílý střed hned nezabírá, napadá ho z boku.',
      ],
    },

    // ---------------- Otevřené hry ----------------
    { t: 'h', text: 'Otevřené hry: 1.e4 e5' },
    {
      t: 'p',
      text: 'Po 1.e4 e5 2.Jf3 Jc6 se obě strany přetahují o pěšce e5. Bílý ho napadá jezdcem a potom buď střelcem (italská a španělská hra), nebo hned pěšcem d4 (skotská hra). Struktura bývá souměrná. Rozhoduje, kdo se rychleji vyvine a lépe využije otevřené linie.',
    },
    {
      t: 'p',
      text: '**Španělská hra** (3.Sb5) je nejprestižnější otevřená hra. Střelec napadá jezdce, který kryje e5. Hned ale nic nehrozí: po Sxc6 dxc6 Jxe5? získá černý pěšce zpět tahem …Dd4. Bílý hraje na dlouhodobý tlak: rošáda, Ve1, c3 a d4. Černý obvykle odpoví 3…a6 a po 4.Sa4 Jf6 5.O-O Se7 přijde …b5, …d6 a rošáda.',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5', 'Bc2', 'c5', 'd4', 'Qc7', 'Nbd2'],
      arrows: [
        ['d2', 'f1', 'green'],
        ['f1', 'g3', 'green'],
        ['c5', 'd4', 'blue'],
        ['a5', 'c6', 'blue'],
      ],
      caption: 'Zavřená španělská po 12.Jbd2. Bílý pošle jezdce přes f1 na g3 a chystá útok na královském křídle. Černý tlačí na d4 (…cxd4, …Jc6) a otevírá si sloupec c. Partie bývají dlouhé a vyhrává ten, kdo lépe rozumí plánům.',
      play: true,
    },
    {
      t: 'p',
      text: 'Pro koho: pro trpělivé hráče, kteří chtějí pochopit poziční hru. Na začátek je španělská náročná, plány se rozvíjejí pomalu a bez porozumění se v nich snadno ztratíš. Zkušení černí hráči volí také **berlínskou obranu** 3…Jf6, po které se často už v osmém tahu mění dámy.',
    },
    {
      t: 'p',
      text: '**Italská hra** (3.Sc4) je přímočařejší: střelec míří na f7 a plány c3–d4 nebo pomalé d3 jsou snadno pochopitelné. Má vlastní kapitolu. **Skotská hra** (3.d4 exd4 4.Jxd4) otevře střed už ve třetím tahu. Bílý dostane prostor a volnou hru figur, černý odpoví útokem na pěšce e4 (4…Jf6) nebo na jezdce d4 (4…Sc5). Hodí se pro hráče, kteří mají rádi otevřenou hru a nechtějí se učit moc teorie.',
    },
    {
      t: 'p',
      text: '**Královský gambit** (1.e4 e5 2.f4) pochází z romantické éry šachu. Bílý nabízí pěšce, aby otevřel sloupec f a postavil pěšce na d4. Když černý vezme 2…exf4, buď se snaží pěšce udržet tahem …g5, nebo ho vrátí úderem …d5 a rychle se vyvine. Pro bílého je to riskantní hra, protože po f4 má oslabenou diagonálu e1–h4. To ukazuje i past po odmítnutí gambitu:',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'f4', 'Bc5'],
      line: ['fxe5', 'Qh4+', 'g3', 'Qxe4+'],
      arrows: [
        ['c5', 'g1', 'red'],
        ['d8', 'h4', 'red'],
      ],
      caption: 'Černý gambit odmítl tahem 2…Sc5. Střelec hlídá pole g1, takže bílý nemůže udělat rošádu. Chamtivé 3.fxe5?? prohrává: 3…Dh4+ 4.g3 Dxe4+ a dáma napadne krále i věž h1. Správně je 3.Jf3.',
    },
    {
      t: 'p',
      text: 'Pro koho: pro útočné hráče, kteří rádi počítají a nebojí se rizika. Na trénink taktiky je královský gambit výborný. Opatrnější příbuzný je **vídeňská hra** (2.Jc3), po které bílý zahraje f4 až později.',
    },
    {
      t: 'p',
      text: '**Petrovova obrana** (2…Jf6) je pravý opak. Černý pěšce e5 nekryje a místo toho napadne pěšce e4. Pozice bývá souměrná a velmi pevná, proto ji volí hráči, kterým nevadí klidná hra. Jedno pravidlo ale musíš znát: **po 3.Jxe5 nejdřív 3…d6, teprve potom …Jxe4.**',
    },
    {
      t: 'board',
      moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6'],
      line: ['Nc6+'],
      arrows: [
        ['e2', 'e8', 'red'],
        ['c6', 'd8', 'red'],
      ],
      caption: 'Kdo hned vezme 3…Jxe4?, dostane po 4.De2 nepříjemnou vazbu na sloupci e. Ustoupí-li jezdec 4…Jf6??, přijde 5.Jc6+: odtažený šach dámou e2 a jezdec c6 zároveň napadá dámu d8. Po lepším 4…De7 5.Dxe4 d6 6.d4 dxe5 7.dxe5 má bílý pěšce navíc.',
    },

    // ---------------- Polootevřené hry ----------------
    { t: 'h', text: 'Polootevřené hry: 1.e4 a jiná odpověď' },
    {
      t: 'p',
      text: '**Sicilská obrana** (1.e4 c5) je nejčastější odpovědí na 1.e4 mezi mistry. V klubových partiích potkáš častěji 1…e5, ale čím silnější soupeř, tím častěji sicilská. Černý nebojuje o střed souměrně, ale z boku: pěšec c5 hlídá pole d4. Po 2.Jf3 d6 3.d4 cxd4 4.Jxd4 Jf6 5.Jc3 vzniká **otevřená sicilská**. Struktura je nesouměrná: bílý má víc prostoru a rychlejší vývin, černý polootevřený sloupec c a o jednoho středového pěšce víc (d6 a e7 proti jedinému e4).',
    },
    {
      t: 'board',
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
      arrows: [
        ['b7', 'b5', 'green'],
        ['f2', 'f4', 'red'],
        ['g2', 'g4', 'red'],
      ],
      caption: 'Najdorfova varianta po 5…a6. Malý tah s velkým významem: hlídá pole b5 a chystá …e5 nebo …b5. Bílý často udělá dlouhou rošádu a vyrazí pěšci na královském křídle, černý útočí na dámském křídle a sloupcem c. Vyhrává, kdo je rychlejší.',
      play: true,
    },
    {
      t: 'p',
      text: 'V **dračí variantě** (5…g6) staví černý střelce na g7, odkud míří po dlouhé diagonále. Bílý odpovídá jugoslávským útokem s dlouhou rošádou a pěšcovou bouří h4–h5 (viz kapitola Útok na krále). V otevřené sicilské se často hraje s **opačnými rošádami** a o každé tempo.',
    },
    {
      t: 'p',
      text: 'Pro koho: pro bojovné hráče, kteří chtějí hrát na výhru i černými a baví je propočet. Hlavní varianty jsou ale teoreticky velmi náročné. Bílý, který se sicilské teorii chce vyhnout, může hrát **2.c3** (Alapinova varianta), aby po d4 a …cxd4 bral zpět pěšcem a udržel si dva pěšce ve středu, nebo 2.Jc3 a g3 (zavřená sicilská).',
    },
    {
      t: 'p',
      text: '**Francouzská obrana** (1.e4 e6 2.d4 d5) je pevná a strategická. Po 3.e5 (postupová varianta) vznikne pěšcový řetěz d4–e5 proti d5–e6. Bílý má prostor na královském křídle, černý útočí na základnu řetězu: **…c5** napadá d4, později **…f6** podkopává e5. Slabinou černého je střelec c8, zavřený za vlastními pěšci.',
    },
    {
      t: 'board',
      moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
      arrows: [
        ['c5', 'd4', 'red'],
        ['c6', 'd4', 'red'],
        ['b6', 'd4', 'red'],
        ['f7', 'f6', 'green'],
      ],
      caption: 'Postupová varianta po 5…Db6. Na d4 míří dvě černé figury a pěšec, dáma navíc napadá b2. Bílý musí střed držet, například tahy Se2, Sd3 nebo a3 a b4. Černý později přidá …f6 a napadne i hlavu řetězu.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Tlak na d4 svádí k chamtivosti. Tahle past ukazuje, jak nebezpečný je **odtažený útok**:',
    },
    {
      t: 'board',
      moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4'],
      line: ['Nxd4', 'Nxd4', 'Qxd4', 'Bb5+'],
      arrows: [
        ['d3', 'b5', 'green'],
        ['d1', 'd4', 'red'],
      ],
      caption: 'Po 6.Sd3 cxd4 7.cxd4 vypadá pěšec d4 jako snadná kořist. Jenže 7…Jxd4? 8.Jxd4 Dxd4?? 9.Sb5+! Střelec dá šach a odkryje dámu d1, která sebere černou dámu. Správně je klidné 7…Sd7.',
    },
    {
      t: 'p',
      text: 'Pro koho: pro hráče, kterým nevadí trochu stísněná pozice a rádi hrají podle plánu. Varianty 3.Jc3 a 3.Jd2 jsou ostřejší a chtějí víc znalostí. **Caro-Kann** (1.e4 c6 2.d4 d5) je podobně pevná, ale černý si střelce c8 nezavře: vyvede ho na f5 nebo g4 dřív, než zahraje …e6. Podrobně ji najdeš v kapitole Černými proti 1.e4.',
    },
    {
      t: 'p',
      text: '**Skandinávská obrana** (1.e4 d5) napadne pěšce e4 hned v prvním tahu. Po 2.exd5 Dxd5 3.Jc3 musí dáma ustoupit, nejčastěji na a5 nebo d6. Černý ztratí tempo, ale dostane jednoduchou pozici bez velké teorie: …Jf6, …Sf5 nebo …Sg4, …c6 a …e6. Bílý se vyvíjí o něco rychleji a hledá cesty, jak dámu dál honit s tempem.',
    },
    {
      t: 'board',
      moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5'],
      arrows: [
        ['a5', 'e1', 'red'],
        ['f5', 'c2', 'yellow'],
      ],
      caption: 'Skandinávská po 6…Sf5. Střelec je venku a černý chystá …e6, …Jbd7 a rošádu. Dáma a5 váže jezdce c3 ke králi. Bílý obvykle pokračuje 7.Sd2, aby vazbu zrušil.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: '**Pircova obrana** (1.e4 d6 2.d4 Jf6 3.Jc3 g6) a příbuzná **moderní obrana** (1…g6) jsou hypermoderní: černý nechá bílého postavit velký střed a teprve potom na něj zaútočí střelcem g7 a pěšci …c5 nebo …e5. Bílý může zvolit klidné rozestavění (Jf3, Se2, O-O), nebo agresivní **rakouský útok** s pěšcem f4.',
    },
    {
      t: 'board',
      moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Bg7', 'Nf3', 'O-O'],
      arrows: [
        ['e4', 'e5', 'red'],
        ['c7', 'c5', 'green'],
        ['g7', 'd4', 'green'],
      ],
      caption: 'Rakouský útok po 5…O-O. Bílý má tři pěšce ve středu a chystá e5, které vyžene jezdce f6. Černý odpoví …c5 nebo …Ja6 s …c5 a střelec g7 se zakousne do d4. Když se bílý střed rozpadne, zůstanou z něj jen slabiny.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Pro koho: pro hráče, kteří rádi kontrují a nevadí jim mít zpočátku méně prostoru. Ještě dál jde **Aljechinova obrana** (1.e4 Jf6): jezdec vyprovokuje bílé pěšce dopředu (2.e5 Jd5 3.d4 d6 4.c4 Jb6), aby se z nich staly terče. V klubových partiích ji potkáš spíš výjimečně.',
    },
    {
      t: 'tip',
      text: 'Proti neznámému zahájení se ptej pořád stejně: **Kdo má víc prostoru? Kde je pěšcová struktura nesouměrná? Na které křídlo míří pěšcové řetězy?** Odpovědi ti řeknou, kde hrát, i když teorii neznáš.',
    },

    // ---------------- Zavřené hry ----------------
    { t: 'h', text: 'Zavřené hry: 1.d4 d5' },
    {
      t: 'p',
      text: '**Dámský gambit** (1.d4 d5 2.c4) není skutečná oběť. Bílý nabízí pěšce c4 za černého pěšce d5, aby získal střed. Když černý vezme (**přijatý dámský gambit**, 2…dxc4), bílý hraje e3 nebo e4 a pěšce si skoro vždy vezme zpět střelcem. Černý pak napadá bílý střed tahy …c5 nebo …e5 a nesnaží se pěšce c4 udržet.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'],
      arrows: [
        ['c5', 'd4', 'red'],
        ['c4', 'e6', 'yellow'],
      ],
      caption: 'Přijatý dámský gambit po 6…a6. Bílý vzal pěšce zpět a má volnou hru. Černý tlačí na d4. Po výměně na d4 často vznikne izolovaný pěšec: bílý s ním útočí, černý ho blokuje.',
    },
    {
      t: 'p',
      text: '**Odmítnutý dámský gambit** (2…e6) je pevná klasika, které se věnuje kapitola Černými proti 1.d4. Jeho jedinou starostí je střelec c8 zavřený za pěšcem e6. **Slovanská obrana** (2…c6) tenhle problém řeší: d5 kryje pěšec c6 a střelec c8 může ven na f5 nebo g4. Po 3.Jf3 Jf6 4.Jc3 dxc4 černý pěšce vezme a bílý si ho po 5.a4 a e3 vezme zpět střelcem.',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
      arrows: [
        ['f5', 'b1', 'yellow'],
        ['a4', 'b5', 'blue'],
      ],
      caption: 'Slovanská po 5…Sf5. Střelec c8 je venku dřív, než přijde …e6. Bílý tahem a4 zabránil …b5, které by pěšce c4 drželo. Pozice je pevná a vyrovnaná.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Pro koho: dámský gambit sedí bílým hráčům, kteří chtějí pomalu budovat výhodu. Odmítnutý gambit a slovanská obrana jsou ideální pro solidní černé hráče. Kdo chce jako bílý stejné rozestavění proti všemu, sáhne po **londýnském systému**.',
    },

    // ---------------- Indické obrany ----------------
    { t: 'h', text: 'Indické obrany: 1.d4 Jf6' },
    {
      t: 'p',
      text: 'Po 1…Jf6 černý zatím neprozradí, kam postaví pěšce. Pole e4 ovládá figurou a čeká, co udělá bílý. Tyhle obrany se rozšířily ve 20. století s myšlenkou, že střed lze ovládat i zdálky.',
    },
    {
      t: 'p',
      text: '**Královská indická obrana**: 1.d4 Jf6 2.c4 g6 3.Jc3 Sg7 4.e4 d6 5.Jf3 O-O. Černý nechá bílého postavit pěšce c4, d4 a e4 a potom úderem …e5 napadne střed. Když bílý střed zavře tahem d5, začne závod: **bílý útočí na dámském křídle (c5), černý na královském (…f5, …f4, …g5)**.',
    },
    {
      t: 'board',
      moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5'],
      arrows: [
        ['c6', 'e7', 'green'],
        ['f6', 'e8', 'green'],
        ['f7', 'f5', 'green'],
        ['b2', 'b4', 'blue'],
        ['c4', 'c5', 'blue'],
      ],
      caption: 'Hlavní varianta po 8.d5. Řetěz d5–e4 proti d6–e5 určuje plány: černý pošle jezdce na e7, druhým jezdcem uvolní pěšce f (…Je8 nebo …Jd7) a zahraje …f5. Bílý připraví b4 a c5. Zkus si pozici zahrát černými.',
      orientation: 'black',
      play: true,
    },
    {
      t: 'p',
      text: 'Pro koho: pro útočné hráče, kteří chtějí ostrou hru i černými. Pozor, dámské křídlo černý často úplně vydá a všechno vsadí na útok na krále.',
    },
    {
      t: 'p',
      text: '**Nimcovičova indická obrana** (1.d4 Jf6 2.c4 e6 3.Jc3 Sb4) patří k nejzdravějším obranám vůbec. Střelec váže jezdce c3 a brání tak tahu e4. Černý je často ochoten střelce za jezdce vyměnit: bílý dostane dvojici střelců, ale zdvojené pěšce na sloupci c. Celá partie se pak točí kolem otázky, jestli bílý stihne otevřít hru pro své střelce dřív, než černý napadne slabé pěšce.',
    },
    {
      t: 'board',
      moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
      arrows: [
        ['b4', 'e1', 'red'],
        ['f6', 'e4', 'yellow'],
      ],
      caption: 'Nimcovičova indická. Střelec b4 váže jezdce c3 ke králi, a jezdec proto pole e4 účinně nehlídá. O pole e4 se bojuje celou partii; ovládá ho i jezdec f6.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Pro koho: pro hráče, kteří chtějí pevnou a přitom bohatou hru. Když bílý jezdce na c3 nepustí a zahraje 3.Jf3, volí černý **dámskou indickou obranu** (3…b6 a …Sb7, opět boj o e4) nebo **Bogoljubovovu indickou** (3…Sb4+).',
    },
    {
      t: 'p',
      text: '**Grünfeldova indická obrana** (1.d4 Jf6 2.c4 g6 3.Jc3 d5) je provokativní. Po 4.cxd5 Jxd5 5.e4 Jxc3 6.bxc3 Sg7 má bílý velký pěšcový střed c3–d4–e4 a černý na něj okamžitě útočí. Buď střed vydrží a černého zadusí, nebo se rozpadne.',
    },
    {
      t: 'board',
      moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
      arrows: [
        ['g7', 'd4', 'red'],
        ['c7', 'c5', 'green'],
        ['b8', 'c6', 'green'],
      ],
      caption: 'Výměnná varianta Grünfeldovy indické po 6…Sg7. Na pěšce d4 míří střelec g7, brzy přidá tlak pěšec …c5 a jezdec …Jc6, často i …Sg4. Bílý se snaží střed udržet a postoupit d5.',
      orientation: 'black',
    },
    {
      t: 'p',
      text: 'Pro koho: pro hráče, kteří milují konkrétní varianty. Teorie je tu obrovská, proto ji jako první obranu nedoporučujeme. Dvě další ostré možnosti: v **Benoni** (1.d4 Jf6 2.c4 c5 3.d5 e6) černý přijme méně prostoru za aktivní figury a pěšcovou většinu na dámském křídle. V **holandské obraně** (1.d4 f5) černý hned zabere pole e4 a chystá útok na královském křídle. Pěšec f5 ale oslabuje jeho krále:',
    },
    {
      t: 'board',
      moves: ['d4', 'f5', 'Bg5', 'h6', 'Bh4', 'g5', 'Bg3', 'f4', 'e3', 'h5', 'Bd3', 'Rh6'],
      line: ['Qxh5+', 'Rxh5', 'Bg6#'],
      arrows: [
        ['d1', 'h5', 'red'],
        ['d3', 'g6', 'red'],
      ],
      marks: ['e8'],
      caption: 'Varovná miniatura. Černý honil střelce pěšci (…h6, …g5, …f4, …h5) a nevyvinul jedinou figuru. Po 6…Vh6?? přijde 7.Dxh5+! Vxh5 8.Sg6 mat. Diagonála e8–h5 je po odchodu pěšce f7 dokořán.',
    },

    // ---------------- Křídelní zahájení ----------------
    { t: 'h', text: 'Křídelní zahájení: 1.c4 a 1.Jf3' },
    {
      t: 'p',
      text: '**Anglická hra** (1.c4) je vlastně sicilská obrana s obrácenými barvami a tempem navíc. Bílý ovládá pole d5 z boku a střelce často staví na g2 (fianchetto). Po 1…e5 2.Jc3 Jc6 3.g3 g6 4.Sg2 Sg7 vzniká typická zavřená pozice: bílý hraje na dámském křídle (Vb1, b4–b5) a po dlouhé diagonále, černý na královském (…f5, …Jf6, …O-O).',
    },
    {
      t: 'board',
      moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'],
      arrows: [
        ['g2', 'b7', 'yellow'],
        ['b2', 'b4', 'green'],
        ['f7', 'f5', 'blue'],
      ],
      caption: 'Zavřená anglická po 4…Sg7. Bílý hraje na dámském křídle a po diagonále h1–a8, černý chystá …f5 a hru na královském křídle. Kdo zná zavřenou sicilskou, pozná stejné plány s obrácenými barvami.',
    },
    {
      t: 'p',
      text: '**Rétiho zahájení** (1.Jf3 d5 2.c4) je podobné: bílý napadá pěšce d5 z boku a střelce staví na g2. **Královský indický útok** je systém podobný londýnskému: Jf3, g3, Sg2, O-O, d3, Jbd2 a e4. Hodí se hlavně proti francouzskému a caro-kannskému rozestavění, kdy bílý dostane strukturu královské indické s tempem navíc.',
    },
    {
      t: 'board',
      moves: ['e4', 'e6', 'd3', 'd5', 'Nd2', 'Nf6', 'Ngf3', 'c5', 'g3', 'Nc6', 'Bg2', 'Be7', 'O-O', 'O-O', 'e5', 'Nd7', 'Re1'],
      arrows: [
        ['h2', 'h4', 'red'],
        ['d2', 'f1', 'red'],
        ['b7', 'b5', 'green'],
        ['b5', 'b4', 'green'],
      ],
      orientation: 'white',
      caption: 'Královský indický útok proti francouzskému rozestavění po 9.Ve1. Pěšec e5 je klín, za kterým bílý chystá útok na krále (h4, Jf1–h2–g4). Černý odpoví pěšcovým útokem na dámském křídle …b5–b4.',
    },
    {
      t: 'p',
      text: 'Pro koho: křídelní zahájení sedí pozičním hráčům, kteří nechtějí memorovat teorii. Vyžadují ale dobré porozumění strukturám, protože jasný plán z prvních tahů nevyplývá.',
    },

    // ---------------- Gambity ----------------
    { t: 'h', text: 'Gambity' },
    {
      t: 'p',
      text: 'V gambitu jedna strana obětuje pěšce za vývin, otevřené linie nebo útok. V klubových partiích jsou gambity nebezpečné, protože obránce musí přesně počítat – a to je pro tebe dobrý trénink. Kromě královského gambitu potkáš často **Evansův gambit** v italské hře (4.b4), **Smith-Morrův gambit** proti sicilské (1.e4 c5 2.d4 cxd4 3.c3) a **Albinův protigambit** proti dámskému gambitu (1.d4 d5 2.c4 e5).',
    },
    {
      t: 'board',
      moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'e6', 'Bc4', 'Qc7', 'O-O', 'Nf6', 'Qe2', 'Ng4', 'h3'],
      line: ['Nd4', 'Nxd4', 'Qh2#'],
      arrows: [
        ['c7', 'h2', 'red'],
        ['g4', 'h2', 'red'],
      ],
      caption: 'Sibiřská past ve Smith-Morrově gambitu. Bílý chce vyhnat jezdce tahem 9.h3?, ale přijde 9…Jd4! Jezdec napadne dámu e2. Když ho bílý vezme 10.Jxd4??, následuje 10…Dh2 mat. I po 10.hxg4 Jxe2+ 11.Sxe2 má černý dámu za dva jezdce.',
      orientation: 'black',
    },
    {
      t: 'board',
      moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4'],
      line: ['exf2+', 'Ke2', 'fxg1=N+'],
      arrows: [
        ['e3', 'f2', 'red'],
        ['f2', 'g1', 'red'],
      ],
      caption: 'Laskerova past v Albinově protigambitu. Bílý vzal střelce 6.Sxb4?? (správně je 6.fxe3) a přijde 6…exf2+. Na 7.Kxf2 bere černý dámu na d1. Po 7.Ke2 následuje 7…fxg1=J+! – proměna v jezdce se šachem. Po 8.Vxg1 Sg4+ padá bílá dáma.',
      orientation: 'black',
    },
    {
      t: 'tip',
      text: 'Proti gambitu nemusíš znát teorii, stačí tři pravidla: **vyvíjej figury, udělej rošádu a ve správnou chvíli vrať pěšce**, abys dohnal vývin. Nejvíc partií proti gambitům se prohraje snahou udržet materiál za každou cenu.',
    },

    // ---------------- Repertoár ----------------
    { t: 'h', text: 'Jak si vybrat repertoár' },
    {
      t: 'list',
      ordered: true,
      items: [
        '**Jedno zahájení bílými, dvě obrany černými:** jednu proti 1.e4 a jednu proti 1.d4. Proti vzácnějším tahům (1.c4, 1.Jf3) ti zatím stačí zásady.',
        '**Vybírej podle stylu.** Rád útočíš? Italská hra, sicilská nebo královská indická. Máš rád pevné pozice? Londýnský systém, Caro-Kann, odmítnutý dámský gambit nebo Nimcovičova indická.',
        '**Uč se struktury, ne tahy.** Typické plány pro tvou pěšcovou strukturu ti pomohou, i když soupeř z teorie uhne.',
        '**Po partii zkontroluj zahájení.** Kde jsi z teorie vypadl a proč? Jeden opravený tah po každé partii stačí.',
        '**Nestřídej repertoár každý týden.** Vyplatí se, až v něm odehraješ desítky partií.',
      ],
    },
    {
      t: 'tip',
      text: 'U hráčů do 1600 rozhoduje zahájení o výsledku partie méně, než se zdá. Když se po dvanácti tazích dostaneš do normální pozice s vyvinutými figurami a bezpečným králem, splnilo zahájení svůj účel. Zbytek rozhodnou pozornost a taktika.',
    },
    { t: 'go', label: 'Trénovat repertoár', to: '/trenink/repertoar' },
  ],
};

/** Kvíz na konec kapitoly (sudé indexy `solution` hraje čtenář, liché soupeř). */
export const PREHLED_QUIZ: Block[] = [
  {
    t: 'choice',
    moves: ['e4', 'c5'],
    question: 'Jak se jmenuje zahájení po 1.e4 c5?',
    options: ['Francouzská obrana', 'Sicilská obrana', 'Caro-Kann', 'Skandinávská obrana'],
    correct: 1,
    explanation: 'Sicilská obrana. Černý bojuje o střed z boku: pěšec c5 hlídá d4. Francouzská začíná 1…e6, Caro-Kann 1…c6 a skandinávská 1…d5.',
  },
  {
    t: 'quiz',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6'],
    question: 'Petrovova obrana. Černý ustoupil jezdcem z e4 a otevřel sloupec e. Bílý na tahu vyhraje dámu.',
    solution: ['Nc6+'],
    explanation: 'Jc6+ je odtažený šach: jezdec uhne ze sloupce e, dáma e2 dá šach a jezdec c6 přitom napadá dámu d8. Černý musí řešit šach a dámu ztratí.',
  },
  {
    t: 'quiz',
    moves: ['e4', 'e5', 'f4', 'Bc5', 'fxe5'],
    orientation: 'black',
    question: 'Odmítnutý královský gambit. Bílý chamtivě vzal pěšce e5. Černý na tahu: potrestej ho.',
    solution: ['Qh4+', 'g3', 'Qxe4+'],
    explanation: 'Po f4 a fxe5 je diagonála e1–h4 otevřená. Dh4+ vynutí g3 a Dxe4+ napadne krále i věž h1. Bílý ztratí věž.',
  },
  {
    t: 'quiz',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4'],
    question: 'Francouzská obrana. Černý sebral pěšce d4 dámou. Bílý na tahu ho za to potrestá.',
    solution: ['Bb5+'],
    explanation: 'Sb5+ dává šach a zároveň odkryje dámu d1, která teď napadá černou dámu d4. Ať černý šach vyřeší jakkoli, přijde o dámu.',
  },
  {
    t: 'choice',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5'],
    orientation: 'black',
    question: 'Královská indická: bílý zavřel střed tahem 8.d5. Kde má černý hledat aktivní hru?',
    options: [
      'Na dámském křídle: …c6 a …b5',
      'Na královském křídle: …Je7, …Je8 (nebo …Jd7) a …f5',
      'Nikde, stačí čekat a přesouvat věže',
    ],
    correct: 1,
    explanation: 'Pěšcový řetěz d6–e5 míří na královské křídlo, a tam má černý víc prostoru. Jezdec c6 ustoupí na e7, jezdec f6 uvolní cestu pěšci f a úder …f5 napadne bílý řetěz u pěšce e4.',
  },
];

/** Pojmy do slovníčku, které v GLOSSARY zatím nejsou. */
export const PREHLED_TERMS: Term[] = [
  {
    id: 'sicilska-obrana',
    term: 'sicilská obrana',
    aliases: ['sicilská', 'sicilské obrany', 'sicilskou obranu', 'sicilské obraně', 'sicilské', 'sicilskou'],
    def: 'Obrana 1.e4 c5. Černý bojuje o střed z boku a po výměně na d4 dostane polootevřený sloupec c a nesouměrnou strukturu. Nejostřejší odpověď na 1.e4 a mezi mistry i nejčastější.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'najdorfova-varianta',
    term: 'Najdorfova varianta',
    aliases: ['Najdorf', 'Najdorfovy varianty', 'Najdorfovu variantu', 'Najdorfově variantě'],
    def: 'Hlavní varianta sicilské obrany: 1.e4 c5 2.Jf3 d6 3.d4 cxd4 4.Jxd4 Jf6 5.Jc3 a6. Tah …a6 hlídá b5 a připravuje …e5 nebo …b5.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'kralovsky-gambit',
    term: 'královský gambit',
    aliases: ['královského gambitu', 'královském gambitu', 'královským gambitem'],
    def: 'Zahájení 1.e4 e5 2.f4. Bílý obětuje pěšce za otevřený sloupec f a střed, ale oslabí si diagonálu e1–h4 u vlastního krále.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'petrovova-obrana',
    term: 'Petrovova obrana',
    aliases: ['Petrovovy obrany', 'Petrovovu obranu', 'Petrovově obraně', 'ruská obrana'],
    def: 'Obrana 1.e4 e5 2.Jf3 Jf6. Černý místo obrany pěšce e5 napadne e4. Pevná, často souměrná hra; po 3.Jxe5 se hraje nejdřív 3…d6.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'skandinavska-obrana',
    term: 'skandinávská obrana',
    aliases: ['skandinávské obrany', 'skandinávskou obranu', 'skandinávská'],
    def: 'Obrana 1.e4 d5. Po 2.exd5 Dxd5 dáma brzy vyjde do hry a bílý získá tempo útokem na ni, černý ale dostane jednoduchou a pevnou pozici.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'slovanska-obrana',
    term: 'slovanská obrana',
    aliases: ['slovanské obrany', 'slovanskou obranu', 'slovanská'],
    def: 'Obrana proti dámskému gambitu 1.d4 d5 2.c4 c6. Pěšec c6 kryje d5 a střelec c8 může ven na f5 nebo g4 dřív, než černý zahraje …e6.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'nimcovicova-indicka',
    term: 'Nimcovičova indická obrana',
    aliases: ['Nimcovičova indická', 'Nimcovičovy indické', 'Nimcovičovu indickou', 'Nimcovičově indické'],
    def: 'Obrana 1.d4 Jf6 2.c4 e6 3.Jc3 Sb4. Střelec váže jezdce c3 a bojuje o pole e4; po výměně na c3 má bílý dvojici střelců a zdvojené pěšce.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'grunfeldova-indicka',
    term: 'Grünfeldova indická obrana',
    aliases: ['Grünfeldova indická', 'Grünfeldovy indické', 'Grünfeldovu indickou', 'Grünfeld'],
    def: 'Obrana 1.d4 Jf6 2.c4 g6 3.Jc3 d5. Černý nechá bílého postavit velký pěšcový střed a hned na něj útočí střelcem g7, pěšcem …c5 a figurami.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'holandska-obrana',
    term: 'holandská obrana',
    aliases: ['holandské obrany', 'holandskou obranu', 'holandské obraně', 'holandská'],
    def: 'Obrana 1.d4 f5. Černý ovládá pole e4 a chystá útok na královském křídle, pěšec f5 ale oslabuje diagonálu e8–h5 k vlastnímu králi.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'anglicka-hra',
    term: 'anglická hra',
    aliases: ['anglické hry', 'anglickou hru', 'anglické hře', 'anglické zahájení'],
    def: 'Zahájení 1.c4. Bílý ovládá d5 z boku a často staví střelce na g2. Po 1…e5 jde o sicilskou obranu s obrácenými barvami a tempem navíc.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'retiho-zahajeni',
    term: 'Rétiho zahájení',
    aliases: ['Rétiho systém', 'Rétiho systému'],
    def: 'Zahájení 1.Jf3 d5 2.c4. Bílý napadá střed z boku a střelce vyvíjí na g2. Typický představitel hypermoderního pojetí zahájení.',
    chapter: 'prehled-zahajeni',
  },
  {
    id: 'repertoar',
    term: 'repertoár',
    aliases: ['repertoáru', 'repertoárem'],
    def: 'Soubor zahájení, která hráč pravidelně hraje: obvykle jedno bílými a po jedné obraně proti 1.e4 a 1.d4. Vyplatí se ho neměnit a učit se v něm hlavně typické plány.',
    chapter: 'prehled-zahajeni',
  },
];
