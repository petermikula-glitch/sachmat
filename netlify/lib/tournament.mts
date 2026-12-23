// Rozpis a tabulka turnaje „každý s každým“ – čistá logika bez databáze (vyčleněno z functions/api.mts,
// aby šla číst a testovat samostatně). Soubory v netlify/lib nejsou samostatné funkce.

/**
 * Rozpis „každý s každým“ (kruhová metoda). Vrací kola s dvojicemi [bílý, černý].
 * Barvy: při lichém počtu má každý stejně bílých a černých, při sudém se liší o jednu.
 */
export function roundRobin(ids: string[]): [string, string][][] {
  // Lichý počet: volný los je „hráč“ na pevném místě. (Dřív obíhal s ostatními a pevný byl skutečný hráč –
  // při 5 a 7 hráčích pak barvy vycházely až 3 : 1 a 4 : 2.)
  const list: (string | null)[] = ids.length % 2 ? [null, ...ids] : [...ids];
  const n = list.length;
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (!a || !b) continue;
      // barvy podle Bergerových tabulek: pevný hráč střídá po kolech, ostatní podle stolu
      const firstWhite = i === 0 ? r % 2 === 0 : i % 2 === 1;
      pairs.push(firstWhite ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    // otočení: první zůstává, ostatní se posunou
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}

export interface EventGame {
  id: string;
  white_id: string;
  black_id: string;
  status: string;
  result: string | null;
  event_round: number;
  moves: string;
}

export function standings(players: { id: string; name: string; rating: number }[], games: EventGame[]) {
  const t = new Map(players.map((p) => [p.id, { ...p, points: 0, played: 0, wins: 0, draws: 0, losses: 0, sb: 0 }]));
  const beaten = new Map<string, { opp: string; pts: number }[]>();
  for (const g of games) {
    if (g.status !== 'finished' || !g.result) continue;
    const w = t.get(g.white_id);
    const b = t.get(g.black_id);
    if (!w || !b) continue;
    const sw = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5;
    w.points += sw;
    b.points += 1 - sw;
    w.played++;
    b.played++;
    if (sw === 1) (w.wins++, b.losses++);
    else if (sw === 0) (b.wins++, w.losses++);
    else (w.draws++, b.draws++);
    beaten.set(w.id, [...(beaten.get(w.id) ?? []), { opp: b.id, pts: sw }]);
    beaten.set(b.id, [...(beaten.get(b.id) ?? []), { opp: w.id, pts: 1 - sw }]);
  }
  // pomocné hodnocení Sonneborn–Berger: body poražených soupeřů + polovina remizujících
  for (const r of t.values()) r.sb = (beaten.get(r.id) ?? []).reduce((a, x) => a + x.pts * (t.get(x.opp)?.points ?? 0), 0);
  const rows = [...t.values()].sort((a, b) => b.points - a.points || b.sb - a.sb);
  // Při rovnosti bodů i pomocného hodnocení rozhodnou vzájemné partie (body mezi shodnými hráči), pak počet
  // výher. Kdo je shodný i potom, dělí místo (`rank`) – dřív rozhodovala abeceda a pohár dostal první podle jména.
  const out: ((typeof rows)[number] & { rank: number })[] = [];
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].points === rows[i].points && rows[j].sb === rows[i].sb) j++;
    const group = rows.slice(i, j);
    const ids = new Set(group.map((r) => r.id));
    const direct = new Map(
      group.map((r) => [r.id, (beaten.get(r.id) ?? []).filter((x) => ids.has(x.opp)).reduce((a, x) => a + x.pts, 0)] as const),
    );
    group.sort((a, b) => direct.get(b.id)! - direct.get(a.id)! || b.wins - a.wins || a.name.localeCompare(b.name, 'cs'));
    group.forEach((r, k) => {
      const prev = group[k - 1];
      const tied = !!prev && direct.get(prev.id) === direct.get(r.id) && prev.wins === r.wins;
      out.push({ ...r, rank: tied ? out[out.length - 1].rank : i + k + 1 });
    });
    i = j;
  }
  return out;
}
