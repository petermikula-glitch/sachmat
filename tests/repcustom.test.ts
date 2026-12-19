// Vlastní varianty v Trenažéru zahájení: úložiště, odchylky z partií, synchronizace.
import { describe, it, expect } from 'vitest';
import {
  addLine, renameLine, removeLine, readStore, lineProblem, cleanMoves, uciToSan, sanToUci, ownMoves, dropCards, toRepLine, customRepertoire,
  activeRepertoires, editorLink, readEditorQuery, openingCut, CUSTOM_REP_ID, MAX_PLIES, type CustomStore,
} from '../src/lib/repcustom';
import { repertoireDeviations, type OpeningGame } from '../src/lib/repdev';
import { REPERTOIRES } from '../src/content/repertoire';
import { mergeValue } from '../src/lib/sync';

const EMPTY: CustomStore = { lines: [], removed: {} };
const m = (s: string) => s.split(' ');
const game = (c: 'w' | 'b', moves: string, d = '2026-12-10'): OpeningGame => ({ d, c, m: m(moves) });

describe('vlastní varianty – úložiště', () => {
  it('přidání: id, jednotný zápis tahů, poznámka, den', () => {
    const { store, line } = addLine(EMPTY, { name: '  Lotyšský gambit ', side: 'w', moves: m('e4 e5 Nf3 f5 Nxe5'), note: ' pozor na Df6 ' }, 1_800_000_000_000, '2026-12-19', 0.5);
    expect(line).toMatchObject({ name: 'Lotyšský gambit', side: 'w', moves: m('e4 e5 Nf3 f5 Nxe5'), note: 'pozor na Df6', created: '2026-12-19', at: 1_800_000_000_000 });
    expect(line.id.startsWith(`${CUSTOM_REP_ID}-`)).toBe(true);
    expect(store.lines).toEqual([line]);
    expect(EMPTY.lines).toEqual([]);
    // dvě varianty ve stejné milisekundě mají různé id
    expect(addLine(store, { name: 'x', side: 'b', moves: m('e4 c5 Nf3 d6') }, 1_800_000_000_000, '2026-12-19', 0.1).line.id).not.toBe(line.id);
    // bez jména dostane obecné; bez poznámky pole chybí
    const plain = addLine(EMPTY, { name: ' ', side: 'b', moves: m('e4 c5 Nf3 d6') }, 5, '2026-12-19').line;
    expect(plain.name).toBe('Moje varianta');
    expect('note' in plain).toBe(false);
  });

  it('cleanMoves skončí na prvním neplatném tahu a drží nejvyšší délku', () => {
    expect(cleanMoves(m('e4 e5 Nf3 Nf3 Nc6'))).toEqual(m('e4 e5 Nf3'));
    expect(cleanMoves(m('e4 e5 Nf3 Nc6'), 2)).toEqual(m('e4 e5'));
    expect(uciToSan(m('e2e4 e7e5 g1f3 b8c6 f1b5'))).toEqual(m('e4 e5 Nf3 Nc6 Bb5'));
    expect(uciToSan(m('e2e4 e2e4'))).toEqual(['e4']);
    expect(sanToUci(m('e4 e5 Nf3 Nc6 Bb5'))).toEqual(m('e2e4 e7e5 g1f3 b8c6 f1b5'));
    expect(sanToUci(m('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'))).toHaveLength(7);
  });

  it('lineProblem: barva, délka, duplicita', () => {
    expect(lineProblem(null, m('e4 e5 Nf3'), [])).toContain('Vyber');
    expect(ownMoves('w', 3)).toBe(2);
    expect(ownMoves('b', 3)).toBe(1);
    expect(lineProblem('w', m('e4 e5'), [])).toContain('moc krátká');
    expect(lineProblem('w', m('e4 e5 Nf3'), [])).toBeNull();
    expect(lineProblem('b', m('e4 e5 Nf3'), [])).toContain('moc krátká');
    expect(lineProblem('b', m('e4 e5 Nf3 Nc6'), [])).toBeNull();
    // varianta končí mým tahem (poslední tah soupeře by se netrénoval)
    expect(lineProblem('w', m('e4 e5 Nf3 Nc6'), [])).toContain('končit tvým tahem');
    expect(lineProblem('b', m('e4 e5 Nf3 Nc6 Bb5'), [])).toContain('končit tvým tahem');
    expect(lineProblem('w', new Array(MAX_PLIES + 1).fill('e4'), [])).toContain('moc dlouhá');
    const { store } = addLine(EMPTY, { name: 'a', side: 'w', moves: m('e4 e5 Nf3') }, 1, '2026-12-19');
    expect(lineProblem('w', m('e4 e5 Nf3'), store.lines)).toContain('už v Mých variantách');
    // stejné tahy za druhou barvu nebo delší varianta jsou jiná varianta
    expect(lineProblem('b', m('e4 e5 Nf3 Nc6'), store.lines)).toBeNull();
    expect(lineProblem('w', m('e4 e5 Nf3 Nc6 Bb5'), store.lines)).toBeNull();
  });

  it('přejmenování a smazání; smazaná se zapíše mezi odstraněné', () => {
    let { store, line } = addLine(EMPTY, { name: 'a', side: 'w', moves: m('e4 e5 Nf3') }, 1, '2026-12-19');
    const second = addLine(store, { name: 'b', side: 'b', moves: m('d4 d5 c4 e6') }, 2, '2026-12-19');
    store = renameLine(second.store, line.id, ' Moje italská ', 50);
    expect(store.lines[0]).toMatchObject({ name: 'Moje italská', at: 50 });
    expect(renameLine(store, line.id, '  ', 60)).toBe(store);
    const after = removeLine(store, line.id, '2026-12-20');
    expect(after.lines.map((l) => l.id)).toEqual([second.line.id]);
    expect(after.removed).toEqual({ [line.id]: '2026-12-20' });
    expect(removeLine(after, 'neni', '2026-12-21')).toBe(after);
  });

  it('smazání bere i postup opakování', () => {
    const cards = { 'italska-pianissimo': { box: 2 }, 'moje-a': { box: 3 }, 'moje-b': { box: 1 } };
    expect(dropCards(cards, { 'moje-a': '2026-12-20' })).toEqual({ 'italska-pianissimo': { box: 2 }, 'moje-b': { box: 1 } });
    expect(dropCards(cards, {})).toBe(cards);
  });

  it('readStore očistí poškozená data a vyřadí smazané', () => {
    expect(readStore(null)).toEqual(EMPTY);
    expect(readStore('x')).toEqual(EMPTY);
    const s = readStore({
      lines: [
        { id: 'moje-1', name: 'Dobrá', side: 'w', moves: m('e4 e5 Nf3'), created: '2026-12-01', at: 5 },
        { id: 'moje-1', name: 'Dvojí id', side: 'w', moves: m('d4 d5 c4') },
        { id: 'moje-2', name: 'Smazaná', side: 'w', moves: m('e4 e5 Nf3') },
        { id: 'moje-3', name: 'Bez barvy', moves: m('e4 e5 Nf3') },
        { id: 'moje-4', name: 'Nemožný tah', side: 'b', moves: m('e4 e5 Ke3 Nc6') },
        { id: 'moje-5', side: 'b', moves: m('e4 Ke5') },
        'nesmysl',
      ],
      removed: { 'moje-2': '2026-12-02', x: 5 },
    });
    expect(s.lines.map((l) => l.id)).toEqual(['moje-1', 'moje-4']);
    expect(s.lines[0].name).toBe('Dobrá');
    // neplatný tah variantu zkrátí
    expect(s.lines[1].moves).toEqual(m('e4 e5'));
    expect(s.removed).toEqual({ 'moje-2': '2026-12-02' });
  });

  it('převod pro trenažér: poznámka po posledním tahu, repertoár „Moje varianty“', () => {
    const { store, line } = addLine(EMPTY, { name: 'Moje', side: 'b', moves: m('e4 c5 Nf3 d6'), note: 'Najdorf až příště' }, 1, '2026-12-19');
    expect(toRepLine(line)).toEqual({ id: line.id, opening: 'Moje', side: 'b', moves: m('e4 c5 Nf3 d6'), comments: { 3: 'Najdorf až příště' } });
    const rep = customRepertoire(store.lines);
    expect(rep.id).toBe('moje');
    expect(rep.name).toBe('Moje varianty');
    expect(rep.lines).toHaveLength(1);
  });
});

describe('vlastní varianty a odchylky z partií', () => {
  const latvian = 'e2e4 e7e5 g1f3 f7f5 f3e5 d8f6';
  const store = addLine(EMPTY, { name: 'Lotyšský gambit', side: 'w', moves: m('e4 e5 Nf3 f5 Nxe5') }, 1, '2026-12-19').store;
  const custom = customRepertoire(store.lines);

  it('odchylka soupeře nese barvu a tahy pro editor', () => {
    const [d] = repertoireDeviations([game('w', latvian)], REPERTOIRES).filter((x) => x.who === 'opp');
    expect(d).toMatchObject({ played: 'f5', side: 'w', uci: m('e2e4 e7e5 g1f3 f7f5') });
    expect(editorLink({ uci: d.uci, side: d.side, from: 'odchylka' })).toBe('#/trenink/repertoar/nova?tahy=e2e4.e7e5.g1f3.f7f5&barva=w&zdroj=odchylka');
  });

  it('partie podle vlastní varianty už odchylka není', () => {
    expect(repertoireDeviations([game('w', latvian)], [...REPERTOIRES, custom])).toEqual([]);
    // kdo se z vlastní varianty odchýlí, toho odkážeme do Mých variant
    const [me] = repertoireDeviations([game('w', 'e2e4 e7e5 g1f3 f7f5 e4f5 e5e4')], [...REPERTOIRES, custom]);
    expect(me).toMatchObject({ who: 'me', played: 'exf5', expected: ['Jxe5'], rep: 'moje', opening: 'Lotyšský gambit' });
  });

  it('vlastní varianty za obě barvy v jednom repertoáru se nepletou', () => {
    const both = addLine(store, { name: 'Sicilská', side: 'b', moves: m('e4 c5 Nf3 d6 d4 cxd4') }, 2, '2026-12-19').store;
    const rep = customRepertoire(both.lines);
    // černá partie podle mé sicilské: bez odchylky; bílou variantu to neovlivní
    expect(repertoireDeviations([game('b', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4')], [rep])).toEqual([]);
    const [d] = repertoireDeviations([game('b', 'e2e4 c7c5 g1f3 b8c6')], [rep]);
    expect(d).toMatchObject({ who: 'me', played: 'Jc6', expected: ['d6'], side: 'b' });
    // bílá partie se porovnává jen s bílou variantou (1.e4 e5 …): sicilská soupeře je jeho odchylka, ne moje černá varianta
    const [w] = repertoireDeviations([game('w', 'e2e4 c7c5 g1f3 d7d6')], [rep]);
    expect(w).toMatchObject({ who: 'opp', played: 'c5', expected: ['e5'], side: 'w', opening: 'Lotyšský gambit' });
    // bez bílé varianty repertoár bílému nic neříká
    expect(repertoireDeviations([game('w', 'e2e4 c7c5 g1f3 d7d6')], [customRepertoire(both.lines.filter((l) => l.side === 'b'))])).toEqual([]);
  });

  it('activeRepertoires: učené repertoáry + vždy vlastní varianty', () => {
    const none = customRepertoire([]);
    expect(activeRepertoires(REPERTOIRES, none, {})).toBe(REPERTOIRES);
    expect(activeRepertoires(REPERTOIRES, none, { 'londyn-d5': { box: 1 } }).map((r) => r.id)).toEqual(['londyn']);
    expect(activeRepertoires(REPERTOIRES, custom, { 'londyn-d5': { box: 1 } }).map((r) => r.id)).toEqual(['londyn', 'moje']);
    expect(activeRepertoires(REPERTOIRES, custom, {}).map((r) => r.id)).toEqual(['moje']);
  });

  it('vestavěné varianty mají barvu svého repertoáru', () => {
    for (const r of REPERTOIRES) for (const l of r.lines) expect(l.side, l.id).toBe(r.side);
  });
});

describe('odkaz do editoru varianty', () => {
  it('tam a zpět', () => {
    const link = editorLink({ uci: m('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6'), side: 'b', len: 4, from: 'partie' });
    expect(link).toBe('#/trenink/repertoar/nova?tahy=e2e4.e7e5.g1f3.b8c6.f1b5.a7a6&barva=b&delka=4&zdroj=partie');
    expect(readEditorQuery(link.slice(1))).toEqual({ moves: m('e4 e5 Nf3 Nc6 Bb5 a6'), side: 'b', len: 4, from: 'partie' });
  });
  it('snese prázdný a poškozený dotaz', () => {
    expect(readEditorQuery('/trenink/repertoar/nova')).toEqual({ moves: [], side: null, len: 0, from: '' });
    expect(readEditorQuery('/trenink/repertoar/nova?tahy=e2e4.xx.e7e5&barva=z&delka=99&zdroj=jinde')).toEqual({ moves: m('e4 e5'), side: null, len: 2, from: '' });
    expect(readEditorQuery('/trenink/repertoar/nova?tahy=e2e4.e2e4.e7e5&delka=0')).toMatchObject({ moves: ['e4'], len: 1 });
  });
  it('openingCut: asi 6 tahů a končí mým tahem', () => {
    expect(openingCut('w', 40)).toBe(11);
    expect(openingCut('b', 40)).toBe(12);
    expect(openingCut('w', 8)).toBe(7);
    expect(openingCut('b', 7)).toBe(6);
    expect(openingCut('b', 1)).toBe(1);
  });
});

describe('synchronizace vlastních variant', () => {
  const merge = (a: unknown, b: unknown) => JSON.parse(mergeValue('sachmat.repCustom', JSON.stringify(a), JSON.stringify(b)));
  const line = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, side: 'w', moves: m('e4 e5 Nf3'), created: '2026-12-10', at: 10, ...extra });

  it('sjednotí varianty z obou zařízení podle id, pořadí podle přidání', () => {
    const a = { lines: [line('moje-b', { created: '2026-12-12' }), line('moje-a')], removed: {} };
    const b = { lines: [line('moje-a'), line('moje-c', { created: '2026-12-11' })], removed: {} };
    expect(merge(a, b).lines.map((l: { id: string }) => l.id)).toEqual(['moje-a', 'moje-c', 'moje-b']);
    expect(merge(b, a)).toEqual(merge(a, b));
  });

  it('u stejné varianty platí později upravená (přejmenování)', () => {
    const a = { lines: [line('moje-a', { name: 'Staré jméno', at: 10 })], removed: {} };
    const b = { lines: [line('moje-a', { name: 'Nové jméno', at: 20 })], removed: {} };
    expect(merge(a, b).lines[0].name).toBe('Nové jméno');
    expect(merge(b, a).lines[0].name).toBe('Nové jméno');
  });

  it('smazaná varianta se z druhého zařízení nevrátí', () => {
    const a = { lines: [line('moje-b')], removed: { 'moje-a': '2026-12-15' } };
    const b = { lines: [line('moje-a'), line('moje-b')], removed: { 'moje-x': '2026-12-01' } };
    for (const out of [merge(a, b), merge(b, a)]) {
      expect(out.lines.map((l: { id: string }) => l.id)).toEqual(['moje-b']);
      expect(out.removed).toEqual({ 'moje-a': '2026-12-15', 'moje-x': '2026-12-01' });
    }
    // sloučený výsledek projde i čtením v aplikaci
    expect(readStore(merge(a, b)).lines.map((l) => l.id)).toEqual(['moje-b']);
  });

  it('nečekaný tvar dat nevyhodí chybu', () => {
    const good = { lines: [line('moje-a')], removed: {} };
    expect(merge(good, { lines: 'x', removed: 5 }).lines).toHaveLength(1);
    expect(merge({ lines: [null, 5, { id: 7 }] }, good).lines).toHaveLength(1);
    expect(mergeValue('sachmat.repCustom', '[]', JSON.stringify(good))).toBe(JSON.stringify(good));
  });

  it('postup opakování vlastních variant se slučuje stejně jako u vestavěných', () => {
    const out = JSON.parse(mergeValue('sachmat.rep', JSON.stringify({ 'moje-a': { box: 1, due: '2026-12-20' } }), JSON.stringify({ 'moje-a': { box: 3, due: '2026-12-25' } })));
    expect(out['moje-a']).toEqual({ box: 3, due: '2026-12-25' });
  });
});
