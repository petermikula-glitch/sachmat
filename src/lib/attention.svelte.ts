// Uložený stav „Kontroly před tahem“ a brány „Po špatném výsledku nejdřív krátký rozbor“
// (logika je v ./precheck a ./tilt).
//  - sachmat.precheck   – počítadla kontrol (synchronizuje se: počítadla se sčítají)
//  - sachmat.tiltStats  – počítadla brány (synchronizuje se: počítadla se sčítají)
//  - sachmat.tiltGate   – kdy byla brána naposledy vyřešena a rozdělaná brána (synchronizuje se: pozdější `done`)
import { kv } from './kv';
import { persist } from './store.svelte';
import { addPrecheck, EMPTY_PRECHECK, type PrecheckResult, type PrecheckStats } from './precheck';
import { EMPTY_TILT, type GateState, type TiltStats } from './tilt';
import { recordUse } from './usage.svelte';

function load<T extends object>(key: string, fallback: T): T {
  try {
    const raw = kv.getItem(key);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

export const precheckStats = $state<PrecheckStats>(load('sachmat.precheck', EMPTY_PRECHECK));

/** Zapíše dokončenou kontrolu před tahem. */
export function recordPrecheck(r: Pick<PrecheckResult, 'found' | 'danger' | 'threatFound'>, changed: boolean) {
  Object.assign(precheckStats, addPrecheck(precheckStats, r, changed));
  persist('sachmat.precheck', precheckStats);
  recordUse('kontrola');
}

export const tiltStats = $state<TiltStats>(load('sachmat.tiltStats', EMPTY_TILT));

export function bumpTilt(k: keyof TiltStats) {
  tiltStats[k]++;
  persist('sachmat.tiltStats', tiltStats);
}

export const gate = $state<GateState>(load('sachmat.tiltGate', { done: 0 }));

export function saveGate() {
  persist('sachmat.tiltGate', $state.snapshot(gate));
}

/** Brána vyřešená (nebo přeskočená): partie dohrané do teď už ji neotevřou. */
export function closeGate() {
  gate.done = Date.now();
  delete gate.open;
  saveGate();
}
