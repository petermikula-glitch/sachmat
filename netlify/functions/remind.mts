// Plánovaná funkce: jednou za hodinu pošle připomínku tréninku hráčům, kteří si ji na tuto hodinu nastavili
// a dnes ještě netrénovali. Počet chyb k zopakování zná jen u hráčů se zapnutou synchronizací.
import type { Config } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import { notify } from '../lib/push.mts';

const db = getDatabase();

interface Row {
  id: string;
  remind_hour: number;
  remind_tz: string | null;
  remind_sent: string | Date | null;
}

/** Datum a hodina v časovém pásmu hráče. */
export function localNow(tz: string, now = new Date()): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

function parse<T>(v: string | undefined): T | null {
  try {
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

type Day = { puzzles?: number; games?: number; drills?: number; reading?: number; mistakes?: number };

function activeDay(d: Day | undefined): boolean {
  return !!d && (d.puzzles ?? 0) + (d.games ?? 0) + (d.drills ?? 0) + (d.reading ?? 0) + (d.mistakes ?? 0) > 0;
}

function prevDate(date: string): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Série dní s tréninkem, která končí včerejškem (dnešek ještě chybí). */
export function streakBefore(days: Record<string, Day> | undefined, date: string): number {
  let n = 0;
  let d = prevDate(date);
  while (days && activeDay(days[d])) {
    n++;
    d = prevDate(d);
  }
  return n;
}

const fire = (n: number) => `🔥 ${n}`;

/** Text připomínky podle synchronizovaných dat; null = dnes už trénoval. */
export function reminderText(data: Record<string, string>, date: string): string | null {
  const stats = parse<{ days?: Record<string, Day> }>(data['sachmat.stats']);
  const drill = parse<{ days?: Record<string, { ok?: number; fail?: number }> }>(data['sachmat.drill']);
  const day = stats?.days?.[date];
  const dr = drill?.days?.[date];
  if (activeDay(day) || (dr?.ok ?? 0) + (dr?.fail ?? 0) > 0) return null;
  const mistakes = parse<{ due?: string }[]>(data['sachmat.mistakes']) ?? [];
  const due = Array.isArray(mistakes) ? mistakes.filter((m) => m?.due && m.due <= date).length : 0;
  const streak = streakBefore(stats?.days, date);
  // série je nejsilnější motivace – když nějaká běží, připomeneme ji jako první
  const keep = streak >= 2 ? `Dnes ti chybí 1 cvičení do ${fire(streak + 1)}. ` : '';
  if (due === 1) return `${keep}Jedna tvoje chyba čeká na zopakování. Stačí pár minut ♞`;
  if (due > 1) return `${keep}${due} ${due < 5 ? 'tvoje chyby čekají' : 'tvých chyb čeká'} na zopakování. Stačí pár minut ♞`;
  if (keep) return `${keep}Stačí jedna úloha nebo kolo Strážce ♞`;
  return 'Dnes jsi ještě netrénoval(a). Dej si 10 úloh nebo kolo Strážce ♞';
}

export default async () => {
  const players = await db.sql<Row>`
    SELECT p.id, p.remind_hour, p.remind_tz, p.remind_sent FROM players p
    WHERE p.remind_hour IS NOT NULL AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.player_id = p.id)`;
  let sent = 0;
  for (const p of players) {
    const { date, hour } = localNow(p.remind_tz || 'Europe/Prague');
    if (hour !== p.remind_hour) continue;
    const last = p.remind_sent ? new Date(p.remind_sent).toISOString().slice(0, 10) : null;
    if (last === date) continue;
    const rows = await db.sql<{ key: string; value: string }>`
      SELECT key, value FROM player_data WHERE player_id = ${p.id} AND key IN ('sachmat.stats', 'sachmat.drill', 'sachmat.mistakes')`;
    const data = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    await db.sql`UPDATE players SET remind_sent = ${date} WHERE id = ${p.id}`;
    // bez synchronizace nevíme, jestli dnes trénoval – pošleme obecnou připomínku
    const text = rows.length ? reminderText(data, date) : 'Čas na trénink! Dej si 10 úloh nebo kolo Strážce ♞';
    if (!text) continue;
    try {
      await notify(p.id, { title: 'Šachmat – trénink', body: text, gameId: '', url: '/#/trenink' });
      sent++;
    } catch (e) {
      console.error('remind', e);
    }
  }
  console.log(`remind: ${players.length} hráčů s připomínkou, odesláno ${sent}`);
};

export const config: Config = {
  schedule: '@hourly',
};
