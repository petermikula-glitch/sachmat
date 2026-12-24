// Start přihlášeného hráče: na data z účtu se čeká jen krátce a čas se počítá od otevření stránky.
import { describe, expect, it } from 'vitest';
import { START_SYNC_BUDGET_MS, startSyncWait } from '../src/lib/sync';

describe('čekání na data z účtu při startu', () => {
  it('limit je nejvýš vteřina – spící server start nezdrží (dřív 1,8 s)', () => {
    expect(START_SYNC_BUDGET_MS).toBeGreaterThanOrEqual(500);
    expect(START_SYNC_BUDGET_MS).toBeLessThanOrEqual(1000);
  });
  it('čas strávený načítáním aplikace se od limitu odečítá', () => {
    expect(startSyncWait(0)).toBe(START_SYNC_BUDGET_MS);
    expect(startSyncWait(250)).toBe(START_SYNC_BUDGET_MS - 250);
    expect(startSyncWait(START_SYNC_BUDGET_MS)).toBe(0);
  });
  it('pomalé načtení (limit už uběhl) nečeká vůbec', () => {
    expect(startSyncWait(START_SYNC_BUDGET_MS + 1)).toBe(0);
    expect(startSyncWait(5000)).toBe(0);
  });
});
