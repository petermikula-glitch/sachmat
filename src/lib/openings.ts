// Názvy zahájení (lichess-org/chess-openings, CC0). Soubor se načte až při prvním použití.
let data: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;

function load(): Promise<Record<string, string>> {
  if (data) return Promise.resolve(data);
  loading ??= fetch('/data/openings.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((d) => (data = d));
  return loading;
}

export interface Opening {
  eco: string;
  name: string;
  /** ply, po kterém byla pozice naposledy „v knize“ */
  ply: number;
}

/** Nejhlubší známé zahájení pro posloupnost pozic (FEN po každém tahu, včetně výchozí). */
export async function openingOf(fens: string[]): Promise<Opening | null> {
  const d = await load();
  for (let i = Math.min(fens.length - 1, 40); i >= 1; i--) {
    const key = fens[i].split(' ').slice(0, 2).join(' ');
    const hit = d[key];
    if (hit) {
      const [eco, name] = hit.split('|');
      return { eco, name: czechOpeningName(name), ply: i };
    }
  }
  return null;
}

// ---------- česky: názvy zahájení a variant ----------
// Většina rodin zahájení je v datech už česky, varianty z Lichess anglicky. Běžné názvy
// překládáme celé, ostatní podle vzoru („Najdorf Variation“ → „varianta Najdorf“,
// „Geller's System“ → „Gellerův systém“, „Grob Opening“ → „Grobovo zahájení“).

/** Rodiny zahájení (část před dvojtečkou), které jsou v datech anglicky. */
const FAMILY: Record<string, string> = {
  "King's Pawn Opening": 'Hra královským pěšcem',
  "King's Pawn Game": 'Hra královským pěšcem',
  "King's Pawn": 'Hra královským pěšcem',
  "King's Knight Opening": 'Hra královského jezdce',
  "Queen's Pawn Game": 'Hra dámským pěšcem',
  "Queen's Pawn Opening": 'Hra dámským pěšcem',
  "Queen's Pawn": 'Hra dámským pěšcem',
  'Van Geet Opening': 'Van Geetovo zahájení',
  "Van't Kruijs Opening": 'Van ’t Kruijsovo zahájení',
  'Grob Opening': 'Grobovo zahájení',
  'Nimzo-Larsen Attack': 'Nimcovičův-Larsenův útok',
  'Blackmar-Diemer Gambit': 'Blackmarův-Diemerův gambit',
  'Colle System': 'Colleho systém',
  'Amar Opening': 'Amarovo zahájení',
  "Anderssen's Opening": 'Anderssenovo zahájení',
  'Barnes Opening': 'Barnesovo zahájení',
  'Barnes Defense': 'Barnesova obrana',
  'Clemenz Opening': 'Clemenzovo zahájení',
  'Kádas Opening': 'Kádasovo zahájení',
  'Mieses Opening': 'Miesesovo zahájení',
  'Ware Opening': 'Wareovo zahájení',
  'Ware Defense': 'Wareova obrana',
  'Saragossa Opening': 'Zaragozské zahájení',
  'Valencia Opening': 'Valencijské zahájení',
  'Portuguese Opening': 'Portugalské zahájení',
  'Dresden Opening': 'Drážďanské zahájení',
  'Basque Opening': 'Baskické zahájení',
  'Rubinstein Opening': 'Rubinsteinovo zahájení',
  'Sodium Attack': 'Sodíkový útok',
  'Amsterdam Attack': 'Amsterdamský útok',
  'Richter-Veresov Attack': 'Richterův-Veresovův útok',
  'Zukertort Defense': 'Zukertortova obrana',
  'Australian Defense': 'Australská obrana',
  'English Defense': 'Anglická obrana',
  'Polish Defense': 'Polská obrana',
  'Czech Defense': 'Česká obrana',
  'Mexican Defense': 'Mexická obrana',
  'East Indian Defense': 'Východoindická obrana',
  'Neo-Grünfeld Defense': 'Neo-Grünfeldova obrana',
  'Horwitz Defense': 'Horwitzova obrana',
  'Mikenas Defense': 'Mikenasova obrana',
  'Robatsch Defense': 'Robatschova obrana',
  'Wade Defense': 'Wadeova obrana',
  'Döry Defense': 'Döryho obrana',
  'Carr Defense': 'Carrova obrana',
  'Goldsmith Defense': 'Goldsmithova obrana',
  'Gunderam Defense': 'Gunderamova obrana',
  'Borg Defense': 'Obrana Borg (obrácený Grob)',
  'Rat Defense': 'Krysí obrana',
  'Lion Defense': 'Lví obrana',
  'Hippopotamus Defense': 'Hroší obrana',
  'Kangaroo Defense': 'Klokaní obrana',
  'St. George Defense': 'Obrana svatého Jiří',
  "Pseudo Queen's Indian Defense": 'Pseudo-dámská indická obrana',
  "Queen's Indian Accelerated": 'Zrychlená dámská indická obrana',
  'Irish Gambit': 'Irský gambit',
  'Duras Gambit': 'Durasův gambit',
  'Vienna Gambit': 'Vídeňský gambit',
  'Blumenfeld Countergambit': 'Blumenfeldův protigambit',
  'Yusupov-Rubinstein System': 'Jusupovův-Rubinsteinův systém',
  'Rapport-Jobava System': 'Rapportův-Jobavův systém',
  'Marienbad System': 'Mariánskolázeňský systém',
  'Slav Indian': 'Slovanská indická obrana',
};

const PHRASES: Record<string, string> = {
  'Main Line': 'hlavní varianta',
  'Modern Main Line': 'moderní hlavní varianta',
  'Classical Main Line': 'klasická hlavní varianta',
  'Normal Variation': 'hlavní varianta',
  Closed: 'zavřená varianta',
  Open: 'otevřená varianta',
  Classical: 'klasická varianta',
  'Two Knights Defense': 'obrana dvou jezdců',
  'Two Knights Variation': 'varianta dvou jezdců',
  'Knights Variation': 'varianta jezdců',
  'Slav Gambit': 'slovanský gambit',
  'Hippopotamus Attack': 'hroší útok',
  'Pin Variation': 'varianta s vazbou',
  'Modern Variations': 'moderní varianty',
  'Old Sicilian': 'stará sicilská',
  'Fianchetto Defense': 'obrana s fianchettem',
  'Three Knights Variation': 'varianta tří jezdců',
  'Three Knights Game': 'hra tří jezdců',
  'Four Knights Variation': 'varianta čtyř jezdců',
  'Italian Four Knights Variation': 'italská varianta čtyř jezdců',
  'Four Pawns Attack': 'útok čtyř pěšců',
  'Three Pawn Attack': 'útok tří pěšců',
  "King's English Variation": 'královská anglická varianta',
  "King's English": 'královská anglická varianta',
  "King's Pawn Line": 'varianta královským pěšcem',
  "King's Indian Variation": 'královská indická varianta',
  "King's Indian Formation": 'královská indická formace',
  "King's Indian Attack": 'královský indický útok',
  "King's Indian System": 'královský indický systém',
  "Queen's Indian Variation": 'dámská indická varianta',
  "Queen's Indian Formation": 'dámská indická formace',
  "Anti-Queen's Indian System": 'systém proti dámské indické',
  "King's Knight Variation": 'varianta královským jezdcem',
  "King's Bishop Variation": 'varianta královským střelcem',
  "King's Knight's Gambit": 'gambit královského jezdce',
  "King's Gambit Reversed": 'obrácený královský gambit',
  "King's Head Opening": 'zahájení „Králova hlava“',
  "King David's Opening": 'zahájení krále Davida',
  "Queen's Knight Variation": 'varianta dámským jezdcem',
  "Queen's Knight Defense": 'obrana dámským jezdcem',
  "Queen's Knight": 'varianta dámským jezdcem',
  "Queen's Gambit Invitation": 'pozvánka k dámskému gambitu',
  'Scotch Invitation Declined': 'odmítnutá pozvánka ke skotské hře',
  "Bishop's Gambit": 'střelcův gambit',
  "Modern Bishop's Opening": 'moderní střelcova hra',
  'Bishop Attack': 'útok střelcem',
  'Pseudo-Tarrasch Bishop Attack': 'útok střelcem (pseudo-Tarrasch)',
  'Bishop Check Line': 'varianta se šachem střelcem',
  'Bishop Sacrifice': 'oběť střelce',
  'Delayed Bishop Sacrifice': 'odložená oběť střelce',
  'Bishop Sacrifice Line': 'varianta s obětí střelce',
  'Extended Bishop Swap': 'rozšířená výměna střelců',
  'Bouncing Bishop Variation': 'varianta skákajícího střelce',
  'Knight Attack': 'útok jezdcem',
  'Knight Variation': 'varianta jezdcem',
  'Knight Defense': 'obrana jezdcem',
  'Knight Sacrifice Line': 'varianta s obětí jezdce',
  'Sicilian Knight Variation': 'sicilská varianta jezdcem',
  'Drunken Knight Variation': 'varianta opilého jezdce',
  "Knight's Tour Variation": 'varianta s procházkou jezdce',
  'Pawn Push Variation': 'varianta s postupem pěšce',
  'Pawn Storm Variation': 'varianta s pěšcovou bouří',
  'Central Storming Variation': 'varianta s bouří ve středu',
  'Pawn Return Variation': 'varianta s vrácením pěšce',
  'Pawn Center Variation': 'varianta s pěšcovým středem',
  'Pawn Grab Line': 'varianta s braním pěšce',
  'Pawn Sacrifice Line': 'varianta s obětí pěšce',
  'Double Pawn Sacrifice': 'dvojitá oběť pěšce',
  'Prickly Pawn Pass System': 'systém s průchodem pěšce',
  'Poisoned Pawn Variation': 'varianta otráveného pěšce',
  'Poisoned Pawn Accepted': 'přijatý otrávený pěšec',
  'Poisoned Pawn Variation Declined': 'odmítnutá varianta otráveného pěšce',
  'Queenside Fianchetto Variation': 'varianta s dámským fianchettem',
  'Queen Fianchetto Variation': 'varianta s dámským fianchettem',
  'Queen Attack Deferred': 'odložený útok dámou',
  'Gambit Line': 'gambitová varianta',
  'Declined Variation': 'odmítnutá varianta',
  'Fully Accepted Variation': 'plně přijatá varianta',
  'Delayed Castling Line': 'varianta s odloženou rošádou',
  'Anti-Qxd4 Move Order Accepted': 'přijaté pořadí tahů proti Dxd4',
  'Accelerated Dragon': 'zrychlený drak',
  'Dragon Variation': 'dračí varianta',
  'Maróczy Bind': 'Maróczyho sevření',
  'Giuoco Piano': 'Giuoco piano',
  'Giuoco Pianissimo': 'Giuoco pianissimo',
  'Modern Steinitz Defense': 'moderní Steinitzova obrana',
  'Ultra-Delayed Exchange Variation': 'velmi odložená výměnná varianta',
  'Neo-Catalan Declined': 'odmítnutý neokatalánský systém',
  'Botvinnik System Reversed': 'obrácený Botvinnikův systém',
  'Fried Liver Attack': 'útok „smažená játra“',
  'Endgame Variation': 'koncovková varianta',
  'Swiss Cheese Variation': 'varianta „švýcarský sýr“',
  'Modern Sharp Variation': 'moderní ostrá varianta',
  'Monster Declined': 'odmítnutá varianta „Monstrum“',
  'Tortoise Opening': 'želví zahájení',
  'Provincial Opening': 'provinční zahájení',
  'Czech Benoni Defense': 'česká obrana Benoni',
  'West Indian Defense': 'západoindická obrana',
  'Myers Polish Attack': 'Myersův polský útok',
  'Bradford Attack Variation': 'varianta Bradfordův útok',
  'Paulsen Attack Variation': 'varianta Paulsenův útok',
  "Simagin's Improved Variation": 'Simaginova vylepšená varianta',
  "Simagin's Lesser Variation": 'Simaginova malá varianta',
  "St. Patrick's Attack": 'útok svatého Patrika',
  'with Max Lange Defense': 's obranou Maxe Langeho',
  'Queenside Defense': 'obrana na dámském křídle',
  'Kingside Variation': 'varianta na královském křídle',
  'Queenside Storm Line': 'varianta s bouří na dámském křídle',
  'Rooks Swap Line': 'varianta s výměnou věží',
  'Two Knights System': 'systém dvou jezdců',
  'Three Knights System': 'systém tří jezdců',
  'Four Knights System': 'systém čtyř jezdců',
  'Two Knights Attack': 'útok dvou jezdců',
  'Two Pawns Attack': 'útok dvou pěšců',
  'Three Pawns Attack': 'útok tří pěšců',
  'Big Center Variation': 'varianta s velkým středem',
  'Small Center Defense': 'obrana malého středu',
  'Center Variation': 'středová varianta',
  'Center Attack': 'útok ve středu',
  'Center Holding Variation': 'varianta s držením středu',
  'King Walk Variation': 'varianta s procházkou krále',
  'King March Line': 'varianta s pochodem krále',
  'Wayward Queen Attack': 'útok zbloudilé dámy',
  'Queen Attack': 'útok dámou',
  'Push Variation': 'postupová varianta',
  'Sharp Variation': 'ostrá varianta',
  'Sharp Line': 'ostrá varianta',
  'Check Variation': 'varianta se šachem',
  'Castling Line': 'varianta s rošádou',
  'Improved Steinitz Defense': 'vylepšená Steinitzova obrana',
  'Panno Main Line': 'hlavní varianta Panno',
  "Noah's Ark Trap": 'past Noemova archa',
  'Six Pawns Attack': 'útok šesti pěšců',
  'Evans Gambit': 'Evansův gambit',
  'Smith-Morra Gambit': 'Smith-Morrův gambit',
  'Budapest Gambit': 'budapešťský gambit',
  'Albin Countergambit': 'Albinův protigambit',
  'Falkbeer Countergambit': 'Falkbeerův protigambit',
  'Marshall Attack': 'Marshallův útok',
  'Max Lange Attack': 'útok Maxe Langeho',
  'Traxler Counterattack': 'Traxlerův protiútok',
  'Morphy Defense': 'Morphyho obrana',
  'Steinitz Defense': 'Steinitzova obrana',
  'Chigorin Defense': 'Čigorinova obrana',
  'Alekhine Defense': 'Aljechinova obrana',
};
const ADJ: Record<string, [string, string, string]> = {
  // [ženský rod (varianta, obrana), mužský (útok, gambit, systém), mužský neživotný stejně]
  Classical: ['klasická', 'klasický', 'klasický'],
  // národní a zeměpisná přídavná jména
  Swedish: ['švédská', 'švédský', 'švédský'],
  Finnish: ['finská', 'finský', 'finský'],
  Danish: ['dánská', 'dánský', 'dánský'],
  Chinese: ['čínská', 'čínský', 'čínský'],
  Ukrainian: ['ukrajinská', 'ukrajinský', 'ukrajinský'],
  Bulgarian: ['bulharská', 'bulharský', 'bulharský'],
  Siberian: ['sibiřská', 'sibiřský', 'sibiřský'],
  Portuguese: ['portugalská', 'portugalský', 'portugalský'],
  Irish: ['irská', 'irský', 'irský'],
  Standard: ['standardní', 'standardní', 'standardní'],
  // jména, která mají v češtině zavedenou přivlastňovací podobu
  Alekhine: ['Aljechinova', 'Aljechinův', 'Aljechinův'],
  Nimzowitsch: ['Nimcovičova', 'Nimcovičův', 'Nimcovičův'],
  Chigorin: ['Čigorinova', 'Čigorinův', 'Čigorinův'],
  Exchange: ['výměnná', 'výměnný', 'výměnný'],
  Symmetrical: ['symetrická', 'symetrický', 'symetrický'],
  Advance: ['postupová', 'postupový', 'postupový'],
  Normal: ['normální', 'normální', 'normální'],
  Modern: ['moderní', 'moderní', 'moderní'],
  Closed: ['zavřená', 'zavřený', 'zavřený'],
  Open: ['otevřená', 'otevřený', 'otevřený'],
  Orthodox: ['ortodoxní', 'ortodoxní', 'ortodoxní'],
  Positional: ['poziční', 'poziční', 'poziční'],
  Quiet: ['klidná', 'klidný', 'klidný'],
  Retreat: ['ústupová', 'ústupový', 'ústupový'],
  Central: ['centrální', 'centrální', 'centrální'],
  Traditional: ['tradiční', 'tradiční', 'tradiční'],
  Spanish: ['španělská', 'španělský', 'španělský'],
  Scandinavian: ['skandinávská', 'skandinávský', 'skandinávský'],
  Russian: ['ruská', 'ruský', 'ruský'],
  Czech: ['česká', 'český', 'český'],
  Dutch: ['holandská', 'holandský', 'holandský'],
  English: ['anglická', 'anglický', 'anglický'],
  Austrian: ['rakouská', 'rakouský', 'rakouský'],
  Yugoslav: ['jugoslávská', 'jugoslávský', 'jugoslávský'],
  Leningrad: ['leningradská', 'leningradský', 'leningradský'],
  Moscow: ['moskevská', 'moskevský', 'moskevský'],
  Fianchetto: ['fianchetto', 'fianchetto', 'fianchetto'],
  Wing: ['křídelní', 'křídelní', 'křídelní'],
  Double: ['dvojitá', 'dvojitý', 'dvojitý'],
  Delayed: ['odložená', 'odložený', 'odložený'],
  Deferred: ['odložená', 'odložený', 'odložený'],
  Accelerated: ['zrychlená', 'zrychlený', 'zrychlený'],
  Old: ['stará', 'starý', 'starý'],
  Reversed: ['obrácená', 'obrácený', 'obrácený'],
  Panov: ['Panovova', 'Panovův', 'Panovův'],
  Hungarian: ['maďarská', 'maďarský', 'maďarský'],
  Baltic: ['baltská', 'baltský', 'baltský'],
  'Anglo-Indian': ['anglo-indická', 'anglo-indický', 'anglo-indický'],
  Italian: ['italská', 'italský', 'italský'],
  French: ['francouzská', 'francouzský', 'francouzský'],
  Polish: ['polská', 'polský', 'polský'],
  Swiss: ['švýcarská', 'švýcarský', 'švýcarský'],
  Indian: ['indická', 'indický', 'indický'],
  London: ['londýnská', 'londýnský', 'londýnský'],
  Berlin: ['berlínská', 'berlínský', 'berlínský'],
  Mexican: ['mexická', 'mexický', 'mexický'],
  Norwegian: ['norská', 'norský', 'norský'],
  Scotch: ['skotská', 'skotský', 'skotský'],
  Sicilian: ['sicilská', 'sicilský', 'sicilský'],
  'Anglo-Slav': ['anglo-slovanská', 'anglo-slovanský', 'anglo-slovanský'],
};
const NOUN: Record<string, [string, 0 | 1 | 2]> = {
  // podstatné jméno a rod přívlastku (0 = ženský, 1 = mužský, 2 = střední)
  Variation: ['varianta', 0],
  Line: ['varianta', 0],
  Defense: ['obrana', 0],
  Game: ['hra', 0],
  Attack: ['útok', 1],
  Gambit: ['gambit', 1],
  Countergambit: ['protigambit', 1],
  Counterattack: ['protiútok', 1],
  System: ['systém', 1],
  Formation: ['formace', 0],
  Trap: ['past', 0],
  Opening: ['zahájení', 2],
};
/** Slova, která jsou součástí jmen (de Riviere, van der Wiel, l'Hermet) a nevadí jim malé písmeno. */
const PARTICLE = /^(de|del|der|van|von|da|di|la|le|l'.+)$/;
/** Obecná anglická slova, která se v názvu nesmí „schovat“ za vlastní jméno. */
const COMMON = /^(King|Queen|Knight|Bishop|Pawn|Rook|King's|Queen's|Knight's|Bishop's|Main|Check|Storm|Push|Grab|Sacrifice|Center|Three|Four|Two|Fully|Improved|Lesser|Sharp|Castling|Move|Order|Swap|Extended|Poisoned|Queenside|Kingside|Invitation|Gambit|Opening|Defense|Attack|Variation|Line|Game|System|Accepted|Declined)$/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Tah v názvu („Bf5 Line“) převedeme na české značky figur. */
const MOVE = /^[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8][+#]?$/;
const CZ_PIECE: Record<string, string> = { N: 'J', B: 'S', R: 'V', Q: 'D', K: 'K' };
const czMove = (s: string) => (MOVE.test(s) ? s.replace(/[NBRQK]/g, (c) => CZ_PIECE[c]) : s);

/** Rod českého názvu podle posledního slova (kvůli „přijatý gambit“ × „přijatá obrana“). */
function genderOf(phrase: string): 0 | 1 | 2 {
  // rozhoduje řídící podstatné jméno („útok Maxe Langeho“ je mužského rodu, i když končí jménem)
  for (const w of phrase.toLowerCase().split(' ')) {
    if (/^(gambit|protigambit|útok|protiútok|systém)$/.test(w)) return 1;
    if (/^(zahájení|sevření)$/.test(w)) return 2;
    if (/^(varianta|obrana|hra|formace|past)$/.test(w)) return 0;
  }
  const last = phrase.split(' ').pop()!.toLowerCase();
  if (/^(gambit|protigambit|útok|protiútok|systém|drak|pěšec)$/.test(last)) return 1;
  if (/^(zahájení|sevření)$/.test(last)) return 2;
  return 0;
}

/** „klasická“ → „klasické“, „Panovova“ → „Panovovo“ (střední rod). */
function adj(word: string, gender: 0 | 1 | 2): string {
  if (gender !== 2) return ADJ[word][gender];
  const f = ADJ[word][0];
  return f.endsWith('ova') ? `${f.slice(0, -1)}o` : f.replace(/á$/, 'é');
}

/** Přivlastnění jménem: „Geller's“ → „Gellerův / Gellerova / Gellerovo“, „Mengarini's“ → „Mengariniho“. */
function possessive(name: string, gender: 0 | 1 | 2): string {
  if (/[iyí]$/.test(name)) return `${name}ho`;
  const stem = /[oa]$/.test(name) ? name.slice(0, -1) : name;
  return stem + (gender === 0 ? 'ova' : gender === 1 ? 'ův' : 'ovo');
}

function stateAdj(state: string, gender: 0 | 1 | 2): string {
  const e = gender === 0 ? 'á' : gender === 1 ? 'ý' : 'é';
  if (state === 'Accepted') return `přijat${e} `;
  if (state === 'Declined') return `odmítnut${e} `;
  if (state === 'Deferred') return `odložen${e} `;
  if (state === 'Reversed') return `obrácen${e} `;
  return '';
}

function translatePart(p: string): string {
  if (PHRASES[p]) return PHRASES[p];
  if (ADJ[p]) return `${ADJ[p][0]} varianta`;
  const w = p.match(/^with (.+)$/);
  if (w) {
    const moves = w[1].replace(/ and /g, ' a ').replace(/N/g, 'J').replace(/B/g, 'S').replace(/R/g, 'V').replace(/Q/g, 'D');
    // „se Sc4“, „se Sf5“ – před sykavkou
    return `${/^[SZsz]/.test(moves) ? 'se' : 's'} ${moves}`;
  }
  let rest = p;
  let state = '';
  const st = rest.match(/^(.*) (Accepted|Declined|Deferred|Reversed)$/);
  if (st) {
    rest = st[1];
    state = st[2];
  }
  if (state && PHRASES[rest]) return `${stateAdj(state, genderOf(PHRASES[rest]))}${PHRASES[rest]}`;
  const m = rest.match(/^(.+) (\w+)$/);
  if (!m || !NOUN[m[2]]) {
    // „Réti Accepted“, „Smith-Morra Declined“: stav bez podstatného jména
    if (state && !rest.split(' ').some((x) => COMMON.test(x))) return `${stateAdj(state, 0)}varianta ${rest}`;
    return p;
  }
  const [noun, gender] = NOUN[m[2]];
  const words = m[1].split(' ');
  const sa = stateAdj(state, gender);
  // „Classical Variation“, „Modern Attack“: přídavné jméno před podstatným
  if (words.every((x) => ADJ[x])) return `${sa}${words.map((x) => adj(x, gender)).join(' ')} ${noun}`;
  const adjs = words.filter((x) => ADJ[x]).map((x) => adj(x, gender));
  const names = words.filter((x) => !ADJ[x]);
  // obecná anglická slova neumíme poskládat – necháme celý název v originále
  if (names.some((x) => COMMON.test(x) || (/^[a-z]/.test(x) && !PARTICLE.test(x)))) return p;
  const pre = `${sa}${adjs.length ? `${adjs.join(' ')} ` : ''}`;
  // „Geller's System“ → „Gellerův systém“
  if (names.length === 1 && /'s$/.test(names[0])) return `${pre}${possessive(names[0].slice(0, -2), gender)} ${noun}`;
  // vlastní jména: „Najdorf Variation“ → „varianta Najdorf“
  return `${pre}${noun} ${names.map((x) => czMove(x.replace(/'s?$/, ''))).join(' ')}`;
}

/** Rodina zahájení (před dvojtečkou): slovníček, české názvy se stavem, jinak obecný vzor. */
function translateHead(p: string): string {
  if (FAMILY[p]) return FAMILY[p];
  const st = p.match(/^(.*) (Accepted|Declined)$/);
  if (st) {
    const base = FAMILY[st[1]] ?? st[1];
    // jen pro názvy, které už jsou česky (anglické projdou obecným vzorem níž)
    if (/(gambit|protigambit|útok|systém|zahájení|hra|obrana)$/.test(base)) {
      // vlastní jména (Benkův, Blackmarův-Diemerův) nechávají velké písmeno
      const keep = /(ův|ova|ovo)$/.test(base.split(' ')[0]);
      return cap(`${stateAdj(st[2], genderOf(base))}${keep ? base : base.charAt(0).toLowerCase() + base.slice(1)}`);
    }
  }
  const t = translatePart(p);
  return t === p ? p : cap(t);
}

/** Přeloží anglické části názvu zahájení do češtiny. */
export function czechOpeningName(name: string): string {
  const i = name.indexOf(': ');
  const tr = (s: string, first: (p: string) => string) =>
    s
      .split(', ')
      .map((p, k) => (k === 0 ? first(p) : translatePart(p)))
      .join(', ');
  if (i < 0) return tr(name, translateHead);
  return `${tr(name.slice(0, i), translateHead)}: ${tr(name.slice(i + 2), translatePart)}`;
}
