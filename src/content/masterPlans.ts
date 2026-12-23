// „Plány mistrů“: pozice z mistrovských partií. Část partií je ve vzorových partiích knížky (src/content/games.ts,
// zápisy ověřené proti PGN Mentor), další jsou jen pro tyto úlohy (src/content/planGames.ts, zápisy z databáze
// mistrovských partií Lichess). Hráč vybírá ze tří plánů – jeden je ten, který mistr v partii skutečně
// provedl – a pak si přehraje, jak partie pokračovala.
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
  /** první tah plánu (anglická SAN) pro kontrolu motorem (scripts/check-master-plans.mjs) */
  first?: string;
}

export interface MasterPlanExercise {
  id: string;
  /** id partie v FAMOUS_GAMES nebo PLAN_GAMES */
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

  // ---------------------------------------------------------------- francouzský řetěz
  // (partie od sem dál jsou v src/content/planGames.ts; tahy chybných plánů v `first` ověřuje
  // scripts/check-master-plans.mjs)
  {
    id: 'adams-korcnoj-utok-f5',
    game: 'adams-korcnoj',
    ply: 28,
    length: 24,
    structure: 'french',
    title: 'Pěšci f a g do útoku',
    question: 'Bílý má pěšcový řetěz d4–e5 a už zahrál g4. Černý král ještě stojí na e8. Jaký plán zvolil Adams?',
    options: [
      {
        text: 'Na dámském křídle: a3 a b2–b4.',
        correct: false,
        why: 'Bílý řetěz d4–e5 míří na královské křídlo, tam má bílý víc prostoru. Na dámském křídle stojí černý dobře (pěšec a5, jezdec c6) a po b4 by se otevřel sloupec a pro černou věž.',
        first: 'a3',
      },
      {
        text: 'Pěšec f4–f5 proti řetězu černého.',
        correct: true,
        why: 'Pěšec f4 podpoří e5 a po f5 napadne pěšce e6. Spolu s pěšcem g4 tak bílý získá na královském křídle převahu.',
        first: 'f4',
      },
      {
        text: 'Pěšec h4–h5 a útok na krále.',
        correct: false,
        why: 'Černý král ještě nerošoval, takže útok pěšcem h nemá cíl. Pěšec f naproti tomu podpoří e5 a otevře hru tam, kde má bílý prostor.',
        first: 'h4',
      },
    ],
    explanation:
      'Pěšcový řetěz d4–e5 dává bílému prostor na královském křídle, a tam patří jeho útok. Adams zahrál f4 a f5 a po …f6 vyměnil na f6. Pak připojil i pěšce g (g5), zahrál f6 a rozbil pěšce před černým králem.',
    key: ['f4', 'f5', 'exf6', 'g5', 'f6'],
    level: 1,
  },
  {
    id: 'tringov-korcnoj-uder-f6',
    game: 'tringov-korcnoj',
    ply: 19,
    length: 18,
    structure: 'french',
    title: 'Podkopat hlavu řetězu',
    question: 'Černý má pěšce d5 a e6 proti bílému řetězu d4–e5. Bílý ještě nerošoval. Jak má hrát Korčnoj?',
    options: [
      {
        text: 'Dlouhá rošáda a vyčkávat.',
        correct: false,
        why: 'Čekání bílému nevadí: má dvojici střelců a čas dokončit vývin. Proti řetězu má černý jednat úderem pěšce, dokud bílý není připravený.',
        first: 'O-O-O',
      },
      {
        text: 'Pěšcový útok …h5–h4 na královském křídle.',
        correct: false,
        why: 'Na královském křídle má díky pěšci e5 víc prostoru bílý, takže tam černý útočit nemá. Pěšec h by jen oslabil vlastní pozici.',
        first: 'h5',
      },
      {
        text: 'Úder …f6 proti pěšci e5.',
        correct: true,
        why: 'Pěšec e5 je hlava bílého řetězu. Po …f6 a výměně na e5 se otevře sloupec f pro černou věž.',
        first: 'f6',
      },
    ],
    explanation:
      'Proti pěšcovému řetězu se hraje úderem pěšce: …c5 napadá jeho základnu (d4), …f6 jeho hlavu (e5). Korčnoj zahrál …f6, po výměnách na e5 rošoval a jeho věž dostala sloupec f. Střelec pak přes c6 obsadil silné pole d5.',
    key: ['f6', 'fxe5', 'O-O', 'Bc6', 'Bd5'],
    level: 2,
  },
  {
    id: 'dvojris-vaganjan-dlouha-rosada',
    game: 'dvojris-vaganjan',
    ply: 31,
    length: 20,
    structure: 'french',
    title: 'Zavřené dámské křídlo',
    question: 'Černý zahrál …c4 a zavřel dámské křídlo, pak přidal …f5. Bílý král stojí na g1, černý ještě na e8. Jaký plán zvolil Vaganjan?',
    options: [
      {
        text: 'Dlouhá rošáda a pěšci g a f proti bílému králi (…g5, …f4).',
        correct: true,
        why: 'Dámské křídlo je zavřené, takže tam je černý král v bezpečí. Pěšci g a f pak můžou postupovat bez obav o vlastního krále.',
        first: 'O-O-O',
      },
      {
        text: 'Krátká rošáda a hra ve středu.',
        correct: false,
        why: 'Po krátké rošádě by postup pěšců g a f odkryl vlastního krále. A střed je zavřený řetězem, takže tam se hrát nedá.',
        first: 'O-O',
      },
      {
        text: 'Pěšcový útok …b5–b4 na dámském křídle.',
        correct: false,
        why: 'Po …c4 už na dámském křídle není co otevírat a pěšci tam mají chránit krále, kterého tam černý může schovat. Útočit se dá na druhé straně.',
        first: 'b5',
      },
    ],
    explanation:
      'Když je dámské křídlo zavřené (…c4), může tam černý bezpečně schovat krále a útočit pěšci na druhé straně. Vaganjan zahrál dlouhou rošádu, pak …g5 a …f4 a postavil věže na sloupce f a g. Bílý král se ocitl pod tlakem a černý partii vyhrál.',
    key: ['O-O-O', 'g5', 'f4', 'Rdf8', 'Rhg8'],
    level: 2,
  },

  // ---------------------------------------------------------------- Maroczyho pevnost
  {
    id: 'karpov-kavalek-vymena-dam',
    game: 'karpov-kavalek',
    ply: 26,
    length: 14,
    structure: 'maroczy',
    title: 'Prostor se hodí i v koncovce',
    question:
      'Bílý má Maroczyho pevnost c4–e4. Černá dáma na a5 stojí proti bílé dámě na d2 a mezi nimi je jen jezdec c3. Co zvolil Karpov?',
    options: [
      {
        text: 'Ja4 – vynutit výměnu dam a hrát koncovku s prostorem navíc.',
        correct: true,
        why: 'Jezdec uhne a bílá dáma tím napadne černou dámu, takže černý musí dámy vyměnit, nebo ustoupit. Bez dam černý nemá protihru a bílý král je ve středu blízko hry.',
        first: 'Na4',
      },
      {
        text: 'Pěšcový útok f3–f4 a e4–e5.',
        correct: false,
        why: 'Pěšec f3 drží pevnost: kryje e4 a pole g4. Po f4 by pěšec e4 ztratil oporu a pole g4 by už nehlídal žádný pěšec.',
        first: 'f4',
      },
      {
        text: 'Hned úder e4–e5.',
        correct: false,
        why: 'Pěšce e5 nic nekryje: černý by ho vzal (…dxe5) a bílý by přišel o pěšce. Maroczyho pevnost má hlavně bránit černým úderům, sama otevírat hru nemusí.',
        first: 'e5',
      },
    ],
    explanation:
      'Maroczyho pevnost bere černému údery …b5 a …d5, takže jeho protihra stojí hlavně na aktivních figurách, jako je dáma na a5. Karpov dámy vyměnil (Ja4), král šel na d2 a jezdec přes c3 na d5. V koncovce černý neměl protihru a Karpov ji nakonec vyhrál.',
    key: ['Na4', 'Kxd2', 'Nc3', 'Nd5'],
    level: 2,
  },
  {
    id: 'korcnoj-jansa-uder-b5',
    game: 'korcnoj-jansa',
    ply: 47,
    length: 16,
    structure: 'maroczy',
    title: 'Úder proti pěšci c4',
    question: 'Dámy jsou pryč. Bílý má pevnost c4–e4 a pěšce f5 a g4 na královském křídle. Jak má hrát černý (Jansa)?',
    options: [
      {
        text: 'Jezdec zpět na c6 a vyčkávat.',
        correct: false,
        why: 'Jezdec na e5 stojí výborně: bílý nemá pěšce, který by ho odtud vyhnal. Vyčkávání dá bílému čas na další postup pěšců.',
        first: 'Nc6',
      },
      {
        text: 'Úder …b5 proti pěšci c4 a věž na sloupec b.',
        correct: true,
        why: 'Pěšec c4 drží celou pevnost. Po …b5 a výměně na c4 se otevře sloupec b pro černou věž a bílé dámské křídlo bude těžké bránit.',
        first: 'b5',
      },
      {
        text: 'Pěšcový útok …h5 proti pěšci g4.',
        correct: false,
        why: 'Na královském křídle má bílý víc pěšců i prostoru, takže otevírat hru tam se černému nevyplatí. Protihru má hledat na dámském křídle.',
        first: 'h5',
      },
    ],
    explanation:
      'Proti Maroczyho pevnosti má černý dva pěšcové údery: …b5 a …d5. Jansa zahrál …b5, postavil věž na sloupec b, po výměně na c4 vyměnil střelcem přes b5 bílého jezdce. Když pak bílý střelec odešel z e2, černý jezdec vzal pěšce g4 se šachem.',
    key: ['b5', 'Rab8', 'bxc4', 'Bb5', 'Nxg4+'],
    level: 3,
  },
  {
    id: 'short-andersson-prostor',
    game: 'short-andersson',
    ply: 22,
    length: 18,
    structure: 'maroczy',
    title: 'Prostor na dámském křídle',
    question: 'Černá dáma na a5 a věž na c8 míří na bílé dámské křídlo. Jaký plán zvolil Short?',
    options: [
      {
        text: 'Vb1 a pěšci b4 a c5 – získat prostor na dámském křídle.',
        correct: true,
        why: 'Věž za pěšcem připraví b2–b4, které černou dámu zažene. Pěšci b a c pak postupují s tempem a černé figury na dámském křídle ztrácejí místo.',
        first: 'Rb1',
      },
      {
        text: 'Pěšcový útok g4–g5 na královském křídle.',
        correct: false,
        why: 'Postup g4 oslabí bílého krále a černý dostane šance ve středu. Prostor, který bílému dává pěšec c4, se lépe využije na dámském křídle.',
        first: 'g4',
      },
      {
        text: 'Hned úder e4–e5.',
        correct: false,
        why: 'Po …dxe5 fxe5 by pěšec e5 zůstal slabý a černé figury by se do něj mohly pustit. Bílý by sám otevřel střed, ve kterém nemá převahu.',
        first: 'e5',
      },
    ],
    explanation:
      'Pěšec c4 dává bílému prostor na dámském křídle, a tam ho Short využil. Po Vb1 a b4 musela černá dáma ustoupit, pak přišlo c5 a nakonec a4 a b5. Pěšci zatlačili černé figury a bílý jezdec se později dostal až na d6 a b7.',
    key: ['Rb1', 'b4', 'c5', 'a4', 'b5'],
    level: 2,
  },

  // ---------------------------------------------------------------- Stonewall
  {
    id: 'timman-short-vymena-strelcu',
    game: 'timman-short',
    ply: 18,
    length: 12,
    structure: 'stonewall',
    title: 'Dobrý střelec černého',
    question:
      'Černý hraje Stonewall: pěšci d5, e6 a f5. Jeho černopolný střelec na d6 hlídá pole e5 a další černá pole oslabená postupem pěšců. Jaký plán zvolil Timman?',
    options: [
      {
        text: 'Hned úder e2–e4.',
        correct: false,
        why: 'Pole e4 hlídají dva černí pěšci (d5 a f5) a bílý na úder není připravený. Po e4 by nejspíš přišel o pěšce.',
        first: 'e4',
      },
      {
        text: 'Pěšcový útok g3–g4.',
        correct: false,
        why: 'Bílý král stojí na g1 a postup pěšce g by ho odkryl. Pěšce g4 navíc může černý vzít (…fxg4) a bílý by přišel o pěšce.',
        first: 'g4',
      },
      {
        text: 'Dc1 a Sa3 – vyměnit černopolné střelce.',
        correct: true,
        why: 'Po výměně střelců zůstanou černému slabá černá pole (e5, c5) a hlavně omezený bělopolný střelec za vlastními pěšci.',
        first: 'Qc1',
      },
    ],
    explanation:
      'Ve Stonewallu má černý slabá černá pole (e5, c5) a jeho bělopolný střelec je za pěšci d5, e6 a f5 omezený. Proto bílý rád vymění černopolné střelce: Timman zahrál Dc1 a Sa3 a po výměně na d6 vyměnil i dámy. V koncovce zůstal černému omezený bělopolný střelec a bílý jezdec později využil pole e5.',
    key: ['Qc1', 'Ba3', 'Bxd6', 'Qa3'],
    level: 2,
  },
  {
    id: 'sirov-ivancuk-uder-e5',
    game: 'sirov-ivancuk',
    ply: 33,
    length: 21,
    structure: 'stonewall',
    title: 'Stonewall se otevírá',
    question:
      'Černý má Stonewall (d5, e6, f5), jeho slabinou je pole e5 a pasivní pěšec e6. Bílý ale vyměnil oba jezdce. Jaký plán zvolil Ivančuk?',
    options: [
      {
        text: 'Zdvojit věže na sloupci f (…Vf7, …Vaf8).',
        correct: false,
        why: 'Sloupec f je zavřený vlastním pěšcem f5, takže zdvojené věže by nic nenapadaly. Černý má nejdřív otevřít hru ve středu.',
        first: 'Rf7',
      },
      {
        text: 'Věž na c8 a tlak na sloupci c.',
        correct: false,
        why: 'Sloupec c je zavřený černým pěšcem c6 a věž by tam nic nenapadala. Aktivitu černému přinese až úder pěšcem.',
        first: 'Rac8',
      },
      {
        text: 'Úder …e5 – otevřít střed a uvolnit figury.',
        correct: true,
        why: 'Bez bílých jezdců nemá kdo pole e5 hlídat. Po …e5 černý ovládne střed, jeho pěšci se pohnou dopředu a figury dostanou volné linie.',
        first: 'e5',
      },
    ],
    explanation:
      'Stonewall má slabé pole e5 a pasivního pěšce e6, proto je osvobozující úder …e5 hlavní cíl černého. Když bílý vyměnil oba jezdce, Ivančuk zahrál …e5 a po …fxe4 a …d4 získal silné pěšce ve středu. Jezdec přes g4 vnikl na f2, dáma přišla na f3 a bílý se vzdal.',
    key: ['e5', 'Ba6', 'fxe4', 'd4', 'Ng4', 'Nf2', 'Qf3'],
    level: 2,
  },

  // ---------------------------------------------------------------- malý střed (Scheveningen)
  {
    id: 'kasparov-anand-utok-g4',
    game: 'kasparov-anand',
    ply: 18,
    length: 18,
    structure: 'small-center',
    title: 'Útok pěšcem g',
    question: 'Černý má malý střed d6–e6, bílý víc prostoru a pěšce f4. Oba králové stojí na královském křídle. Jaký plán zvolil Kasparov?',
    options: [
      {
        text: 'Hned úder e4–e5.',
        correct: false,
        why: 'Po …dxe5 fxe5 by pěšce e5 napadla dáma c7 a bílý by ho těžko udržel. Malý střed černého se nemá rozbíjet předčasně.',
        first: 'e5',
      },
      {
        text: 'Pěšcový útok g4–g5 a figury ke králi.',
        correct: true,
        why: 'Pěšec g vyžene jezdce f6, nejlepšího obránce černého krále. Za ním přijdou dáma a věž (přes f3 na h3) a pěšec f.',
        first: 'g4',
      },
      {
        text: 'Král do rohu (Kh1) a vyčkávat, až černý něco oslabí.',
        correct: false,
        why: 'Malý střed černého je pevný a sám se neoslabí. Kdo má víc prostoru, má ho využít – čekáním dá bílý černému čas na protihru (…b5).',
        first: 'Kh1',
      },
    ],
    explanation:
      'V malém středu má bílý víc prostoru a nejlepší šance na královském křídle. Kasparov pěšcem g zahnal jezdce f6, dámu postavil na h5 a h4 a věž přes f3 přivedl na h3. Pak postoupil i pěšcem f (f5 a později f6) a černý král se dostal pod silný tlak.',
    key: ['g4', 'g5', 'Qh5', 'Rf3', 'Rh3', 'f5'],
    level: 1,
  },
  {
    id: 'beljavskij-kasparov-uder-d5',
    game: 'beljavskij-kasparov',
    ply: 45,
    length: 16,
    structure: 'small-center',
    title: 'Odpověď ve středu',
    question: 'Bílý zaútočil pěšci g a h na královském křídle. Černé figury stojí aktivně na dámském křídle a ve středu. Jaký plán zvolil Kasparov?',
    options: [
      {
        text: 'Úder …d5 ve středu.',
        correct: true,
        why: 'Na útok na křídle je nejlepší odpovědí hra ve středu. Po …d5 se otevřou linie pro černé figury a bílý musí řešit střed místo útoku.',
        first: 'd5',
      },
      {
        text: 'Pěšcový útok …b5 na dámském křídle.',
        correct: false,
        why: 'Pěšcový postup na dámském křídle je pomalý a bílý útok na králi nezastaví. Na útok na křídle se má odpovídat ve středu.',
        first: 'b5',
      },
      {
        text: '…e5 – vyhnat jezdce d4.',
        correct: false,
        why: 'Po …e5 by bílý jezdec odskočil (třeba na f5) a černý by si sám oslabil pole d5 i pěšce d6.',
        first: 'e5',
      },
    ],
    explanation:
      'Když soupeř útočí na křídle, nejlepší obranou bývá protiúder ve středu. Kasparov zahrál …d5, po e5 vyměnil jezdce na e4 a jeho pěšec e4 rozdělil bílou pozici. Černá věž se pak postavila na sloupec d proti jezdci d4 a Kasparov partii nakonec vyhrál.',
    key: ['d5', 'Ne4', 'dxe4', 'Red8'],
    level: 3,
  },
  {
    id: 'hubner-anand-protihra-b5',
    game: 'hubner-anand',
    ply: 21,
    length: 12,
    structure: 'small-center',
    title: 'Protihra na dámském křídle',
    question: 'Černý vyměnil jezdce na d4 a bílý střelec teď stojí na d4. Bílá dáma na e1 se chystá na královské křídlo. Jak má hrát Anand?',
    options: [
      {
        text: 'Ve8 a Sf8 – pevně bránit krále a vyčkávat.',
        correct: false,
        why: 'Pasivní obrana dá bílému čas na útok pěšci f a g a na přesun dámy ke králi. Černý potřebuje vlastní protihru.',
        first: 'Re8',
      },
      {
        text: 'Hned úder …d5 ve středu.',
        correct: false,
        why: 'Bez přípravy …d5 nefunguje: po e4–e5 musí jezdec f6 ustoupit a bílý získá prostor na královském křídle.',
        first: 'd5',
      },
      {
        text: '…b5 a Sb7 – protihra na dámském křídle a tlak na e4.',
        correct: true,
        why: 'Pěšec b5 získá prostor a střelec na b7 napadne pěšce e4. Bílý tak musí bránit střed a nemá volné ruce na útok.',
        first: 'b5',
      },
    ],
    explanation:
      'V malém středu černý nemá tolik prostoru, a tak hledá protihru na dámském křídle a tlak na pěšce e4. Anand zahrál …b5 a …Sb7, jezdce a dámu přivedl na d7 a c7 a úderem …e5 získal pevný střed. Později obětí kvality na c3 rozbil bílé dámské křídlo a partii vyhrál.',
    key: ['b5', 'Bb7', 'Nd7', 'Qc7', 'e5'],
    level: 2,
  },

  // ---------------------------------------------------------------- klidný střed e4/e5
  {
    id: 'carlsen-nakamura-jezdec-f5',
    game: 'carlsen-nakamura',
    ply: 14,
    length: 20,
    structure: 'e4e5',
    title: 'Pomalý manévr jezdce',
    question: 'Klidný střed e4/e5: pěšci d3 a d6 stojí a nic se zatím neotevírá. Jaký plán zvolil Carlsen?',
    options: [
      {
        text: 'Pěšcový útok g2–g4–g5 hned.',
        correct: false,
        why: 'Bílý král ještě stojí ve středu a pěšec g4 by byl nekrytý – černý by ho vzal jezdcem nebo střelcem.',
        first: 'g4',
      },
      {
        text: 'Jezdec z d2 přes f1 a g3 k poli f5.',
        correct: true,
        why: 'Na d2 jezdec překáží střelci c1. Přes f1 a g3 míří k poli f5 a pěšec f2 má později volnou cestu na f4.',
        first: 'Nf1',
      },
      {
        text: 'Hned úder d3–d4.',
        correct: false,
        why: 'Pole d4 hlídají jezdec c6 i střelec a7. Bez přípravy se úder d4 nepovede a bílý král přitom ještě stojí ve středu.',
        first: 'd4',
      },
    ],
    explanation:
      'V klidném středu e4/e5 se nespěchá: obě strany nejdřív přeskupují figury. Carlsen přivedl jezdce z d2 přes f1 na g3 a druhého přes h4 na f5. Po výměnách na e7 a a7 zahrál f2–f4 a připravil si sloupec f pro věže.',
    key: ['Nf1', 'Ng3', 'Nh4', 'Nhf5', 'f4'],
    level: 2,
  },
  {
    id: 'kamskij-jakovenko-uder-d5',
    game: 'kamskij-jakovenko',
    ply: 27,
    length: 22,
    structure: 'e4e5',
    title: 'Úder ve středu',
    question: 'Bělopolní střelci jsou vyměnění a bílá dáma stojí na b3. Černé figury jsou vyvinuté. Jaký plán zvolil Jakovenko?',
    options: [
      {
        text: 'Úder …d5 a převaha ve středu.',
        correct: true,
        why: 'Černé figury jsou vyvinuté. Po …d5 bude pěšce krýt jezdec f6 i dáma d8 a černý získá prostor ve středu; později může pokračovat …d4.',
        first: 'd5',
      },
      {
        text: 'Pěšcový útok …b5 na dámském křídle.',
        correct: false,
        why: 'Po …b5 axb5 axb5 se otevře sloupec a pro bílou věž a pěšec b5 bude slabý. Černý má lepší úder ve středu.',
        first: 'b5',
      },
      {
        text: 'Jezdec přes d7 na c5 a tlak na pěšce d3.',
        correct: false,
        why: 'Jezdce na c5 by bílý vyhnal pěšcem (d3–d4, po odchodu dámy i b4) a střed by zůstal klidný. Bez úderu pěšcem černý bílému nic nevnutí.',
        first: 'Nd7',
      },
    ],
    explanation:
      'V klidném středu e4/e5 se hra otevírá úderem pěšce d a výhodu z něj má ten, kdo je na něj lépe připravený. Jakovenko zahrál …d5, po výměně jezdců na d4 zapojil věže (…Vbd8, …Vc8) a nakonec pěšec postoupil na d4. Tam bral bílým figurám pole c3 a e3.',
    key: ['d5', 'a5', 'Nd4', 'Rbd8', 'd4'],
    level: 2,
  },

  // ---------------------------------------------------------------- symetrická struktura
  {
    id: 'anand-kramnik-uder-c4',
    game: 'anand-kramnik',
    ply: 14,
    length: 14,
    structure: 'symmetric',
    title: 'Kdo naruší symetrii',
    question: 'Pěšci obou stran stojí zrcadlově (d4 proti d5) a černý jezdec stojí aktivně na e4. Jaký plán zvolil Anand?',
    options: [
      {
        text: 'Vyměnit jezdce e4 (Sxe4) a hrát na jistotu.',
        correct: false,
        why: 'Po Sxe4 dxe4 musí jezdec f3 ustoupit a černý dostane volnou hru i dvojici střelců. Výměna střelce za aktivního jezdce bílému nic nepřinese.',
        first: 'Bxe4',
      },
      {
        text: 'Jezdec na e5 a útok na královském křídle.',
        correct: false,
        why: 'Jezdce e5 může černý hned vyměnit (…Jxe5) a bez pěšcového úderu bílý nemá čím pozici otevřít.',
        first: 'Ne5',
      },
      {
        text: 'Úder c2–c4 proti pěšci d5.',
        correct: true,
        why: 'Pěšec c4 napadne d5, který drží černého jezdce na e4. Bílý tak naruší symetrii ve svůj prospěch a získá prostor pro figury.',
        first: 'c4',
      },
    ],
    explanation:
      'V symetrické pozici nemá ani jedna strana slabiny a hodně záleží na tom, kdo první udeří pěšcem. Anand zahrál c4, pokračoval ve vývinu (Se2, Jc3, a3) a po výměně jezdců na c3 vzal na d5. Pěšcová struktura tím přestala být symetrická a Anand partii vyhrál.',
    key: ['c4', 'Be2', 'Nc3', 'a3', 'cxd5'],
    level: 2,
  },

  // ---------------------------------------------------------------- sicilská s …e5
  {
    id: 'karpov-nunn-cesta-na-d5',
    game: 'karpov-nunn',
    ply: 30,
    length: 18,
    structure: 'sicilian-e5',
    title: 'Cesta jezdce na d5',
    question: 'Černý má pěšce d6 a e5, takže pole d5 nemůže hlídat pěšcem. Jezdec b3 ale stojí mimo hru. Co zvolil Karpov?',
    options: [
      {
        text: 'Hned Jd5.',
        correct: false,
        why: 'Na d5 by se jezdec hned vyměnil (…Jxd5 nebo …Sxd5) a po exd5 by bílý silné pole zavřel vlastním pěšcem. Pole je potřeba nejdřív ovládnout víc figurami.',
        first: 'Nd5',
      },
      {
        text: 'Pěšcový útok g4–g5 proti jezdci f6.',
        correct: false,
        why: 'Postup g4 oslabí bílého krále. Pole d5 se dá ovládnout figurami a na to bílý pěšce g nepotřebuje.',
        first: 'g4',
      },
      {
        text: 'Jezdec přes c1, a2 a b4 k poli d5.',
        correct: true,
        why: 'Z b3 jezdec na d5 nedosáhne. Přes c1–a2–b4 se dostane na pole, odkud d5 hlídá, a bílý tam pak bude mít převahu figur.',
        first: 'Nc1',
      },
    ],
    explanation:
      'Ve struktuře se slabým polem d5 jde o to, kdo ho ovládá. Karpov přivedl jezdce z b3 přes c1 a a2 na b4, střelce přeskupil na g2 a teprve pak obsadil d5 jezdcem. Po výměnách na d5 tam stála bílá věž a Karpov později partii vyhrál.',
    key: ['Nc1', 'N1a2', 'Nb4', 'Ncd5', 'Rxd5'],
    level: 3,
  },

  // ---------------------------------------------------------------- visící pěšci
  {
    id: 'winants-kasparov-sloupec-b',
    game: 'winants-kasparov',
    ply: 31,
    length: 12,
    structure: 'hanging',
    title: 'Visící pěšci a sloupec b',
    question: 'Černý má visící pěšce c5 a d5. Bílá dáma na a3 a věž na c1 míří na pěšce c5. Jaký plán zvolil Kasparov?',
    options: [
      {
        text: 'Hned postoupit …d4.',
        correct: false,
        why: 'Po …d4 exd4 cxd4 by se otevřela diagonála k černé dámě a pěšec d4 by zůstal osamělý a slabý. Visící pěšci se nemají pouštět dopředu, když tím nic nezískají.',
        first: 'd4',
      },
      {
        text: '…a5, jezdec na d7 a věže na sloupec b; …c4 až ve vhodné chvíli.',
        correct: true,
        why: 'Černé figury se aktivují proti bílému dámskému křídlu a pěšci b2. Postup …c4 má smysl, až když něco získá.',
        first: 'a5',
      },
      {
        text: 'Dáma na d6 a útok na bílého krále.',
        correct: false,
        why: 'Útok na krále nemá oporu: na královském křídle černý nemá dost figur a bílý mezitím tlačí na pěšce c5. Figury se mají aktivovat na dámském křídle.',
        first: 'Qd6',
      },
    ],
    explanation:
      'Visící pěšci potřebují aktivní figury: když soupeř zatlačí černého do obrany, stanou se slabinou. Kasparov zahrál …a5, jezdcem na d7 posílil pěšce c5 a věže postavil na sloupec b. Postup …c4 přišel až ve chvíli, kdy napadl bílou věž, a po výměnách černá věž vnikla na b2.',
    key: ['a5', 'Nd7', 'Rcb8', 'c4', 'Rxb2'],
    level: 3,
  },
];
