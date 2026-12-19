// Vlastní varianty v Trenažéru zahájení („Moje varianty“, úložiště sachmat.repCustom).
// Čistá logika bez úložiště: kontrola tahů, přidání / přejmenování / smazání, převod na repertoár
// pro trenažér a odkaz do editoru s předvyplněnými tahy.
import { Chess } from 'chess.js';
import type { RepLine, Repertoire } from '../content/repertoire';

export const CUSTOM_REP_ID = 'moje';
/** nejdelší varianta (půltahy) */
export const MAX_PLIES = 40;
const MAX_REMOVED = 300;

export interface CustomLine {
  id: string;
  name: string;
  /** barva, za kterou variantu hraju */
  side: 'w' | 'b';
  /** tahy od základního postavení v anglické notaci (SAN) – stejně jako vestavěné varianty */
  moves: string[];
  note?: string;
  /** den přidání YYYY-MM-DD */
  created: string;
  /** čas poslední úpravy (ms) – při synchronizaci platí novější */
  at: number;
}

export interface CustomStore {
  lines: CustomLine[];
  /** id smazané varianty → den smazání (aby se při synchronizaci nevrátila z jiného zařízení) */
  removed: Record<string, string>;
}

/** Tahy (SAN) přehraje od základního postavení a vrátí je v jednotném zápisu; skončí na prvním neplatném. */
export function cleanMoves(sans: string[], max = MAX_PLIES): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of sans.slice(0, max)) {
    try {
      out.push(c.move(s).san);
    } catch {
      break;
    }
  }
  return out;
}

/** Tahy v UCI (e2e4) → SAN; skončí na prvním neplatném. */
export function uciToSan(uci: string[], max = MAX_PLIES): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const u of uci.slice(0, max)) {
    try {
      out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
    } catch {
      break;
    }
  }
  return out;
}

export function sanToUci(sans: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of sans) {
    try {
      const m = c.move(s);
      out.push(m.from + m.to + (m.promotion ?? ''));
    } catch {
      break;
    }
  }
  return out;
}

/** Kolik tahů ve variantě hraju já. */
export function ownMoves(side: 'w' | 'b', plies: number): number {
  return side === 'w' ? Math.ceil(plies / 2) : Math.floor(plies / 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Uložená data očistí: jen platné varianty, žádné smazané, žádné dvojí id. */
export function readStore(raw: unknown): CustomStore {
  const src = isObj(raw) ? raw : {};
  const removed: Record<string, string> = {};
  if (isObj(src.removed)) for (const [k, v] of Object.entries(src.removed)) if (typeof v === 'string') removed[k] = v;
  const lines: CustomLine[] = [];
  const seen = new Set<string>();
  for (const l of Array.isArray(src.lines) ? src.lines : []) {
    if (!isObj(l) || typeof l.id !== 'string' || !l.id || seen.has(l.id) || l.id in removed) continue;
    if ((l.side !== 'w' && l.side !== 'b') || !Array.isArray(l.moves)) continue;
    const moves = cleanMoves(l.moves.filter((m): m is string => typeof m === 'string'));
    if (ownMoves(l.side, moves.length) < 1) continue;
    seen.add(l.id);
    lines.push({
      id: l.id,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 80) : 'Moje varianta',
      side: l.side,
      moves,
      ...(typeof l.note === 'string' && l.note.trim() ? { note: l.note.trim().slice(0, 400) } : {}),
      created: typeof l.created === 'string' ? l.created : '',
      at: typeof l.at === 'number' && Number.isFinite(l.at) ? l.at : 0,
    });
  }
  return { lines, removed };
}

/** Proč variantu nejde uložit (věta pro hráče), nebo null. */
export function lineProblem(side: 'w' | 'b' | null, moves: string[], existing: CustomLine[]): string | null {
  if (!side) return 'Vyber, za kterou barvu variantu hraješ.';
  if (ownMoves(side, moves.length) < 2) return 'Varianta je moc krátká – zahraj aspoň dva své tahy.';
  if (moves.length > MAX_PLIES) return `Varianta je moc dlouhá – nejvýš ${MAX_PLIES / 2} tahů.`;
  // poslední tah soupeře by se neměl jak trénovat
  if ((moves.length % 2 === 1) !== (side === 'w')) return 'Varianta má končit tvým tahem – zahraj ještě svou odpověď, nebo poslední tah soupeře uber (ťukni na tah před ním).';
  const key = moves.join(' ');
  if (existing.some((l) => l.side === side && l.moves.join(' ') === key)) return 'Tuhle variantu už v Mých variantách máš.';
  return null;
}

export interface NewLine {
  name: string;
  side: 'w' | 'b';
  moves: string[];
  note?: string;
}

/** Přidá variantu. `now` (ms) a `day` (YYYY-MM-DD) se předávají kvůli testům. */
export function addLine(store: CustomStore, input: NewLine, now: number, day: string, rnd = Math.random()): { store: CustomStore; line: CustomLine } {
  const note = input.note?.trim().slice(0, 400);
  const line: CustomLine = {
    id: `${CUSTOM_REP_ID}-${now.toString(36)}${Math.floor(rnd * 1296).toString(36).padStart(2, '0')}`,
    name: input.name.trim().slice(0, 80) || 'Moje varianta',
    side: input.side,
    moves: cleanMoves(input.moves),
    ...(note ? { note } : {}),
    created: day,
    at: now,
  };
  return { store: { lines: [...store.lines, line], removed: store.removed }, line };
}

export function renameLine(store: CustomStore, id: string, name: string, now: number): CustomStore {
  const n = name.trim().slice(0, 80);
  if (!n) return store;
  return { lines: store.lines.map((l) => (l.id === id ? { ...l, name: n, at: now } : l)), removed: store.removed };
}

/** Smaže variantu a zapíše si to, aby se nevrátila z jiného zařízení. */
export function removeLine(store: CustomStore, id: string, day: string): CustomStore {
  if (!store.lines.some((l) => l.id === id)) return store;
  const removed = { ...store.removed, [id]: day };
  const keys = Object.keys(removed);
  if (keys.length > MAX_REMOVED) for (const k of keys.sort((a, b) => (removed[a] < removed[b] ? -1 : 1)).slice(0, keys.length - MAX_REMOVED)) delete removed[k];
  return { lines: store.lines.filter((l) => l.id !== id), removed };
}

/** Postup opakování (sachmat.rep) bez karet smazaných variant. Když není co mazat, vrátí tentýž objekt. */
export function dropCards<T>(cards: Record<string, T>, removed: Record<string, string>): Record<string, T> {
  const gone = Object.keys(cards).filter((id) => id in removed);
  if (!gone.length) return cards;
  const out = { ...cards };
  for (const id of gone) delete out[id];
  return out;
}

/** Vlastní varianta v podobě, se kterou pracuje trenažér (poznámka se ukáže po posledním tahu). */
export function toRepLine(l: CustomLine): RepLine {
  return { id: l.id, opening: l.name, side: l.side, moves: l.moves, comments: l.note && l.moves.length ? { [l.moves.length - 1]: l.note } : {} };
}

/** Pátý repertoár „Moje varianty“ (varianty můžou být za bílého i za černého). */
export function customRepertoire(lines: CustomLine[]): Repertoire {
  return {
    id: CUSTOM_REP_ID,
    name: 'Moje varianty',
    side: 'w',
    description: 'Varianty, které sis přidal sám – z vlastních partií nebo zahrané na šachovnici. Opakují se stejně jako ostatní.',
    lines: lines.map(toRepLine),
  };
}

/**
 * Repertoáry, se kterými se porovnávají vlastní partie: ty, které se hráč opravdu učí (má v nich
 * aspoň jednu kartu opakování), a vždy jeho vlastní varianty. Když se neučí nic, tak všechny.
 */
export function activeRepertoires(builtin: Repertoire[], custom: Repertoire, cards: Record<string, unknown>): Repertoire[] {
  const used = builtin.filter((r) => r.lines.some((l) => cards[l.id]));
  if (custom.lines.length) used.push(custom);
  return used.length ? used : builtin;
}

// ---------- odkaz do editoru s předvyplněnými tahy ----------

export interface EditorPrefill {
  /** tahy (SAN) */
  moves: string[];
  side: 'w' | 'b' | null;
  /** kolik tahů z `moves` má být ve variantě (zbytek jde jen dozadu „vrátit“) */
  len: number;
  /** odkud hráč přišel: z přehledu odchylek (čeká se odpověď na soupeřův tah), nebo z archivu partií */
  from: 'odchylka' | 'partie' | '';
}

/** Odkaz „#/trenink/repertoar/nova?…“; tahy jdou v UCI, aby v adrese nebyly znaky + a #. */
export function editorLink(o: { uci: string[]; side: 'w' | 'b'; len?: number; from?: 'odchylka' | 'partie' }): string {
  const q = [`tahy=${o.uci.slice(0, MAX_PLIES).join('.')}`, `barva=${o.side}`];
  if (o.len !== undefined) q.push(`delka=${o.len}`);
  if (o.from) q.push(`zdroj=${o.from}`);
  return `#/trenink/repertoar/nova?${q.join('&')}`;
}

/** Přečte předvyplnění z cesty aplikace („/trenink/repertoar/nova?tahy=e2e4.e7e5&barva=b“). */
export function readEditorQuery(path: string): EditorPrefill {
  const q = new URLSearchParams(path.split('?')[1] ?? '');
  const moves = uciToSan((q.get('tahy') ?? '').split('.').filter((u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)));
  const side = q.get('barva') === 'w' ? 'w' : q.get('barva') === 'b' ? 'b' : null;
  const want = Number(q.get('delka'));
  const len = Number.isInteger(want) && want >= 1 ? Math.min(want, moves.length) : moves.length;
  const z = q.get('zdroj');
  return { moves, side, len, from: z === 'odchylka' || z === 'partie' ? z : '' };
}

/** Kolik prvních tahů partie nabídnout jako variantu: asi 6 tahů, končí mým tahem. */
export function openingCut(side: 'w' | 'b', plies: number, target = 12): number {
  let n = Math.min(plies, target);
  // bílý končí lichým půltahem, černý sudým
  if (n > 1 && (n % 2 === 1) !== (side === 'w')) n--;
  return n;
}
