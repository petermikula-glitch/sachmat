// Pravidla pro účet (jméno, heslo, záchranný kód). Čisté funkce bez prohlížeče i databáze –
// používá je aplikace (kontrola formuláře hned při psaní) i server (netlify/functions/api.mts).

export const LOGIN_MIN = 3;
export const LOGIN_MAX = 30;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

/**
 * Jméno účtu v jednotném tvaru: NFKC (široká písmena, ligatury apod. → běžná písmena), bez mezer na krajích,
 * malými písmeny. Delší vstup se ořízne (jméno má nejvýš 30 znaků, víc se kontrolovat nemusí).
 */
export function normalizeLogin(raw: unknown): string {
  return String(raw ?? '')
    .slice(0, 200)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .normalize('NFKC');
}

/**
 * Povolené znaky jména: a–z, číslice, . _ - a česká a slovenská písmena s diakritikou. Výslovný výčet
 * (ne „latinka“ obecně), aby nešla založit jména, která vypadají stejně jako cizí (ɑ místo a, ı místo i…).
 */
export const LOGIN_CHARS = 'a-z0-9._\\-áčďéěíľĺňóôŕřšťúůýžä';
const LOGIN_RE = new RegExp(`^[${LOGIN_CHARS}]+$`, 'u');

/** Proč jméno účtu neprojde (text pro hráče), nebo null. Čeká už normalizované jméno. */
export function loginProblem(login: string): string | null {
  const n = [...login].length;
  if (n < LOGIN_MIN) return `Jméno musí mít aspoň ${LOGIN_MIN} znaky.`;
  if (n > LOGIN_MAX) return `Jméno může mít nejvýš ${LOGIN_MAX} znaků.`;
  if (!LOGIN_RE.test(login)) return 'Jméno může obsahovat jen písmena (i s českou a slovenskou diakritikou), číslice a znaky . _ - (bez mezer).';
  return null;
}

/** Heslo se před ověřením jen sjednotí (NFC) – mezery ani velikost písmen se nemění. */
export function normalizePassword(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC') : '';
}

/** Heslo bez diakritiky a malými písmeny – pro porovnání se seznamem běžných hesel. */
function foldPassword(password: string): string {
  return password.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Proč heslo neprojde (text pro hráče), nebo null. */
export function passwordProblem(password: string, login: string): string | null {
  const n = [...password].length;
  if (n < PASSWORD_MIN) return `Heslo musí mít aspoň ${PASSWORD_MIN} znaků.`;
  if (n > PASSWORD_MAX) return `Heslo může mít nejvýš ${PASSWORD_MAX} znaků.`;
  if (login && normalizeLogin(password) === login) return 'Heslo nesmí být stejné jako jméno.';
  if (isCommonPassword(password)) return COMMON_PASSWORD;
  return null;
}

export const COMMON_PASSWORD = 'Tohle heslo je moc běžné, zvol jiné.';

/** Je heslo na seznamu nejběžnějších hesel (bez ohledu na velikost písmen a diakritiku), nebo jen jeden znak pořád dokola? */
export function isCommonPassword(password: string): boolean {
  const f = foldPassword(password);
  return COMMON_PASSWORDS.has(f) || /^(.)\1*$/u.test(f);
}

// Nejběžnější hesla (podle veřejných seznamů uniklých hesel) a jejich české obdoby. Porovnává se po odstranění
// diakritiky a malými písmeny, takže „Šachmat123“ je totéž co „sachmat123“. Kratší než 8 znaků jsou tu jen pro úplnost.
const COMMON_LIST = `
password password1 password12 password123 password1234 password12345 password! password01 password2 passwords 1password
passw0rd p@ssw0rd p@ssword pa55word pass1234 pass12345 passpass passwort passwort1 motdepasse contrasena
12345678 123456789 1234567890 12345678910 01234567 012345678 0123456789 87654321 987654321 0987654321 9876543210
11111111 111111111 1111111111 00000000 000000000 0000000000 22222222 33333333 44444444 55555555 66666666 77777777
88888888 99999999 999999999 12341234 12121212 11223344 12344321 123123123 123321123 123456123 12345612 1234512345
147258369 741852963 963852741 123654789 159357456 159753456 147852369 789456123 456789123 13579246 24681357 11112222
1q2w3e4r 1q2w3e4r5t 1q2w3e4r5t6y 1qaz2wsx 1qazxsw2 zaq12wsx zaq1zaq1 zaq1xsw2 q1w2e3r4 q1w2e3r4t5 12qwaszx 1234qwer
qwer1234 qwertyui qwertyuiop qwerty12 qwerty123 qwerty1234 qwerty12345 qwertyu1 qwerty! qweasdzxc 123qweasd qazwsxedc
qazwsx123 asdfghjk asdfghjkl asdf1234 asdfasdf zxcvbnm1 zxcvbnma zxcvbnm123 abcd1234 abcd12345 abc12345 abc123456
abcdefgh abcdefg1 abcdefghi a1b2c3d4 a1b2c3d4e5 1234abcd 1234567a 123456789a a123456789 12345qwert 123456aa
iloveyou iloveyou1 iloveyou2 sunshine sunshine1 princess princess1 football football1 baseball basketball superman
trustno1 starwars whatever computer internet michelle jennifer jordan23 letmein1 letmein! welcome1 welcome123
monkey123 dragon123 master123 shadow123 liverpool chelsea1 arsenal1 manchester lovelove loveyou1 babygirl butterfly
chocolate hello123 helloworld freedom1 mustang1 michael1 charlie1 pokemon1 minecraft spiderman batman123 naruto123
samsung1 samsung123 iphone123 google123 facebook youtube1 testtest test1234 test12345 guest123 default1 secret123
changeme changeme1 admin123 admin1234 administrator adminadmin rootroot qwerty123! 1234567890q killer123 soccer123
hockey123 hunter123 ranger123 thomas123 andrew123 daniel123 matthew1 jessica1 ashley123 nicole123 summer123 winter123
flower123 cookie123 tigger123 maggie123 silver123 golden123 orange123 purple123 yellow123 diamond1 forever1 family123
chess123 chess1234 chessmaster checkmate checkmate1 magnus123 kasparov carlsen1 gambit123 sicilian queengambit
heslo heslo1 heslo12 heslo123 heslo1234 heslo12345 heslo123456 hesloheslo heslo2020 heslo2021 heslo2022 heslo2023
heslo2024 heslo2025 heslo2026 mojeheslo mojeheslo1 tajneheslo noveheslo noveheslo1 zadneheslo heslicko heslo123!
sachy sachy123 sachy1234 sachy12345 sachyy123 sachmat sachmat1 sachmat12 sachmat123 sachmat1234 sachmat2025 sachmat2026
sachista sachovnice sachovnice1 sachmatmujtrener mujtrener sachovyklub
qwertz qwertz12 qwertz123 qwertz1234 qwertzu qwertzui qwertzuio qwertzuiop ytrewq ytrewq123 yxcvbnm yxcvbnm1 yxcvbnm123
ahojahoj ahoj1234 ahoj12345 ahojky123 ahojahoj1 nazdar123 nazdar1234 cauky123 cau12345 cauec123 cuscus123
pepicek pepicek1 pepa1234 honzik123 honza123 honza1234 martin123 martin1234 tomas123 tomas1234 petr1234 petr12345
jana1234 lucie123 katka123 michal123 jakub123 lukas123 ondra123 ondrej123 david123 pavel123 marek123 filip123
adam1234 veronika veronika1 kristyna kristyna1 tereza123 barbora1 karolina karolina1 nikola123 jiri1234 jirka123
slunicko slunicko1 kocicka kocicka1 kocicka123 pejsek123 beruska berusko beruska123 zlaticko milacek milacek1
miluju miluju123 milujute milujuteb milujutebe laska123 laska1234 prahapraha praha123 praha1234 brno1234 brno12345
ostrava1 ostrava123 plzen123 olomouc1 sparta123 slavia123 sparta1893 slavia1892 banik123 banikostrava hokej123
fotbal123 fotbal1234 skoda123 octavia1 pocitac pocitac1 pocitac123 internet1 cokoliv1 nevim123 nevimnevim zapomnel
zapomnel1 tajemstvi tajne123 bezpecne bezpecnost uzivatel uzivatel1 prihlaseni prihlasit spravce123 mamka123
mamina123 tatinek tatinek1 babicka babicka1 dedecek rodina123 skola123 ucitel123 student1 student123 jahoda123
malina123 pivo1234 pivecko pivopivo kozel123 pilsner1 becherovka krtecek krtek123 mojemama mamatata tatamama
kamarad kamarad1 kamaradi pomeranc cokolada cokolada1 zmrzlina slovensko slovensko1 slovakia ceskarepublika
cesko123 czech123 republika bratislava kosice123 tatranka hokejka zelenina macicka macicka1 kocour123 morce123
heslo!23 heslo.123 sachy.123
`;
const COMMON_PASSWORDS = new Set(COMMON_LIST.split(/\s+/).filter(Boolean));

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
