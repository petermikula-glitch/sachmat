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
  /** strategické téma (pěšcová struktura), které partie učí – jen u vzorových partií */
  theme?: GameTheme;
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

/** Strategická témata vzorových partií (štítek v seznamu). */
export const GAME_THEMES = {
  iqp: 'Izolovaný pěšec',
  minority: 'Karlovarská struktura a minoritní útok',
  outpost: 'Slabé pole a dobrý jezdec',
  'open-file': 'Otevřený sloupec a sedmá řada',
  'pawn-chain': 'Pěšcový řetěz',
  'hanging-pawns': 'Visící pěšci',
  'bishop-pair': 'Dvojice střelců',
} as const;
export type GameTheme = keyof typeof GAME_THEMES;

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

  // ================================================================ vzorové partie podle strategického tématu
  // Zápisy ověřené proti veřejné databázi PGN Mentor; zastávky ověřené Stockfishem (hloubka 16, multipv 2).

  // ---------------------------------------------------------------- 11
  {
    id: 'botvinnik-vidmar',
    title: 'Izolovaný pěšec útočí',
    white: 'Michail Botvinnik',
    black: 'Milan Vidmar',
    year: 1936,
    event: 'Nottingham',
    result: '1-0',
    theme: 'iqp',
    lead:
      'Vzorová partie na **izolovaného dámského pěšce**. Bílý pěšec d4 nemá sousedy na sloupcích c a e – v koncovce by to byla slabina, ve střední hře ale dává prostor, pole e5 pro jezdce a otevřené linie pro figury. Sleduj, kam Botvinnik staví figury (Je5, Sb3, Dd3–h3, Vad1) a jak do útoku zapojí pěšce f.',
    lesson:
      'S izolovaným pěšcem hraj na útok: jezdec na e5, střelec na diagonále a2–g8, dáma a věže směrem ke králi a nakonec pěšec f (f4–f5), který otevře sloupec f a diagonálu na f7. Černý udělal dvě typické chyby: opustil blokádu pole d5 a nevyměnil figury, když mohl (16...Jfxd5). Bez výměn je izolovaný pěšec síla, po výměnách slabina.',
    orientation: 'white',
    level: 2,
    moves: m(
      '1.c4 e6 2.Nf3 d5 3.d4 Nf6 4.Bg5 Be7 5.Nc3 O-O 6.e3 Nbd7 7.Bd3 c5 8.O-O cxd4 9.exd4 dxc4 10.Bxc4 Nb6 11.Bb3 Bd7 12.Qd3 Nbd5 13.Ne5 Bc6 14.Rad1 Nb4 15.Qh3 Bd5 16.Nxd5 Nbxd5 17.f4 Rc8 18.f5 exf5 19.Rxf5 Qd6 20.Nxf7 Rxf7 21.Bxf6 Bxf6 22.Rxd5 Qc6 23.Rd6 Qe8 24.Rd7',
    ),
    notes: {
      13: 'Odmítnutý dámský gambit. Černý útočí na střed tahem …c5 a po výměnách na d4 a c4 vznikne pozice s izolovaným pěšcem.',
      16: 'Bílý bere pěšcem. Po …dxc4 zůstane pěšec d4 bez sousedů, ale otevře se sloupec e a figury dostanou prostor.',
      18: 'Typická pozice s **izolovaným pěšcem**. Plán bílého: aktivní figury, jezdec na e5 a tlak na královské křídlo. Plán černého: obsadit pole d5 před pěšcem, měnit figury a v koncovce na pěšce zaútočit.',
      19: 'Jezdec míří na d5. Pole před izolovaným pěšcem je pro černého nejdůležitější: jezdce z něj žádný pěšec nevyžene.',
      20: 'Střelec zůstává na diagonále a2–g8. Míří na d5 a přes něj na f7 – to se bude hodit.',
      22: 'Dáma se staví za střelce a odtud snadno přejde na královské křídlo.',
      24: 'Jezdec na e5 – další výhoda izolovaného pěšce. Pěšec d4 ho kryje a černý ho může vyhnat jen tahem …f6, který by oslabil pěšce e6.',
      26: 'Bílý nespěchá a přivádí do hry poslední figuru. Věž kryje pěšce d4, takže ostatní figury mají volné ruce k útoku.',
      27: 'Jezdec odchází z blokády, aby vyhnal dámu a uvolnil pole d5 střelci. Dáma ale odejde tam, kam stejně chtěla.',
      28: 'Dáma míří na e6 a h7. Spolu se střelcem b3 a jezdcem e5 tlačí na pěšce e6 a f7.',
      31: '**Nepřesnost.** Správně bylo brát druhým jezdcem (16...Jfxd5): černý by tím nabídl výměnu černopolných střelců a útok by zeslábl. Kdo hraje proti izolovanému pěšci, má měnit figury.',
      32: '**Klíčový plán.** Pěšec f půjde na f5 a vymění pěšce e6. Tím se otevře sloupec f pro věž a diagonála střelce b3 na pole f7.',
      33: 'Proti postupu f4–f5 už dobrá obrana není: po 17...g6 přijde 18.Sh6 a černý ztrácí kvalitu.',
      34: 'Pěšec e6 je napadený a po výměně se otevře sloupec f.',
      36: 'Věž se zapojila do útoku. Na pole f7 míří jezdec e5 i věž f5 (přes jezdce f6) a střelec b3 čeká za jezdcem d5.',
      37: '**Rozhodující chyba** – černý přehlédl kombinaci. Lepší bylo 19...Vc7, i když i pak má bílý velkou převahu.',
      38: '**Úder na f7!** Po 20...Kxf7 přijde 21.Sxf6 a černý král zůstane bez ochrany – například 21...gxf6 22.Dxh7+.',
      40: 'Odstranění obránce: jezdec f6 kryl jezdce d5.',
      41: 'Na 21...Jxf6 by přišlo 22.Vxf6! a potom 23.Dxc8+ – věž c8 nikdo nekryje a věž f7 je svázaná střelcem b3.',
      42: 'Věž bere jezdce s útokem na dámu. Bílý má pěšce navíc a útok pokračuje: věž f7 zůstává ve vazbě.',
      44: 'Věž dál honí dámu. Vzít ji nejde: po 23...Dxd6 by přišlo 24.Dxc8+.',
      46: 'Černý se vzdal. Věž f7 je svázaná a napadená věží i střelcem; po 24...Kh8 25.Vxf7 má bílý věž navíc.',
    },
    stops: [
      {
        ply: 24,
        question: 'Bílý má izolovaného pěšce d4. Kam patří jezdec f3?',
        answer: ['Ne5'],
        hint: 'Na pole, které pěšec d4 kryje a ze kterého jezdec míří na f7.',
      },
      {
        ply: 28,
        question: 'Černý jezdec napadl dámu. Kam s ní, aby pomohla útoku na krále?',
        answer: ['Qh3'],
        hint: 'Na královské křídlo – odtud míří na e6 a h7.',
      },
      {
        ply: 32,
        question: 'Figury stojí ideálně. Jak přivést do útoku i věž f1?',
        answer: ['f4'],
        hint: 'Pěšcem, který půjde na f5 a otevře sloupec f.',
      },
      {
        ply: 38,
        question: 'Na pole f7 míří jezdec, věž i střelec. Najdi úder!',
        answer: ['Nxf7'],
        hint: 'Oběť jezdce na f7 – věž f7 pak bude svázaná střelcem b3.',
      },
    ],
  },

  // ---------------------------------------------------------------- 12
  {
    id: 'botvinnik-zagorjanskij',
    title: 'Proti izolovanému pěšci',
    white: 'Michail Botvinnik',
    black: 'Jevgenij Zagorjanskij',
    year: 1943,
    event: 'Sverdlovsk',
    result: '1-0',
    theme: 'iqp',
    lead:
      'Stejný hráč, opačná strana: tady Botvinnik hraje **proti** izolovanému pěšci. Sleduj tři kroky: výměna lehkých figur, těžké figury proti pěšci d5 a nakonec druhá fronta na královském křídle – protože jedna slabina k výhře nestačí.',
    lesson:
      'Proti izolovanému pěšci: 1) ovládni pole před ním, 2) měň lehké figury, 3) napadni pěšce těžkými figurami, aby se soupeřovy figury musely postavit do obrany, 4) otevři druhou frontu jinde. Jedna slabina se obvykle ubrání, dvě už ne – obránce nestihne být na obou místech. Tomu se říká princip dvou slabin.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.Nf3 d5 2.c4 e6 3.b3 Nf6 4.Bb2 Be7 5.e3 O-O 6.Nc3 c5 7.cxd5 Nxd5 8.Nxd5 exd5 9.d4 cxd4 10.Qxd4 Bf6 11.Qd2 Nc6 12.Be2 Be6 13.O-O Bxb2 14.Qxb2 Qa5 15.Rfd1 Rad8 16.Rd2 Rd7 17.Rad1 Rfd8 18.h3 h6 19.Ne5 Nxe5 20.Qxe5 Qc5 21.Bf3 b6 22.Qb2 Rc8 23.Qe5 Rcd8 24.Rd4 a5 25.g4 Qc6 26.g5 hxg5 27.Qxg5 f6 28.Qg6 Bf7 29.Qg3 f5 30.Qg5 Qe6 31.Kh1 Qe5 32.Rg1 Rf8 33.Qh6 Rb8 34.Rh4 Kf8 35.Qh8+ Bg8 36.Rf4 Rbb7 37.Rg5 Rf7 38.Qh5 Qa1+ 39.Kg2 g6 40.Qxg6 Bh7 41.Qd6+ Rfe7 42.Qd8+',
    ),
    notes: {
      14: 'První výměna lehkých figur. Kdo hraje proti izolovanému pěšci, mění jezdce a střelce: útočit umí hlavně oni, a čím méně jich zbude, tím hůř se pěšec brání.',
      18: 'Černý má **izolovaného pěšce d5**. Bílý vzal dámou, aby mohl dál měnit figury a hned tlačil na pěšce po sloupci d.',
      19: 'Černý nabízí výměnu černopolných střelců – a dělá tím bílému radost: zmizí další lehká figura.',
      26: 'Na šachovnici zůstali jezdec a bělopolný střelec na každé straně. Černý střelec e6 musí hlídat pěšce d5 – je z něj jen „velký pěšec“.',
      28: 'Věž proti pěšci. Plán je jednoduchý: Vd2, Vad1 a černé figury budou muset pěšce d5 bránit.',
      32: 'Obě věže stojí na sloupci d. Černé věže musí stát naproti – jsou připoutané k obraně pěšce.',
      34: 'Okénko pro krále. Bílý má čas: černý nemá žádnou protihru, a tak si bílý nejdřív pojistí vlastního krále.',
      36: 'Bílý nabízí výměnu posledních jezdců. Po ní zůstanou jen těžké figury a střelci.',
      38: 'Dáma ve středu. Pěšce d5 teď hlídají skoro všechny černé figury.',
      40: 'Na pěšce d5 útočí čtyři figury a čtyři ho brání. Dobýt se nedá – ale černé figury se nemohou hnout.',
      44: 'Bílý opakuje tahy, aby získal čas na rozmyšlenou. Soupeř stejně nemůže nic podniknout.',
      46: 'Věž na blokádním poli d4. Odtud může po čtvrté řadě přejít i na královské křídlo – to je důležité pro další plán.',
      48: '**Druhá fronta.** Černé figury jsou svázané obranou pěšce d5 a nemohou rychle přejít ke králi. Bílý proto otevírá královské křídlo: pěšec g napadne pěšce h6 a otevře linie. Takový postup od vlastního krále si může dovolit jen proto, že černý nemá žádnou protihru.',
      52: 'Sloupec g je otevřený a černý král má před sebou jen pěšce f7 a g7.',
      53: 'Černý vyhání dámu, ale oslabuje pole g6 a e6.',
      57: 'Další oslabení: pole e5 a g5 teď patří bílým figurám a střelec f7 zůstává pasivní.',
      60: 'Král uvolňuje sloupec g pro věž.',
      62: 'Věž na otevřeném sloupci míří na pěšce g7.',
      65: '**Chyba.** Věž opouští obranu krále (lepší bylo 33...Se8). Bílý teď přivede k útoku i druhou věž.',
      66: 'Proto stála věž na čtvrté řadě: jedním tahem přešla od pěšce d5 ke králi. Hrozí vpád dámy na h7 nebo h8.',
      69: 'Střelec musel zakrýt šach a už se nepohne.',
      70: 'Věž napadá pěšce f5 – král stojí hned za ním.',
      72: 'Druhá věž útočí na f5. Pěšec padne a s ním i obrana krále.',
      78: 'Kryt černého krále je pryč.',
      82: 'Černý se vzdal: po 42...Ve8 43.Dd6+ Vee7 44.Sxd5 padne i pěšec d5 – ten, kolem kterého se celá partie točila.',
    },
    stops: [
      {
        ply: 28,
        question: 'Černý má izolovaného pěšce d5. Kam patří bílé věže? Začni tou z f1.',
        answer: ['Rfd1'],
        hint: 'Na sloupec d – proti pěšci.',
      },
      {
        ply: 36,
        question: 'Černému zbyl poslední jezdec. Jak mu nabídnout výměnu?',
        answer: ['Ne5'],
        hint: 'Jezdec f3 skočí do středu, kde ho černý jezdec může vzít.',
      },
      {
        ply: 46,
        question: 'Kam s věží d2, aby blokovala pěšce a zároveň mohla přejít na královské křídlo?',
        answer: ['Rd4'],
        hint: 'Na pole přímo před pěšcem d5.',
      },
      {
        ply: 48,
        question: 'Pěšec d5 je ubráněný a černé figury jsou připoutané k jeho obraně. Kde a čím otevřeš druhou frontu?',
        answer: ['g4'],
        hint: 'Na královském křídle – pěšcem, který půjde na g5 proti pěšci h6.',
      },
      {
        ply: 66,
        question: 'Černá věž odešla na b8. Jak přivést k útoku na krále věž d4?',
        answer: ['Rh4', 'Rf4'],
        hint: 'Po čtvrté řadě – na sloupec h.',
      },
    ],
  },

  // ---------------------------------------------------------------- 13
  {
    id: 'smyslov-keres',
    title: 'Minoritní útok',
    white: 'Vasilij Smyslov',
    black: 'Paul Keres',
    year: 1948,
    event: 'Moskva (turnaj o titul mistra světa)',
    result: '1-0',
    theme: 'minority',
    lead:
      '**Karlovarská struktura** a její hlavní plán – minoritní útok. Bílý pošle dva pěšce (a, b) proti třem černým, aby černému vytvořil slabého pěšce. Sleduj jednotlivé kroky: Vab1, b4, b5, výměna na c6, věž na otevřený sloupec b a na sedmou řadu.',
    lesson:
      'Minoritní útok v kostce: Vab1, b4, b5 a výměna na c6. Výsledkem je slabý pěšec (c6 nebo d5) a otevřený sloupec b, po kterém věž vnikne na sedmou řadu. Keres se bránil aktivně (…h5–h4, později …c5), ale každý jeho pěšcový tah nechal další slabinu – a pěšci a5 a h4 nakonec padli. Cílem minoritního útoku není mat, ale slabina, která vydrží až do koncovky.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 c6 5.e3 Nbd7 6.cxd5 exd5 7.Bd3 Be7 8.Nf3 O-O 9.Qc2 Re8 10.O-O Nf8 11.Rab1 Ng6 12.b4 Bd6 13.b5 Bd7 14.bxc6 Bxc6 15.Qb3 Be7 16.Bxf6 Bxf6 17.Bb5 Qd6 18.Rfc1 h5 19.Ne2 h4 20.Bxc6 bxc6 21.Qa4 Ne7 22.Rb7 a5 23.h3 Reb8 24.Rcb1 Rxb7 25.Rxb7 c5 26.Rb5 cxd4 27.Nexd4 Rc8 28.Nb3 Bc3 29.Qxh4 Rc4 30.g4 a4 31.Nbd4 Bxd4 32.Nxd4 Qe5 33.Nf3 Qd6 34.Ra5 Rc8 35.Rxa4 Ng6 36.Qh5 Qf6 37.Qf5 Qc6 38.Ra7 Rf8 39.Rd7 d4 40.Rxd4 Ra8 41.a4',
    ),
    notes: {
      11: '**Karlovarská struktura**: bílí pěšci d4 a e3 proti černým c6 a d5. Bílý má polootevřený sloupec c, černý sloupec e. Tahle struktura určuje plány na celou partii.',
      19: 'Typický manévr černého: jezdec jde přes f8 na g6 nebo e6 a uvolní cestu střelci c8.',
      20: 'Začátek **minoritního útoku**. Věž podpoří pěšce b, který půjde na b4 a b5 a napadne pěšce c6.',
      22: 'Dva bílí pěšci (a, b) jdou proti třem černým (a, b, c). Cílem není prostor, ale slabina v černém táboře.',
      24: 'Pěšec dorazil. Ať černý udělá cokoli, něco mu zeslábne: po výměně na c6 a braní pěšcem zůstane zaostalý pěšec c6, po …cxb5 izolovaný pěšec d5.',
      25: 'Černý chce brát na c6 střelcem, aby mu zaostalý pěšec nezůstal.',
      27: 'Na c6 stojí střelec místo pěšce. Pěšec d5 je ale teď izolovaný a pěšec b7 stojí na otevřeném sloupci b.',
      28: 'Dáma na sloupec b: tlačí na b7 a d5 zároveň.',
      30: 'Bílý mění střelce za jezdce, který kryl pěšce d5.',
      32: 'Důležitý tah: bílý chce vyměnit střelce c6. Když černý vezme zpět pěšcem, vznikne přece jen zaostalý pěšec c6 – přesně to, o co minoritnímu útoku jde.',
      34: 'Druhá věž na polootevřený sloupec c.',
      35: 'Keres ví, že pasivní obranou by prohrál, a hledá protihru na královském křídle.',
      39: 'Hotovo: černý má **zaostalého pěšce c6** na polootevřeném sloupci. Postoupit nemůže (pole c5 hlídá pěšec d4) a musí ho bránit figury.',
      40: 'Dáma napadá pěšce c6 a a7.',
      42: 'Věž na sedmé řadě – odměna za otevřený sloupec b. Napadá a7 a svazuje černé figury.',
      44: 'Okénko pro krále. Pěšec h4 se dostal daleko od svých – později z něj bude druhá slabina.',
      46: 'Bílý zdvojuje věže, přesnější ale bylo nejdřív vyměnit na b8 (24.Vxb8+). Teď se černý zaostalého pěšce zbaví.',
      49: 'Černý se zbavuje zaostalého pěšce. Zůstanou mu ale jiné slabiny: izolovaný pěšec d5 a vzdálení pěšci a5 a h4.',
      50: 'Věž z páté řady tlačí na pěšce a5 a c5.',
      52: 'Jezdec stojí na blokádním poli d4 před izolovaným pěšcem.',
      54: 'Jezdec napadá pěšce a5 – útočí na něj už věž, dáma i jezdec.',
      55: 'Střelec jde bránit pěšce a5 – a přestává krýt pěšce h4.',
      56: 'Druhá slabina padla. Dva vzdálené pěšce najednou černý ubránit nemohl.',
      57: 'Věž napadá dámu po čtvrté řadě.',
      58: 'Pěšec útok zakryje a vezme jezdci pole f5.',
      60: 'Jezdec se vrací do středu a zavírá věži čtvrtou řadu.',
      68: 'Druhý pěšec. S dvěma pěšci navíc je výhra otázkou techniky.',
      72: 'Bílý nabízí výměnu dam: s dvěma pěšci navíc je koncovka nejjednodušší cesta k výhře.',
      76: 'Věž na sedmé řadě napadá pěšce f7 a pěšce d5 zezadu.',
      80: 'Černý se vzdal. Bílý má dva pěšce navíc a volný pěšec a se dá do pohybu.',
    },
    stops: [
      {
        ply: 20,
        question: 'Karlovarská struktura. Na kterém křídle má bílý hrát a kterým tahem věže plán připraví?',
        answer: ['Rab1'],
        hint: 'Na dámském křídle: věž podpoří postup pěšce b.',
      },
      {
        ply: 24,
        question: 'Pěšec stojí na b4. Jak pokračuje minoritní útok?',
        answer: ['b5'],
        hint: 'Pěšec jde dál a napadne pěšce c6.',
      },
      {
        ply: 32,
        question: 'Na c6 stojí střelec místo pěšce. Jak černému přece jen vnutit slabého pěšce c6?',
        answer: ['Bb5'],
        hint: 'Nabídni výměnu střelců – černý bude muset brát pěšcem.',
      },
      {
        ply: 42,
        question: 'Sloupec b je otevřený. Kam s věží?',
        answer: ['Rb7'],
        hint: 'Na sedmou řadu.',
      },
      {
        ply: 54,
        question: 'Černý má dva vzdálené slabé pěšce: a5 a h4. Jak napadnout jednoho tak, aby padl druhý?',
        answer: ['Nb3'],
        hint: 'Jezdec napadne pěšce a5 – a střelec f6 nemůže krýt oba.',
      },
    ],
  },

  // ---------------------------------------------------------------- 14
  {
    id: 'smyslov-rudakovskij',
    title: 'Jezdec na d5',
    white: 'Vasilij Smyslov',
    black: 'Iosif Rudakovskij',
    year: 1945,
    event: 'Moskva (mistrovství SSSR)',
    result: '1-0',
    theme: 'outpost',
    lead:
      'Jak se dobývá **slabé pole**. Černý tahem …e5 oslabí pole d5 a Smyslov postupně odstraní všechny jeho obránce. Jezdec, který se na d5 usadí, je pak silnější než černý střelec zavřený za vlastními pěšci – dobrý jezdec proti špatnému střelci.',
    lesson:
      'Slabé pole se dobývá výměnou jeho obránců: Smyslov vyhnal střelce (f5), nechal vyměnit bělopolné střelce a jezdce f6 odstranil tahem Sg5 a Sxf6. Jezdec na d5 pak byl silnější než střelec zavřený za pěšci d6 a e5 a útok na krále se s ním hrál skoro sám. Dej si pozor na tah …e5 vedle vlastního pěšce d6: pole d5 už potom žádný pěšec neochrání.',
    orientation: 'white',
    level: 2,
    moves: m(
      '1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 d6 6.Be2 Be7 7.O-O O-O 8.Be3 Nc6 9.f4 Qc7 10.Qe1 Nxd4 11.Bxd4 e5 12.Be3 Be6 13.f5 Bc4 14.Bxc4 Qxc4 15.Bg5 Rfe8 16.Bxf6 Bxf6 17.Nd5 Bd8 18.c3 b5 19.b3 Qc5+ 20.Kh1 Rc8 21.Rf3 Kh8 22.f6 gxf6 23.Qh4 Rg8 24.Nxf6 Rg7 25.Rg3 Bxf6 26.Qxf6 Rg8 27.Rd1 d5 28.Rxg7',
    ),
    notes: {
      9: 'Scheveningenská varianta sicilské obrany: černí pěšci d6 a e6 hlídají pole d5 a e5.',
      21: 'Černý vyhání střelce, ale platí za to: pole d5 už nikdy nenapadne černý pěšec. Zatím ho hlídají jezdec f6 a střelec c8.',
      23: 'Střelec míří na d5. O tohle pole se teď bude bojovat.',
      24: 'Pěšec vyhání střelce z e6 – jednoho ze dvou obránců pole d5.',
      25: '**Nepřesnost.** Černý sám nabízí výměnu bělopolných střelců – a právě bělopolný střelec mohl pole d5 hlídat. Lepší bylo 13...Sd7.',
      28: '**Klíč partie.** Střelec napadá jezdce f6 – posledního obránce pole d5. Výměna střelce za jezdce se tu vyplatí.',
      31: 'Oba obránci pole d5 jsou pryč.',
      32: '**Jezdec na d5.** Stojí uprostřed šachovnice, žádný pěšec ho nevyžene a černý ho nemá čím vyměnit: zbyl mu jen černopolný střelec, který na bílé pole d5 nedosáhne.',
      33: 'Brát pěšce c2 bylo nebezpečné: po 17...Dxc2 18.Vf2 Dc6 19.Vc1 a 20.Jc7 by černý ztratil kvalitu. Střelec na d8 ale jen kryje pole c7 a k ničemu aktivnímu se nedostane.',
      34: 'Klidný tah: kryje pěšce c2 a bere černé dámě pole d4 a b4. Bílý nespěchá, jezdec z d5 neuteče.',
      36: 'Pěšec vyhání dámu z aktivního pole.',
      40: 'Věž jde přes třetí řadu na královské křídlo. Jezdec na d5 drží celou černou pozici v šachu, a tak si bílý může dovolit útok na krále.',
      41: 'Černý chce uvolnit pole g8 pro věž, ale teď přijde průlom. Tvrdší obrana byla 21...f6.',
      42: '**Průlom.** Pěšec rozbíjí kryt krále: po 22...gxf6 se otevře sloupec g, po 22...g6 23.Dh4 by dáma vnikla na h6.',
      44: 'Dáma napadá pěšce f6 a míří na h7.',
      46: 'Jezdec konečně opouští d5: bere pěšce, napadá věž g8 a hrozí mat na h7.',
      47: 'Jediná obrana proti matu na h7.',
      48: 'Věž napadá věž g7 – jediného obránce pole h7.',
      50: 'Vazba: věž g7 je svázaná ke králi.',
      52: 'Poslední figura do hry – věž napadá pěšce d6.',
      54: 'Černý se vzdal: po 28...Vxg7 29.Vxd5 Df8 30.Vd8 ztratí dámu.',
    },
    stops: [
      {
        ply: 24,
        question: 'Černý střelec e6 hlídá pole d5. Jak ho vyhnat a přitom získat prostor?',
        answer: ['f5'],
        hint: 'Pěšcem f.',
      },
      {
        ply: 28,
        question: 'Pole d5 hlídá už jen jezdec f6. Jak se ho zbavit?',
        answer: ['Bg5'],
        hint: 'Střelec e3 ho napadne a příštím tahem vymění.',
      },
      {
        ply: 32,
        question: 'Obránci jsou pryč. Kam patří jezdec?',
        answer: ['Nd5'],
        hint: 'Na pole, které už nikdy nenapadne černý pěšec.',
      },
      {
        ply: 42,
        question: 'Jezdec ovládá střed a věž stojí na f3. Jak rozbít pěšce před černým králem?',
        answer: ['f6'],
        hint: 'Pěšec f jde ještě o krok dál.',
      },
    ],
  },

  // ---------------------------------------------------------------- 15
  {
    id: 'fischer-petrosjan',
    title: 'Otevřený sloupec a sedmá řada',
    white: 'Robert James Fischer',
    black: 'Tigran Petrosjan',
    year: 1971,
    event: 'Buenos Aires (finále kandidátů, 7. partie)',
    result: '1-0',
    theme: 'open-file',
    lead:
      'Ukázka, jak se jedna výhoda mění v druhou. Fischer nejdřív hraje proti slabým pěšcům, potom obsadí silné pole c5, překvapivou výměnou získá **otevřený sloupec c** a po něm pronikne věží na **sedmou řadu**. Nakonec tam stojí obě věže.',
    lesson:
      'Fischer proměňoval jednu výhodu v druhou: slabí pěšci → silné pole c5 → otevřený sloupec c → věž na sedmé řadě → dvě věže na sedmé řadě. Neboj se vyměnit dobrou figuru, když za ni dostaneš něco většího. A zapamatuj si obraz ze závěru: dvě věže na sedmé řadě proti králi na osmé skoro vždy vyhrávají.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 a6 5.Bd3 Nc6 6.Nxc6 bxc6 7.O-O d5 8.c4 Nf6 9.cxd5 cxd5 10.exd5 exd5 11.Nc3 Be7 12.Qa4+ Qd7 13.Re1 Qxa4 14.Nxa4 Be6 15.Be3 O-O 16.Bc5 Rfe8 17.Bxe7 Rxe7 18.b4 Kf8 19.Nc5 Bc8 20.f3 Rea7 21.Re5 Bd7 22.Nxd7+ Rxd7 23.Rc1 Rd6 24.Rc7 Nd7 25.Re2 g6 26.Kf2 h5 27.f4 h4 28.Kf3 f5 29.Ke3 d4+ 30.Kd2 Nb6 31.Ree7 Nd5 32.Rf7+ Ke8 33.Rb7 Nxb4 34.Bc4',
    ),
    notes: {
      14: 'Bílý hned napadá střed. Chce otevřít linie, dokud černý nedokončil vývin.',
      19: 'Černému zůstali dva osamocení pěšci: izolovaný pěšec d5 a pěšec a6. Oba budou potřebovat ochranu figur.',
      24: 'Fischer mohl vyhrát kvalitu: 13.Sb5 axb5 14.Dxa8 O-O. Černý by ale za ni dostal aktivní figury. Raději volí koncovku, ve které má jasný plán a černý žádnou protihru.',
      26: 'Dámy jsou pryč a slabí pěšci a6 a d5 zůstali. Jezdec z a4 míří na c5.',
      30: '**Výměna obránce.** Černopolný střelec e7 hlídá pole c5. Po jeho výměně bude toto pole patřit bílému jezdci.',
      34: 'Pěšec kryje pole c5 pro jezdce a zároveň drží pěšce a6 na místě: na a5 už nemůže.',
      36: 'Jezdec na vysněném poli: napadá pěšce a6 i střelce e6.',
      37: 'Střelec musí pasivně krýt pěšce a6.',
      38: 'Malý tah proti jezdci f6: bere mu pole e4 a g4. Omezování soupeřových figur patří k technice.',
      40: 'Věž napadá pěšce d5 a zaměstnává jezdce f6 jeho obranou.',
      41: 'Černý chce zahrát …Sb5 a vyměnit bílého střelce d3.',
      42: '**Nejslavnější tah partie.** Fischer mění krásného jezdce za „špatného“ střelce! Střelec se chystal na b5 a hlavně: po výměně už nikdo nehlídá sloupec c a pole c7. Výhodu není nutné držet – má se proměnit v jinou. (Počítače později ukázaly, že ještě silnější bylo 22.a4 a že po tahu z partie se černý mohl přesnou hrou bránit. Myšlenka je ale poučná.)',
      44: 'Věž obsazuje otevřený sloupec c.',
      46: '**Věž na sedmé řadě.** Napadá pěšce f7 a černé figury drží v pasivitě.',
      47: 'Jezdec napadá věž e5.',
      50: 'Král jde do středu. V koncovce je to silná figura.',
      52: 'Pěšec bere jezdci pole e5.',
      57: 'Černý obětuje pěšce, aby nepustil bílého krále na d4, a uvolní pole d5 pro jezdce.',
      58: 'Volný pěšec d4 je spolehlivě zastavený střelcem d3 a králem.',
      59: '**Rozhodující chyba.** Jezdec stál mezi věží c7 a polem e7. Po jeho odchodu může na sedmou řadu i druhá věž.',
      60: '**Dvě věže na sedmé řadě.** Černý král je v matové síti.',
      63: 'Na 32...Kg8 by přišlo 33.Vg7+ Kh8 34.Vh7+ Kg8 35.Sc4 s rozhodujícím útokem.',
      64: 'Hrozí Vh7 a mat na h8.',
      66: 'Černý se vzdal. Střelec ustoupil z napadení a proti hrozbě Vh7 s matem na h8 už není rozumná obrana.',
    },
    stops: [
      {
        ply: 30,
        question: 'Pole c5 by se hodilo tvému jezdci, ale hlídá ho střelec e7. Co s tím?',
        answer: ['Bc5'],
        hint: 'Nabídni výměnu černopolných střelců.',
      },
      {
        ply: 34,
        question: 'Jak zajistit jezdci pole c5 a zároveň znehybnit pěšce a6?',
        answer: ['b4'],
        hint: 'Pěšcem b.',
      },
      {
        ply: 42,
        question: 'Černý chce hrát …Sb5 a vyměnit tvého střelce. Najdi Fischerovo slavné řešení!',
        answer: ['Nxd7+'],
        hint: 'Vyměň jezdce za střelce – sloupec c pak nebude mít kdo hlídat.',
      },
      {
        ply: 46,
        question: 'Sloupec c je tvůj. Kam s věží?',
        answer: ['Rc7'],
        hint: 'Na sedmou řadu.',
      },
      {
        ply: 60,
        question: 'Černý jezdec odešel z d7. Jak toho využít?',
        answer: ['Ree7'],
        hint: 'Druhá věž na sedmou řadu.',
      },
    ],
  },

  // ---------------------------------------------------------------- 16
  {
    id: 'tajmanov-najdorf',
    title: 'Pěšcový řetěz a útok na krále',
    white: 'Mark Tajmanov',
    black: 'Miguel Najdorf',
    year: 1953,
    event: 'Curych (turnaj kandidátů)',
    result: '0-1',
    theme: 'pawn-chain',
    lead:
      'Hrajeme za černého. Královská indická obrana se zavřeným středem: dva **pěšcové řetězy** proti sobě a každá strana útočí tam, kam její řetěz míří. Bílý na dámském křídle (c5), černý na královském (…f5, …f4, …g5, …g4). Sleduj, jak Najdorf nejdřív zabezpečí pole c7 a teprve potom zaútočí.',
    lesson:
      'V pozicích se zavřeným středem útoč tam, kam míří tvůj pěšcový řetěz: černý šel …f5, …f4, …g5, …g4 proti králi, bílý c5 a po sloupci c. Kdo je rychlejší, vyhrává – a útok na krále má vyšší cenu než pěšec na druhém křídle. Najdorf přitom nezapomněl na obranu: tahy …Vf7 a …Sf8 zavřely bílému vstup na c7 a teprve potom přišly oběti.',
    orientation: 'black',
    level: 3,
    moves: m(
      '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.O-O Nc6 8.d5 Ne7 9.Ne1 Nd7 10.Be3 f5 11.f3 f4 12.Bf2 g5 13.Nd3 Nf6 14.c5 Ng6 15.Rc1 Rf7 16.Rc2 Bf8 17.cxd6 cxd6 18.Qd2 g4 19.Rfc1 g3 20.hxg3 fxg3 21.Bxg3 Nh5 22.Bh2 Be7 23.Nb1 Bd7 24.Qe1 Bg5 25.Nd2 Be3+ 26.Kh1 Qg5 27.Bf1 Raf8 28.Rd1 b5 29.a4 a6 30.axb5 axb5 31.Rc7 Rg7 32.Nb3 Nh4 33.Rc2 Bh3 34.Qe2 Nxg2 35.Bxg2 Bxg2+ 36.Qxg2 Qh4 37.Qxg7+ Kxg7 38.Rg2+ Kh8 39.Ne1 Nf4 40.Rg3 Bf2 41.Rg4 Qh3 42.Nd2 h5 43.Rg5',
    ),
    notes: {
      14: 'Střed je zavřený. Vznikly dva **pěšcové řetězy**: bílý e4–d5 míří na dámské křídlo, černý d6–e5 na královské. Každý bude hrát tam, kam ukazují jeho pěšci.',
      17: 'Jezdec uvolňuje cestu pěšci f. Úder …f5 je hlavní plán černého.',
      19: 'Černý napadá pěšce e4.',
      20: 'Bílý pěšce e4 podepřel. Jeho řetěz se prodloužil: g2–f3–e4–d5.',
      21: 'Černý pěšce nemění, ale posouvá dál: jeho řetěz d6–e5–f4 teď míří přímo na bílého krále. Další přijde …g5 a …g4.',
      23: 'Pěšci jdou na krále. Černý si to může dovolit, protože střed je zavřený a bílý tam nemá žádný protiúder.',
      26: 'Bílý hraje na svém křídle: útočí na pěšce d6 – základnu černého řetězu – a otevírá sloupec c.',
      27: 'Jezdec jde blíž ke králi.',
      29: 'Užitečný tah na obě strany: věž kryje pole c7 proti vpádu po sloupci c a později přejde na g7.',
      31: 'Střelec kryje pěšce d6 a uvolňuje věži sedmou řadu. Všimni si, že Najdorf nejdřív zabezpečí dámské křídlo a teprve pak útočí.',
      33: 'Sloupec c je otevřený. Bílý ho obsadí, ale vstupní pole c7 je kryté.',
      35: 'Útok začíná. Pěšec g napadá f3 – základnu bílého řetězu.',
      37: '**Oběť pěšce.** Po 20.hxg3 fxg3 21.Sxg3 získá černý pole f4 pro jezdce a černá pole kolem bílého krále. Počítač by útok připravoval pomaleji, ale u šachovnice staví oběť bílého před těžké úkoly.',
      41: 'Jezdec napadá střelce a míří na f4.',
      42: 'Střelec se schovává, ale na h2 bude jen pasivním obráncem. Lepší bylo 22.Sf2.',
      43: 'Střelec jde na g5 a e3 – na černých polích kolem krále už bílý nemá obránce.',
      44: '**Chyba.** Jezdec jde bránit přes d2, ale je to pomalé.',
      49: 'Střelec se usadil na e3 – uprostřed bílého tábora.',
      51: 'Dáma se přidává. Na královském křídle má černý víc figur než bílý.',
      53: 'Poslední figura do útoku.',
      55: 'Tichý tah uprostřed útoku: pěšec bere jezdci d2 pole c4, odkud by napadl střelce e3.',
      60: 'Bílá věž konečně vnikla na sedmou řadu – ale pozdě.',
      63: 'Na pěšce g2 míří dáma, věž, jezdec a hned i střelec.',
      65: '**Úder!** Střelce nelze vzít: po 34.gxh3 přijde 34...Dg1+! 35.Sxg1 Vxg1+ 36.Kh2 Jxf3 mat.',
      67: 'Kryt bílého krále se rozpadá.',
      71: 'Věž g7 napadá bílou dámu a dobrý ústup není. Bílý ji proto dává za věž.',
      73: 'Materiál je skoro vyrovnaný, ale bílý král zůstal bez krytu a černá dáma s jezdcem a střelcem ho už nepustí.',
      79: 'Střelec napadá věž i jezdce e1.',
      83: 'Pěšec žene věž z g4.',
      84: 'Bílý se vzdal: po 43...Vg8 už svého krále neubrání.',
    },
    stops: [
      {
        ply: 19,
        question: 'Střed je zavřený. Kterým pěšcem začne černý hru na královském křídle?',
        answer: ['f5'],
        hint: 'Pěšcem f – napadne pěšce e4.',
      },
      {
        ply: 21,
        question: 'Bílý podepřel pěšce e4 tahem f3. Vyměníš na e4, nebo půjdeš dál?',
        answer: ['f4'],
        hint: 'Dál: pěšec získá prostor a uvolní cestu pěšci g.',
      },
      {
        ply: 29,
        question: 'Bílý se chystá vniknout po sloupci c na pole c7. Najdi tah, který brání a zároveň připravuje útok.',
        answer: ['Rf7'],
        hint: 'Věž f8 může krýt sedmou řadu a později přejít na g7.',
      },
      {
        ply: 41,
        question: 'Obětoval jsi pěšce a otevřel černá pole. Kam s jezdcem f6?',
        answer: ['Nh5'],
        hint: 'Na kraj – napadne střelce g3 a míří na f4.',
      },
      {
        ply: 65,
        question: 'Všechny figury míří na pěšce g2. Najdi úder!',
        answer: ['Bh3'],
        hint: 'Střelec d7 – a brát ho bílý nemůže.',
      },
    ],
  },

  // ---------------------------------------------------------------- 17
  {
    id: 'fischer-spasskij',
    title: 'Visící pěšci',
    white: 'Robert James Fischer',
    black: 'Boris Spasskij',
    year: 1972,
    event: 'Reykjavík (zápas o titul mistra světa, 6. partie)',
    result: '1-0',
    theme: 'hanging-pawns',
    lead:
      'Slavná partie zápasu století a učebnicová hra proti **visícím pěšcům** – dvojici c5 a d5, kterou nekryje žádný sousední pěšec. Fischer na ně nejdřív zaútočí, vymění jejich obránce a úderem e4 donutí jednoho k postupu. Potom hraje na polích, která pěšci opustili.',
    lesson:
      'Visící pěšci jsou silní, dokud stojí vedle sebe a mají oporu figur. Fischer je napadl (Da3, Vc1, Sb5), vyměnil jejich obránce (Jxe6) a úderem e4 donutil jednoho k postupu. Pak už hrál na polích, která pěšci opustili: střelec na c4, pěšci e5 a f5, věže na sloupci f. Spasskij prý po partii soupeři zatleskal.',
    orientation: 'white',
    level: 3,
    moves: m(
      '1.c4 e6 2.Nf3 d5 3.d4 Nf6 4.Nc3 Be7 5.Bg5 O-O 6.e3 h6 7.Bh4 b6 8.cxd5 Nxd5 9.Bxe7 Qxe7 10.Nxd5 exd5 11.Rc1 Be6 12.Qa4 c5 13.Qa3 Rc8 14.Bb5 a6 15.dxc5 bxc5 16.O-O Ra7 17.Be2 Nd7 18.Nd4 Qf8 19.Nxe6 fxe6 20.e4 d4 21.f4 Qe7 22.e5 Rb8 23.Bc4 Kh8 24.Qh3 Nf8 25.b3 a5 26.f5 exf5 27.Rxf5 Nh7 28.Rcf1 Qd8 29.Qg3 Re7 30.h4 Rbb7 31.e6 Rbc7 32.Qe5 Qe8 33.a4 Qd8 34.R1f2 Qe8 35.R2f3 Qd8 36.Bd3 Qe8 37.Qe4 Nf6 38.Rxf6 gxf6 39.Rxf6 Kg8 40.Bc4 Kh8 41.Qf4',
    ),
    notes: {
      13: 'Tartakowerova varianta dámského gambitu: černý vyvine střelce na b7 nebo e6 a později zahraje …c5.',
      23: 'Černý staví pěšce c5 vedle pěšce d5.',
      24: 'Vazba: pěšec c5 je svázaný k dámě e7. Bílý na něj útočí dámou, věží i pěšcem d4.',
      26: 'Střelec ztěžuje vývin jezdce b8: po …Jd7 by ho vyměnil a pěšec c5 by ztratil obránce.',
      29: 'Vznikli **visící pěšci** c5 a d5: stojí vedle sebe, žádný sousední pěšec je nekryje a oba jsou na polootevřených sloupcích. Dokud stojí vedle sebe, hlídají důležitá pole. Jakmile jeden postoupí, vzniknou díry a druhý zeslábne – bílý je proto bude napadat a nutit k postupu.',
      32: 'Střelec splnil úkol a vrací se. Z e2 může později na c4 nebo g4.',
      34: 'Jezdec skáče na d4, protože pěšec c5 je ve vazbě (18...cxd4 19.Dxe7). Chce vyměnit střelce e6 – obránce pěšce d5.',
      35: 'Dáma vystupuje z vazby, ale na pasivní pole.',
      37: 'Střelec je pryč a černí pěšci stojí na c5, d5 a e6. Vypadá to pevně, ale bílý má připravený úder.',
      38: '**Úder do středu.** Bílý napadá pěšce d5 a nutí černého k rozhodnutí: po výměně na e4 zůstanou slabí pěšci c5 a e6, po postupu …d4 dostane bílý pole c4 pro střelce a pěšcovou většinu na královském křídle.',
      39: '**Nepřesnost.** Pěšec d4 je sice volný a krytý, ale dál se nedostane – a bílí pěšci e a f se dají do pohybu. Menší zlo bylo 20...dxe4.',
      40: 'Pěšcová většina na královském křídle jde vpřed.',
      42: 'Pěšec bere černému jezdci pole f6 a pěšec e6 zůstává stát jako terč.',
      43: 'Přesnější bylo 22...Jb6, aby se střelec nedostal na c4.',
      44: 'Ideální pole: střelec stojí před pěšcem c5, tlačí na e6 a nikdo ho nevyžene.',
      46: 'Dáma přechází na královské křídlo a napadá pěšce e6.',
      47: 'Jezdec musí pasivně krýt pěšce e6.',
      48: 'Klidný tah: kryje střelce c4 a pěšec b2 už nestojí v dosahu věže b8. Před útokem se vyplatí odstranit vlastní slabiny.',
      50: '**Průlom.** Otevírá sloupec f a uvolňuje cestu pěšci e.',
      54: 'Obě věže stojí na sloupci f.',
      56: 'Dáma se staví za pěšce e a míří na pole g6.',
      60: 'Volný pěšec na e6 rozděluje černou pozici na dvě půlky. Černé figury se k obraně krále nedostanou.',
      62: 'Dáma ve středu ovládá celou šachovnici. Černý nemá žádný užitečný tah a jen čeká.',
      64: 'Fischer nespěchá a bere černému i poslední naději na protihru (…a4).',
      70: 'Střelec přechází na diagonálu b1–h7.',
      72: 'Hrozí 38.Vf8+! Jxf8 39.Vxf8+ Dxf8 40.Dh7 mat.',
      73: 'Jezdec zakrývá sloupec f.',
      74: '**Oběť kvality** odstraňuje posledního obránce krále.',
      78: 'Tichý tah: střelec se vrací ke krytí pěšce e6, aby věž f6 měla volné ruce.',
      80: 'Černý se vzdal: hrozí Vf8+ a jeho král se už neubrání.',
    },
    stops: [
      {
        ply: 34,
        question: 'Pěšec c5 je svázaný k dámě e7. Jak toho využije jezdec?',
        answer: ['Nd4'],
        hint: 'Skočí na pole, kde ho pěšec c5 nemůže vzít, a napadne střelce e6.',
      },
      {
        ply: 38,
        question: 'Černí pěšci c5, d5 a e6 vypadají pevně. Kterým úderem je bílý rozhýbe?',
        answer: ['e4'],
        hint: 'Pěšcem e – napadne pěšce d5.',
      },
      {
        ply: 44,
        question: 'Černý pěšec postoupil na d4. Které pole tím bílému daroval?',
        answer: ['Bc4'],
        hint: 'Pole c4 – pro střelce.',
      },
      {
        ply: 50,
        question: 'Všechno je připravené. Jak otevřít sloupec f?',
        answer: ['f5'],
        hint: 'Pěšec f napadne pěšce e6.',
      },
      {
        ply: 74,
        question: 'Černý jezdec zakryl sloupec f. Najdi rozhodující úder!',
        answer: ['Rxf6'],
        hint: 'Oběť kvality – jezdec byl poslední obránce krále.',
      },
    ],
  },

  // ---------------------------------------------------------------- 18
  {
    id: 'englisch-steinitz',
    title: 'Dvojice střelců',
    white: 'Berthold Englisch',
    black: 'Wilhelm Steinitz',
    year: 1883,
    event: 'Londýn',
    result: '0-1',
    theme: 'bishop-pair',
    lead:
      'Hrajeme za černého. Steinitz jako první ukázal, jak se vyhrává s **dvojicí střelců**: vyměnit dámy, pěšci sebrat soupeřovu jezdci všechna dobrá pole, získat prostor a ve správnou chvíli jednoho střelce vyměnit. Žádný útok na krále – jen postupné škrcení.',
    lesson:
      'Dvojice střelců je trvalá výhoda v otevřené pozici. Steinitzův recept: 1) vyměň dámy, 2) pěšci seber jezdci opěrná pole (…b6, …c5, …a5–a4), 3) získej prostor a přiveď krále, 4) ve správnou chvíli jednoho střelce vyměň a vnikni do soupeřova tábora. Výhodu není nutné držet až do konce – stačí ji proměnit v jinou.',
    orientation: 'black',
    level: 3,
    moves: m(
      '1.e4 e5 2.Nf3 Nc6 3.Bb5 g6 4.d4 exd4 5.Nxd4 Bg7 6.Be3 Nf6 7.Nc3 O-O 8.O-O Ne7 9.Qd2 d5 10.exd5 Nexd5 11.Nxd5 Qxd5 12.Be2 Ng4 13.Bxg4 Bxg4 14.Nb3 Qxd2 15.Nxd2 Rad8 16.c3 Rfe8 17.Nb3 b6 18.h3 Be6 19.Rfd1 c5 20.Bg5 f6 21.Bf4 Kf7 22.f3 g5 23.Rxd8 Rxd8 24.Be3 h6 25.Re1 f5 26.f4 Bf6 27.g3 a5 28.Nc1 a4 29.a3 Bc4 30.Kf2 gxf4 31.Bxf4 Bg5 32.Bxg5 hxg5 33.Ke3 Kf6 34.h4 gxh4 35.gxh4 Re8+ 36.Kf2 Rxe1 37.Kxe1 Ke5 38.Ne2 Bxe2 39.Kxe2 Kf4 40.c4 Kg4 41.Ke3 f4+ 42.Ke4 f3 43.Ke3 Kg3',
    ),
    notes: {
      17: 'Černý otevírá střed. Otevřená pozice se bude hodit střelcům.',
      23: 'Jezdec napadá střelce e3. Bílý se rozhodne jezdce vzít – a dá tím černému **dvojici střelců**.',
      25: 'Černý má dva střelce proti střelci a jezdci v otevřené pozici bez pěšců ve středu. To je trvalá výhoda: střelci ovládají pole obou barev a jezdec se nemá o co opřít.',
      27: 'Steinitz ochotně mění dámy: dvojice střelců je nejsilnější v koncovce, kde jí nehrozí útok na krále.',
      29: 'Věže na otevřené sloupce.',
      33: '**Omezení jezdce.** Pěšec b6 bere jezdci pole c5 a a5. Tak se hraje proti jezdci: pěšci mu seberou všechna dobrá pole.',
      37: 'Další pěšec proti jezdci: bere mu pole d4. Jezdec b3 teď nemá jediný dobrý tah.',
      39: 'Pěšec vyhání střelce. Střelci g7 diagonálu zavřel jen na chvíli – pěšec půjde brzy dál na f5.',
      41: 'Král jde do středu.',
      43: 'Černý získává prostor na královském křídle a znovu žene střelce.',
      45: 'Jediný otevřený sloupec patří černé věži.',
      49: 'Pěšec uvolnil diagonálu střelci g7 a bere bílým figurám pole e4.',
      51: 'Střelec přechází na dlouhou diagonálu.',
      54: 'Jezdec ustupuje na první řadu – přesně tam ho černý chtěl mít.',
      56: 'Dámské křídlo je zafixované a jezdec c1 má čím dál méně polí.',
      57: 'Střelec bere jezdci pole d3 a e2 – zbývá mu jen a2. Bílé figury skoro nemají tahy.',
      61: '**Proměna výhody.** Steinitz jednoho střelce vrací: po výměně černopolných střelců zmizí poslední aktivní bílá figura a zbylý střelec c4 je mnohem silnější než jezdec zavřený na c1.',
      69: 'Šach, po kterém se vymění věže. Zůstane koncovka střelce proti jezdci, ve které má černý mnohem aktivnějšího krále.',
      73: 'Král jde do středu. Bílý jezdec a král jsou připoutaní k obraně.',
      75: 'Poslední zjednodušení: v pěšcové koncovce je černý král o dva kroky napřed.',
      77: 'Král vniká mezi bílé pěšce. Bílý nestihne bránit pěšce h4 a zároveň zastavit pěšce f.',
      85: 'Bílý se vzdal: pěšec f dojde do dámy.',
    },
    stops: [
      {
        ply: 27,
        question: 'Máš dvojici střelců v otevřené pozici a dámy stojí proti sobě. Vyměníš je?',
        answer: ['Qxd2'],
        hint: 'Ano – střelci jsou nejsilnější v koncovce.',
      },
      {
        ply: 33,
        question: 'Bílý jezdec stojí na b3. Jak mu jedním tahem pěšce sebrat pole c5 a a5?',
        answer: ['b6'],
        hint: 'Pěšcem b.',
      },
      {
        ply: 37,
        question: 'Jezdec by se rád dostal na d4. Co s tím?',
        answer: ['c5'],
        hint: 'Další pěšec mu pole sebere.',
      },
      {
        ply: 61,
        question: 'Bílé figury sotva dýchají. Kterou výměnou výhodu proměníš?',
        answer: ['Bg5'],
        hint: 'Nabídni výměnu černopolných střelců.',
      },
      {
        ply: 75,
        question: 'Poslední rozhodnutí: jak přejít do vyhrané pěšcové koncovky?',
        answer: ['Bxe2'],
        hint: 'Vyměň střelce za jezdce – tvůj král je mnohem aktivnější.',
      },
    ],
  },
];
