// Pravidla pro účet (jméno, heslo, záchranný kód). Čisté funkce bez prohlížeče i databáze –
// používá je aplikace (kontrola formuláře hned při psaní) i server (netlify/functions/api.mts).

export const LOGIN_MIN = 3;
export const LOGIN_MAX = 30;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

/** Jméno účtu v jednotném tvaru: složené znaky (NFC), bez mezer na krajích, malými písmeny. */
export function normalizeLogin(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .normalize('NFC');
}

/** Latinská písmena (i s háčky a čárkami), číslice a . _ - (délka se počítá po znacích, ne po bajtech). */
const LOGIN_RE = /^[\p{Script=Latin}0-9._-]+$/u;

/** Proč jméno účtu neprojde (text pro hráče), nebo null. Čeká už normalizované jméno. */
export function loginProblem(login: string): string | null {
  const n = [...login].length;
  if (n < LOGIN_MIN) return `Jméno musí mít aspoň ${LOGIN_MIN} znaky.`;
  if (n > LOGIN_MAX) return `Jméno může mít nejvýš ${LOGIN_MAX} znaků.`;
  if (!LOGIN_RE.test(login)) return 'Jméno může obsahovat jen písmena, číslice a znaky . _ - (bez mezer).';
  return null;
}

/** Heslo se před ověřením jen sjednotí (NFC) – mezery ani velikost písmen se nemění. */
export function normalizePassword(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC') : '';
}

/** Proč heslo neprojde (text pro hráče), nebo null. */
export function passwordProblem(password: string, login: string): string | null {
  const n = [...password].length;
  if (n < PASSWORD_MIN) return `Heslo musí mít aspoň ${PASSWORD_MIN} znaků.`;
  if (n > PASSWORD_MAX) return `Heslo může mít nejvýš ${PASSWORD_MAX} znaků.`;
  if (login && normalizeLogin(password) === login) return 'Heslo nesmí být stejné jako jméno.';
  return null;
}

// ---------- záchranný kód ----------
// 20 znaků z abecedy Crockford base32 (bez I, L, O, U) = 100 bitů náhody, zobrazený po pěti: XXXXX-XXXXX-XXXXX-XXXXX.

export const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const RECOVERY_LENGTH = 20;

/** Nový záchranný kód (bez pomlček). `random` vrací náhodné bajty – v prohlížeči i na serveru crypto. */
export function newRecoveryCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 256 je násobek 32 → každý znak abecedy stejně pravděpodobný
  return Array.from(random(RECOVERY_LENGTH), (b) => RECOVERY_ALPHABET[b & 31]).join('');
}

/** Kód pro zobrazení: po pěti znacích s pomlčkami. */
export function formatRecoveryCode(code: string): string {
  return (code.match(/.{1,5}/g) ?? []).join('-');
}

/**
 * Kód, jak ho hráč opsal: bez mezer a pomlček, velkými písmeny; zaměnitelné znaky podle Crockforda
 * (O → 0, I a L → 1). Vrací null, když to záchranný kód být nemůže.
 */
export function normalizeRecoveryCode(raw: unknown): string | null {
  const s = String(raw ?? '')
    .toUpperCase()
    .replace(/[\s\-–—_.]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (s.length !== RECOVERY_LENGTH) return null;
  for (const ch of s) if (!RECOVERY_ALPHABET.includes(ch)) return null;
  return s;
}

// ---------- pro aplikaci ----------

/** Podle uložených dat (`get` čte klíč) pozná, že se na zařízení už hrálo nebo trénovalo. */
export function hasProgress(get: (key: string) => string | null): boolean {
  const parse = (k: string): unknown => {
    try {
      return JSON.parse(get(k) ?? 'null');
    } catch {
      return null;
    }
  };
  const stats = parse('sachmat.stats') as Record<string, unknown> | null;
  if (stats) {
    for (const f of ['games', 'puzzlesSolved', 'puzzlesFailed']) if (typeof stats[f] === 'number' && (stats[f] as number) > 0) return true;
    if (Array.isArray(stats.quizzesDone) && stats.quizzesDone.length) return true;
  }
  for (const k of ['sachmat.history', 'sachmat.mistakes', 'sachmat.archive', 'sachmat.archiveAll', 'sachmat.journal']) {
    const v = parse(k);
    if (Array.isArray(v) && v.length) return true;
  }
  const course = parse('sachmat.course') as { lessons?: Record<string, unknown> } | null;
  return !!course?.lessons && Object.keys(course.lessons).length > 0;
}

/** Text souboru se záchranným kódem (Stáhnout jako soubor). */
export function recoveryFileText(login: string, code: string, date = new Date()): string {
  return [
    'Šachmat – můj trenér: záchranný kód k účtu',
    '',
    `Jméno účtu: ${login}`,
    `Záchranný kód: ${code}`,
    `Vytvořeno: ${date.toLocaleDateString('cs-CZ')}`,
    '',
    'Když zapomeneš heslo, v aplikaci zvol Nastavení → Účet → Zapomněl jsem heslo a zadej tento kód.',
    'Kód nikomu neposílej. Po použití dostaneš nový.',
    '',
  ].join('\n');
}
