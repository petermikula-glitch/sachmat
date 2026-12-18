// Názvy zahájení z otevřené databáze lichess-org/chess-openings (CC0):
// https://github.com/lichess-org/chess-openings
// Použití: node scripts/build-openings.mjs <složka s a.tsv … e.tsv>  → public/data/openings.json
// Výstup: { "<rozestavení> <tah>": "ECO|název" } – klíčem je pozice, takže se zahájení
// pozná i při jiném pořadí tahů.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';

// nejčastější rodiny zahájení česky (zbytek názvu zůstává v originále)
const CZ = {
  'Sicilian Defense': 'Sicilská obrana',
  'Ruy Lopez': 'Španělská hra',
  'French Defense': 'Francouzská obrana',
  "Queen's Gambit Declined": 'Odmítnutý dámský gambit',
  "Queen's Gambit Accepted": 'Přijatý dámský gambit',
  "Queen's Gambit": 'Dámský gambit',
  'Italian Game': 'Italská hra',
  'English Opening': 'Anglická hra',
  "King's Gambit Accepted": 'Přijatý královský gambit',
  "King's Gambit Declined": 'Odmítnutý královský gambit',
  "King's Gambit": 'Královský gambit',
  "King's Indian Defense": 'Královská indická obrana',
  "King's Indian Attack": 'Královský indický útok',
  'Caro-Kann Defense': 'Caro-Kannova obrana',
  'Nimzo-Indian Defense': 'Nimcovičova indická obrana',
  "Queen's Pawn Game": 'Hra dámským pěšcem',
  "King's Pawn Game": 'Hra královským pěšcem',
  'Semi-Slav Defense': 'Poloslovanská obrana',
  'Slav Defense': 'Slovanská obrana',
  'Dutch Defense': 'Holandská obrana',
  'Benoni Defense': 'Benoni',
  'Grünfeld Defense': 'Grünfeldova indická obrana',
  "Queen's Indian Defense": 'Dámská indická obrana',
  'Alekhine Defense': 'Aljechinova obrana',
  'Scotch Game': 'Skotská hra',
  'Indian Defense': 'Indická obrana',
  "Petrov's Defense": 'Ruská hra (Petrovova obrana)',
  'Four Knights Game': 'Hra čtyř jezdců',
  'Three Knights Opening': 'Hra tří jezdců',
  'Scandinavian Defense': 'Skandinávská obrana',
  'Philidor Defense': 'Philidorova obrana',
  'Réti Opening': 'Rétiho hra',
  'Vienna Game': 'Vídeňská hra',
  "Bishop's Opening": 'Střelcova hra',
  'Modern Defense': 'Moderní obrana',
  'Catalan Opening': 'Katalánské zahájení',
  'Pirc Defense': 'Pircova obrana',
  'Bird Opening': 'Birdovo zahájení',
  'Tarrasch Defense': 'Tarraschova obrana',
  'Polish Opening': 'Polské zahájení',
  'Bogo-Indian Defense': 'Bogoljubovova indická obrana',
  'Center Game': 'Středová hra',
  'Ponziani Opening': 'Ponzianiho hra',
  'Old Indian Defense': 'Staroindická obrana',
  'Trompowsky Attack': 'Trompowského útok',
  'Benko Gambit': 'Benkův gambit',
  'Torre Attack': 'Torreho útok',
  'London System': 'Londýnský systém',
  'Two Knights Defense': 'Obrana dvou jezdců',
  'Giuoco Piano': 'Giuoco piano',
  'Evans Gambit': 'Evansův gambit',
  'Budapest Defense': 'Budapešťský gambit',
  'Zukertort Opening': 'Zukertortovo zahájení',
  'Nimzowitsch Defense': 'Nimcovičova obrana',
  'Owen Defense': 'Owenova obrana',
  'Latvian Gambit': 'Lotyšský gambit',
  'Elephant Gambit': 'Sloní gambit',
  'Danish Gambit': 'Dánský gambit',
  'Englund Gambit': 'Englundův gambit',
  'Hungarian Opening': 'Maďarské zahájení',
};
const fams = Object.keys(CZ).sort((a, b) => b.length - a.length);
function czName(n) {
  for (const f of fams) if (n === f || n.startsWith(f + ':') || n.startsWith(f + ',') || n.startsWith(f + ' ')) return CZ[f] + n.slice(f.length);
  return n;
}

const dir = process.argv[2];
const out = {};
for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const lines = readFileSync(join(dir, f + '.tsv'), 'utf8').trim().split('\n').slice(1);
  for (const line of lines) {
    const [eco, name, pgn] = line.split('\t');
    const c = new Chess();
    c.loadPgn(pgn);
    const key = c.fen().split(' ').slice(0, 2).join(' ');
    // při shodě pozice ponecháme kratší (obecnější) název
    if (!out[key] || out[key].length > eco.length + 1 + czName(name).length) out[key] = `${eco}|${czName(name)}`;
  }
}
writeFileSync('public/data/openings.json', JSON.stringify(out));
console.log('pozic', Object.keys(out).length);
