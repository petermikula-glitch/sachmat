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

// ---------- česky: názvy variant ----------
// Rodiny zahájení jsou v datech už česky, varianty z Lichess anglicky. Běžné názvy
// překládáme celé, ostatní podle vzoru („Najdorf Variation“ → „varianta Najdorf“).
const PHRASES: Record<string, string> = {
  'Main Line': 'hlavní varianta',
  Closed: 'zavřená varianta',
  Open: 'otevřená varianta',
  Classical: 'klasická varianta',
  'Two Knights Defense': 'obrana dvou jezdců',
  'Two Knights Variation': 'varianta dvou jezdců',
  'Three Knights Variation': 'varianta tří jezdců',
  'Four Knights Variation': 'varianta čtyř jezdců',
  'Four Pawns Attack': 'útok čtyř pěšců',
  "King's English Variation": 'královská anglická varianta',
  "King's Pawn Line": 'varianta královským pěšcem',
  "Bishop's Gambit": 'střelcův gambit',
  'Accelerated Dragon': 'zrychlený drak',
  'Dragon Variation': 'dračí varianta',
  'Poisoned Pawn Variation': 'varianta otráveného pěšce',
  'Maróczy Bind': 'Maróczyho sevření',
  'Giuoco Piano': 'Giuoco piano',
  'Giuoco Pianissimo': 'Giuoco pianissimo',
  'Modern Steinitz Defense': 'moderní Steinitzova obrana',
  'Ultra-Delayed Exchange Variation': 'velmi odložená výměnná varianta',
  'Neo-Catalan Declined': 'odmítnutý neokatalánský systém',
  'Botvinnik System Reversed': 'obrácený Botvinnikův systém',
  'Fried Liver Attack': 'útok „smažená játra“',
  'Knight Attack': 'útok jezdcem',
  "Queen's Knight Variation": 'varianta dámským jezdcem',
  'Endgame Variation': 'koncovková varianta',
};
const ADJ: Record<string, [string, string, string]> = {
  // [ženský rod (varianta, obrana), mužský (útok, gambit, systém), mužský neživotný stejně]
  Classical: ['klasická', 'klasický', 'klasický'],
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
};
const NOUN: Record<string, [string, 0 | 1]> = {
  // podstatné jméno a rod přívlastku (0 = ženský, 1 = mužský)
  Variation: ['varianta', 0],
  Line: ['varianta', 0],
  Defense: ['obrana', 0],
  Attack: ['útok', 1],
  Gambit: ['gambit', 1],
  Countergambit: ['protigambit', 1],
  Counterattack: ['protiútok', 1],
  System: ['systém', 1],
  Formation: ['formace', 0],
  Trap: ['past', 0],
};

function translatePart(p: string): string {
  if (PHRASES[p]) return PHRASES[p];
  if (ADJ[p]) return `${ADJ[p][0]} varianta`;
  const w = p.match(/^with (.+)$/);
  if (w) return `s ${w[1].replace(/N/g, 'J').replace(/B/g, 'S').replace(/R/g, 'V').replace(/Q/g, 'D')}`;
  let rest = p;
  let state = '';
  const st = rest.match(/^(.*) (Accepted|Declined)$/);
  if (st) {
    rest = st[1];
    state = st[2];
  }
  const m = rest.match(/^(.+) (\w+)$/);
  if (!m || !NOUN[m[2]]) return p;
  const [noun, gender] = NOUN[m[2]];
  const name = m[1];
  const stateAdj = state === 'Accepted' ? (gender ? 'přijatý ' : 'přijatá ') : state === 'Declined' ? (gender ? 'odmítnutý ' : 'odmítnutá ') : '';
  const words = name.split(' ');
  // „Classical Variation“, „Modern Attack“: přídavné jméno před podstatným
  if (words.every((x) => ADJ[x])) return `${stateAdj}${words.map((x) => ADJ[x][gender]).join(' ')} ${noun}`;
  // vlastní jména: „Najdorf Variation“ → „varianta Najdorf“; anglická slova necháme celý název v originále
  if (words.some((x) => /^[a-z]/.test(x) || ADJ[x] || NOUN[x] || /'s$/.test(x))) return p;
  return `${stateAdj}${noun} ${name}`;
}

/** Přeloží anglickou část názvu zahájení (za dvojtečkou) do češtiny. */
export function czechOpeningName(name: string): string {
  const i = name.indexOf(': ');
  if (i < 0) return name;
  const tail = name
    .slice(i + 2)
    .split(', ')
    .map(translatePart)
    .join(', ');
  return `${name.slice(0, i)}: ${tail}`;
}
