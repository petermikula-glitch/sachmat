// „Jak častá je tahle chyba u hráčů tvé úrovně?“ – z pravděpodobností tahů podle sítě Maia
// (src/lib/maia.ts, maiaMoveProbs) skládá jednu větu k chybě nebo hrubé chybě v rozboru partie.
// Čistá logika bez sítě a bez úložiště: volba ratingu, zaokrouhlení a slovní hodnocení (tests/humanshare.test.ts).
//
// Čísla jsou odhad sítě naučené na partiích lidí z Lichess, ne měření: proto „asi“, hrubé zaokrouhlení
// a žádné tvrzení o jednotlivých procentech. Síť zná jen podíl hráčů, kteří zahrají KONKRÉTNÍ tah –
// neví, kolik ostatních tahů je taky chyba. Věty proto mluví o tomhle tahu a o nejlepším tahu, ne o tom,
// „kolik hráčů v pozici chybuje“.
//
// Záměrně nic neimportuje z kódu Maii (maia.ts, maiaCodec.ts): ten se načítá, až když je potřeba,
// kdežto tenhle soubor je součástí rozboru partie. Shodu konstant níže hlídá test.
import { Chess } from 'chess.js';

/** rozsah ratingu, se kterým síť dává smysl (= ELO_MIN a ELO_MAX v maiaCodec.ts) */
export const SHARE_ELO_MIN = 600;
export const SHARE_ELO_MAX = 2600;
/** kolik se při stažení sítě přibližně stáhne, v MB (= MAIA_DOWNLOAD_MB v maia.ts) */
export const SHARE_DOWNLOAD_MB = 14;

export interface ShareLevel {
  /** rating, se kterým se síť ptá: zaokrouhlený na stovky a oříznutý na rozsah sítě */
  elo: number;
  /** o kom věta mluví: „hráčů tvé úrovně“, nebo „hráčů s ratingem kolem 600“, když síť tak nízko/vysoko nejde */
  who: string;
  /** poznámka o původu čísla pod větou */
  note: string;
}

/**
 * Rating hráče → rating pro síť. Na stovky: odhad síly je sám nepřesný a věta se nemá měnit s každou
 * partií; mimo rozsah sítě (600–2600) se bere nejbližší kraj a věta to přizná.
 * @param known false = aplikace hráčovu sílu ještě nezná (odhad je jen výchozí hodnota)
 */
export function shareLevel(rating: number, known = true): ShareLevel {
  const wanted = Number.isFinite(rating) ? Math.round(rating / 100) * 100 : 1500;
  const elo = Math.max(SHARE_ELO_MIN, Math.min(SHARE_ELO_MAX, wanted));
  const mine = known && elo === wanted;
  return {
    elo,
    who: mine ? 'hráčů tvé úrovně' : `hráčů s ratingem kolem ${elo}`,
    note: mine
      ? `Odhad sítě Maia pro rating kolem ${elo}, ber ho orientačně.`
      : known
        ? `Odhad sítě Maia, ber ho orientačně. Blíž k tvé úrovni síť počítat neumí.`
        : `Odhad sítě Maia, ber ho orientačně. Tvou úroveň zatím neznám – stačí odehrát pár partií nebo úloh.`,
  };
}

/**
 * Pravděpodobnost → procenta, jak se smí říct nahlas: pod 1 % → 0 („méně než 1 %“), do 10 % na celá
 * procenta (rozdíl mezi 2 % a 7 % je podstatný), výš po pěti (přesněji to síť neví), nad 95 % → 100 („přes 95 %“).
 */
export function roundShare(p: number): number {
  if (!(p >= 0.01)) return 0;
  const pct = p * 100;
  if (pct < 9.5) return Math.max(1, Math.round(pct));
  const five = Math.round(pct / 5) * 5;
  return pct > 95 ? 100 : Math.max(10, Math.min(95, five));
}

/** Zaokrouhlená procenta slovy: „asi 40 %“, „méně než 1 %“, „přes 95 %“. */
export function shareText(pct: number): string {
  if (pct <= 0) return 'méně než 1 %';
  if (pct >= 100) return 'přes 95 %';
  return `asi ${pct} %`;
}

/**
 * Jak častý je zahraný tah (podle zaokrouhlených procent):
 * 'hard' ≥ 40 % – typická chyba, těžké místo (pokud nejlepší tah nenajde ani polovina); 'common' 20–35 % – častá chyba;
 * 'occasional' 10–15 % – občas se stane; 'rare' pod 10 % – u hráčů té síly neobvyklá (spíš nepozornost).
 */
export type ShareKind = 'hard' | 'common' | 'occasional' | 'rare';

export function shareKind(pct: number): ShareKind {
  return pct >= 40 ? 'hard' : pct >= 20 ? 'common' : pct >= 10 ? 'occasional' : 'rare';
}

/** „stejně by táhl …“ pro časté tahy (20 % a víc) */
function sameMove(pct: number): string {
  if (pct >= 90) return 'stejně by táhl skoro každý';
  if (pct >= 60) return 'stejně by táhla většina z nich';
  if (pct >= 45) return 'stejně by táhl zhruba každý druhý';
  if (pct >= 40) return 'stejně by táhl skoro každý druhý';
  if (pct >= 30) return 'stejně by táhl zhruba každý třetí';
  if (pct >= 25) return 'stejně by táhl zhruba každý čtvrtý';
  return 'stejně by táhl zhruba každý pátý';
}

export interface HumanShare {
  kind: ShareKind;
  /** zaokrouhlená procenta hráčů, kteří hrají zahraný tah (0 = méně než 1 %, 100 = přes 95 %) */
  played: number;
  /** totéž pro nejlepší tah; null, když ho rozbor nezná nebo v pozici není legální */
  best: number | null;
  /** věta o zahraném tahu */
  text: string;
  /** věta o nejlepším tahu, nebo null */
  bestText: string | null;
}

/**
 * Věta k chybě: jak často hráči dané síly hrají zahraný tah a jak často najdou nejlepší.
 * @param probs legální tah (UCI) → pravděpodobnost v pozici před tahem (maiaMoveProbs)
 * @param played zahraný tah (UCI)
 * @param best nejlepší tah podle rozboru (UCI) a jeho zápis pro hráče; chybí-li nebo není legální, věta o něm se vynechá
 * @param who o kom se mluví (ShareLevel.who)
 * @returns null, když zahraný tah v pozici není (rozbor nepatří k té pozici)
 */
export function humanShare(
  probs: Record<string, number>,
  played: string,
  best: { uci: string | null; san: string | null } | null,
  who = 'hráčů tvé úrovně',
): HumanShare | null {
  const p = probs[played];
  if (typeof p !== 'number' || !Number.isFinite(p)) return null;
  const pct = roundShare(p);
  const kind = shareKind(pct);
  const pb = best?.uci && best.san && best.uci !== played ? probs[best.uci] : undefined;
  const bestPct = typeof pb === 'number' && Number.isFinite(pb) ? roundShare(pb) : null;

  let text: string;
  // „těžké místo“ jen když nejlepší tah nenajde ani polovina – jinak je to častá chyba, ne těžká pozice
  if (kind === 'hard' && (bestPct === null || bestPct < 50)) text = `Tenhle tah tu hraje ${shareText(pct)} ${who} – těžké místo, ${sameMove(pct)}.`;
  else if (kind === 'hard' || kind === 'common') text = `Tenhle tah tu hraje ${shareText(pct)} ${who} – častá chyba, ${sameMove(pct)}.`;
  else if (kind === 'occasional') text = `Tenhle tah tu hraje ${shareText(pct)} ${who} – občas se to stane, ale typická chyba to není.`;
  else {
    const share = pct > 0 ? `jen ${shareText(pct)}` : shareText(pct);
    // málokdo hraje tenhle tah – ale jestli skoro nikdo nenajde ani ten nejlepší, lehká pozice to nebyla
    const verdict =
      bestPct !== null && bestPct >= 50
        ? 'nešlo o těžkou pozici, spíš o nepozornost'
        : bestPct !== null && bestPct < 20
          ? 'neobvyklá chyba, i když snadné to tu nebylo'
          : 'neobvyklá chyba, spíš nepozornost než těžká pozice';
    text = `Tenhle tah tu hraje ${share} ${who} – ${verdict}.`;
  }

  let bestText: string | null = null;
  if (bestPct !== null && best?.san) {
    if (bestPct >= 60) bestText = `Nejlepší tah ${best.san} tu najde většina z nich (${shareText(bestPct)}).`;
    else if (bestPct >= 20) bestText = `Nejlepší tah ${best.san} najde ${shareText(bestPct)}.`;
    else if (bestPct >= 3) bestText = `Nejlepší tah ${best.san} najde jen ${shareText(bestPct)}.`;
    else bestText = `Nejlepší tah ${best.san} tu nehraje skoro nikdo (${shareText(bestPct)}).`;
  }
  return { kind, played: pct, best: bestPct, text, bestText };
}

const EN_LETTER: Record<string, string> = { D: 'Q', V: 'R', S: 'B', J: 'N' };

/**
 * Zápis partie v české notaci (jak ho ukazuje aplikace: Jf3, Dxd8+, e8=D) → tahy v UCI.
 * Pro místa, která mají jen výchozí pozici a zápis (průchod partií). Skončí u prvního tahu, který nejde zahrát.
 */
export function sansToUci(startFen: string, sans: string[]): string[] {
  const out: string[] = [];
  try {
    const chess = new Chess(startFen);
    for (const san of sans) {
      const m = chess.move(san.replace(/[DVSJ]/g, (ch) => EN_LETTER[ch]));
      out.push(m.from + m.to + (m.promotion ?? ''));
    }
  } catch {
    /* neplatná pozice nebo tah – vrátí se, co šlo přehrát */
  }
  return out;
}
