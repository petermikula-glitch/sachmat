// Číslo na ikoně aplikace (kde to systém umí – na iPhonu a iPadu u aplikace přidané na plochu):
// online partie, kde jsem na tahu, plus chyby čekající na zopakování.
const parts: Record<string, number> = {};

type BadgeNav = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

export function badgeTotal(): number {
  return Object.values(parts).reduce((s, n) => s + n, 0);
}

/** Nastaví jednu složku čísla (např. 'online' nebo 'due') a přepíše číslo na ikoně. */
export function setBadgePart(part: string, n: number) {
  parts[part] = Math.max(0, Math.floor(n) || 0);
  if (typeof navigator === 'undefined') return;
  const nav = navigator as BadgeNav;
  const total = badgeTotal();
  try {
    if (total && nav.setAppBadge) nav.setAppBadge(total).catch(() => {});
    else if (!total && nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
  } catch {
    /* nepodporováno */
  }
}
