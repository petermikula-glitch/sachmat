// Vlastní varianty zahájení uložené v zařízení (sachmat.repCustom). Logika je v repcustom.ts.
import { persist, today } from './store.svelte';
import { addLine, renameLine, removeLine, readStore, type CustomLine, type CustomStore, type NewLine } from './repcustom';

const KEY = 'sachmat.repCustom';

function load(): CustomStore {
  try {
    return readStore(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return readStore(null);
  }
}

export const customRep = $state<CustomStore>(load());

function set(next: CustomStore) {
  customRep.lines = next.lines;
  customRep.removed = next.removed;
  persist(KEY, customRep);
}

export function addCustomLine(input: NewLine): CustomLine {
  const r = addLine($state.snapshot(customRep), input, Date.now(), today());
  set(r.store);
  return r.line;
}

export function renameCustomLine(id: string, name: string) {
  set(renameLine($state.snapshot(customRep), id, name, Date.now()));
}

/** Smaže variantu; postup opakování (sachmat.rep) si uklízí trenažér, který ho drží. */
export function removeCustomLine(id: string) {
  set(removeLine($state.snapshot(customRep), id, today()));
}

/** hláška po uložení varianty – ukáže ji přehled repertoárů */
export const repFlash = $state({ text: '' });
