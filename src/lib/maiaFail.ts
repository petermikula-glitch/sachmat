// Proč se Maia nenačetla: chyba sítě (stahování), nebo zařízení (běhové prostředí se nespustilo).
// Podle toho se hráči řekne, jestli pomůže připojení, nebo ne. Bez závislostí – používá se i mimo kód Maii.

export type MaiaFailKind = 'net' | 'device';

/** `error` je text ze stavu Maii, např. „download: HTTP 503 …“ nebo „runtime: … Out of memory“. */
export function maiaFailKind(error: string | null | undefined): MaiaFailKind {
  const e = (error ?? '').toLowerCase();
  if (!e) return 'net';
  if (e.startsWith('download') || /http \d{3}|failed to fetch|networkerror|load failed|network|offline|zaseklo/.test(e)) return 'net';
  return 'device';
}

export function maiaFailText(kind: MaiaFailKind, what: 'opponent' | 'share'): string {
  if (kind === 'device')
    return what === 'opponent'
      ? 'Na tomto zařízení se Maiu nepodařilo spustit – zatím bude hrát běžný „lidský“ soupeř.'
      : 'Na tomto zařízení se Maiu nepodařilo spustit. Rozbor funguje dál i bez ní.';
  return what === 'opponent'
    ? 'Nepodařilo se stáhnout (jsi připojený?) – zatím bude hrát běžný „lidský“ soupeř.'
    : 'Maiu se nepodařilo stáhnout (jsi připojený?). Rozbor funguje dál i bez ní.';
}
