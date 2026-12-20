// Stav týdenní zprávy trenéra: je napsaná nová zpráva, kterou hráč ještě neviděl?
import { kv } from './kv';
import { prevWeek } from './week';

const KEY = 'sachmat.weekReport';
const SEEN = 'sachmat.weekReportSeen';

/** Je pro uplynulý týden napsaná zpráva, kterou si hráč ještě neotevřel? */
export function unseenWeekReport(today: string): boolean {
  try {
    const r = JSON.parse(kv.getItem(KEY) ?? 'null') as { week?: string; text?: string } | null;
    const week = prevWeek(today).from;
    return !!r?.text && r.week === week && kv.getItem(SEEN) !== week;
  } catch {
    return false;
  }
}

export function markWeekReportSeen(today: string) {
  try {
    kv.setItem(SEEN, prevWeek(today).from);
  } catch {
    /* nevadí */
  }
}
