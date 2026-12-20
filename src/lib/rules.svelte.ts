// Moje zásady: vybrané osobní zásady (nejvýš tři). Samostatně, aby je mohla číst historie partií.
import { persist } from './store.svelte';
import { MAX_RULES, type RuleId } from './teacher';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export interface RulesState {
  /** vybrané zásady (nejvýš tři) */
  active: string[];
  /** vlastní zásada hráče (jen se ukazuje, automaticky se nekontroluje) */
  custom: string;
  /** kdy se výběr naposledy změnil (ISO) */
  at: string;
}
export const rules = $state<RulesState>(load('sachmat.rules', { active: [], custom: '', at: '' }));
export function saveRules() {
  rules.at = new Date().toISOString();
  persist('sachmat.rules', rules);
}
export function toggleRule(id: RuleId) {
  const i = rules.active.indexOf(id);
  if (i >= 0) rules.active.splice(i, 1);
  else if (rules.active.length < MAX_RULES) rules.active.push(id);
  saveRules();
}
