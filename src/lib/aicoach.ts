// AI trenér: posílá otázku a kontext (pozice + analýza Stockfishe) na /api/coach a čte streamovanou odpověď.
import { provenWeak } from './themePerf';
import { rated } from './ratedLog.svelte';
import { Chess } from 'chess.js';
import { engine } from './engine';
import { cz, formatScore, pvToSan } from './chessutil';
import { CLASS_LABEL, type MoveReview } from './coach';
import { identity, register, ApiError } from './online';
import { buildProfile } from './profile';
import { settings, stats, saveSettings } from './store.svelte';
import { history, kindTotals, themeStats } from './training.svelte';
import { thinking, journal, openingMemory } from './memory.svelte';
import { evalStats } from './drills.svelte';
import { course, currentLesson, courseProgress } from './course.svelte';
import { LESSON_INDEX } from '../content/contentIndex';

/** Dlouhodobý profil hráče pro AI trenéra (lze vypnout v Nastavení). */
export function currentProfile(): string {
  if (!settings.aiProfile) return '';
  const cp = courseProgress(LESSON_INDEX, course);
  return buildProfile({
    puzzleRating: stats.puzzleRating,
    history,
    kinds: kindTotals(3),
    themeStats,
    provenWeak: provenWeak(rated.log.puzzles, stats.puzzleRating),
    evalMissed: evalStats.missed,
    evalTotal: evalStats.total,
    thinking,
    journal,
    openings: openingMemory,
    course: { rating: course.diagnosis?.rating, lesson: course.diagnosis ? currentLesson(LESSON_INDEX, course)?.title : undefined, ...cp },
  });
}

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

/** AI trenér potřebuje hráče kvůli dennímu limitu – když ještě nemá přezdívku, založí se tiše. */
async function ensureIdentity() {
  if (identity()) return;
  await register('Hráč');
}

export async function askCoach(
  req: { kind: 'position' | 'game' | 'week'; context: string; question: string; history: ChatMsg[] },
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<{ left: number | null }> {
  await ensureIdentity();
  const me = identity()!;
  let res: Response;
  try {
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${me.token}` },
      body: JSON.stringify({ ...req, profile: currentProfile(), code: settings.aiCode ?? '' }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'AI trenér potřebuje internet.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    // kód přestal platit (majitel ho zrušil): nemá smysl ho posílat znovu s každou otázkou
    if (res.status === 403 && settings.aiCode) {
      settings.aiCode = '';
      saveSettings();
    }
    throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  }
  const left = res.headers.get('x-ai-left');
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onText(decoder.decode(value, { stream: true }));
  }
  return { left: left === null ? null : Number(left) };
}

/** Ověří přístupový kód k AI trenérovi na serveru. Vrací '' když platí, jinak důvod. */
export async function checkAiCode(code: string): Promise<string> {
  try {
    await ensureIdentity();
    const me = identity()!;
    const res = await fetch('/api/coach/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${me.token}` },
      body: JSON.stringify({ code }),
    });
    if (res.ok) return '';
    const data = await res.json().catch(() => ({}));
    return data.error ?? `Chyba ${res.status}`;
  } catch {
    return 'Ověření kódu potřebuje internet.';
  }
}

function sideName(c: 'w' | 'b') {
  return c === 'w' ? 'bílý' : 'černý';
}

/** Zápis tahů v české notaci s čísly tahů. */
export function sanLine(startFen: string, moves: string[], max = 80): string {
  const c = new Chess(startFen);
  let no = +startFen.split(' ')[5] || 1;
  const out: string[] = [];
  for (const u of moves) {
    const turn = c.turn();
    let san: string;
    try {
      san = cz(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
    } catch {
      break;
    }
    if (turn === 'w') out.push(`${no}. ${san}`);
    else {
      if (!out.length) out.push(`${no}... ${san}`);
      else out.push(san);
      no++;
    }
  }
  return out.slice(-max).join(' ');
}

/** Kontext pro otázku k aktuální pozici: FEN, tahy, analýza enginu se třemi variantami. */
export async function positionContext(opts: {
  fen: string;
  myColor: 'w' | 'b';
  startFen?: string;
  moves?: string[];
  lastReview?: MoveReview | null;
  note?: string;
}): Promise<string> {
  const c = new Chess(opts.fen);
  const lines: string[] = [];
  lines.push(`Hráč hraje za: ${sideName(opts.myColor)}. Na tahu je: ${sideName(c.turn())}.`);
  lines.push(`FEN: ${opts.fen}`);
  if (opts.startFen && opts.moves?.length) lines.push(`Dosavadní tahy: ${sanLine(opts.startFen, opts.moves, 60)}`);
  if (opts.note) lines.push(opts.note);
  if (opts.lastReview) {
    const r = opts.lastReview;
    lines.push(`Poslední tah hráče: ${r.san} – ${CLASS_LABEL[r.cls]}. ${r.lines.join(' ')}`);
    if (r.bestSan && r.cls !== 'best') lines.push(`Lepší bylo: ${r.bestLine.join(' ')}`);
  }
  if (!c.isGameOver()) {
    try {
      const a = await engine.analyse(opts.fen, { depth: 14, movetime: 1200, multipv: 3 });
      a.lines.forEach((l, i) => {
        lines.push(
          `Stockfish varianta ${i + 1} (hodnocení z pohledu hráče ${formatScore(l.score, opts.myColor)}): ${pvToSan(opts.fen, l.pv, 8).join(' ')}`,
        );
      });
    } catch {
      /* bez enginu */
    }
  } else lines.push('Partie skončila.');
  return lines.join('\n');
}

/** Kontext pro rozbor celé partie z rozboru trenéra. */
export function gameContext(opts: {
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
  reviews: (MoveReview | null)[];
  result?: string | null;
  opponent?: string;
}): string {
  const mine = opts.reviews.filter((r): r is MoveReview => !!r);
  const acc = mine.length ? Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length) : null;
  const lines: string[] = [];
  lines.push(`Hráč hrál za: ${sideName(opts.myColor)}${opts.opponent ? ` proti: ${opts.opponent}` : ''}.`);
  if (opts.result) lines.push(`Výsledek: ${opts.result}`);
  lines.push(`Zápis: ${sanLine(opts.startFen, opts.moves, 160)}`);
  if (acc !== null) lines.push(`Přesnost hráče podle enginu: ${acc} %.`);
  const bad = mine.filter((r) => ['inaccuracy', 'mistake', 'blunder'].includes(r.cls));
  for (const r of bad.slice(0, 12)) {
    const [, side, , , , full] = r.fenBefore.split(' ');
    const no = `${full || '?'}.${side === 'b' ? '..' : ''}`;
    lines.push(`- ${no} ${r.san}: ${CLASS_LABEL[r.cls]}. ${r.lines.join(' ')}${r.bestSan ? ` Lepší: ${r.bestLine.join(' ')}` : ''}`);
  }
  if (!bad.length) lines.push('Engine nenašel žádné nepřesnosti ani chyby.');
  return lines.join('\n');
}
