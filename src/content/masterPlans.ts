// „Najdi plán“: pozice ze slavných mistrovských partií, které už aplikace obsahuje (src/content/games.ts,
// zápisy ověřené proti PGN Mentor). Hráč vybírá ze tří plánů – jeden je ten, který mistr v partii
// skutečně provedl – a pak si přehraje, jak partie pokračovala.
//
// Pozice ani pokračování se tu nezapisují ručně: berou se z tahů partie (game + ply), takže nemůžou
// nesouhlasit s originálem. Test (tests/master-plans.test.ts) přehraje každé pokračování knihovnou chess.js
// a zkontroluje, že klíčové tahy plánu (key) v něm opravdu jsou a že pozice má uvedenou strukturu.
// Texty jsou původní, psané pro tuto aplikaci.
import type { StructureId } from '../lib/structures';

export interface MasterPlanOption {
  text: string;
  correct: boolean;
  /** proč plán sedí / nesedí (1–2 věty) */
  why: string;
}

export interface MasterPlanExercise {
  id: string;
  /** id partie v FAMOUS_GAMES */
  game: string;
  /** pozice před tahem moves[ply] */
  ply: number;
  /** kolik půltahů pokračování se ukáže */
  length: number;
  /** pěšcová struktura pozice (propojení s „Moje typické pozice“) */
  structure: StructureId;
  title: string;
  question: string;
  options: MasterPlanOption[];
  /** 2–4 věty: proč správný plán sedí na strukturu a co se v partii stalo */
  explanation: string;
  /** tahy plánu (anglická SAN), které musí být v pokračování */
  key: string[];
  level: 1 | 2 | 3;
}

export const MASTER_PLANS: MasterPlanExercise[] = [
  // ---------------------------------------------------------------- karlovarská struktura
  {
    id: 'smyslov-keres-minoritni-utok',
    game: 'smyslov-keres',
    ply: 20,
    length: 20,
    structure: 'carlsbad',
    title: 'Dva pěšci proti třem',
    question: 'Bílý má pěšce d4 a e3, černý c6 a d5 – karlovarská struktura. Jaký plán zvolil Smyslov?',
    options: [
      {
        text: 'Minoritní útok: Vab1, b4–b5 a výměna na c6.',
        correct: true,
        why: 'Dva bílí pěšci (a, b) jdou proti třem černým. Po b5 a výměně na c6 zůstane černému slabý pěšec a sloupec b se otevře pro věž.',
      },
      {
        text: 'Pěšcový útok g4–g5 na královském křídle.',
        correct: false,
        why: 'Bílý král stojí na g1 – postup pěšců před ním by ho jen oslabil. Struktura ukazuje na dámské křídlo, kde může bílý černému vytvořit slabinu.',
      },
      {
        text: 'Hned úder e3–e4 a otevření středu.',
        correct: false,
        why: 'Bez přípravy by po …dxe4 zůstal bílému izolovaný pěšec d4, a figury ještě nejsou připravené ho podpořit. Úder e4 se v této struktuře hraje až po přípravě.',
      },
    ],
    explanation:
      'V karlovarské struktuře má bílý na dámském křídle dva pěšce proti třem, a právě tam může útočit. Smyslov zahrál Vab1, b4, b5 a bxc6. Když černý vzal střelcem, nabídl výměnu střelců (Sb5) a černý nakonec musel brát pěšcem. Slabý pěšec c6 svazoval černé figury a bílé věže dostaly otevřený sloupec b.',
    key: ['Rab1', 'b4', 'b5', 'bxc6', 'Bb5'],
    level: 2,
  },
  {
    id: 'smyslov-keres-sedma-rada',
    game: 'smyslov-keres',
    ply: 42,
    length: 12,
    structure: 'carlsbad',
    title: 'Co s otevřeným sloupcem',
    question: 'Minoritní útok splnil úkol: sloupec b je otevřený a černý má slabého pěšce c6. Jak dál?',
    options: [
      {
        text: 'Pěšcový útok g2–g4 na krále.',
        correct: false,
        why: 'Černý král není cílem a pěšec g4 by oslabil vlastního krále. Výhoda bílého je na dámském křídle.',
      },
      {
        text: 'Věž na b7, potom zdvojit věže na sloupci b.',
        correct: true,
        why: 'Otevřený sloupec vede na sedmou řadu. Věž na b7 svazuje černé figury a druhá věž ji podpoří.',
      },
      {
        text: 'Úder e3–e4 a otevření středu.',
        correct: false,
        why: 'Otevření středu by pomohlo hlavně černým figurám a bílý by si vytvořil slabého pěšce d4. Výhoda bílého je na dámském křídle – tam má hrát.',
      },
    ],
    explanation:
      'Minoritní útok nekončí slabým pěšcem – teď se musí využít otevřený sloupec. Smyslov postavil věž na b7 a druhou věží sloupec zdvojil. Černý věže vyměnil, bílá věž ale zůstala aktivní a slabí černí pěšci (a5 a h4) později padli.',
    key: ['Rb7', 'Rcb1'],
    level: 2,
  },

  // ---------------------------------------------------------------- izolovaný pěšec
  {
    id: 'botvinnik-vidmar-utok',
    game: 'botvinnik-vidmar',
    ply: 24,
    length: 14,
    structure: 'iqp',
    title: 'Izolovaný pěšec útočí',
    question: 'Bílý má izolovaného pěšce d4, černý jezdec stojí na blokádním poli d5. Jaký plán je pro bílého správný?',
    options: [
      {
        text: 'Měnit figury a dojít do klidné koncovky.',
        correct: false,
        why: 'S izolovaným pěšcem je to obráceně: každá výměna pomáhá černému. V koncovce by byl pěšec d4 jen slabinou, kterou nic nevyvažuje.',
      },
      {
        text: 'Minoritní útok pěšci a a b.',
        correct: false,
        why: 'Minoritní útok potřebuje dva pěšce proti třem (karlovarská struktura). Tady stojí na dámském křídle dva proti dvěma a cíl chybí.',
      },
      {
        text: 'Útok na krále: jezdec na e5, dáma a věže ke královskému křídlu, potom pěšec f.',
        correct: true,
        why: 'Pěšec d4 dává bílému pole e5 a volné linie. Figury míří na černého krále a pěšec f4–f5 otevře sloupec f.',
      },
    ],
    explanation:
      'Izolovaný pěšec je ve střední hře zdrojem aktivity: kryje pole e5 a bílé figury mají víc prostoru. Botvinnik postavil jezdce na e5, dámu přes d3 na h3, věž na d1 a pak zahrál f4–f5. Kdyby figury měnil, zůstal by mu v koncovce jen slabý pěšec.',
    key: ['Ne5', 'Rad1', 'Qh3', 'f4', 'f5'],
    level: 2,
  },
  {
    id: 'botvinnik-zagorjanskij-tlak',
    game: 'botvinnik-zagorjanskij',
    ply: 28,
    length: 12,
    structure: 'iqp',
    title: 'Proti izolovanému pěšci',
    question: 'Tentokrát má izolovaného pěšce černý (d5). Jak má bílý hrát?',
    options: [
      {
        text: 'Věže na sloupec d proti pěšci a výměna lehkých figur.',
        correct: true,
        why: 'Pěšec d5 se nemůže opřít o jiného pěšce, takže ho musí hlídat figury. Tlak věží je k tomu nutí a každá výměna ubírá černému aktivitu, kterou mu pěšec dává.',
      },
      {
        text: 'Úder e3–e4.',
        correct: false,
        why: 'Po …dxe4 by slabý pěšec d5 zmizel a s ním i hlavní cíl bílého. Bílý by soupeři pomohl.',
      },
      {
        text: 'Pěšci na dámském křídle: a4–a5 a b4.',
        correct: false,
        why: 'Černí pěšci a7 a b7 slabí nejsou, takže tam bílý nemá co napadat. Hlavní slabina černého je pěšec d5 a figury patří k němu.',
      },
    ],
    explanation:
      'Proti izolovanému pěšci platí: zablokuj ho, napadni ho a měň figury. Botvinnik zdvojil věže na sloupci d a jezdcem na e5 nabídl výměnu posledního černého jezdce. Bez jezdce černý ztratil útočné šance a jeho pěšec d5 zůstal trvalým cílem.',
    key: ['Rfd1', 'Rad1', 'Ne5'],
    level: 2,
  },
  {
    id: 'botvinnik-zagorjanskij-druha-fronta',
    game: 'botvinnik-zagorjanskij',
    ply: 48,
    length: 12,
    structure: 'iqp',
    title: 'Jedna slabina nestačí',
    question: 'Pěšec d5 je zablokovaný a černé figury ho musí hlídat. Co teď?',
    options: [
      {
        text: 'Dál jen tlačit na d5 a čekat, až padne.',
        correct: false,
        why: 'Pěšec je pevně ubráněný – figur kolem něj je dost. Jedna slabina se obvykle ubrání, takže samotný tlak na d5 k výhře nestačí.',
      },
      {
        text: 'Úder e3–e4 a otevření středu.',
        correct: false,
        why: 'Úder by vyměnil slabého pěšce d5 a uvolnil černé figury, které jsou teď k jeho obraně připoutané.',
      },
      {
        text: 'Otevřít druhou frontu: pěšci g4–g5 proti černému králi.',
        correct: true,
        why: 'Černé figury hlídají d5, a proto nestihnou bránit i krále. Pěšec g otevře linie na královském křídle a vznikne druhá slabina.',
      },
    ],
    explanation:
      'Platí princip dvou slabin: jedna slabina se ubrání, dvě už obránce nestihne. Botvinnik nechal věže blokovat pěšce d5 a pěšcem g otevřel hru u černého krále. Černé figury svázané u d5 nemohly být na dvou místech zároveň.',
    key: ['g4', 'g5'],
    level: 3,
  },
  {
    id: 'fischer-petrosjan-pole-c5',
    game: 'fischer-petrosjan',
    ply: 30,
    length: 10,
    structure: 'iqp',
    title: 'Izolovaný pěšec bez dam',
    question: 'Dámy jsou pryč a černý má izolovaného pěšce d5. Jak má bílý hrát?',
    options: [
      {
        text: 'Vyměnit jezdce za střelce e6 (Jc5 a Jxe6).',
        correct: false,
        why: 'Po …fxe6 by pěšec e6 podepřel pěšce d5 a izolovaný pěšec by přestal být slabý. Navíc pole c5 teď hlídá střelec e7.',
      },
      {
        text: 'Vyměnit černopolné střelce (Sc5) a pole c5 obsadit jezdcem.',
        correct: true,
        why: 'Pole c5 hlídá jen černý střelec e7. Po jeho výměně jezdce na c5 už žádný černý pěšec nevyžene a bude odtud tlačit na pěšce a6 i na střelce e6.',
      },
      {
        text: 'Pěšcový útok g4–g5 na královském křídle.',
        correct: false,
        why: 'Bez dam útok na krále nehrozí a pěšci by jen vytvořili slabiny. Výhoda bílého je v lepší struktuře a v polích na dámském křídle.',
      },
    ],
    explanation:
      'V koncovce bez dam je izolovaný pěšec slabinou a pole kolem něj patří soupeři. Fischer vyměnil střelce, který hlídal c5, tahem b4 jezdci pole zajistil a jezdec na c5 pak ochromil celé černé dámské křídlo.',
    key: ['Bc5', 'Bxe7', 'b4', 'Nc5'],
    level: 3,
  },
  {
    id: 'fischer-petrosjan-sloupec-c',
    game: 'fischer-petrosjan',
    ply: 42,
    length: 10,
    structure: 'iqp',
    title: 'Vyměnit dobrého jezdce?',
    question: 'Černý chce hrát …Sb5 a vyměnit bílého střelce. Sloupec c je otevřený, ale zatím ho nikdo neobsadil. Jaký plán zvolil Fischer?',
    options: [
      {
        text: 'Ustoupit střelcem na c2, aby se výměně vyhnul.',
        correct: false,
        why: 'Ústup je pasivní: bílý ztratí čas, černý střelec zůstane aktivní a sloupec c dál nikdo neobsadí.',
      },
      {
        text: 'Vyměnit jezdce za střelce d7 a obsadit sloupec c věží (Vc1, Vc7).',
        correct: true,
        why: 'Bez střelce d7 nemá černý čím hlídat sloupec c a pole c7. Bílá věž vnikne na sedmou řadu a dobrý střelec d3 zůstane.',
      },
      {
        text: 'Zdvojit věže na sloupci e.',
        correct: false,
        why: 'Na sloupci e může černý věže vyměnit nebo ho zavřít. Sloupec c vede přímo na sedmou řadu – a po výměně střelce ho černý nemá čím hlídat.',
      },
    ],
    explanation:
      'I silnou figuru se vyplatí vyměnit, když za ni dostaneš něco trvalejšího. Fischer dal jezdce c5 za střelce d7 a tím získal sloupec c. Věž na c7 pak svázala černé figury a později se k ní přidala i druhá věž.',
    key: ['Nxd7+', 'Rc1', 'Rc7'],
    level: 3,
  },

  // ---------------------------------------------------------------- sicilská s …e5
  {
    id: 'smyslov-rudakovskij-pole-d5',
    game: 'smyslov-rudakovskij',
    ply: 24,
    length: 10,
    structure: 'sicilian-e5',
    title: 'Slabé pole d5',
    question: 'Černý zahrál …e5 a pole d5 už žádný jeho pěšec nehlídá. Jaký plán zvolil Smyslov?',
    options: [
      {
        text: 'Pěšci na dámském křídle: a4–a5 a b4.',
        correct: false,
        why: 'Na dámském křídle nemá bílý cíl ani převahu. Slabinou černého je pole d5 a pěšec d6 – tam se rozhoduje.',
      },
      {
        text: 'Odstranit obránce pole d5 (f5 proti střelci, Sg5 a Sxf6 proti jezdci) a pak tam postavit jezdce.',
        correct: true,
        why: 'Pole d5 hlídají střelec e6 a jezdec f6. Když zmizí, jezdec na d5 bude silnější než černý střelec zavřený za pěšci d6 a e5.',
      },
      {
        text: 'Hned Jd5 – jezdec na slabé pole.',
        correct: false,
        why: 'Jezdec na d5 by se teď hned vyměnil (…Jxd5 nebo …Sxd5) a místo silného jezdce by tam bílému zůstal jen pěšec. Nejdřív se musí odstranit obránci pole.',
      },
    ],
    explanation:
      'Slabé pole se dobývá výměnou jeho obránců. Smyslov vyhnal střelce z e6 pěšcem f5, nechal vyměnit bělopolné střelce a jezdce f6 odstranil tahy Sg5 a Sxf6. Teprve pak přišel jezdec na d5 – a černý ho tam neměl čím vyměnit, zbyl mu jen černopolný střelec.',
    key: ['f5', 'Bg5', 'Bxf6', 'Nd5'],
    level: 2,
  },

  // ---------------------------------------------------------------- uzavřený střed d5/e4 proti d6/e5
  {
    id: 'tajmanov-najdorf-utok-pesci',
    game: 'tajmanov-najdorf',
    ply: 19,
    length: 10,
    structure: 'kid',
    title: 'Kam míří řetěz',
    question: 'Střed je zavřený: bílý má pěšce d5 a e4, černý d6 a e5. Kde má černý hrát?',
    options: [
      {
        text: 'Na královském křídle: …f5, …f4 a …g5 – útok pěšci proti králi.',
        correct: true,
        why: 'Černý řetěz d6–e5 míří na královské křídlo. Tam má černý víc prostoru a pěšci f a g otevřou linie k bílému králi.',
      },
      {
        text: 'Na dámském křídle: …c6, …b5 a otevřít sloupec c.',
        correct: false,
        why: 'Bílý řetěz míří na dámské křídlo – tam je silnější bílý a otevřený sloupec c by pomohl spíš jemu.',
      },
      {
        text: 'Nejdřív jezdci na královské křídlo (…Jf6, …Jh5, …Jf4), pěšce nechat na místě.',
        correct: false,
        why: 'Jezdce na h5 nebo f4 bílý vymění či vyžene a bez pěšců f a g nemá černý útok sílu. Pěšec f5 otevírá hru a dává figurám prostor.',
      },
    ],
    explanation:
      'Se zavřeným středem se hraje tam, kam míří tvůj pěšcový řetěz. Černý řetěz d6–e5 ukazuje na královské křídlo, proto Najdorf zahrál …f5, …f4 a …g5. Bílý mezitím útočil na dámském křídle (c5) – vyhrává ten, kdo je rychlejší.',
    key: ['f5', 'f4', 'g5'],
    level: 1,
  },
  {
    id: 'tajmanov-najdorf-uder-c5',
    game: 'tajmanov-najdorf',
    ply: 26,
    length: 10,
    structure: 'kid',
    title: 'Protiútok na dámském křídle',
    question: 'Černý už útočí pěšci na královském křídle (…f4, …g5). Jak má hrát bílý?',
    options: [
      {
        text: 'Pěšcem h4 otevřít sloupec h.',
        correct: false,
        why: 'Na královském křídle je silnější černý – otevírání linií u vlastního krále by pomohlo jeho útoku.',
      },
      {
        text: 'Úder c4–c5 a otevřít sloupec c pro věže.',
        correct: true,
        why: 'Bílý řetěz d5–e4 míří na dámské křídlo. Úder c5 otevře sloupec c a věže se po něm dostanou k poli c7.',
      },
      {
        text: 'Jen bránit krále: Kh1, Vg1 a g3.',
        correct: false,
        why: 'Pasivní obrana dá černému čas připravit útok v klidu. Bílý potřebuje vlastní protihru.',
      },
    ],
    explanation:
      'V pozicích se zavřeným středem útočí každá strana na svém křídle. Tajmanov zahrál c5, věže postavil na sloupec c a po výměně na d6 mířil na pole c7. Najdorf ho ubránil tahy …Vf7 a …Sf8 a jeho útok na královském křídle nakonec přišel dřív.',
    key: ['c5', 'Rc1', 'cxd6'],
    level: 2,
  },
  {
    id: 'karpov-unzicker-sloupec-a',
    game: 'karpov-unzicker',
    ply: 26,
    length: 10,
    structure: 'kid',
    title: 'Prostor na dámském křídle',
    question: 'Střed je zavřený (pěšec d5 proti d6). Kde a jak má bílý hrát?',
    options: [
      {
        text: 'Na dámském křídle: a4 a otevřít sloupec a, potom b4.',
        correct: true,
        why: 'Bílý řetěz míří na dámské křídlo a černí pěšci b5 a c5 jsou tam cílem. Výměnou na b5 se otevře sloupec a pro bílé věže.',
      },
      {
        text: 'Pěšcový útok g4–g5 před vlastním králem.',
        correct: false,
        why: 'Černý řetěz d6–e5 míří na královské křídlo, takže tam má černý víc místa. Pěšci g a h by jen oslabili bílého krále.',
      },
      {
        text: 'Vyměňovat figury a zjednodušit.',
        correct: false,
        why: 'Bílý má víc prostoru. Strana s menším prostorem je výměnám ráda, protože jejím figurám chybí místo – výměny by pomohly černému.',
      },
    ],
    explanation:
      'Karpov hrál podle pěšcové struktury: tah a4 a výměna na b5 otevřely sloupec a a tah b4 získal další prostor. Černé figury se tísnily na posledních řadách a Karpov postupně ovládl otevřený sloupec.',
    key: ['a4', 'axb5', 'b4'],
    level: 2,
  },
  {
    id: 'karpov-unzicker-strelec-a7',
    game: 'karpov-unzicker',
    ply: 46,
    length: 10,
    structure: 'kid',
    title: 'Komu patří sloupec a',
    question: 'Na sloupci a stojí věže proti sobě. Jak má bílý sloupec získat pro sebe?',
    options: [
      {
        text: 'Vyměnit věže na sloupci a.',
        correct: false,
        why: 'Po výměně věží se černý uvolní – strana s menším prostorem je výměnám ráda. Bílý chce sloupec ovládnout, ne ho jen otevřít.',
      },
      {
        text: 'Střelec na a7 přehradí sloupec černé věži a bílé věže ho zdvojí.',
        correct: true,
        why: 'Střelec na a7 se postaví černé věži do cesty. Bílé věže pak sloupec a obsadí bez výměny a černé figury zůstanou pasivní.',
      },
      {
        text: 'Hned útok na královském křídle: Jh2 a f4.',
        correct: false,
        why: 'Dokud se nerozhodlo o sloupci a, je to předčasné – černý by sloupec mohl obsadit sám nebo věže vyměnit. Útok na královském křídle přijde na řadu až potom (Karpov ho později opravdu zahrál).',
      },
    ],
    explanation:
      'Otevřený sloupec patří tomu, kdo ho ovládne. Karpov našel neobvyklou cestu: střelec na a7 přehradil sloupec černé věži a bílé věže se na sloupci a zdvojily. Černé figury zůstaly pasivní a bílý mohl v klidu připravit další krok.',
    key: ['Ba7', 'Rea1'],
    level: 3,
  },
  {
    id: 'karpov-unzicker-druha-fronta',
    game: 'karpov-unzicker',
    ply: 58,
    length: 12,
    structure: 'kid',
    title: 'Druhá fronta',
    question: 'Bílý ovládá sloupec a a černé figury se tísní na dámském křídle. Jak pokračovat?',
    options: [
      {
        text: 'Dál přesouvat figury na dámském křídle.',
        correct: false,
        why: 'Černý tam má všechny figury a sloupec a ubrání. Jedna slabina k výhře nestačí – bílý potřebuje druhý cíl.',
      },
      {
        text: 'Pěšcem h4–h5 proti pěšci g6.',
        correct: false,
        why: 'Pěšec h sám nic neotevře a bílý by si jen oslabil krále. Pěšec f podporovaný figurami získá prostor a napadne černý střed.',
      },
      {
        text: 'Otevřít druhou frontu: f4–f5 na královském křídle.',
        correct: true,
        why: 'Černé figury stojí na dámském křídle a nestihnou se rychle přesunout. Pěšec f získá prostor a připraví vniknutí ke králi.',
      },
    ],
    explanation:
      'Když soupeř brání jedno křídlo, zaútoč na druhém. Karpov zahrál f4–f5, připravil výměnu bělopolných střelců (Sh5) a jeho dáma později pronikla k černému králi po oslabených světlých polích. Černé figury z dámského křídla na obranu nestihly.',
    key: ['f4', 'f5', 'Bh5'],
    level: 3,
  },

  // ---------------------------------------------------------------- visící pěšci
  {
    id: 'fischer-spasskij-visici-pesci',
    game: 'fischer-spasskij',
    ply: 34,
    length: 12,
    structure: 'hanging',
    title: 'Jak na visící pěšce',
    question: 'Černý má visící pěšce c5 a d5. Jak proti nim má bílý hrát?',
    options: [
      {
        text: 'Pěšcový útok g4–g5 na krále.',
        correct: false,
        why: 'Pěšci g a h by oslabili bílého krále a visícím pěšcům by nic neudělali. Dokud pěšci c5 a d5 stojí pevně, má černý ve středu dost prostoru na protihru.',
      },
      {
        text: 'Vyměnit jejich obránce (Jd4 a Jxe6) a úderem e3–e4 je donutit k rozhodnutí.',
        correct: true,
        why: 'Střelec e6 kryje pěšce d5. Po jeho výměně úder e4 napadne d5 a černý se musí rozhodnout (Spasskij postoupil …d4) – po postupu vzniknou slabá pole.',
      },
      {
        text: 'Postavit figury před pěšce a nic neměnit.',
        correct: false,
        why: 'Visící pěšci jsou silní, dokud stojí vedle sebe a hlídají pole kolem. Pasivní blokáda jim dá čas – je potřeba na ně tlačit a donutit jednoho k postupu.',
      },
    ],
    explanation:
      'Visící pěšci jsou silní, dokud stojí vedle sebe. Fischer vyměnil jejich obránce (Jxe6) a úderem e4 donutil pěšce d5 k postupu. Pak hrál na polích, která pěšci opustili: střelec na c4, pěšci e5 a f4–f5 proti černému králi.',
    key: ['Nd4', 'Nxe6', 'e4'],
    level: 3,
  },

  // ---------------------------------------------------------------- otevřený střed, dvojice střelců
  {
    id: 'englisch-steinitz-vymena-dam',
    game: 'englisch-steinitz',
    ply: 27,
    length: 12,
    structure: 'open',
    title: 'Dvojice střelců',
    question: 'Černý má dvojici střelců. Dámy stojí proti sobě na sloupci d. Měnit, nebo uhnout?',
    options: [
      {
        text: 'Vyměnit dámy, pěšci sebrat jezdci opěrná pole (…b6, …c5) a hrát koncovku.',
        correct: true,
        why: 'Dva střelci jsou nejsilnější v otevřené koncovce. Bez dam černý nemusí řešit obranu krále a pěšci postupně vezmou bílému jezdci dobrá pole.',
      },
      {
        text: 'Uhnout dámou, nechat dámy na šachovnici a útočit na krále.',
        correct: false,
        why: 'Černá dáma je napadená – bez výměny by musela ustoupit a bílý by získal tempo. Bílý král je navíc dobře krytý a dvojice střelců je dlouhodobá výhoda, rychlý útok nepotřebuje.',
      },
      {
        text: 'Co nejdřív vyměnit střelce za jezdce a zjednodušit.',
        correct: false,
        why: 'Tím by se černý vzdal právě dvojice střelců, tedy své hlavní výhody. Střelce se vyplatí vyměnit až ve chvíli, kdy z toho plyne jiná výhoda.',
      },
    ],
    explanation:
      'Dvojice střelců je trvalá výhoda a v otevřené koncovce vyniká nejvíc. Steinitz vyměnil dámy a pěšci …b6 a …c5 sebral bílému jezdci pole a5, c5 a d4. Bílé figury pak neměly dobrá pole.',
    key: ['Qxd2', 'b6', 'c5'],
    level: 2,
  },
  {
    id: 'englisch-steinitz-prostor',
    game: 'englisch-steinitz',
    ply: 53,
    length: 10,
    structure: 'open',
    title: 'Pěšci proti jezdci',
    question: 'Bílý jezdec stojí na b3 a hledá dobré pole. Jak mu černý může život ještě ztížit?',
    options: [
      {
        text: 'Hned vyměnit střelce za jezdce (…Sxb3).',
        correct: false,
        why: 'Bez dvojice střelců by se výhoda černého zmenšila. Jezdec na b3 stojí špatně – je lepší ho tam nechat a zahnat ještě dál.',
      },
      {
        text: 'Pěšcem …a5–a4 zahnat jezdce a získat prostor na dámském křídle.',
        correct: true,
        why: 'Pěšec a vyžene jezdce z b3 a sebere mu další pole. Bílé figury se natlačí na první řady, zatímco černí střelci mají prostor.',
      },
      {
        text: 'Stáhnout krále na g8 do bezpečí.',
        correct: false,
        why: 'V koncovce bez dam se král nemá čeho bát – naopak patří do hry. Pasivní král by byl ztrátou času.',
      },
    ],
    explanation:
      'Kdo má dvojici střelců, má pěšci brát soupeřovým jezdcům pole. Po …a5 jezdec raději ustoupil na c1 a …a4 mu vzalo další pole. Bílý se pak dál jen bránil. Když byly bílé figury úplně pasivní, Steinitz výhodu proměnil výměnou jednoho střelce (…Sg5).',
    key: ['a5', 'a4', 'Bg5'],
    level: 3,
  },
];
