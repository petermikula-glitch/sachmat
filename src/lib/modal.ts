// Akce pro modální okna: po otevření přesune fokus dovnitř, klávesa Tab z okna neuteče
// a po zavření se fokus vrátí tam, kde byl.
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function modal(node: HTMLElement) {
  const prev = document.activeElement as HTMLElement | null;
  const items = () => [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null);
  // fokus až po vykreslení obsahu; preferujeme hlavní tlačítko
  const t = setTimeout(() => {
    if (node.contains(document.activeElement)) return;
    (node.querySelector<HTMLElement>('[data-autofocus], button.primary') ?? items()[0])?.focus({ preventScroll: true });
  }, 30);
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Tab') return;
    const list = items();
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!node.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
  document.addEventListener('keydown', onKey, true);
  return {
    destroy() {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    },
  };
}
