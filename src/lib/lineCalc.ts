// Úlohy v režimu „Zapiš celou variantu“: hráč nejdřív zapíše celé řešení (své tahy i odpovědi soupeře),
// pak úlohu normálně vyřeší a aplikace mu ukáže, kde se jeho výpočet rozešel s řešením.
// Čistá logika: porovnání (s volitelným posudkem enginu), texty a dlouhodobá statistika.
import { Chess } from 'chess.js';
import { checkLine, lineFens } from './fullline';
import { lineTokens } from './balance';
import { cz, tryMove } from './chessutil';

/** Kde se výpočet rozešel: můj tah / odpověď soupeře / výpočet skončil dřív než řešení. */
export type DivergeKind = 'own' | 'reply' | 'short';

/**
 * Posudek enginu na pozici: hodnocení v setinách pěšce z pohledu BÍLÉHO (mat = ±(10000 − počet tahů))
 * a nejlepší tah. Null = engine není k dispozici.
 */
export type Evaluate = (fen: string) => Promise<{ cp: number; best?: string | null } | null>;

/**
 * O kolik smí být hráčem očekávaná odpověď soupeře horší (pro soupeře) než odpověď v řešení, aby platila:
 * základ plus desetina mé výhody po řešení (při +9 už pěšec sem nebo tam výpočet nemění a hodnocení
 * enginu v prohlížeči kolísá víc).
 */
export const REPLY_TOLERANCE = 60;
export function replyTolerance(myEvalAfterSolution: number): number {
  return REPLY_TOLERANCE + Math.max(0, Math.min(myEvalAfterSolution, 2000)) * 0.1;
}
/** O kolik smí být můj tah po jiné (stejně dobré) obraně horší než nejlepší tah enginu. */
export const OWN_TOLERANCE = 100;
/** Od kolika je pozice „jasně vyhraná“ – tah, který ji udrží, platí i když není úplně nejlepší. */
export const CLEARLY_WON = 500;

export interface LineVerdict {
  /** celý výpočet správně (včetně jiného matu, jiného přijatého prvního tahu a stejně dobré obrany soupeře) */
  ok: boolean;
  /** jen když ok = false */
  kind?: DivergeKind;
  /** půltah (index od 0), kde se výpočet rozešel; u „short“ první půltah, který chyběl */
  at?: number;
  /** zapsaný a správný tah v místě rozdílu (UCI); u tahu po jiné obraně je „expected“ nejlepší tah enginu */
  played?: string;
  expected?: string;
  /** kolik půltahů řešení jsem zapsal stejně */
  matched: number;
  /** délka řešení v půltazích */
  total: number;
  /** hráč počítal s jinou odpovědí soupeře, kterou engine považuje za stejně dobrou */
  fairReply?: { at: number; played: string; expected: string };
  /** o kolik (setiny pěšce) je soupeřova odpověď v řešení lepší než ta, se kterou hráč počítal */
  replyLoss?: number;
  /** hráč našel jiný mat */
  otherMate?: boolean;
  /** první tah je jiný, ale úloha ho přijímá */
  altFirst?: boolean;
  /** odpověď soupeře nešlo ověřit enginem */
  unverified?: boolean;
}

const forSide = (cp: number, color: 'w' | 'b') => (color === 'w' ? cp : -cp);
const turnOf = (fen: string) => fen.split(' ')[1] as 'w' | 'b';

/**
 * Porovná zapsanou variantu s řešením úlohy.
 *  - můj tah, který dává mat, platí vždy; první tah ze seznamu `accept` taky (úloha tím končí),
 *  - jiný můj tah = chyba ve vlastním tahu,
 *  - jiná odpověď soupeře: engine porovná obě odpovědi. Když je ta moje pro soupeře stejně dobrá (nebo lepší),
 *    není to chyba – zkontroluje se ještě můj další tah v téhle větvi. Jinak chyba v odpovědi soupeře,
 *  - varianta kratší než řešení = výpočet skončil předčasně.
 */
export async function judgeLine(
  fen: string,
  solution: string[],
  entered: string[],
  opts: { accept?: string[]; evaluate?: Evaluate } = {},
): Promise<LineVerdict> {
  const total = solution.length;
  if (entered.length && entered[0] !== solution[0] && opts.accept?.includes(entered[0]))
    return { ok: true, matched: total, total, altFirst: true };
  const c = checkLine(fen, solution, entered);
  if (c.ok) return { ok: true, matched: total, total, ...(c.otherMate ? { otherMate: true } : {}) };
  if (c.status === 'short') return { ok: false, kind: 'short', at: c.matched, matched: c.matched, total, expected: solution[c.matched] };
  const at = c.at!;
  const base = { matched: c.matched, total, at, played: c.played, expected: c.expected };
  if (c.side === 'me') return { ok: false, kind: 'own', ...base };

  // jiná odpověď soupeře – je opravdu horší?
  const fens = lineFens(fen, solution.slice(0, at))!;
  const before = fens[fens.length - 1];
  const opp = turnOf(before);
  const mine = opp === 'w' ? 'b' : 'w';
  const altFen = tryMove(before, c.played!)?.chess.fen();
  const solFen = tryMove(before, c.expected!)?.chess.fen();
  if (!altFen || !solFen || !opts.evaluate) return { ok: false, kind: 'reply', ...base, unverified: true };
  const [a, s] = [await safe(opts.evaluate, altFen), await safe(opts.evaluate, solFen)];
  if (!a || !s) return { ok: false, kind: 'reply', ...base, unverified: true };
  const loss = forSide(s.cp, opp) - forSide(a.cp, opp);
  if (loss > replyTolerance(forSide(s.cp, mine))) return { ok: false, kind: 'reply', ...base, replyLoss: loss };

  // stejně dobrá obrana: platí, když jsem v téhle větvi spočítal i svůj další tah
  const fairReply = { at, played: c.played!, expected: c.expected! };
  const next = entered[at + 1];
  if (at + 1 >= total) return { ok: true, matched: c.matched, total, fairReply };
  if (next === undefined) return { ok: false, kind: 'short', matched: c.matched, total, at: at + 1, fairReply, expected: a.best ?? undefined };
  const r = tryMove(altFen, next);
  if (!r) return { ok: false, kind: 'own', matched: c.matched, total, at: at + 1, played: next, expected: a.best ?? undefined, fairReply };
  if (r.chess.isCheckmate()) return { ok: true, matched: c.matched, total, fairReply };
  const after = await safe(opts.evaluate, r.chess.fen());
  if (!after) return { ok: true, matched: c.matched, total, fairReply, unverified: true };
  const bestCp = forSide(a.cp, mine);
  const myCp = forSide(after.cp, mine);
  if (myCp >= bestCp - OWN_TOLERANCE || (myCp >= CLEARLY_WON && bestCp >= CLEARLY_WON)) return { ok: true, matched: c.matched, total, fairReply };
  return { ok: false, kind: 'own', matched: c.matched, total, at: at + 1, played: next, expected: a.best ?? undefined, fairReply };
}

async function safe(e: Evaluate, fen: string) {
  try {
    return await e(fen);
  } catch {
    return null;
  }
}

// ---------- texty ----------

/**
 * „v 1. tahu“, „ve 2. tahu“: „ve“ před slovem na dv-, tř-, čt- – druhém až čtvrtém, dvanáctém až čtrnáctém
 * a dvacátém až čtyřicátém devátém (ve dvacátém pátém tahu).
 */
export function inMove(n: number): string {
  return `${[2, 3, 4, 12, 13, 14].includes(n) || (n >= 20 && n <= 49) ? 've' : 'v'} ${n}. tahu`;
}

/** Tah v české notaci; tah soupeře s „…“ na začátku. */
function san(fen: string, line: string[], at: number, uci: string | undefined, opponent: boolean): string {
  if (!uci) return '';
  const fens = lineFens(fen, line.slice(0, at));
  const before = fens?.[fens.length - 1];
  const s = before ? tryMove(before, uci)?.move.san : null;
  return s ? `${opponent ? '…' : ''}${cz(s)}` : uci;
}

export interface VerdictText {
  title: string;
  text: string;
}

/**
 * Věty pro hráče: kde a jak se výpočet rozešel. `fen` = pozice, kde je hráč na tahu, `entered` = zapsaná
 * varianta, `solution` = řešení úlohy.
 */
export function verdictText(fen: string, solution: string[], entered: string[], v: LineVerdict): VerdictText {
  const moveNo = (ply: number) => Math.floor(ply / 2) + 1;
  const fair = v.fairReply
    ? `${capital(inMove(moveNo(v.fairReply.at)))} jsi počítal s obranou ${san(fen, entered, v.fairReply.at, v.fairReply.played, true)}, řešení pokračuje ${san(fen, solution, v.fairReply.at, v.fairReply.expected, true)}. Podle enginu je tvoje obrana pro soupeře stejně dobrá, takže to chyba není.`
    : '';
  if (v.ok) {
    const parts = ['Celou variantu jsi spočítal správně.'];
    if (v.altFirst) parts.push('Tvůj první tah úlohu taky řeší.');
    if (v.otherMate) parts.push('Matuješ jinak než řešení – mat je mat, platí to.');
    if (fair) parts.push(fair);
    if (v.fairReply && v.unverified) parts.push('Tvůj další tah v té větvi už engine ověřit nestihl.');
    return { title: '✓ Výpočet sedí', text: parts.join(' ') };
  }
  const at = v.at ?? 0;
  const where = `Tvůj výpočet se rozešel ${inMove(moveNo(at))}`;
  if (v.kind === 'short') {
    const mineLeft = Math.ceil((v.total - at) / 2);
    const opp = at % 2 === 1;
    if (v.fairReply) {
      return {
        title: 'Výpočet skončil předčasně',
        text: `${fair} Jenže po ní jsi už nenapsal svůj další tah${v.expected ? ` – silné je ${san(fen, entered, at, v.expected, false)}` : ''}. Počítej, dokud se pozice neuklidní.`,
      };
    }
    const restText = rest(fen, solution, at);
    return {
      title: 'Výpočet skončil předčasně',
      text:
        `Co jsi zapsal, sedí, ale řešení pokračuje dál: ${restText}. ` +
        (opp
          ? 'Po svém posledním tahu se vždycky zeptej, co soupeř odpoví.'
          : `${mineLeft === 1 ? 'Chyběl ti ještě jeden tvůj tah' : mineLeft < 5 ? `Chyběly ti ještě ${mineLeft} tvoje tahy` : `Chybělo ti ještě ${mineLeft} tvých tahů`}. Počítej, dokud se pozice neuklidní.`),
    };
  }
  if (v.kind === 'reply') {
    const extra = v.unverified
      ? ' (Bez enginu jsem nemohl ověřit, jestli je tvoje odpověď stejně dobrá.)'
      : ` Tahle obrana je pro soupeře ${v.replyLoss && v.replyLoss < 500 ? `lepší asi o ${pawns(v.replyLoss)}` : 'výrazně lepší'} – vždycky hledej jeho nejsilnější odpověď, ne tu, která se hodí tobě.`;
    return {
      title: 'Soupeř se brání jinak',
      text: `${where}: počítal jsi s odpovědí soupeře ${san(fen, entered, at, v.played, true)}, ale soupeř zahraje ${san(fen, solution, at, v.expected, true)}.${extra}`,
    };
  }
  // vlastní tah
  if (v.fairReply) {
    return {
      title: 'Tvůj tah po jiné obraně',
      text: `${fair} Po ní ale tvůj ${san(fen, entered, at, v.played, false)} nestačí${v.expected ? ` – silnější je ${san(fen, entered, at, v.expected, false)}` : ''}.`,
    };
  }
  return {
    title: at === 0 ? 'Hned první tah je jinak' : 'Tvůj tah je jinak',
    text: `${where}: počítal jsi s tahem ${san(fen, entered, at, v.played, false)}, ale správně je ${san(fen, solution, at, v.expected, false)}.`,
  };
}

/** Zbytek řešení od půltahu `at`: „2… Kg8 3. Vh8#“ (čísla tahů jako ve výpisu celé varianty). */
function rest(fen: string, solution: string[], at: number): string {
  const t = lineTokens(fen, solution) ?? [];
  let num = '';
  for (let i = 0; i <= at && i < t.length; i++) if (t[i].num) num = t[i].num;
  return t
    .slice(at)
    .map((x, i) => (x.num ? `${x.num} ${x.san}` : i === 0 ? `${parseInt(num, 10) || 1}… ${x.san}` : x.san))
    .join(' ');
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** „půl pěšce“, „jednoho pěšce“, „1,5 pěšce“, „3 pěšce“, „5 pěšců“ (4. pád) */
export function pawns(cp: number): string {
  const p = Math.round(cp / 50) / 2;
  if (p <= 0.5) return 'půl pěšce';
  if (p === 1) return 'jednoho pěšce';
  if (!Number.isInteger(p)) return `${p.toFixed(1).replace('.', ',')} pěšce`;
  return `${p} ${p <= 4 ? 'pěšce' : 'pěšců'}`;
}

// ---------- statistika ----------

export interface LineCalcStats {
  /** úlohy řešené se zapsanou variantou */
  total: number;
  /** celá varianta správně */
  ok: number;
  /** rozešla se ve vlastním tahu / v odpovědi soupeře / skončila předčasně */
  own: number;
  reply: number;
  short: number;
  /** správně, i když hráč počítal s jinou (stejně dobrou) obranou soupeře */
  fair: number;
}

export const EMPTY_LINECALC: LineCalcStats = { total: 0, ok: 0, own: 0, reply: 0, short: 0, fair: 0 };

export function addLineVerdict(s: LineCalcStats, v: LineVerdict): LineCalcStats {
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
  const out: LineCalcStats = {
    total: n(s.total) + 1,
    ok: n(s.ok) + (v.ok ? 1 : 0),
    own: n(s.own),
    reply: n(s.reply),
    short: n(s.short),
    fair: n(s.fair) + (v.ok && v.fairReply ? 1 : 0),
  };
  if (!v.ok && v.kind) out[v.kind]++;
  return out;
}

const KIND_TEXT: Record<DivergeKind, string> = {
  own: 'vlastní tah',
  reply: 'odpověď soupeře',
  short: 'předčasný konec výpočtu',
};

const KIND_ADVICE: Record<DivergeKind, string> = {
  own: 'Než variantu zapíšeš, projdi u prvního tahu všechny šachy, braní a hrozby.',
  reply: 'U každého svého tahu hledej soupeřovu nejsilnější obranu, ne tu, která se hodí tobě.',
  short: 'Počítej, dokud se pozice neuklidní – po svém posledním tahu se ještě zeptej, co soupeř odpoví.',
};

export interface LineCalcSummary {
  total: number;
  /** procento úloh s celou variantou správně (null = zatím žádná) */
  pct: number | null;
  /** nejčastější druh rozdílu (null = žádný rozdíl) */
  common: DivergeKind | null;
  commonText: string;
  advice: string;
}

export function lineCalcSummary(s: LineCalcStats): LineCalcSummary {
  const total = Math.max(0, s.total || 0);
  const kinds: DivergeKind[] = ['own', 'reply', 'short'];
  const counts = kinds.map((k) => [k, Math.max(0, s[k] || 0)] as const).filter(([, n]) => n > 0);
  // při shodě rozhodne pořadí výše (vlastní tah je nejzákladnější)
  const common = counts.length ? counts.reduce((a, b) => (b[1] > a[1] ? b : a))[0] : null;
  return {
    total,
    pct: total ? Math.round((100 * Math.min(total, Math.max(0, s.ok || 0))) / total) : null,
    common,
    commonText: common ? KIND_TEXT[common] : '',
    advice: common ? KIND_ADVICE[common] : '',
  };
}

/** Jednořádkový souhrn pro obrazovku úloh a profil. */
export function lineCalcLine(s: LineCalcStats): string {
  const sum = lineCalcSummary(s);
  if (!sum.total) return '';
  const base = `Celá varianta správně: ${Math.min(sum.total, s.ok)} z ${sum.total} (${sum.pct} %)`;
  return sum.common ? `${base} · nejčastěji se rozchází: ${sum.commonText}` : base;
}

/** Dá se pozice z úlohy vůbec ověřit? (pro jistotu – vadná úloha se do statistiky nepočítá) */
export function validLine(fen: string, solution: string[]): boolean {
  try {
    new Chess(fen);
  } catch {
    return false;
  }
  return !!lineFens(fen, solution);
}
