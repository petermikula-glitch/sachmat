// Česká jména a krátká vysvětlení témat úloh (klíče podle databáze Lichess).

export const THEME: Record<string, { name: string; tip?: string }> = {
  hangingPiece: { name: 'Visící figura', tip: 'Soupeřova figura nebyla krytá – stačilo ji vzít. Hledej nekryté figury vždy jako první.' },
  fork: { name: 'Vidlička', tip: 'Jeden tah napadl dvě věci najednou a soupeř může zachránit jen jednu.' },
  pin: { name: 'Vazba', tip: 'Svázaná figura nemůže uhnout, protože by odkryla cennější figuru za sebou.' },
  skewer: { name: 'Obrácená vazba', tip: 'Napadená cenná figura musí uhnout a odkryje figuru, která stojí za ní.' },
  xRayAttack: { name: 'Rentgen', tip: 'Figura působí „skrz“ jinou figuru na pole za ní.' },
  discoveredAttack: { name: 'Odtažený útok', tip: 'Odtažením jedné figury se otevřel útok jiné – dva útoky najednou.' },
  doubleCheck: { name: 'Dvojšach', tip: 'Šach od dvou figur najednou – jediná obrana je ústup krále.' },
  deflection: { name: 'Odlákání', tip: 'Obránce byl odlákán od pole nebo linie, kterou musel hlídat.' },
  attraction: { name: 'Vlákání', tip: 'Soupeřova figura (často král) byla vlákána na pole, kde ji zasáhne další úder.' },
  capturingDefender: { name: 'Odstranění obránce', tip: 'Nejdřív padne figura, která něco kryje, a pak to kryté.' },
  intermezzo: { name: 'Mezitah', tip: 'Místo „automatického“ braní přišel nejdřív silnější vložený tah.' },
  interference: { name: 'Přerušení', tip: 'Figura se postavila mezi soupeřovy figury a přerušila jejich spojení.' },
  clearance: { name: 'Uvolnění', tip: 'Tah uvolnil pole nebo linii pro jinou figuru.' },
  trappedPiece: { name: 'Chycená figura', tip: 'Figura neměla kam ustoupit. Dívej se, jestli mají tvé figury únikové cesty.' },
  defensiveMove: { name: 'Obrana', tip: 'Nejdřív bylo nutné vidět soupeřovu hrozbu a zabránit jí. Pozornost!' },
  quietMove: { name: 'Tichý tah', tip: 'Řešením nebyl šach ani braní, ale nenápadný tah, který připraví rozhodující úder.' },
  sacrifice: { name: 'Oběť', tip: 'Materiál se vyplatilo obětovat – za něj přišel mat nebo větší zisk.' },
  exposedKing: { name: 'Odkrytý král', tip: 'Král bez pěšcového krytu je snadný cíl.' },
  attackingF2F7: { name: 'Útok na f2/f7', tip: 'Pole f2/f7 kryje na začátku jen král – oblíbený cíl útoků.' },
  backRankMate: { name: 'Mat na základní řadě', tip: 'Král zamčený vlastními pěšci. Pamatuj na „okénko“.' },
  smotheredMate: { name: 'Dušený mat', tip: 'Jezdec dal mat králi obklopenému vlastními figurami.' },
  arabianMate: { name: 'Arabský mat' },
  anastasiaMate: { name: 'Anastasiin mat' },
  bodenMate: { name: 'Bodenův mat' },
  hookMate: { name: 'Hákový mat' },
  doubleBishopMate: { name: 'Mat dvěma střelci' },
  dovetailMate: { name: 'Mat „vlaštovčí ocas“' },
  mate: { name: 'Mat' },
  mateIn1: { name: 'Mat 1 tahem' },
  mateIn2: { name: 'Mat 2 tahy' },
  mateIn3: { name: 'Mat 3 tahy' },
  mateIn4: { name: 'Mat 4 tahy' },
  mateIn5: { name: 'Mat 5 tahy' },
  advancedPawn: { name: 'Postupující pěšec', tip: 'Pěšec blízko proměny je silná zbraň.' },
  promotion: { name: 'Proměna' },
  underPromotion: { name: 'Proměna ve slabší figuru' },
  zugzwang: { name: 'Nevýhoda tahu', tip: 'Soupeř musí táhnout a každým tahem si pozici zhorší.' },
  enPassant: { name: 'Braní mimochodem' },
  castling: { name: 'Rošáda' },
  kingsideAttack: { name: 'Útok na královském křídle' },
  queensideAttack: { name: 'Útok na dámském křídle' },
  opening: { name: 'Zahájení' },
  middlegame: { name: 'Střední hra' },
  endgame: { name: 'Koncovka' },
  pawnEndgame: { name: 'Pěšcová koncovka' },
  rookEndgame: { name: 'Věžová koncovka' },
  bishopEndgame: { name: 'Střelcová koncovka' },
  knightEndgame: { name: 'Jezdcová koncovka' },
  queenEndgame: { name: 'Dámská koncovka' },
  queenRookEndgame: { name: 'Koncovka dámy a věže' },
  crushing: { name: 'Drtivá výhoda' },
  advantage: { name: 'Výhoda' },
  equality: { name: 'Vyrovnání' },
  oneMove: { name: 'Jeden tah' },
  short: { name: 'Krátká' },
  long: { name: 'Delší' },
};

/** Filtry, které si hráč může vybrat. */
export const FILTERS: {
  id: string;
  label: string;
  themes: string[];
  /** rozšířené sady, ve kterých je tématu nejvíc (když nemá vlastní) */
  sets?: string[];
  /** výběr podle obtížnosti místo tématu: jen úlohy od tohoto ratingu (téma hráč předem nezná, úlohy se hodnotí) */
  minRating?: number;
}[] = [
  { id: 'vse', label: 'Mix podle mého ratingu', themes: [] },
  // 0.98: sada těžkých úloh (public/data/puzzles/mistr.json, rating 2300–2900, i dlouhá řešení)
  { id: 'mistr', label: 'Těžké úlohy pro pokročilé (2300+)', themes: [], minRating: 2300, sets: ['mistr'] },
  { id: 'pozornost', label: 'Pozornost: visící figury a obrana', themes: ['hangingPiece', 'defensiveMove', 'trappedPiece'] },
  { id: 'vidlicka', label: 'Vidličky a dvojí údery', themes: ['fork'] },
  { id: 'vazba', label: 'Vazby, obrácené vazby, rentgen', themes: ['pin', 'skewer', 'xRayAttack'] },
  { id: 'odtazeni', label: 'Odtažený útok a dvojšach', themes: ['discoveredAttack', 'doubleCheck'] },
  { id: 'kombinace', label: 'Kombinace: odlákání, vlákání, oběti', themes: ['deflection', 'attraction', 'capturingDefender', 'sacrifice', 'interference', 'clearance'] },
  { id: 'mezitah', label: 'Mezitahy a tiché tahy', themes: ['intermezzo', 'quietMove'] },
  { id: 'mat1', label: 'Mat 1 tahem', themes: ['mateIn1'] },
  { id: 'mat2', label: 'Mat 2 tahy', themes: ['mateIn2'] },
  { id: 'mat3', label: 'Mat 3 tahy', themes: ['mateIn3'] },
  { id: 'koncovka', label: 'Koncovky', themes: ['endgame'] },
  { id: 'zakladni-rada', label: 'Mat na základní řadě', themes: ['backRankMate'], sets: ['mat3', 'mat2'] },
  { id: 'utok-na-krale', label: 'Útok na krále', themes: ['kingsideAttack', 'queensideAttack', 'exposedKing', 'attackingF2F7'], sets: ['mat3', 'odtazeni', 'mat2'] },
  { id: 'promena', label: 'Proměna pěšce a volní pěšci', themes: ['promotion', 'advancedPawn'], sets: ['koncovka', 'kombinace'] },
  { id: 'vezovky', label: 'Věžové koncovky', themes: ['rookEndgame'], sets: ['koncovka', 'vazba'] },
  { id: 'pescovky', label: 'Pěšcové koncovky', themes: ['pawnEndgame'], sets: ['mezitah', 'koncovka'] },
  { id: 'zugzwang', label: 'Nevýhoda tahu (zugzwang)', themes: ['zugzwang'], sets: ['mezitah', 'pozornost', 'koncovka'] },
];

/** Hlavní (nejzajímavější) téma úlohy pro vysvětlení. */
const PRIORITY = [
  'smotheredMate', 'backRankMate', 'doubleCheck', 'discoveredAttack', 'fork', 'pin', 'skewer', 'xRayAttack',
  'deflection', 'attraction', 'capturingDefender', 'intermezzo', 'interference', 'clearance', 'trappedPiece',
  'hangingPiece', 'defensiveMove', 'quietMove', 'sacrifice', 'zugzwang', 'advancedPawn', 'exposedKing', 'attackingF2F7',
];

export function mainTheme(themes: string[]): string | undefined {
  return PRIORITY.find((t) => themes.includes(t));
}

/** Témata k zobrazení (bez technických štítků jako short/long/crushing). */
export function visibleThemes(themes: string[]): string[] {
  const hide = new Set(['short', 'long', 'oneMove', 'crushing', 'advantage', 'equality', 'mate', 'veryLong', 'master', 'masterVsMaster', 'superGM']);
  return themes.filter((t) => THEME[t] && !hide.has(t)).map((t) => THEME[t].name);
}
