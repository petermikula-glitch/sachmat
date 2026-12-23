// Kam patří rada trenéra na širokém displeji: do sloupce vedle šachovnice, ne jako plovoucí okno přes obsah.
// Obrazovka, která to umí, má ve sloupci prázdný prvek [data-coach-slot]; rada se do něj přesune, když sloupec
// opravdu stojí vedle šachovnice (na telefonu je pod ní – tam zůstává plovoucí pruh u spodního okraje).

/** Místo pro radu vedle šachovnice, nebo null (telefon, obrazovka bez místa). */
export function dockSlot(anchor: Element | null): HTMLElement | null {
  const slot = document.querySelector<HTMLElement>('[data-coach-slot]');
  if (!slot || !anchor) return null;
  const a = anchor.getBoundingClientRect();
  const s = slot.getBoundingClientRect();
  return s.width >= 250 && s.left >= a.right - 1 ? slot : null;
}

/** Přesune radu do sloupce (nejnovější nahoře); vrací, jestli je ve sloupci. */
export function dock(node: HTMLElement | undefined, anchor: Element | null): boolean {
  const slot = dockSlot(anchor);
  if (!slot || !node) return false;
  if (node.parentElement !== slot) slot.prepend(node);
  return true;
}
