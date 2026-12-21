// Přihlášená zařízení: popisek z hlavičky User-Agent (počítá ho server při přihlášení) a text „naposledy“.
// Sdílí ho funkce API (netlify/functions/api.mts) i aplikace – proto bez závislostí na prohlížeči.

/** Zařízení v seznamu „Přihlášená zařízení“ (jak ho vrací GET /api/account/devices). */
export interface DeviceInfo {
  /** náhodné id zařízení (ne token ani jeho otisk) */
  id: string;
  label: string;
  createdAt: string;
  lastSeenAt: string | null;
  /** toto zařízení (to, které se ptá) */
  current: boolean;
}

export const UNKNOWN_DEVICE = 'Neznámé zařízení';

/**
 * „iPhone · Safari“, „Windows · Chrome“, „Android · Chrome“, „Mac · Safari“… Jen hrubý popis – nic, podle čeho
 * by šlo zařízení vystopovat (žádné verze ani modely). Nový iPad se hlásí jako Mac – rozeznat to nejde.
 */
export function deviceLabel(ua: string | null | undefined): string {
  const s = String(ua ?? '').slice(0, 500);
  if (!s.trim()) return UNKNOWN_DEVICE;
  const os = /iPhone|iPod/.test(s)
    ? 'iPhone'
    : /iPad/.test(s)
      ? 'iPad'
      : /Android/.test(s)
        ? 'Android'
        : /CrOS/.test(s)
          ? 'Chromebook'
          : /Windows/.test(s)
            ? 'Windows'
            : /Macintosh|Mac OS X/.test(s)
              ? 'Mac'
              : /Linux|X11/.test(s)
                ? 'Linux'
                : '';
  // pořadí je důležité: Edge, Opera i Samsung se hlásí i jako Chrome, Chrome i jako Safari
  const browser = /Edg(e|A|iOS)?\//.test(s)
    ? 'Edge'
    : /OPR\/|Opera/.test(s)
      ? 'Opera'
      : /SamsungBrowser\//.test(s)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(s)
          ? 'Firefox'
          : /Chrome\/|CriOS\/|Chromium\//.test(s)
            ? 'Chrome'
            : /Safari\//.test(s) || (/AppleWebKit/.test(s) && /iPhone|iPad|iPod|Mac/.test(s))
              ? 'Safari'
              : '';
  if (!os && !browser) return UNKNOWN_DEVICE;
  return [os || 'Počítač', browser].filter(Boolean).join(' · ');
}

/** Datum česky: „3. 12. 2026“. */
export function czDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

/**
 * Kdy bylo zařízení naposledy vidět. Server čas zapisuje nejvýš jednou za 10 minut, proto „v posledních
 * 10 minutách“ = „teď“.
 */
export function seenText(iso: string | null, now = Date.now()): string {
  if (!iso) return 'zatím nepoužité';
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 15) return 'aktivní teď';
  if (min < 60) return `aktivní před ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `aktivní před ${h} h`;
  const days = Math.floor(h / 24);
  if (days === 1) return 'aktivní včera';
  if (days < 7) return `aktivní před ${days} dny`;
  return `naposledy ${czDate(iso)}`;
}
