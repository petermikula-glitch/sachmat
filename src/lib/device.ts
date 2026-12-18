// Funkce zařízení: rozpoznání iOS, trvalé úložiště, nezhasínání displeje a haptická odezva.
import { settings } from './store.svelte';

const nav = navigator as Navigator & { standalone?: boolean };

/** iPhone, iPad (i iPad hlásící se jako Mac) nebo iPod. */
export const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Běží aplikace jako nainstalovaná (z plochy), ne v záložce prohlížeče? */
export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

/** Požádá prohlížeč, aby data aplikace nemazal při nedostatku místa nebo nečinnosti. */
export async function persistStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

// ---------- Nezhasínat displej ----------

type Sentinel = { release: () => Promise<void>; released: boolean };
let sentinel: Sentinel | null = null;
let holders = 0;

async function acquire() {
  const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock;
  if (!wl || !settings.keepAwake || document.visibilityState !== 'visible') return;
  if (sentinel && !sentinel.released) return;
  try {
    sentinel = await wl.request('screen');
  } catch {
    /* nepodporováno nebo odmítnuto (např. úsporný režim) */
  }
}

function onVisibility() {
  // zámek se při přepnutí aplikace uvolní sám – po návratu ho obnovíme
  if (holders > 0 && document.visibilityState === 'visible') acquire();
}
document.addEventListener('visibilitychange', onVisibility);

/** Během hry nebo tréninku nenechá displej zhasnout. Vrací funkci, která zámek uvolní. */
export function keepAwake(): () => void {
  holders++;
  acquire();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holders = Math.max(0, holders - 1);
    if (!holders && sentinel) {
      sentinel.release().catch(() => {});
      sentinel = null;
    }
  };
}

// ---------- Haptická odezva ----------

let iosSwitch: HTMLLabelElement | null = null;

/**
 * Krátké zavibrování. Safari na iPhonu neumí navigator.vibrate, ale od iOS 18 dá jemnou haptickou
 * odezvu přepínač (input switch) – klepnutí na něj vyvoláme programově. Funguje hlavně jako reakce
 * na dotyk uživatele; jinde se tiše nic nestane.
 */
export function haptic(kind: 'light' | 'medium' | 'warn' = 'light') {
  if (!settings.haptics) return;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(kind === 'warn' ? [40, 60, 40] : kind === 'medium' ? 30 : 12);
    return;
  }
  if (!isIOS) return;
  try {
    if (!iosSwitch) {
      iosSwitch = document.createElement('label');
      iosSwitch.setAttribute('aria-hidden', 'true');
      iosSwitch.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-10px;top:0';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      iosSwitch.append(input);
      document.body.append(iosSwitch);
    }
    iosSwitch.click();
    if (kind === 'warn') setTimeout(() => iosSwitch?.click(), 120);
  } catch {
    /* bez haptiky */
  }
}

/** Klávesové zkratky jen tehdy, když uživatel nepíše do pole. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) || e.metaKey || e.ctrlKey || e.altKey;
}
