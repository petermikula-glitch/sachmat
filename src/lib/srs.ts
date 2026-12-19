// Plánování opakování chyb: místo pevných rozestupů (1, 3, 7, 14, 30, 60 dní) algoritmus FSRS,
// který rozestup přizpůsobí tomu, jak hráči daná pozice jde (knihovna ts-fsrs, MIT).
// Plánovač se načítá na pozadí; dokud není připravený (nebo kdyby selhal), platí původní krabičky.

/** původní rozestupy podle krabičky – záloha a měřítko pro zobrazení */
export const INTERVALS = [1, 3, 7, 14, 30, 60];
/** déle než půl roku se žádná chyba neodkládá */
const MAX_DAYS = 180;

/** stav jedné karty uložený u chyby (data plánovače, datum jako text) */
export interface SrsState {
  s: number;
  sf: number;
  d: number;
  st: number;
  ss: string;
  last: string | null;
  reps: number;
  lapses: number;
  sd: number;
  ls: number;
}

export interface SrsItem {
  box: number;
  due: string;
  added?: string;
  srs?: SrsState;
}

/** karta tak, jak ji plánovač přijímá a vrací (pole se liší podle verze algoritmu, proto volně) */
type Card = Record<string, unknown>;
/** z plánovače potřebujeme jen dvě operace */
interface Scheduler {
  newCard(o: { now: Date }): Card;
  review(o: { card: Card; grade: number; now: Date }): { card: Card };
}
let scheduler: Scheduler | null = null;
let Good = 3;
let Again = 1;
let pending: Promise<boolean> | null = null;

/** Načte plánovač (jednou). Vrací true, když je připravený. */
export function srsReady(): Promise<boolean> {
  pending ??= import('ts-fsrs')
    .then(async (m) => {
      Good = m.Rating.Good;
      Again = m.Rating.Again;
      // o něco vyšší jistota než výchozích 90 %: šachovou pozici je lepší vidět o něco dřív než ji zapomenout
      scheduler = (await m.DefaultScheduler({ enableShortTerm: false, enableFuzz: false, desiredRetention: 0.93, maximumInterval: MAX_DAYS })) as unknown as Scheduler;
      return true;
    })
    .catch((e) => {
      console.warn('Plánovač opakování se nenačetl, zůstávají pevné rozestupy', e);
      return false;
    });
  return pending;
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function noon(date: string): Date {
  return new Date(date + 'T12:00:00');
}
function plusDays(date: string, days: number): string {
  const d = noon(date);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

/** krabička pro zobrazení: do které původní přihrádky rozestup spadá */
export function boxOf(days: number): number {
  let b = 0;
  for (let i = 0; i < INTERVALS.length; i++) if (days >= INTERVALS[i]) b = i;
  return b;
}

function toCard(st: SrsState, due: string): Card {
  return {
    stability: st.s,
    stabilityFast: st.sf,
    difficulty: st.d,
    state: st.st,
    scheduleStatus: st.ss,
    dueAt: noon(due),
    lastReviewAt: st.last ? new Date(st.last) : null,
    cardId: 'm',
    reps: st.reps,
    lapses: st.lapses,
    scheduledDays: st.sd,
    learningStep: st.ls,
  };
}

function fromCard(x: Card): SrsState {
  const r = (n: unknown) => Math.round(Number(n) * 1000) / 1000;
  return {
    s: r(x.stability),
    sf: r(x.stabilityFast),
    d: r(x.difficulty),
    st: Number(x.state),
    ss: String(x.scheduleStatus),
    last: x.lastReviewAt ? new Date(x.lastReviewAt as Date).toISOString() : null,
    reps: Number(x.reps),
    lapses: Number(x.lapses),
    sd: r(x.scheduledDays),
    ls: Number(x.learningStep),
  };
}

/** kolik úspěšných opakování odpovídá které krabičce, aby další rozestup navázal zhruba na původní (7, 14, 30, 60 dní) */
const SEED_REVIEWS = [0, 1, 1, 2, 3, 3];

/**
 * Starší chyba bez stavu plánovače: odhad z krabičky. Opakování se „odehrají“ přesně v termínech
 * a celé se to posune tak, aby poslední termín vyšel na dnešek – dnešní odpověď tak není ani předčasná, ani opožděná.
 */
function seed(s: Scheduler, item: SrsItem, today: string): Card {
  const start = noon(today);
  let when = start;
  let card = s.newCard({ now: when });
  const n = SEED_REVIEWS[Math.max(0, Math.min(item.box, SEED_REVIEWS.length - 1))];
  for (let i = 0; i < n; i++) {
    card = s.review({ card, grade: Good, now: when }).card;
    when = new Date(card.dueAt as Date);
  }
  if (!n) return card;
  const shift = start.getTime() - when.getTime();
  const last = card.lastReviewAt as Date | null;
  return { ...card, dueAt: new Date((card.dueAt as Date).getTime() + shift), lastReviewAt: last ? new Date(last.getTime() + shift) : null };
}

/**
 * Naplánuje další opakování po odpovědi. Mění `item` (box, due, srs).
 * Bez připraveného plánovače použije původní krabičky.
 */
export function schedule(item: SrsItem, success: boolean, today: string): void {
  const s = scheduler;
  if (!s) {
    item.box = success ? Math.min(item.box + 1, INTERVALS.length - 1) : 0;
    item.due = plusDays(today, INTERVALS[item.box]);
    return;
  }
  try {
    // opakování dřív než v termínu (např. tatáž chyba ještě jednou na konci relace) se počítá k dnešku
    const now = noon(today);
    const card = item.srs ? toCard(item.srs, item.due) : seed(s, item, today);
    const next = s.review({ card, grade: success ? Good : Again, now }).card;
    const st = fromCard(next);
    // celé dny, nejdřív zítra
    const days = Math.min(MAX_DAYS, Math.max(1, Math.round(st.sd)));
    item.srs = st;
    item.due = plusDays(today, days);
    item.box = success ? boxOf(days) : 0;
  } catch (e) {
    console.warn('Plánování opakování selhalo, použiji pevný rozestup', e);
    item.box = success ? Math.min(item.box + 1, INTERVALS.length - 1) : 0;
    item.due = plusDays(today, INTERVALS[item.box]);
  }
}

/** Za kolik dní se chyba vrátí (pro texty). */
export function daysUntil(due: string, today: string): number {
  return Math.round((noon(due).getTime() - noon(today).getTime()) / 86_400_000);
}
