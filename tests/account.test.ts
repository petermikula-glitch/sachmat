// Pravidla účtu v aplikaci: jméno, heslo, záchranný kód, poznání „už se tu hrálo“.
import { describe, it, expect } from 'vitest';
import {
  normalizeLogin,
  loginProblem,
  normalizePassword,
  passwordProblem,
  newRecoveryCode,
  formatRecoveryCode,
  normalizeRecoveryCode,
  RECOVERY_ALPHABET,
  hasProgress,
  recoveryFileText,
  isCommonPassword,
  COMMON_PASSWORD,
} from '../src/lib/accountRules';

describe('jméno účtu', () => {
  it('sjednotí velikost písmen, mezery na krajích a složené znaky (NFC)', () => {
    expect(normalizeLogin('  Tomáš.Novák ')).toBe('tomáš.novák');
    expect(normalizeLogin('ŽLUŤOUČKÝ_kůň')).toBe('žluťoučký_kůň');
    // „č“ zapsané jako c + háček (NFD) je totéž jméno
    expect(normalizeLogin('Ondr\u030Cej')).toBe('ond\u0159ej');
    expect(normalizeLogin('c\u030Cesky')).toBe('česky');
    expect(normalizeLogin(undefined)).toBe('');
  });

  it('povolí písmena s diakritikou, číslice a . _ -; délka 3–30 znaků', () => {
    for (const ok of ['jan', 'žluťoučký-kůň', 'hrac_2024', 'a.b', 'ř'.repeat(30)]) expect(loginProblem(ok), ok).toBeNull();
    expect(loginProblem('ab')).toMatch(/aspoň 3/);
    expect(loginProblem('ř'.repeat(31))).toMatch(/nejvýš 30/);
    expect(loginProblem('jan novák')).toMatch(/bez mezer/);
    expect(loginProblem('jan@novak')).toMatch(/jen písmena/);
    // azbuka vypadá jako latinka – nepovolená (záměna jmen)
    expect(loginProblem('аnna')).toMatch(/jen písmena/);
  });
});

describe('jméno účtu: jen vyjmenované znaky', () => {
  it('česká a slovenská písmena projdou, ostatní znaky (i podobně vypadající) ne', () => {
    for (const ok of ['áčďéěíľĺňóôŕřšťúůýžä', 'ondřej.k', 'ľubo_ä-1']) expect(loginProblem(normalizeLogin(ok)), ok).toBeNull();
    for (const bad of ['ɑnna', 'ᴀnna', 'straße', 'İstanbul', 'jürgen', 'łukasz', 'ñandu', 'anna!', 'аnna'])
      expect(loginProblem(normalizeLogin(bad)), bad).toMatch(/jen písmena/);
  });
  it('NFKC: široká písmena a ligatury se převedou na obyčejná, dlouhý vstup se ořízne', () => {
    expect(normalizeLogin('ＡＮＮＡ')).toBe('anna');
    expect(normalizeLogin('oﬀice')).toBe('office');
    expect(normalizeLogin('Ǉubo')).toBe('ljubo');
    expect(normalizeLogin('x'.repeat(5000))).toHaveLength(200);
  });
});

describe('běžná hesla', () => {
  it('odmítne nejběžnější hesla i s velkými písmeny a diakritikou', () => {
    for (const p of ['12345678', 'password1', 'Heslo123', 'heslo1234', 'sachmat', 'Šachmat123', 'qwertz123', 'QWERTZUIOP', 'sachy1234', 'iloveyou', 'aaaaaaaaaa'])
      expect(isCommonPassword(p), p).toBe(true);
    expect(passwordProblem('heslo12345', 'jan')).toBe(COMMON_PASSWORD);
    expect(COMMON_PASSWORD).toBe('Tohle heslo je moc běžné, zvol jiné.');
  });
  it('neodmítne delší vlastní heslo', () => {
    for (const p of ['moje-tajne-heslo', 'sachy-1234-k', 'kůň skáče do L', 'heslo-heslo']) expect(isCommonPassword(p), p).toBe(false);
  });
});

describe('heslo', () => {
  it('aspoň 8 a nejvýš 200 znaků, ne stejné jako jméno', () => {
    expect(passwordProblem('1234567', 'jan')).toMatch(/aspoň 8/);
    expect(passwordProblem('k7-věž-d4', 'jan')).toBeNull();
    expect(passwordProblem('x'.repeat(201), 'jan')).toMatch(/nejvýš 200/);
    expect(passwordProblem('Tomáš.Novák', 'tomáš.novák')).toBe('Heslo nesmí být stejné jako jméno.');
    // délka po znacích: 8 písmen s háčky je 8 znaků
    expect(passwordProblem('řžčřžčřž', 'jan')).toBeNull();
  });
  it('sjednotí jen zápis znaků, ne mezery ani velikost písmen', () => {
    expect(normalizePassword(' Pr\u030Ci ')).toBe(' P\u0159i ');
    expect(normalizePassword('Abc')).toBe('Abc');
    expect(normalizePassword(42)).toBe('');
  });
});

describe('záchranný kód', () => {
  it('má 20 znaků z abecedy bez zaměnitelných znaků a zobrazuje se po pěti', () => {
    const code = newRecoveryCode();
    expect(code).toHaveLength(20);
    for (const ch of code) expect(RECOVERY_ALPHABET).toContain(ch);
    expect(RECOVERY_ALPHABET).not.toMatch(/[ILOU]/);
    expect(formatRecoveryCode(code)).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    expect(formatRecoveryCode('ABCDEFGHJK0123456789')).toBe('ABCDE-FGHJK-01234-56789');
    // dva kódy se (prakticky) nikdy neshodují
    expect(newRecoveryCode()).not.toBe(code);
  });

  it('pevná náhoda → předvídatelný kód (každý bajt dá jeden znak)', () => {
    const bytes = Uint8Array.from({ length: 20 }, (_, i) => i * 13);
    expect(newRecoveryCode(() => bytes)).toBe([...bytes].map((b) => RECOVERY_ALPHABET[b & 31]).join(''));
  });

  it('přijme kód opsaný malými písmeny, s mezerami nebo pomlčkami a se záměnami O/0, I/L/1', () => {
    const code = 'ABCDE-FGHJK-01234-56789';
    expect(normalizeRecoveryCode(code)).toBe('ABCDEFGHJK0123456789');
    expect(normalizeRecoveryCode(' abcde fghjk o1234 56789 ')).toBe('ABCDEFGHJK0123456789');
    expect(normalizeRecoveryCode('ABCDE–FGHJK–OI234–56789')).toBe('ABCDEFGHJK0123456789');
    expect(normalizeRecoveryCode('abcdefghjk0l23456789')).toBe('ABCDEFGHJK0123456789');
    expect(normalizeRecoveryCode('ABCDE-FGHJK-01234')).toBeNull();
    expect(normalizeRecoveryCode('ABCDE-FGHJK-01234-5678U')).toBeNull();
    expect(normalizeRecoveryCode(null)).toBeNull();
  });

  it('soubor ke stažení obsahuje jméno účtu a kód', () => {
    const text = recoveryFileText('tomáš', 'ABCDE-FGHJK-01234-56789', new Date(2026, 11, 21));
    expect(text).toContain('Jméno účtu: tomáš');
    expect(text).toContain('Záchranný kód: ABCDE-FGHJK-01234-56789');
    expect(text).toContain('Zapomněl jsem heslo');
  });
});

describe('už se tu hrálo?', () => {
  const store = (data: Record<string, unknown>) => (k: string) => (k in data ? JSON.stringify(data[k]) : null);
  it('čerstvé zařízení (jen nastavení nebo nulové statistiky) – ne', () => {
    expect(hasProgress(store({}))).toBe(false);
    expect(hasProgress(store({ 'sachmat.settings': { onboarded: true }, 'sachmat.stats': { games: 0, puzzlesSolved: 0, puzzleRating: 1200 } }))).toBe(false);
    expect(hasProgress(store({ 'sachmat.history': [], 'sachmat.course': { lessons: {} } }))).toBe(false);
  });
  it('partie, úlohy, historie, chyby nebo lekce – ano', () => {
    expect(hasProgress(store({ 'sachmat.stats': { games: 1 } }))).toBe(true);
    expect(hasProgress(store({ 'sachmat.stats': { puzzlesFailed: 2 } }))).toBe(true);
    expect(hasProgress(store({ 'sachmat.history': [{ date: '2026-12-01' }] }))).toBe(true);
    expect(hasProgress(store({ 'sachmat.mistakes': [{ id: 'x' }] }))).toBe(true);
    expect(hasProgress(store({ 'sachmat.course': { lessons: { a: { status: 'started' } } } }))).toBe(true);
  });
  it('poškozená data nevadí', () => {
    expect(hasProgress((k) => (k === 'sachmat.stats' ? '{nejde' : null))).toBe(false);
  });
});
