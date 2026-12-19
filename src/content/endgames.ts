// Trenažér koncovek (16 pozic). Všechny pozice jsou ověřené Stockfishem (hloubka 22–24):
// výhry jsou vyhrané, remízy se dají udržet. U nových pozic (v0.13) je limit tahů nastavený
// podle nejkratší cesty enginu (mat / proměna) s rezervou aspoň 30 %; u výher s jediným
// správným prvním tahem je to v myšlence úlohy řečeno.
// Pozor na počítání limitu: tah, kterým se pěšec promění, musí přijít dřív než poslední tah limitu.

export interface Endgame {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  fen: string;
  /** mat = dát mat; promote = proměnit pěšce a udržet rozhodující převahu; draw = udržet remízu */
  goal: 'mate' | 'promote' | 'draw';
  /** limit vlastních tahů (u remízy: kolik tahů je potřeba vydržet) */
  moves: number;
  intro: string;
  idea: string[];
}

export const ENDGAMES: Endgame[] = [
  {
    id: 'mat-damou',
    title: 'Mat dámou',
    level: 1,
    fen: '8/8/8/4k3/8/8/8/4K2Q w - - 0 1',
    goal: 'mate',
    moves: 15,
    intro: 'Dáma a král proti osamělému králi. Dej mat do 15 tahů.',
    idea: [
      'Dámou postupně zmenšuj „krabici“, ve které se soupeřův král smí pohybovat – stůj od něj jezdcovým skokem.',
      'Až bude král na kraji, přiveď vlastního krále na pomoc a dej mat.',
      'Pozor na pat! Když soupeřův král nemá kam táhnout a není v šachu, je to remíza.',
    ],
  },
  {
    id: 'mat-dvema-vezemi',
    title: 'Mat dvěma věžemi',
    level: 1,
    fen: '8/8/3k4/8/8/8/8/R3K2R w - - 0 1',
    goal: 'mate',
    moves: 12,
    intro: 'Dvě věže dají mat i bez pomoci krále – „schodový mat“. Do 12 tahů.',
    idea: [
      'Jedna věž hlídá řadu, druhá dává šach o řadu dál. Pak se vystřídají – jako po schodech.',
      'Když se král přiblíží k věži, odveď ji na druhou stranu šachovnice, daleko od krále.',
    ],
  },
  {
    id: 'mat-vezi',
    title: 'Mat věží',
    level: 2,
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    goal: 'mate',
    moves: 25,
    intro: 'Věž a král proti králi. Dej mat do 25 tahů.',
    idea: [
      'Věží odřízni krále na části šachovnice a zmenšuj ji.',
      'Svého krále postav do opozice (proti soupeřovu králi přes jedno pole) – pak šach věží zatlačí krále o řadu zpět.',
      'Když soupeřův král do opozice nevstoupil (stojí o sloupec vedle), udělej „čekací tah“ věží po řadě, aby do ní musel.',
    ],
  },
  {
    id: 'pesec-sesta-rada',
    title: 'Král a pěšec: král před pěšcem',
    level: 1,
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    goal: 'promote',
    moves: 15,
    intro: 'Tvůj král stojí na 6. řadě před pěšcem – to je vyhrané. Proměň pěšce.',
    idea: [
      'Pravidlo: když se král útočníka dostane na 6. řadu před pěšce, vyhrává (kromě krajního pěšce).',
      'Nejdřív vytlač soupeřova krále králem do strany, pěšec až potom.',
      'Nespěchej s pěšcem – předčasný postup často vede k patu nebo remíze.',
    ],
  },
  {
    id: 'ctverec',
    title: 'Pravidlo čtverce',
    level: 1,
    fen: '7k/8/8/8/p7/8/8/4K3 w - - 0 1',
    goal: 'draw',
    moves: 8,
    intro: 'Černý pěšec běží k proměně. Stihneš ho chytit?',
    idea: [
      'Nakresli si v duchu čtverec od pěšce k poli proměny. Když do něj král vstoupí, pěšce dohoní.',
      'Král jde po úhlopříčce – tak se nejrychleji dostane i dopředu, i do strany.',
    ],
  },
  {
    id: 'obrana-pesec',
    title: 'Obrana proti pěšci: opozice',
    level: 2,
    fen: '8/8/8/4k3/8/8/4P3/4K3 b - - 0 1',
    goal: 'draw',
    moves: 20,
    intro: 'Hraješ černými jen s králem. Udrž remízu – nedovol pěšci proměnu.',
    idea: [
      'Drž krále před pěšcem a ustupuj rovně dozadu, ne do strany.',
      'Opozice: když králové stojí proti sobě přes jedno pole a táhnout musí soupeř, musí ti uhnout.',
      'Až pěšec dojde se šachem na 7. řadu, postav krále na pole proměny přímo před něj – soupeř pak buď dá pat, nebo pěšce ztratí.',
    ],
  },
  {
    id: 'lucena',
    title: 'Lucenova pozice: stavba mostu',
    level: 3,
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    goal: 'promote',
    moves: 20,
    intro: 'Nejdůležitější věžová koncovka. Vyveď krále zpod pěšce a proměň ho.',
    idea: [
      'Nejdřív šachem věží odřízni soupeřova krále o sloupec dál (Vd1+).',
      'Pak postav věž na 4. řadu (Vd4) – to je „most“.',
      'Králem vylez, a až začnou šachy, schovej se za věž, která se postaví mezi krále a černou věž.',
    ],
  },
  {
    id: 'philidor',
    title: 'Philidorova obrana',
    level: 3,
    fen: '3k4/8/r7/3PK3/8/8/8/7R b - - 0 1',
    goal: 'draw',
    moves: 20,
    intro: 'Hraješ černými a bráníš věžovou koncovku s pěšcem méně. Udrž remízu.',
    idea: [
      'Věž drží 6. řadu (3. řadu od tebe) – soupeřův král nemůže dopředu.',
      'Až pěšec postoupí na 6. řadu, věž jde hned dozadu a dává šachy zezadu – král se nemá kde schovat.',
      'Svůj král drž na poli proměny nebo těsně vedle.',
    ],
  },
  {
    id: 'opozice-vyhra',
    title: 'Opozice: jediný vyhrávající tah',
    level: 2,
    fen: '8/8/8/4k3/8/8/3KP3/8 w - - 0 1',
    goal: 'promote',
    moves: 16,
    intro: 'Král a pěšec proti králi. Vyhrává jediný tah – a pěšcem to není. Najdi ho a proměň pěšce.',
    idea: [
      'Zahraj Ke3: králové stojí proti sobě přes jedno pole a táhnout musí soupeř. To je opozice – soupeř musí uhnout a pustí tě dopředu.',
      'Klíčová pole pěšce e2 jsou d4, e4 a f4. Jakmile na jedno z nich tvůj král vstoupí, je vyhráno, ať je na tahu kdokoli.',
      'Když soupeř uhne do strany, obejdi ho z druhé strany: na Kd5 hraj Kf4, na Kf5 hraj Kd4.',
      'Král chodí před pěšcem. Pěšcem táhni, až když jím potřebuješ získat opozici, nebo až tvůj král stojí na 6. řadě před ním.',
    ],
  },
  {
    id: 'opozice-obrana',
    title: 'Obrana opozicí: jediný tah',
    level: 2,
    fen: '8/3k4/8/2KP4/8/8/8/8 b - - 0 1',
    goal: 'draw',
    moves: 12,
    intro: 'Hraješ černými jen s králem. Remízu teď drží jediný tah – ostatní prohrávají. Najdi ho a vydrž 12 tahů.',
    idea: [
      'Postav se králem přímo proti soupeřovu králi (Kc7). Hlídáš tím pole c6 i d6 – a bez nich soupeř pěšce neprotlačí.',
      'Když soupeřův král ukročí do strany, ukroč s ním, ať zase stojíte proti sobě. Na 6. řadu před pěšce ho nikdy nepusť.',
      'Až budeš muset před pěšcem couvnout, couvej vždy rovně dozadu (z d7 na d8). Soupeřův král pak vstoupí na 6. řadu a ty se mu znovu postavíš do opozice.',
      'Správný konec: pěšec dojde se šachem na 7. řadu, ty stojíš na poli proměny a soupeř ti buď dá pat, nebo pěšce ztratí.',
    ],
  },
  {
    id: 'krajni-pesec',
    title: 'Krajní pěšec: král do rohu',
    level: 1,
    fen: '8/8/4k3/1K6/P7/8/8/8 b - - 0 1',
    goal: 'draw',
    moves: 8,
    intro: 'Hraješ černými. Proti krajnímu pěšci stačí doběhnout králem do rohu – ale jen nejkratší cestou. Udrž remízu.',
    idea: [
      'Cíl je roh a8, pole proměny. Odtud tě nikdo nevyžene: soupeř ti dá nanejvýš pat.',
      'Běž hned přes d7 na c8. Jeden tah jinam a soupeřův král se postaví na b7, zavře ti cestu a pěšec projde.',
      'Stačí i pole c8 a c7 vedle rohu: když soupeřův král vleze před svého pěšce na sloupec a, zavřeš ho tam a je to taky remíza.',
    ],
  },
  {
    id: 'spatny-strelec',
    title: 'Střelec a špatný krajní pěšec',
    level: 2,
    fen: '8/8/3k4/8/4K2P/3B4/8/8 b - - 0 1',
    goal: 'draw',
    moves: 12,
    intro: 'Hraješ černými. Soupeř má střelce a pěšce navíc – a přesto nevyhraje, protože jeho střelec nehlídá rohové pole h8. Doběhni tam králem a udrž remízu.',
    idea: [
      'Pěšec h se proměňuje na černém poli h8, soupeřův střelec ale chodí po bílých. Z rohu tě proto nemá čím vyhnat.',
      'Běž králem hned k rohu: přes e7 nebo e6 na f7, g7 a h8. Na nic jiného není čas – kdyby tě soupeř od rohu odřízl, prohraješ.',
      'V rohu jen přešlapuj mezi h8 a g8. Soupeř buď nepostoupí, nebo ti dá pat.',
      'Pamatuj si to i z druhé strany: ke krajnímu pěšci potřebuješ střelce, který hlídá pole proměny.',
    ],
  },
  {
    id: 'vzdaleny-pesec',
    title: 'Vzdálený volný pěšec',
    level: 2,
    fen: '8/8/2pk3p/6p1/P2K2P1/7P/8/8 w - - 0 1',
    goal: 'promote',
    moves: 18,
    intro: 'Pěšců je stejně, ale tvůj volný pěšec a stojí daleko od ostatních. Použij ho jako návnadu a proměň pěšce.',
    idea: [
      'Postupuj pěšcem a. Soupeřův král ho musí jít chytit – a tím odejde od svých pěšců.',
      'Pěšce a klidně obětuj. Zatímco ho soupeřův král na kraji sbírá, tvůj král sebere pěšce c a vyrazí na pěšce g5 a h6.',
      'Když soupeřův král za pěšcem a nejde a běží radši na druhé křídlo, pěšec a se promění sám.',
      'Obecně: ve vyrovnané pěšcové koncovce má navrch ten, čí volný pěšec stojí dál od ostatních pěšců.',
    ],
  },
  {
    id: 'vez-za-pescem',
    title: 'Věž za pěšcem: šachy zezadu',
    level: 2,
    fen: 'R7/P5k1/8/8/8/5K2/8/r7 b - - 0 1',
    goal: 'draw',
    moves: 12,
    intro: 'Hraješ černými. Soupeřův pěšec stojí krok před proměnou a jeho věž před ním. Se správně postavenou věží a králem udržíš remízu.',
    idea: [
      'Tvoje věž patří za volného pěšce, na sloupec a. Dokud tam stojí, soupeřova věž se z a8 nemůže hnout – jinak pěšce ztratí.',
      'Král musí zůstat na g7 nebo h7. Na f7 přijde Vh8! a po Vxa7 šach Vh7+ s výhrou věže. Na 6. řadě tě věž odežene šachem a pěšec se promění.',
      'Až soupeřův král dojde ke svému pěšci (na b6 nebo b7), dávej šachy zezadu: Vb1+, Va1+… Nemá se kam schovat.',
      'Jakmile král od pěšce odejde, vrať věž na sloupec a.',
    ],
  },
  {
    id: 'odriznuti-krale',
    title: 'Věžová koncovka: odřízni krále',
    level: 3,
    fen: '8/8/4k3/2P5/2K5/8/r7/7R w - - 0 1',
    goal: 'promote',
    moves: 22,
    intro: 'Věž a pěšec proti věži. Soupeřův král se chystá před tvého pěšce – když se tam dostane, je to remíza. Zastav ho a proměň pěšce.',
    idea: [
      'Vyhrává jen Vd1! Věž na sloupci d je zeď: soupeřův král ji nepřekročí a před pěšce se nedostane.',
      'Pak postupuj králem a pěšcem společně. Před šachy zezadu utíkej králem dopředu – vedle pěšce a před něj (b6, c7, c8).',
      'Až bude tvůj král na poli proměny a pěšec na 7. řadě, máš Lucenovu pozici: odežeň krále šachem ještě o sloupec dál a postav věží most na 4. řadě.',
      'Věž ze sloupce d neodváděj, dokud by soupeřův král stihl doběhnout před pěšce.',
    ],
  },
  {
    id: 'mat-dvema-strelci',
    title: 'Mat dvěma střelci',
    level: 3,
    fen: '6k1/8/8/5K2/8/3BB3/8/8 w - - 0 1',
    goal: 'mate',
    moves: 12,
    intro: 'Dva střelci a král proti osamělému králi. Soupeř už stojí na kraji – zažeň ho do rohu a dej mat do 12 tahů.',
    idea: [
      'Střelci pracují vedle sebe: na sousedních diagonálách tvoří zeď, kterou král nepřekročí.',
      'Nejdřív přiveď krále na 6. řadu (Kf6). Bez něj střelci mat nedají: král bere soupeři pole před ním, střelci pole na kraji.',
      'Mat padne jen v rohu. Jeden střelec zažene krále šachem do rohu, druhý dá mat po dlouhé diagonále.',
      'Pozor na pat! Než vezmeš králi poslední volné pole, ověř si, že mu tím tahem dáváš šach.',
    ],
  },
];
