// Trenažér koncovek. Všechny pozice jsou ověřené Stockfishem (hloubka 22):
// výhry jsou vyhrané, remízy se dají udržet.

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
];
