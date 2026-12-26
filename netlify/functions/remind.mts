// Plánovaná funkce: jednou za hodinu ukončí online partie s vypršeným časem (sweepGames v api.mts) a pošle připomínku tréninku hráčům, kteří si ji na tuto hodinu nastavili
// a dnes ještě netrénovali. Počet chyb k zopakování zná jen u hráčů se zapnutou synchronizací.
import type { Config } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import { notify } from '../lib/push.mts';
import { sweepGames } from './api.mts';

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

/**
 * Úklid databáze: věci, které už nikdo nepotřebuje. Dohrané partie se NEMAŽOU (počítá se z nich vzájemné skóre a rating).
 * Každý krok zvlášť – chyba jednoho nesmí zastavit ostatní ani připomínky.
 */
export async function cleanup(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const step = async (name: string, run: () => Promise<unknown[]>) => {
    try {
      out[name] = (await run()).length;
    } catch (e) {
      console.error('úklid', name, e);
      out[name] = -1;
    }
  };
  // pozvánky do partie, na které týden nikdo nepřišel (mimo turnaje a zápasy)
  await step('waitingGames', () => db.sql`
    DELETE FROM games WHERE status = 'waiting' AND event_id IS NULL AND created_at < NOW() - INTERVAL '7 days' RETURNING id`);
  // turnaje a zápasy, které se měsíc nerozběhly
  await step('openEvents', () => db.sql`
    DELETE FROM events WHERE status = 'open' AND created_at < NOW() - INTERVAL '30 days' RETURNING id`);
  // Přezdívky bez účtu, které nikdy nic nedělaly: žádná partie, zápas, souboj, uložená data ani odběr upozornění
  // a měsíc se neozvaly (zkoušky aplikace, náhledy). Hráč s účtem nebo s čímkoli vlastním se nemaže nikdy.
  await step('emptyPlayers', () => db.sql`
    DELETE FROM players p
    WHERE p.login IS NULL AND p.deleted_at IS NULL AND p.last_seen < NOW() - INTERVAL '30 days'
      AND NOT EXISTS (SELECT 1 FROM games g WHERE g.creator_id = p.id OR g.white_id = p.id OR g.black_id = p.id OR g.invited_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM events e WHERE e.creator_id = p.id OR e.invited_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM event_players ep WHERE ep.player_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM duels d WHERE d.creator_id = p.id OR d.opponent_id = p.id OR d.invited_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM player_data pd WHERE pd.player_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM invites i WHERE i.inviter_id = p.id OR i.guest_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.player_id = p.id)
    RETURNING p.id`);
  await step('linkCodes', () => db.sql`DELETE FROM link_codes WHERE expires_at < NOW() RETURNING code`);
  await step('aiUsage', () => db.sql`DELETE FROM ai_usage WHERE day < CURRENT_DATE - 30 RETURNING day`);
  await step('signups', () => db.sql`DELETE FROM signup_usage WHERE day < CURRENT_DATE - 7 RETURNING day`);
  await step('reports', () => db.sql`DELETE FROM reports WHERE created_at < NOW() - INTERVAL '180 days' RETURNING id`);
  return out;
}

export default async () => {
  // úklid jednou denně (v noci), ne při každém hodinovém běhu
  if (new Date().getUTCHours() === 2) console.log('úklid:', JSON.stringify(await cleanup()));
  // partie s vypršeným časem a připomínky limitu na tah – chyba tady nesmí zastavit připomínky tréninku
  try {
    console.log('kontrola partií:', JSON.stringify(await sweepGames()));
  } catch (e) {
    console.error('kontrola partií', e);
  }


  const players = await db.sql<Row>`
    SELECT p.id, p.remind_hour, p.remind_tz, p.remind_sent FROM players p
    WHERE p.remind_hour IS NOT NULL AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.player_id = p.id)`;
  let sent = 0;
  for (const p of players) {
    const { date, hour } = localNow(p.remind_tz || 'Europe/Prague');
    if (hour !== p.remind_hour) continue;
    const last = p.remind_sent ? new Date(p.remind_sent).toISOString().slice(0, 10) : null;
    if (last === date) continue;
    // Dnešní připomínku si „zabereme“ jedním zápisem. Když databáze po pauze dlouho vstává, plánovač funkci
    // spustí znovu (až třikrát) a běhy pak doběhnou naráz – bez toho by hráč dostal upozornění vícekrát.
    const claimed = await db.sql<{ id: string }>`
      UPDATE players SET remind_sent = ${date}
      WHERE id = ${p.id} AND (remind_sent IS NULL OR remind_sent <> ${date}) RETURNING id`;
    if (!claimed.length) continue;
    const rows = await db.sql<{ key: string; value: string }>`
      SELECT key, value FROM player_data WHERE player_id = ${p.id} AND key IN ('sachmat.stats', 'sachmat.drill', 'sachmat.mistakes')`;
    const data = Object.fromEntries(rows.map((r) => [r.key, r.value]));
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
