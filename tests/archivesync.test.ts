// Archiv 200 partií a synchronizace: celý archiv zůstává v zařízení, synchronizuje se nejnovější část,
// která se vejde do limitu jedné položky.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ARCHIVE_SYNC_CHARS,
  ARCHIVE_MAX,
  richness,
  newestFirst,
  gameJsons,
  syncedJsons,
  toJsonArray,
  mergeSyncedArchive,
  markRemovedGame,
  isRemovedGame,
  resolveArchive,
  type SyncGame,
} from '../src/lib/archivesync';
import { mergeValue } from '../src/lib/sync';

/** skutečná partie z archivu (44 tahů, rozbor 43 vlastních tahů) – asi 17 kB */
const REAL = JSON.parse(readFileSync('tests/fixtures/archived-game.json', 'utf8')) as SyncGame & Record<string, unknown>;
/** limit jedné položky synchronizace: MAX_VALUE v sync.ts i SYNC_MAX_VALUE na serveru */
const SYNC_LIMIT = 1_500_000;
const real = (i: number, extra: Record<string, unknown> = {}) => ({ ...REAL, id: `g${i}`, at: 1_000_000 + i, ...extra });
const small = (id: string, at: number, extra: Record<string, unknown> = {}): SyncGame & Record<string, unknown> => ({ id, at, moves: ['e2e4'], reviews: [], ...extra });
const ids = (list: { id: string }[]) => list.map((g) => g.id);

describe('velikost archivu proti limitu synchronizace', () => {
  it('rozpočet synchronizované části je pod limitem klienta i serveru', () => {
    expect(ARCHIVE_SYNC_CHARS).toBeLessThan(SYNC_LIMIT);
    const api = readFileSync('netlify/functions/api.mts', 'utf8');
    const client = readFileSync('src/lib/sync.ts', 'utf8');
    expect(Number(/SYNC_MAX_VALUE = ([\d_]+)/.exec(api)![1].replace(/_/g, ''))).toBe(SYNC_LIMIT);
    expect(Number(/MAX_VALUE = ([\d_]+)/.exec(client)![1].replace(/_/g, ''))).toBe(SYNC_LIMIT);
  });
  it('200 skutečných partií se do jedné položky nevejde – proto se synchronizuje jen nejnovější část', () => {
    const one = JSON.stringify(REAL).length;
    expect(one).toBeGreaterThan(12_000);
    expect(one).toBeLessThan(25_000);
    const all = Array.from({ length: ARCHIVE_MAX }, (_, i) => real(i));
    expect(JSON.stringify(all).length).toBeGreaterThan(2 * SYNC_LIMIT);
    // původních 30 partií se vešlo
    expect(JSON.stringify(all.slice(0, 30)).length).toBeLessThan(SYNC_LIMIT);
  });
  it('do rozpočtu se bere souvislý začátek seznamu a výsledek je přesně pod rozpočtem', () => {
    const all = newestFirst(Array.from({ length: ARCHIVE_MAX }, (_, i) => real(i)));
    const head = syncedJsons(all);
    const json = toJsonArray(head);
    expect(json.length).toBeLessThanOrEqual(ARCHIVE_SYNC_CHARS);
    expect(json).toBe(JSON.stringify(all.slice(0, head.length)));
    // další partie by se už nevešla
    expect(JSON.stringify(all.slice(0, head.length + 1)).length).toBeGreaterThan(ARCHIVE_SYNC_CHARS);
    expect(head.length).toBeGreaterThan(50);
    expect(head.length).toBeLessThan(100);
    // hotové serializace dají stejný výsledek jako serializace za běhu
    expect(syncedJsons(all, undefined, gameJsons(all))).toEqual(head);
    // malý archiv se bere celý; i jediná „příliš velká“ partie se pošle (jinak by se neposlalo nic)
    expect(syncedJsons([small('a', 2), small('b', 1)])).toHaveLength(2);
    expect(syncedJsons([real(1), real(2)], 100)).toHaveLength(1);
    expect(syncedJsons([])).toEqual([]);
    expect(toJsonArray([])).toBe('[]');
  });
});

describe('sloučení synchronizované části (změna na obou zařízeních)', () => {
  it('sjednotí podle id, nechá bohatší verzi (při shodě místní) a řadí od nejnovější', () => {
    const a = small('g1', 100);
    const aRich = small('g1', 100, { reviews: [{ cls: 'best' }], evals: [50, 55] });
    const b = small('g2', 200);
    expect(richness(aRich)).toBe(2);
    expect(richness(a)).toBe(0);
    const out = mergeSyncedArchive([a], [b, aRich])!;
    expect(ids(out)).toEqual(['g2', 'g1']);
    expect(out[1].evals).toEqual([50, 55]);
    const local = small('g3', 5, { opponent: 'místní' });
    const remote = small('g3', 5, { opponent: 'vzdálená' });
    expect((mergeSyncedArchive([local], [remote])![0] as Record<string, unknown>).opponent).toBe('místní');
    // nesmysly v seznamu se přeskočí, jiný tvar dat = platí verze z jiného zařízení
    expect(ids(mergeSyncedArchive([a, null, 5, { x: 1 }], [b])!)).toEqual(['g2', 'g1']);
    expect(mergeSyncedArchive({}, [b])).toBeUndefined();
    expect(mergeSyncedArchive([a], 'x')).toBeUndefined();
  });
  it('dva velké archivy: výsledek se vejde do limitu a drží nejnovější partie z obou zařízení', () => {
    // každé zařízení má svých 60 partií (prolínají se v čase) a 20 společných
    const shared = Array.from({ length: 20 }, (_, i) => real(i));
    const mine = Array.from({ length: 60 }, (_, i) => real(100 + 2 * i));
    const theirs = Array.from({ length: 60 }, (_, i) => real(101 + 2 * i));
    const local = JSON.stringify(newestFirst([...shared, ...mine]));
    const remote = JSON.stringify(newestFirst([...shared, ...theirs]));
    const merged = mergeValue('sachmat.archive', local, remote);
    expect(merged.length).toBeLessThanOrEqual(ARCHIVE_SYNC_CHARS);
    expect(merged.length).toBeLessThan(SYNC_LIMIT);
    const out = JSON.parse(merged) as { id: string; at: number }[];
    expect(out.length).toBeGreaterThan(50);
    // souvislá řada nejnovějších: g219, g218, g217… z obou zařízení střídavě
    expect(ids(out)).toEqual(out.map((_, i) => `g${219 - i}`));
    // sloučení je stejné, ať slučuje kterékoli zařízení
    expect(ids(JSON.parse(mergeValue('sachmat.archive', remote, local)))).toEqual(ids(out));
  });
  it('nikdy nevrátí víc než 200 partií', () => {
    const a = Array.from({ length: 150 }, (_, i) => small(`a${i}`, i));
    const b = Array.from({ length: 150 }, (_, i) => small(`b${i}`, 1000 + i));
    const out = mergeSyncedArchive(a, b)!;
    expect(out).toHaveLength(ARCHIVE_MAX);
    expect(out[0].id).toBe('b149');
    expect(out.at(-1)!.id).toBe('a100');
  });
  it('seznam odstraněných partií se sjednotí, u stejné partie platí pozdější čas', () => {
    const out = JSON.parse(mergeValue('sachmat.archiveRemoved', JSON.stringify({ g1: 100, g2: 300 }), JSON.stringify({ g2: 200, g3: 50 })));
    expect(out).toEqual({ g1: 100, g2: 300, g3: 50 });
  });
});

describe('odstraněné partie', () => {
  it('odstraněná partie se pozná podle času; později znovu uložená platí', () => {
    const removed = markRemovedGame({}, 'g1', 500);
    expect(isRemovedGame(small('g1', 100), removed)).toBe(true);
    expect(isRemovedGame(small('g1', 500), removed)).toBe(true);
    expect(isRemovedGame(small('g1', 501), removed)).toBe(false);
    expect(isRemovedGame(small('g2', 100), removed)).toBe(false);
    expect(isRemovedGame({ id: 'g1' }, removed)).toBe(true);
  });
  it('pamatuje si jen posledních 300', () => {
    let r = {};
    for (let i = 0; i < 320; i++) r = markRemovedGame(r, `g${i}`, i);
    expect(Object.keys(r)).toHaveLength(300);
    expect('g0' in r).toBe(false);
    expect('g319' in r).toBe(true);
  });
});

describe('složení archivu při startu', () => {
  it('první spuštění nové verze: synchronizovaný seznam se stane celým archivem', () => {
    const synced = [small('b', 2), small('a', 1)];
    const r = resolveArchive(null, synced, {});
    expect(ids(r.games)).toEqual(['b', 'a']);
    expect(r).toMatchObject({ synced: 2, writeAll: true, writeSynced: false });
    // prázdný archiv nic nezapisuje
    expect(resolveArchive(null, [], {})).toMatchObject({ games: [], synced: 0, writeAll: false, writeSynced: false });
    expect(resolveArchive([], [], {})).toMatchObject({ games: [], writeAll: false, writeSynced: false });
  });
  it('beze změny se nic nepřepisuje', () => {
    const list = [small('c', 3), small('b', 2), small('a', 1)];
    expect(resolveArchive(list, list, {})).toMatchObject({ synced: 3, writeAll: false, writeSynced: false });
  });
  it('velký archiv: synchronizuje se začátek, zbytek zůstává jen v zařízení', () => {
    const all = newestFirst(Array.from({ length: 120 }, (_, i) => real(i)));
    const n = syncedJsons(all).length;
    expect(n).toBeLessThan(120);
    const r = resolveArchive(all, all.slice(0, n), {});
    expect(r).toMatchObject({ synced: n, writeAll: false, writeSynced: false });
    expect(r.games).toHaveLength(120);
  });
  it('synchronizace přinesla nové partie z jiného zařízení: přibydou a starší místní nezmizí', () => {
    const all = newestFirst(Array.from({ length: 120 }, (_, i) => real(i)));
    const n = syncedJsons(all).length;
    // druhé zařízení přidalo 3 novější partie; do limitu se proto vešlo o 3 starších méně
    const fresh = [real(502), real(501), real(500)];
    const remote = [...fresh, ...all.slice(0, n - 3)];
    const r = resolveArchive(all, remote, {});
    expect(r.games).toHaveLength(123);
    expect(ids(r.games).slice(0, 4)).toEqual(['g502', 'g501', 'g500', 'g119']);
    // partie vytlačené z limitu jsou dál v archivu
    expect(ids(r.games)).toContain(all[n - 1].id);
    expect(r).toMatchObject({ synced: n, writeAll: true, writeSynced: false });
  });
  it('místní partie novější než synchronizovaný seznam se do něj doplní', () => {
    const all = [small('new', 10), small('b', 2), small('a', 1)];
    const r = resolveArchive(all, [small('b', 2), small('a', 1)], {});
    expect(r).toMatchObject({ synced: 3, writeAll: false, writeSynced: true });
  });
  it('u téže partie vyhrává verze s rozborem, ať je kdekoli', () => {
    const plain = small('a', 1);
    const rich = small('a', 1, { reviews: [{ cls: 'best' }], evals: [50] });
    // rozbor doběhl na druhém zařízení
    const fromRemote = resolveArchive([plain], [rich], {});
    expect(richness(fromRemote.games[0])).toBe(2);
    expect(fromRemote).toMatchObject({ writeAll: true, writeSynced: false });
    // rozbor je tady, synchronizace přinesla starší verzi bez něj
    const fromLocal = resolveArchive([rich], [plain], {});
    expect(richness(fromLocal.games[0])).toBe(2);
    expect(fromLocal).toMatchObject({ writeAll: false, writeSynced: true });
    // stejně bohaté verze: platí synchronizovaná a nic se nepřepisuje
    const tie = resolveArchive([small('a', 1, { opponent: 'tady' })], [small('a', 1, { opponent: 'jinde' })], {});
    expect((tie.games[0] as Record<string, unknown>).opponent).toBe('jinde');
    expect(tie).toMatchObject({ writeAll: false, writeSynced: false });
  });
  it('partie odstraněná na jiném zařízení zmizí i tady a nevrací se', () => {
    const all = [small('c', 3), small('b', 2), small('a', 1)];
    // druhé zařízení odstranilo „b“: přišel kratší seznam a záznam o odstranění
    const r = resolveArchive(all, [small('c', 3), small('a', 1)], { b: 50 });
    expect(ids(r.games)).toEqual(['c', 'a']);
    expect(r).toMatchObject({ synced: 2, writeAll: true, writeSynced: false });
    // bez záznamu o odstranění by ji místní kopie vrátila zpět
    expect(ids(resolveArchive(all, [small('c', 3), small('a', 1)], {}).games)).toEqual(['c', 'b', 'a']);
    // znovu rozebraná (uložená později než odstranění) zůstává
    expect(ids(resolveArchive([small('b', 60)], [], { b: 50 }).games)).toEqual(['b']);
  });
  it('archiv nepřeroste 200 partií; vypadnou nejstarší', () => {
    const all = Array.from({ length: 200 }, (_, i) => small(`a${i}`, 200 - i));
    const r = resolveArchive(all, [small('x', 999), ...all.slice(0, 10)], {});
    expect(r.games).toHaveLength(ARCHIVE_MAX);
    expect(r.games[0].id).toBe('x');
    expect(ids(r.games)).not.toContain('a199');
    expect(r.writeAll).toBe(true);
  });
  it('zařízení bez velkého úložiště drží jen tolik partií, kolik mu dovolí strop', () => {
    const synced = Array.from({ length: 40 }, (_, i) => small(`a${i}`, 100 - i));
    const r = resolveArchive(null, synced, {}, 30);
    expect(r.games).toHaveLength(30);
    expect(r).toMatchObject({ synced: 30, writeSynced: true });
  });
});
