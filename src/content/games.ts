// Slavné partie s komentářem.
// Zápisy partií jsou historická fakta; komentáře jsou původní text.
// Všechny tahy ověřené knihovnou chess.js, „zastávky“ (stops) ověřené Stockfishem (hloubka 18, multipv 3).

export interface GameStop {
  /** index do moves: zastávka nastane PŘED zahráním moves[ply] (moves[ply] je tedy správná odpověď) */
  ply: number;
  question: string;
  /** přijímané tahy v SAN (obvykle jen [moves[ply]]) */
  answer: string[];
  hint?: string;
}

export interface FamousGame {
  id: string;
  title: string;
  white: string;
  black: string;
  year: number;
  event: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  /** 1–3 věty: proč je partie důležitá a na co se dívat */
  lead: string;
  /** závěrečné ponaučení */
  lesson: string;
  /** strana, jejíž hru sledujeme */
  orientation: 'white' | 'black';
  level: 1 | 2 | 3;
  /** celá partie v anglické SAN notaci od základního postavení */
  moves: string[];
  /** klíč i = komentář se zobrazí PO zahrání moves[i] */
  notes: Record<number, string>;
  stops: GameStop[];
}

const m = (s: string): string[] => s.replace(/\d+\./g, ' ').trim().split(/\s+/);

export const FAMOUS_GAMES: FamousGame[] = [
  // ---------------------------------------------------------------- 1
  {
    id: 'morphy-opera',
    title: 'Partie v opeře',
    white: 'Paul Morphy',
    black: 'vévoda Karel Brunšvický a hrabě Isouard',
    year: 1858,
    event: 'Paříž (lóže opery)',
    result: '1-0',
    lead:
      'Morphy hrál tuto partii během představení v pařížské opeře proti dvěma šlechticům, kteří se spolu radili. Sleduj, jak bílý dává přednost vývinu figur před sbíráním pěšců a jak rychle přijde trest za zaostalý vývin a krále ve středu.',
    lesson:
      'Vývin je důležitější než pěšec. Morphy dostal do hry všechny figury, obětí otevřel linie ke králi, který zůstal ve středu, a pak odstraňoval obránce (Vxd7, Sxd7+). Na konci stačila oběť dámy a mat dvěma posledními figurami. Když máš víc figur ve hře než soupeř, otevírej pozici.',
    orientation: 'white',
    level: 1,
    moves: m(
      '1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#',
    ),
    notes: {
      3: 'Philidorova obrana. Je pevná, ale trochu pasivní – černý střelec f8 je teď zavřený za vlastním pěšcem d6.',
      5: 'Vazba jezdce na dámu. Vypadá to aktivně, ale černý se brzy bude muset střelce vzdát za jezdce a bílý tím získá dvojici střelců i náskok ve vývinu.',
      7: 'Černý musí měnit: po 4...dxe5? 5.Dxd8+ Kxd8 6.Jxe5 by ztratil pěšce. Bílá dáma se ale teď s tempem dostane do hry.',
      10: 'Bílý vyvíjí figuru a zároveň hrozí **Dxf7#**. Tah, který vyvíjí a hrozí současně, je v zahájení ideální.',
      11: 'Černý kryje f7 a vyvíjí jezdce. Bílá dáma ale přeskočí na b3 a napadne najednou f7 i b7 – dvojí úder.',
      13: 'Dáma brání f7, ale zavírá vlastního střelce f8. Morphy mohl brát pěšce 8.Dxb7, ale raději vyvíjí další figuru – útok je pro něj cennější než pěšec.',
      16: 'Vazba jezdce f6. Spočítej figury v boji: bílý má aktivní dámu, oba střelce a jezdce, černý jen dámu a jezdce.',
      17: '**Chyba.** Černý chce zahnat střelce, ale otevírá hru, zatímco jeho král stojí uprostřed a figury na královském křídle spí. Lepší bylo klidné 9...Dc7.',
      18: 'Oběť jezdce za dva pěšce. Bílý otevírá linie k černému králi – a protože má víc figur ve hře, otevřená pozice hraje pro něj.',
      20: 'Šach a zároveň vazba: jezdec b8 se musí postavit na d7 a tam bude svázaný ke králi.',
      22: 'Rošáda s útokem: věž se hned postaví proti svázanému jezdci d7. Bílý přidává další a další útočníky na stejný bod.',
      23: 'Černý brání d7 věží. Teď na d7 útočí dvě bílé figury a brání ji tři černé – bílý ale umí obránce odstranit.',
      24: 'Bílý obětuje kvalitu (věž za jezdce), aby rozbil obranu. Po braní věží přijde druhá bílá věž na d1 a jezdec d7 je znovu svázaný.',
      26: 'Do hry přichází poslední bílá figura. Podívej se na černého: střelec f8 a věž h8 se ještě nepohnuly.',
      27: 'Černý nabízí výměnu dam, aby se zbavil útoku. Morphy ale už vidí rozhodující kombinaci.',
      28: 'Odstranění obránce: střelec bere věž se šachem a jezdec f6 bere zpět – tím ale uvolní diagonálu střelci g5, který teď hlídá pole d8.',
      29: 'Po 15...Dxd7 by černý ještě chvíli vzdoroval, i když s velkou materiální ztrátou. Takto přichází mat ve dvou tazích.',
      30: '**Oběť dámy!** Jezdec ji musí vzít – tím odejde z d7 a otevře věži sloupec d.',
      32: 'Mat! Věž na d8 je chráněná střelcem g5. Morphy dal mat posledními dvěma figurami, které mu zbyly.',
    },
    stops: [
      {
        ply: 18,
        question:
          'Černý napadl střelce pěšcem b5, ale jeho král stojí stále uprostřed a polovina figur spí. Co bys zahrál?',
        answer: ['Nxb5'],
        hint: 'Otevři linie k černému králi obětí. Která figura může vzít pěšce b5?',
      },
      {
        ply: 24,
        question: 'Jezdec d7 je svázaný ke králi. Jak využiješ, že ho bílý napadá a černý ho musí bránit?',
        answer: ['Rxd7'],
        hint: 'Vezmi na d7 věží – druhá věž pak naváže tlak znovu.',
      },
      {
        ply: 30,
        question: 'Najdi mat ve dvou tazích!',
        answer: ['Qb8+'],
        hint: 'Oběť dámy odláká jezdce z d7 a otevře věži sloupec d.',
      },
    ],
  },

  // ---------------------------------------------------------------- 2
  {
    id: 'anderssen-nesmrtelna',
    title: 'Nesmrtelná partie',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    year: 1851,
    event: 'Londýn (volná partie)',
    result: '1-0',
    lead:
      'Anderssen obětoval střelce, obě věže a nakonec i dámu – a vyhrál matem třemi lehkými figurami. Je to nejslavnější partie romantického šachu, ve kterém vývin a útok na krále znamenaly víc než materiál.',
    lesson:
      'Materiál není všechno – rozhoduje, kolik figur se účastní boje. Na konci měl bílý mnohem méně materiálu, ale všechny jeho figury útočily, zatímco černé stály doma nebo v rohu. Poučení pro obránce: chamtivé braní (Dxb2, Sxg1, Dxa1+) odvedlo černou dámu daleko od krále.',
    orientation: 'white',
    level: 2,
    moves: m(
      '1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7#',
    ),
    notes: {
      2: 'Královský gambit: bílý obětuje pěšce, aby otevřel sloupec f a získal střed.',
      5: 'Šach dámou. Bílý král už nemůže rošovat, ale na f1 stojí docela bezpečně – a černá dáma se brzy stane terčem.',
      7: 'Černý vrací pěšce, aby odlákal bílého střelce z diagonály, která míří na f7.',
      10: 'Vývin s tempem – jezdec napadá dámu. Tak se hraje gambit: každý tah vyvíjí a ještě něco hrozí.',
      17: 'Černý zase táhne pěšcem místo vývinu. Jeho střelci i jezdec b8 stále stojí doma.',
      18: 'Ostrý tah: bílý vyhání jezdce a nechává střelce b5 napospas. Počítač by dnes volil klidnější 10.Sa4, Anderssen ale vsadil na útok.',
      21: 'Černý vzal střelce a má figuru navíc. Lepší bylo 11...h5. Teď bílí pěšci honí černou dámu a každý jejich tah je pro bílého tempo zdarma.',
      24: 'Dáma musí znovu ustupovat. Bílý získává prostor a čas, černý nevyvíjí.',
      27: 'Jezdec ustupuje domů, aby ho bílí pěšci nechytili. Černý má po čtrnácti tazích vyvinutou jen dámu.',
      28: 'Bílý bere zpět gambitového pěšce, vyvíjí střelce a připravuje se vyhnat dámu dál.',
      31: 'Černý konečně vyvíjí figuru – a hned napadá věž g1.',
      32: 'Anderssen věž nebrání. Jezdec napadá dámu a míří na c7, kde by dal vidličku králi a věži a8.',
      33: 'Dáma bere pěšce a napadá věž a1. Na pohled má černý obrovskou materiální převahu.',
      34: 'Slavný tah: bílý nabízí obě věže! Střelec bere černému králi pole e7 a f8. Počítače dnes ukazují, že černý se mohl ubránit, ale u šachovnice je takový útok velmi těžké odrazit.',
      35: 'Černý bere první věž. Podle počítače bylo přesnější hned 18...Dxa1+.',
      36: 'Tichý, ale silný tah: pěšec e5 zavírá diagonálu a1–h8, takže se černá dáma už nemůže vrátit k obraně pole g7.',
      37: 'Černý bere i druhou věž, a to se šachem.',
      38: 'Bílému chybí obě věže a střelec. Hrozí ale Jxg7+ a pak Df6+ s matem – a všechny černé figury kromě dámy a střelce g1 stojí doma.',
      39: '**Rozhodující chyba.** Jezdec chce krýt pole c7, ale mat už se nedá odvrátit. Lepší bylo 20...Sa6, i když i pak by bílý měl silný útok.',
      40: 'Jezdec bere pěšce se šachem a vyhání krále na d8.',
      42: '**Oběť dámy!** Jezdec g8 ji musí vzít, protože král nemá kam uhnout.',
      44: 'Mat třemi lehkými figurami: jezdci d5 a g7 a střelec e7. Bílý obětoval obě věže, střelce i dámu.',
    },
    stops: [
      {
        ply: 40,
        question:
          'Bílý má mnohem méně materiálu, ale všechny jeho figury míří na černého krále. Najdi mat ve třech tazích!',
        answer: ['Nxg7+'],
        hint: 'Začni šachem jezdcem, který bere pěšce.',
      },
      {
        ply: 42,
        question: 'Mat ve dvou tazích – stačí jedna odvážná oběť.',
        answer: ['Qf6+'],
        hint: 'Dáma dá šach na f6. Kdo ji může vzít a které pole se tím uvolní?',
      },
      {
        ply: 44,
        question: 'Dej mat jedním tahem.',
        answer: ['Be7#'],
        hint: 'Střelec d6 má ještě jednu práci.',
      },
    ],
  },

  // ---------------------------------------------------------------- 3
  {
    id: 'anderssen-vecne-zelena',
    title: 'Věčně zelená partie',
    white: 'Adolf Anderssen',
    black: 'Jean Dufresne',
    year: 1852,
    event: 'Berlín (volná partie)',
    result: '1-0',
    lead:
      'Evansův gambit a jedna z nejkrásnějších kombinací 19. století. Sleduj, jak bílý otevírá linie proti černému králi, který zůstal ve středu, a jak závěrečná kombinace využije dvojšach.',
    lesson:
      'Když soupeř hrozí mat, nejdřív zkontroluj vlastní šachy – vynucené tahy mají přednost. Dufresne myslel jen na svůj útok (Dxf3 s hrozbou Dxg2#) a přehlédl, že bílý bude šachovat až do matu. Zapamatuj si také dvojšach: na něj neexistuje jiná obrana než tah králem.',
    orientation: 'white',
    level: 2,
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O d3 8.Qb3 Qf6 9.e5 Qg6 10.Re1 Nge7 11.Ba3 b5 12.Qxb5 Rb8 13.Qa4 Bb6 14.Nbd2 Bb7 15.Ne4 Qf5 16.Bxd3 Qh5 17.Nf6+ gxf6 18.exf6 Rg8 19.Rad1 Qxf3 20.Rxe7+ Nxe7 21.Qxd7+ Kxd7 22.Bf5+ Ke8 23.Bd7+ Kf8 24.Bxe7#',
    ),
    notes: {
      6: 'Evansův gambit: bílý obětuje pěšce, aby získal tempo (c3) a silný střed (d4).',
      10: 'Střed se otevírá. Černý král ještě nerošoval – v otevřené pozici je to vždy nebezpečné.',
      13: 'Černý vrací pěšce, aby bílý nemohl brát cxd4 a postavit ideální střed. Pěšce d3 bílý později sebere.',
      14: 'Dáma míří na f7 – nejslabší bod v černém táboře.',
      16: 'Pěšec bere černým figurám pole f6 a d6 a omezuje je.',
      20: 'Střelec se postaví na diagonálu a3–f8 proti jezdci e7. Kdyby jezdec odtáhl, černý by nemohl rošovat.',
      21: 'Černý vrací další pěšce, aby odlákal bílou dámu a získal čas.',
      27: 'Černý pořád nerošoval. Bezpečnější bylo 14...O-O – král ve středu je terčem.',
      29: 'Nepřesnost: dáma napadá jezdce e4, ale bílý ho tahem Sxd3 pokryje, sebere pěšce a ještě získá tempo. Lepší bylo 15...d2.',
      30: 'Bílý sebral pěšce a pokryl jezdce. Střelec d3 teď míří přes jezdce e4 na dámu f5 – hrozí odtažený útok, a tak dáma musí uhnout.',
      32: 'Oběť jezdce, která otevře sloupec e. Počítač dnes ukazuje, že klidné 17.Vad1 bylo ještě silnější, Anderssen ale zvolil přímý útok.',
      34: 'Pěšec na f6 napadá jezdce e7, který je svázaný ke králi. Černý ale za jezdce získal sloupec g proti bílému králi.',
      35: 'Černý hrozí Dxf3 a Vxg2+. Obě strany útočí – rozhodne, kdo bude rychlejší.',
      36: 'Tichý tah, který chystá past: věž obsazuje sloupec d a míří na d7. Bílý ignoruje hrozby černého. (Objektivně byla hra po tomto tahu zhruba vyrovnaná.)',
      37: '**Rozhodující chyba.** Černý bere jezdce a hrozí Dxg2#. Neviděl ale, že bílý má šachy, které přijdou dřív. Správně bylo 19...Sd4! nebo 19...Dh3 s vyrovnanou hrou.',
      38: 'Oběť věže se šachem. Bílý nemusí bránit mat na g2 – bude šachovat až do konce.',
      39: 'Po 20...Kd8 by se černý ještě bránil. Takto přichází mat ve čtyřech tazích.',
      40: '**Oběť dámy!** Otevírá sloupec d pro věž. Král musí brát.',
      42: '**Dvojšach:** šachuje střelec f5 i věž d1, kterou střelec odkryl. Na dvojšach se nedá bránit braním ani zakrytím – jen tahem králem.',
      44: 'Další šach. Kdyby král šel na d8, mat by byl stejný.',
      46: 'Mat. Střelec a3 bere jezdce e7; pole e8 kryje střelec d7 a pole g7 pěšec f6.',
    },
    stops: [
      {
        ply: 38,
        question:
          'Černý právě vzal jezdce a hrozí mat na g2. Bílý je ale na tahu. Najdi vítěznou kombinaci!',
        answer: ['Rxe7+'],
        hint: 'Šachy mají přednost. Začni obětí věže na e7.',
      },
      {
        ply: 40,
        question: 'Mat ve čtyřech tazích. Najdeš první, nejtěžší tah?',
        answer: ['Qxd7+'],
        hint: 'Dáma se obětuje na d7, aby otevřela sloupec d pro věž.',
      },
      {
        ply: 42,
        question: 'Král stojí na d7. Jak dát šach, proti kterému není jiná obrana než útěk králem?',
        answer: ['Bf5+'],
        hint: 'Dvojšach – střelec odtáhne a odkryje věž d1.',
      },
    ],
  },

  // ---------------------------------------------------------------- 4
  {
    id: 'reti-tartakower',
    title: 'Mat uprostřed šachovnice',
    white: 'Richard Réti',
    black: 'Savielly Tartakower',
    year: 1910,
    event: 'Vídeň',
    result: '1-0',
    lead:
      'Velmi krátká partie s jasným poučením: král, který zůstal ve středu, a otevřený sloupec d. Sleduj, proč bílý nechá jezdce viset a co z toho vznikne.',
    lesson:
      'Když ti soupeř nabízí figuru, zeptej se proč. Réti nechal jezdce e4 viset, protože viděl oběť dámy a dvojšach Sg5+. A obráceně: dokud tvůj král stojí ve středu a soupeřova věž je na otevřeném sloupci, nesbírej materiál – nejdřív bezpečí krále.',
    orientation: 'white',
    level: 1,
    moves: m('1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Qd3 e5 6.dxe5 Qa5+ 7.Bd2 Qxe5 8.O-O-O Nxe4 9.Qd8+ Kxd8 10.Bg5+ Kc7 11.Bd8#'),
    notes: {
      1: 'Caro-Kannova obrana – solidní zahájení, ve kterém černý podporuje pěšce d5 pěšcem c6.',
      7: 'Černý napadá jezdce e4 a vyvíjí se.',
      8: 'Neobvyklý tah. Dáma brání jezdce a bílý chystá dlouhou rošádu – věž pak bude na sloupci d za dámou.',
      9: 'Aktivní tah, kterým černý otevírá střed, i když jeho král stojí uprostřed a bílá dáma míří po sloupci d.',
      11: 'Šach dámou, po kterém černý získá pěšce zpět.',
      13: 'Černý má materiál zpět a napadá jezdce e4. Jeho dáma ale opustila d8 a král je stále ve středu.',
      14: 'Bílý jezdce nebrání a rošuje. Věž d1 se postavila za dámu na sloupec d – to je klíč ke kombinaci.',
      15: '**Chyba.** Černý bere jezdce a přehlédl mat. Měl hrát např. 8...Se7 a připravit rošádu; bílý by měl lepší hru, ale nic by neprohrál hned.',
      16: '**Oběť dámy!** Po braní stojí černý král na d8 – přímo na sloupci d proti bílé věži.',
      18: '**Dvojšach:** šachuje střelec g5 i věž d1. Král musí uhnout.',
      19: 'Na 10...Ke8 by přišlo 11.Vd8#.',
      20: 'Mat! Střelec d8 je chráněný věží d1. Pole b6 kryje střelec, pole d6 a d7 věž, ostatní pole zabírají černé figury.',
    },
    stops: [
      {
        ply: 16,
        question: 'Černý právě vzal jezdce. Najdi mat ve třech tazích! Pozor – začíná se obětí.',
        answer: ['Qd8+'],
        hint: 'Dáma se obětuje na d8, aby černý král skončil na sloupci d proti věži.',
      },
      {
        ply: 20,
        question: 'Král utekl na c7. Dej mat jedním tahem.',
        answer: ['Bd8#'],
        hint: 'Střelec se postaví přímo před krále – a kdo ho chrání?',
      },
    ],
  },

  // ---------------------------------------------------------------- 5
  {
    id: 'capablanca-tartakower',
    title: 'Aktivní král ve věžovce',
    white: 'José Raúl Capablanca',
    black: 'Savielly Tartakower',
    year: 1924,
    event: 'New York',
    result: '1-0',
    lead:
      'Ukázková koncovka od mistra techniky. Capablanca dvakrát daruje pěšce, aby jeho král a věž byli co nejaktivnější – a dokáže, že v koncovce je aktivita důležitější než počet pěšců.',
    lesson:
      'V koncovce je král silná útočná figura – Capablanca ho poslal až na f6. Věž patří na otevřený sloupec a na sedmou řadu. A pěšec navíc neznamená nic proti aktivním figurám: bílý obětoval pěšce c3 i f4, aby jeho král, věž a volný pěšec g vytvořili matovou síť.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.d4 e6 2.Nf3 f5 3.c4 Nf6 4.Bg5 Be7 5.Nc3 O-O 6.e3 b6 7.Bd3 Bb7 8.O-O Qe8 9.Qe2 Ne4 10.Bxe7 Nxc3 11.bxc3 Qxe7 12.a4 Bxf3 13.Qxf3 Nc6 14.Rfb1 Rae8 15.Qh3 Rf6 16.f4 Na5 17.Qf3 d6 18.Re1 Qd7 19.e4 fxe4 20.Qxe4 g6 21.g3 Kf8 22.Kg2 Rf7 23.h4 d5 24.cxd5 exd5 25.Qxe8+ Qxe8 26.Rxe8+ Kxe8 27.h5 Rf6 28.hxg6 hxg6 29.Rh1 Kf8 30.Rh7 Rc6 31.g4 Nc4 32.g5 Ne3+ 33.Kf3 Nf5 34.Bxf5 gxf5 35.Kg3 Rxc3+ 36.Kh4 Rf3 37.g6 Rxf4+ 38.Kg5 Re4 39.Kf6 Kg8 40.Rg7+ Kh8 41.Rxc7 Re8 42.Kxf5 Re4 43.Kf6 Rf4+ 44.Ke5 Rg4 45.g7+ Kg8 46.Rxa7 Rg1 47.Kxd5 Rc1 48.Kd6 Rc2 49.d5 Rc1 50.Rc7 Ra1 51.Kc6 Rxa4 52.d6',
    ),
    notes: {
      3: 'Holandská struktura: černý ovládá pole e4, ale oslabuje pole e5 a diagonálu e8–h5 ke svému králi.',
      17: 'Jezdec obsazuje silné pole e4 a černý nabízí výměny.',
      23: 'Černý vyměnil střelce za jezdce. Bílý má teď střelce proti jezdci a slabší pěšce na c3 a c4.',
      36: 'Bílý prolamuje střed pěšcem e4 a otevírá sloupec e pro věž.',
      44: 'Bílý chystá postup pěšcem h. Cíl: otevřít sloupec h pro věž.',
      48: 'Výměna dam a pak i věží. Bílý jde do koncovky, protože ví, že v ní bude mít aktivnější věž i krále.',
      52: 'Pěšec h postupuje dál, aby se otevřel sloupec h.',
      56: 'Věž obsazuje jediný otevřený sloupec. Pravidlo: **věže patří na otevřené sloupce**.',
      58: 'Věž na sedmé řadě! Napadá pěšce c7 a drží černého krále na základní řadě.',
      59: 'Černá věž se musí stáhnout do pasivní obrany pěšce c7.',
      62: 'Bílý získává prostor. Pěšec na g5 pomáhá věži h7 a později se může stát volným pěšcem.',
      65: '**Nepřesnost.** Černý nabízí výměnu jezdce za střelce. Pak vznikne čistá věžovka, ve které bílý král a věž budou mnohem aktivnější než černé figury.',
      67: 'Na šachovnici je věžová koncovka s rovným počtem pěšců. Rozhodne aktivita: bílá věž na h7 a pěšec g5 proti pasivní černé věži.',
      68: '**Klíčová myšlenka.** Bílý nechá pěšce c3 vzít se šachem, protože jeho král míří přes h4 na g5 a f6, kde podpoří pěšce g. Aktivní král je víc než pěšec.',
      70: 'Král vyráží dopředu. Černá věž sbírá pěšce na dámském křídle, ale tráví tím čas.',
      72: 'Pěšec jde dopředu a bílý nabízí i pěšce f4. Teď hrozí Kg5–f6 s matovými hrozbami a proměnou.',
      73: 'Černý vzal druhého pěšce – má jich teď o dva víc. Podívej se ale, jak blízko je bílý král a pěšec g6 k černému králi.',
      76: 'Král se postavil vedle pěšce g6 a hrozí **Vh8#**. Černý musí uhnout králem.',
      78: 'Šach zatlačí krále do rohu a věž pak sebere pěšce c7.',
      80: 'Bílý vzal pěšce zpět. Černý král je uvězněný v rohu a jeho věž sama nic nezmůže.',
      82: 'Další pěšec padá.',
      88: 'Pěšec na sedmé řadě. Černý král se musí držet u něj a do boje na dámském křídle už nezasáhne.',
      90: 'Věž sbírá pěšce na dámském křídle.',
      92: 'Bílý král se vrací do středu, aby podpořil volného pěšce d.',
      96: 'Pěšec d se rozjíždí k proměně, kryje ho král.',
      102: 'Černý se vzdal. Pěšec d dojde do dámy: černý král hlídá pěšce g7 a jedna věž proti bílému králi, věži a dvěma volným pěšcům nestačí.',
    },
    stops: [
      {
        ply: 56,
        question: 'Sloupec h se právě otevřel. Jaký tah je nejaktivnější?',
        answer: ['Rh1'],
        hint: 'Věže patří na otevřené sloupce.',
      },
      {
        ply: 68,
        question:
          'Pěšec c3 je napadený černou věží. Budeš ho bránit, nebo zvolíš aktivní plán, i když přijdeš o pěšce?',
        answer: ['Kg3'],
        hint: 'Král chce jít přes h4 k pěšci g5 – i za cenu pěšce c3.',
      },
      {
        ply: 72,
        question: 'Bílý král stojí na h4, věž na h7. Jak nejrychleji vytvořit rozhodující hrozby?',
        answer: ['g6'],
        hint: 'Pěšec g má jít dopředu, i když tím daruješ pěšce f4.',
      },
      {
        ply: 76,
        question: 'Najdi tah, kterým bílý král vytvoří matovou hrozbu.',
        answer: ['Kf6'],
        hint: 'Postav krále vedle pěšce g6 – co pak hrozí věž z h7?',
      },
    ],
  },

  // ---------------------------------------------------------------- 6
  {
    id: 'rotlewi-rubinstein',
    title: 'Rubinsteinova nesmrtelná',
    white: 'Georg Rotlewi',
    black: 'Akiba Rubinstein',
    year: 1907,
    event: 'Lodž',
    result: '0-1',
    lead:
      'Hrajeme za černého. Rubinstein trestá pomalou hru bílého: oba černí střelci míří vedle sebe na bílého krále a závěrečná série obětí rozbije obranu.',
    lesson:
      'Rubinstein hrál nejdřív jednoduše – vyvíjel figury a mířil střelci na krále. Bílý ztrácel tempa (střelec táhl třikrát) a oslaboval se (f4, e5). Když útočíš, i dáma může zůstat pod útokem, pokud jsou tvé hrozby silnější. Obrázek dvou střelců mířících vedle sebe na krále stojí za zapamatování.',
    orientation: 'black',
    level: 2,
    moves: m(
      '1.d4 d5 2.Nf3 e6 3.e3 c5 4.c4 Nc6 5.Nc3 Nf6 6.dxc5 Bxc5 7.a3 a6 8.b4 Bd6 9.Bb2 O-O 10.Qd2 Qe7 11.Bd3 dxc4 12.Bxc4 b5 13.Bd3 Rd8 14.Qe2 Bb7 15.O-O Ne5 16.Nxe5 Bxe5 17.f4 Bc7 18.e4 Rac8 19.e5 Bb6+ 20.Kh1 Ng4 21.Be4 Qh4 22.g3 Rxc3 23.gxh4 Rd2 24.Qxd2 Bxe4+ 25.Qg2 Rh3',
    ),
    notes: {
      11: 'Bílý vyměnil pěšce ve středu a černý vyvinul střelce s tempem.',
      14: 'Bílý hraje pěšci na dámském křídle. Získává prostor, ale ztrácí čas na vývin.',
      24: 'Bílý střelec táhl už potřetí (Sd3, Sxc4, Sd3). Černý mezitím vyvíjí jednu figuru za druhou.',
      25: 'Věž se staví na sloupec d proti bílé dámě.',
      27: 'Oba černí střelci teď míří na královské křídlo bílého: b7 na g2 a d6 na h2.',
      29: 'Černý nabízí výměnu jezdců, aby se jeho střelec dostal na e5 a mířil na h2 i b2.',
      32: 'Bílý vyhání střelce, ale oslabuje diagonálu a7–g1 a pole kolem svého krále.',
      34: 'Bílý chce převzít iniciativu ve středu, i když jeho figury stojí nesourodě.',
      35: 'Poslední černá figura vstupuje do hry – věž na otevřený sloupec c.',
      36: '**Chyba.** Bílý vyhání jezdce, ale ten skočí na g4 ke králi a střelec dá šach na b6 po diagonále a7–g1, kterou bílý oslabil tahy f4 a e4. Lepší bylo 19.Kh1.',
      37: 'Střelec dává šach přesně po diagonále, kterou bílý otevřel.',
      39: 'Jezdec skáče ke králi. Hrozí Dh4 s útokem na h2.',
      40: 'Bílý chce vyměnit nebezpečného střelce b7.',
      41: 'Černý hrozbu na b7 ignoruje a útočí: hrozí **Dxh2#**.',
      42: 'Bílý brání mat a napadá dámu.',
      43: '**Fantastický tah.** Černý nechává dámu stát! Hrozí Vxg3 a Sxe4+ s útokem na krále.',
      44: 'Bílý vzal dámu. Útok teď vedou věže a střelci.',
      45: 'Další oběť: věž napadá dámu a odvádí ji od obrany střelce e4. Na 24.Sxb7 by přišlo 24...Vxe2 s rozhodujícím útokem.',
      47: 'Střelec bere se šachem a dlouhá diagonála a8–h1 je otevřená.',
      48: 'Jediná rozumná obrana proti šachu (25.Vf3 by stálo věž).',
      49: 'Bílý se vzdal. Hrozí Vxh2# a bílý může mat jen o pár tahů oddálit obětováním materiálu.',
    },
    stops: [
      {
        ply: 41,
        question: 'Bílý napadl střelce b7. Jak nejlépe zaútočit na bílého krále?',
        answer: ['Qh4'],
        hint: 'Dáma se přidá k jezdci g4 – co pak hrozí na h2?',
      },
      {
        ply: 43,
        question: 'Bílý napadl tvou dámu pěšcem g3. Ustoupíš, nebo najdeš něco silnějšího?',
        answer: ['Rxc3'],
        hint: 'Nech dámu stát a přiveď do útoku věž c8.',
      },
      {
        ply: 45,
        question: 'Bílý vzal dámu. Najdi pokračování útoku!',
        answer: ['Rd2'],
        hint: 'Odlákej bílou dámu od obrany střelce e4.',
      },
      {
        ply: 49,
        question: 'Poslední tah partie – po něm se bílý vzdal. Jak přivést do útoku věž?',
        answer: ['Rh3', 'Rc2'],
        hint: 'Věž míří na pole h2.',
      },
    ],
  },

  // ---------------------------------------------------------------- 7
  {
    id: 'byrne-fischer',
    title: 'Partie století',
    white: 'Donald Byrne',
    black: 'Robert James Fischer',
    year: 1956,
    event: 'New York (Rosenwaldův memoriál)',
    result: '0-1',
    lead:
      'Hrajeme za černého. Třináctiletý Bobby Fischer porazil silného mistra obětí dámy. Partie ukazuje, jak potrestat soupeře, který zanedbá vývin, a jak hrát s figurami proti dámě.',
    lesson:
      'Bílý porušil pravidla zahájení: dáma táhla mnohokrát a král zůstal ve středu. Fischer to potrestal otevřením hry. Oběť dámy fungovala díky odtaženým šachům („mlýnek“), které vrátily spoustu materiálu. A konec ukazuje, že spolupracující věž, střelci a jezdec dají mat i bez dámy.',
    orientation: 'black',
    level: 3,
    moves: m(
      '1.Nf3 Nf6 2.c4 g6 3.Nc3 Bg7 4.d4 O-O 5.Bf4 d5 6.Qb3 dxc4 7.Qxc4 c6 8.e4 Nbd7 9.Rd1 Nb6 10.Qc5 Bg4 11.Bg5 Na4 12.Qa3 Nxc3 13.bxc3 Nxe4 14.Bxe7 Qb6 15.Bc4 Nxc3 16.Bc5 Rfe8+ 17.Kf1 Be6 18.Bxb6 Bxc4+ 19.Kg1 Ne2+ 20.Kf1 Nxd4+ 21.Kg1 Ne2+ 22.Kf1 Nc3+ 23.Kg1 axb6 24.Qb4 Ra4 25.Qxb6 Nxd1 26.h3 Rxa2 27.Kh2 Nxf2 28.Re1 Rxe1 29.Qd8+ Bf8 30.Nxe1 Bd5 31.Nf3 Ne4 32.Qb8 b5 33.h4 h5 34.Ne5 Kg7 35.Kg1 Bc5+ 36.Kf1 Ng3+ 37.Ke1 Bb4+ 38.Kd1 Bb3+ 39.Kc1 Ne2+ 40.Kb1 Nc3+ 41.Kc1 Rc2#',
    ),
    notes: {
      7: 'Černý rošoval a nechává bílého postavit pěšce do středu. Plán: později na střed zaútočit figurami (Grünfeldova indická obrana).',
      10: 'Dáma táhne brzy a ještě několikrát potáhne – to bude bílého stát tempa.',
      18: 'Dáma táhne už potřetí. Bílý pořád nevyvinul střelce f1 a nerošoval.',
      19: 'Černý dokončuje vývin a vazbou napadá jezdce f3, který kryje střed.',
      20: '**Chyba.** Bílý vyvíjí střelce, ale zapomíná na krále. Měl hrát 11.Se2 a rošovat.',
      21: '**Úžasný tah.** Jezdec se nabízí. Po 12.Jxa4 Jxe4 by se otevřela diagonála černého střelce g7 i sloupec e a bílý král ve středu by se dostal pod palbu.',
      23: 'Černý vyměnil jezdce a oslabil pěšce e4.',
      25: 'Černý bere pěšce. Bílý teď může vzít pěšce e7 s útokem na dámu i věž, ale černý má připravenou odpověď.',
      27: 'Černý věž f8 nebrání. Dáma napadá pěšce d4 a přes něj míří na f2 – a bílý král je stále ve středu.',
      29: 'Jezdec bere pěšce c3 a napadá věž d1. Pěšce d4 už nekryje žádný bílý pěšec a míří na něj střelec g7 i dáma b6.',
      30: 'Bílý napadá dámu a věž zároveň.',
      31: 'Šach! Zakrývání by stálo materiál, a tak bílý král jde na f1 – rošovat už nikdy nebude.',
      33: '**Slavná oběť dámy.** Místo ústupu dámou Fischer napadá střelce c4. Když bílý vezme dámu, přijde řada odtažených šachů.',
      34: 'Bílý bere dámu. Po 18.Dxc3 by přišlo 18...Dxc5! 19.dxc5 Sxc3 a černý má figuru navíc.',
      35: 'Začíná „mlýnek“: střelec a jezdec střídavě šachují a jezdec přitom sbírá materiál.',
      39: 'Odtažený šach: jezdec bere pěšce d4 a šach dává střelec c4.',
      43: 'Jezdec se vrací na c3 a znovu odkrývá šach. Teď si černý vezme zpět i střelce b6.',
      47: 'Věž napadá dámu s tempem a přidává se do hry.',
      49: 'Bilance: za dámu má černý věž, dva střelce a pěšce navíc. Bílá věž h1 je navíc zavřená v rohu.',
      53: 'Další pěšec padá a bílý král je stále v nebezpečí.',
      71: 'Začíná závěrečný hon na krále. Černé figury šachují jedna za druhou.',
      81: 'Mat: věž, dva střelci a jezdec spolupracují jako tým. Bílá dáma na b8 jen přihlíží.',
    },
    stops: [
      {
        ply: 21,
        question: 'Bílý zanedbal vývin i bezpečí krále. Najdi překvapivý tah, který to potrestá!',
        answer: ['Na4'],
        hint: 'Jezdec b6 může skočit na pole, kde ho bílý může vzít – ale nevyplatí se mu to.',
      },
      {
        ply: 25,
        question: 'Bílý pěšec e4 je oslabený. Co zahraješ?',
        answer: ['Nxe4'],
        hint: 'Seber pěšce – a nevadí, že bílý pak napadne věž f8.',
      },
      {
        ply: 33,
        question: 'Bílý napadl tvou dámu. Ustoupit? Nebo je tu něco lepšího?',
        answer: ['Be6'],
        hint: 'Vyviň střelce s útokem na c4 a připrav odtažené šachy.',
      },
      {
        ply: 35,
        question: 'Bílý vzal dámu. Jak začneš sbírat materiál?',
        answer: ['Bxc4+'],
        hint: 'Šach střelcem – a pak odtažené šachy jezdcem.',
      },
    ],
  },

  // ---------------------------------------------------------------- 8
  {
    id: 'steinitz-bardeleben',
    title: 'Nedotknutelná věž',
    white: 'Wilhelm Steinitz',
    black: 'Curt von Bardeleben',
    year: 1895,
    event: 'Hastings',
    result: '1-0',
    lead:
      'Italská hra s otevřeným středem. Steinitz využije, že černý král nemůže bezpečně rošovat, obětuje pěšce pro silné pole e6 a nakonec jeho věž šachuje na sedmé řadě, aniž by ji černý mohl vzít.',
    lesson:
      'Král, který nerošoval, je slabina na celou partii. Steinitz obsadil otevřené sloupce (c a e), obětí pěšce získal pole e6 pro jezdce a pak využil, že černá dáma a věž byly napadené jen „na oko“: šachy měly přednost. Pozor na základní řadu – i obránce by se tu snadno nechal matovat.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb4+ 7.Nc3 d5 8.exd5 Nxd5 9.O-O Be6 10.Bg5 Be7 11.Bxd5 Bxd5 12.Nxd5 Qxd5 13.Bxe7 Nxe7 14.Re1 f6 15.Qe2 Qd7 16.Rac1 c6 17.d5 cxd5 18.Nd4 Kf7 19.Ne6 Rhc8 20.Qg4 g6 21.Ng5+ Ke8 22.Rxe7+ Kf8 23.Rf7+ Kg8 24.Rg7+ Kh8 25.Rxh7+',
    ),
    notes: {
      10: 'Bílý staví ideální střed e4 + d4. Černý ho musí rychle napadnout.',
      12: 'Bílý vyvíjí jezdce a pěšce e4 nebrání.',
      13: 'Nejostřejší bylo 7...Jxe4. Po 7...d5 se střed otevře a bílý má příjemnou hru.',
      17: 'Černý brání jezdce d5.',
      18: 'Vývin s tempem: střelec napadá černou dámu.',
      26: 'Věž na sloupci e váže jezdce e7 ke králi. Kdyby černý rošoval, jezdec by zůstal bez obrany a bílý by ho sebral – proto černý rošovat nemůže.',
      27: 'Černý chce dát krále na f7 a „rošovat ručně“.',
      30: 'Bílý obsadil oba otevřené sloupce: c i e.',
      31: '**Chyba.** Černý chce zpevnit d5, ale nechá bílého prolomit střed. Lepší bylo 16...Kf7 a dokončit evakuaci krále.',
      32: 'Oběť pěšce: bílý uvolňuje pole d4 pro jezdce, který skočí na e6.',
      34: 'Jezdec míří na e6 – silné pole uprostřed černého tábora.',
      36: 'Jezdec na e6 napadá g7 a c7 a svazuje černé figury.',
      38: 'Dáma míří na g7. Hrozí Dxg7+.',
      40: 'Jezdec dává šach a uvolňuje sloupec e pro věž.',
      41: 'Pozor: černá dáma napadá bílou dámu g4 a černá věž c8 napadá věž c1. Bílý nesmí ztratit ani tempo – ale má šachy.',
      42: 'Věž bere jezdce se šachem. Brát ji černý nemůže: po 22...Dxe7 23.Vxc8+ ztratí věž a po 22...Kxe7 přijde 23.Ve1+ s útokem.',
      43: 'Černý věž nebere. Teď ale hrozí Dxg4 a Vxc1+, takže bílý musí šachovat dál.',
      44: 'Věž dál šachuje. Kryje ji jezdec g5, takže král ji brát nemůže, a braní dámou by opět prohrálo po Vxc8+.',
      46: 'A znovu: po 24...Kxg7 25.Dxd7+ přijde černý o dámu, po 24...Dxg7 25.Vxc8+ o věž.',
      48: 'Tady von Bardeleben beze slova opustil turnajový sál a nechal si propadnout čas. Steinitz pak divákům ukázal mat v deseti tazích: 25...Kg8 26.Vg7+ Kh8 27.Dh4+ Kxg7 28.Dh7+ Kf8 29.Dh8+ Ke7 30.Dg7+ Ke8 31.Dg8+ Ke7 32.Df7+ Kd8 33.Df8+ De8 34.Jf7+ Kd7 35.Dd6#.',
    },
    stops: [
      {
        ply: 32,
        question: 'Černý král je stále ve středu. Jak otevřít hru a získat pro jezdce silné pole?',
        answer: ['d5'],
        hint: 'Obětuj pěšce d4 – uvolní se pole d4 pro jezdce.',
      },
      {
        ply: 42,
        question:
          'Tvoje dáma i věž c1 jsou napadené. Není čas na obranu – najdi silný šach!',
        answer: ['Rxe7+'],
        hint: 'Věž e1 může vzít jezdce. Proč ji černý nemůže vzít zpátky?',
      },
      {
        ply: 46,
        question: 'Věž na f7 dala šach a král utekl na g8. Jak pokračovat v útoku?',
        answer: ['Rg7+'],
        hint: 'Věž dá další šach na sedmé řadě – a ani tam ji nelze bezpečně vzít.',
      },
    ],
  },

  // ---------------------------------------------------------------- 9
  {
    id: 'lasker-bauer',
    title: 'Oběť dvou střelců',
    white: 'Emanuel Lasker',
    black: 'Johann Bauer',
    year: 1889,
    event: 'Amsterdam',
    result: '1-0',
    lead:
      'První slavná ukázka dvojité oběti střelců na h7 a g7. Lasker rozbije pěšcový kryt černého krále a dáma s věží pak útok dokončí.',
    lesson:
      'Dvojitá oběť střelců je klasický vzor: Sxh7+ a Sxg7 odstraní pěšce před králem, dáma šachuje a věž se připojí po třetí řadě (Vf3–h3). Předpokladem je, že soupeř nemá u krále obránce – Bauer dovolil výměnu svého jezdce f6. Když vidíš dva střelce mířící na krále, vzpomeň si na tuto partii.',
    orientation: 'white',
    level: 2,
    moves: m(
      '1.f4 d5 2.e3 Nf6 3.b3 e6 4.Bb2 Be7 5.Bd3 b6 6.Nc3 Bb7 7.Nf3 Nbd7 8.O-O O-O 9.Ne2 c5 10.Ng3 Qc7 11.Ne5 Nxe5 12.Bxe5 Qc6 13.Qe2 a6 14.Nh5 Nxh5 15.Bxh7+ Kxh7 16.Qxh5+ Kg8 17.Bxg7 Kxg7 18.Qg4+ Kh7 19.Rf3 e5 20.Rh3+ Qh6 21.Rxh6+ Kxh6 22.Qd7 Bf6 23.Qxb7 Kg7 24.Rf1 Rab8 25.Qd7 Rfd8 26.Qg4+ Kf8 27.fxe5 Bg7 28.e6 Rb7 29.Qg6 f6 30.Rxf6+ Bxf6 31.Qxf6+ Ke8 32.Qh8+ Ke7 33.Qg7+ Kxe6 34.Qxb7 Rd6 35.Qxa6 d4 36.exd4 cxd4 37.h4 d3 38.Qxd3',
    ),
    notes: {
      0: 'Birdovo zahájení. Bílý postaví střelce na b2 a d3, odkud oba míří na královské křídlo černého.',
      16: 'Jezdec se přesouvá na g3 – blíž k černému králi.',
      20: 'Jezdec obsadil silné pole e5. Po výměně se tam postaví střelec b2.',
      24: 'Dáma se chystá na královské křídlo.',
      25: '**Ztráta času.** Černý měl myslet na obranu krále, například 13...Jd7 a vyměnit nebezpečného střelce e5.',
      26: 'Jezdec napadá jezdce f6 – hlavního obránce černého krále. Po výměně zůstane pole h7 bez ochrany.',
      28: 'První oběť: střelec bere pěšce h7 se šachem.',
      30: 'Dáma bere jezdce se šachem. Teď by bílý mohl dát věčný šach, ale chce víc.',
      32: 'Druhá oběť! Bílý odstraňuje i pěšce g7 a černý král zůstane úplně bez krytu.',
      34: 'Dáma šachuje a bílý chystá přechod věže f1 přes f3 na h3.',
      36: '**Klíčový tah.** Věž se přes třetí řadu přesune na h3 a dá mat. Černý se může bránit jen vrácením materiálu.',
      37: 'Černý uvolňuje šestou řadu, aby se jeho dáma mohla dostat na h6 a krýt krále.',
      38: 'Šach. Černý musí dát dámu za věž.',
      42: 'Vidlička: dáma napadá oba střelce, e7 i b7. Jeden z nich padne.',
      44: 'Bílý má dámu a věž proti dvěma věžím a střelci a dva pěšce navíc – vyhraná pozice.',
      54: 'Bílý pěšec se valí na černého krále.',
      58: 'Bílý dává věž za střelce, aby úplně odkryl černého krále a dáma mohla šachovat.',
      66: 'Bílý vyhrál věž a zbytek je technika.',
      74: 'Černý se vzdal.',
    },
    stops: [
      {
        ply: 28,
        question: 'Černý jezdec f6 zmizel a pole h7 je bez obrany. Najdi útok!',
        answer: ['Bxh7+'],
        hint: 'Obětuj střelce na h7.',
      },
      {
        ply: 32,
        question: 'Král utekl na g8. Najdi druhou oběť, která rozbije jeho kryt.',
        answer: ['Bxg7'],
        hint: 'Druhý střelec bere pěšce g7.',
      },
      {
        ply: 38,
        question: 'Černý uvolnil šestou řadu pro dámu. Jak dokončit útok a vyhrát materiál?',
        answer: ['Rh3+'],
        hint: 'Věž dá šach na sloupci h.',
      },
    ],
  },

  // ---------------------------------------------------------------- 10
  {
    id: 'karpov-unzicker',
    title: 'Poziční škrcení',
    white: 'Anatolij Karpov',
    black: 'Wolfgang Unzicker',
    year: 1974,
    event: 'Nice (šachová olympiáda)',
    result: '1-0',
    lead:
      'Poziční mistrovství bez jediné oběti. Karpov získá prostor, otevře sloupec a, obsadí ho a soupeře úplně spoutá. Pak otevře druhou frontu na královském křídle.',
    lesson:
      'Ne každá výhra potřebuje kombinaci. Karpov získal prostor (d5, a4, b4), otevřel sloupec a a obsadil ho, pak otevřel druhou frontu (f4–f5). Černé figury zůstaly pasivní: jezdci na b7 a d8, střelec g7 za vlastními pěšci. Hledej otevřené sloupce, omezuj soupeřovy figury a když soupeř brání jedno křídlo, zaútoč na druhém.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O 9.h3 Na5 10.Bc2 c5 11.d4 Qc7 12.Nbd2 Nc6 13.d5 Nd8 14.a4 Rb8 15.axb5 axb5 16.b4 Nb7 17.Nf1 Bd7 18.Be3 Ra8 19.Qd2 Rfc8 20.Bd3 g6 21.Ng3 Bf8 22.Ra2 c4 23.Bb1 Qd8 24.Ba7 Ne8 25.Bc2 Nc7 26.Rea1 Qe7 27.Bb1 Be8 28.Ne2 Nd8 29.Nh2 Bg7 30.f4 f6 31.f5 g5 32.Bc2 Bf7 33.Ng3 Nb7 34.Bd1 h6 35.Bh5 Qe8 36.Qd1 Nd8 37.Ra3 Kf8 38.R1a2 Kg8 39.Ng4 Kf8 40.Ne3 Kg8 41.Bxf7+ Nxf7 42.Qh5 Nd8 43.Qg6 Kf8 44.Nh5',
    ),
    notes: {
      4: 'Španělská hra – jedno z nejklasičtějších zahájení.',
      16: 'Typický tah ve španělské hře: bílý nedovolí vazbu Sg4 a připravuje d4.',
      24: 'Bílý uzavírá střed a získává prostor. V uzavřené pozici rozhodují plány na křídlech.',
      25: 'Jezdec ustupuje pasivně dozadu. Z d8 nemá dobré pole.',
      26: 'Bílý otevírá sloupec a: pěšec b5 je napadený a černý musí reagovat.',
      30: 'Bílý napadá pěšce c5 a získává prostor na dámském křídle.',
      31: 'Jezdec na b7 je typicky špatně postavený – brání pěšce, ale do hry se nedostane.',
      42: 'Bílý připravuje zdvojení věží na sloupci a. Kdo ovládne jediný otevřený sloupec, ovládne pozici.',
      43: 'Černý uzavírá dámské křídlo. Na sloupci a má ale bílý volnou cestu.',
      46: 'Střelec vnikl na a7 a zablokoval černou věž a8. Bílý teď ovládne sloupec a.',
      47: 'Černý přeskupuje jezdce, ale jeho figury si navzájem překážejí.',
      50: 'Obě bílé věže stojí na sloupci a.',
      56: 'Dámské křídlo je zablokované, a tak Karpov přesouvá hru na královské křídlo: jezdec uvolňuje pěšci f cestu.',
      58: 'Druhá fronta – klasický princip: když soupeř brání jedno křídlo, zaútoč na druhém.',
      60: 'Bílý zavírá královské křídlo a bere černému ještě více prostoru. Černý střelec g7 je teď uvězněný za vlastními pěšci f6 a e5.',
      61: '**Chyba.** Černý zavírá pozici úplně a oslabuje světlá pole kolem krále (h5, g6). Bílé figury je brzy obsadí.',
      68: 'Střelec míří na h5, kde se postaví proti černému střelci f7 – obránci světlých polí.',
      78: 'Bílý nikam nespěchá a manévruje. Černý nemůže dělat nic jiného, než přesouvat krále tam a zpátky.',
      80: 'Těsně po časové kontrole Karpov vyměnil posledního obránce světlých polí. Počítač by zvolil i 41.Sg6, ale i tah z partie jasně vyhrává.',
      84: 'Dáma vnikla na g6 – světlé pole, které už nemá kdo bránit.',
      86: 'Černý se vzdal. Bílý hrozí Jxf6 a černé figury jsou tak spoutané, že nemají žádný užitečný tah.',
    },
    stops: [
      {
        ply: 46,
        question: 'Na sloupci a stojí proti sobě věže. Jak získat sloupec a pro sebe?',
        answer: ['Ba7'],
        hint: 'Střelec e3 může vniknout do černého tábora a zablokovat věž a8.',
      },
      {
        ply: 60,
        question: 'Bílý začal hrát na královském křídle tahem f4. Jak pokračovat?',
        answer: ['f5'],
        hint: 'Pěšec dál – uzavři střelci g7 cestu a získej prostor.',
      },
      {
        ply: 84,
        question: 'Černý ustoupil jezdcem na d8. Kam vnikne bílá dáma?',
        answer: ['Qg6'],
        hint: 'Světlá pole kolem černého krále už nemá kdo bránit.',
      },
    ],
  },
];
