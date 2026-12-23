// „Plány mistrů“: úlohy z mistrovských partií (src/content/masterPlans.ts, src/lib/masterPlans.ts).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { FAMOUS_GAMES } from '../src/content/games';
import { MASTER_PLANS } from '../src/content/masterPlans';
import { PLAN_GAMES } from '../src/content/planGames';
import { STRUCTURES } from '../src/content/structures';
import { classifyFen, STRUCTURE_IDS } from '../src/lib/structures';
import {
  planLine,
  cleanResults,
  recordAttempt,
  mergeResults,
  parseStructure,
  planQueue,
  pickNext,
  planProgress,
  moveLabel,
  PLAN_SOURCE_GAMES,
  isBookGame,
} from '../src/lib/masterPlans';
import { mergeValue } from '../src/lib/sync';

describe('úlohy Plány mistrů – data', () => {
  it('je jich 30–45, id jsou jedinečná a odkazují na existující partie', () => {
    expect(MASTER_PLANS.length).toBeGreaterThanOrEqual(30);
    expect(MASTER_PLANS.length).toBeLessThanOrEqual(45);
    expect(new Set(MASTER_PLANS.map((p) => p.id)).size).toBe(MASTER_PLANS.length);
    for (const p of MASTER_PLANS) {
      expect(PLAN_SOURCE_GAMES.some((g) => g.id === p.game), p.id).toBe(true);
      expect(p.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('partie jen pro úlohy: jedinečná id, zdroj, legální tahy a každá je v nějaké úloze', () => {
    const ids = PLAN_SOURCE_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of PLAN_GAMES) {
      expect(g.id).toMatch(/^[a-z0-9-]+$/);
      expect(g.lichessId, g.id).toMatch(/^[A-Za-z0-9]{8}$/);
      expect(isBookGame(g)).toBe(false);
      const c = new Chess();
      for (const m of g.moves) expect(() => c.move(m), `${g.id}: ${m}`).not.toThrow();
      // remíza nebo vzdání, ne mat zapsaný jako výhra druhé strany
      if (c.isCheckmate()) expect(g.result).toBe(c.turn() === 'w' ? '0-1' : '1-0');
      expect(MASTER_PLANS.some((p) => p.game === g.id), g.id).toBe(true);
    }
    for (const g of FAMOUS_GAMES) expect(isBookGame(g)).toBe(true);
  });

  it('každé pokračování se dá přehrát z výchozí pozice a všechny tahy jsou legální', () => {
    for (const p of MASTER_PLANS) {
      const game = PLAN_SOURCE_GAMES.find((g) => g.id === p.game)!;
      // výchozí pozice z partie
      const c = new Chess();
      for (const m of game.moves.slice(0, p.ply)) expect(() => c.move(m), `${p.id}: ${m}`).not.toThrow();
      const line = planLine(p);
      expect(line.fen).toBe(c.fen());
      // pokračování znovu z FEN (nezávisle na planLine)
      const d = new Chess(line.fen);
      for (const san of line.sans) expect(() => d.move(san), `${p.id}: ${san}`).not.toThrow();
      expect(d.fen()).toBe(line.fens.at(-1));
      // 6–12 tahů (12–24 půltahů nebo kratší do konce partie)
      expect(p.length, p.id).toBeGreaterThanOrEqual(8);
      expect(p.length, p.id).toBeLessThanOrEqual(24);
      expect(line.sans).toEqual(game.moves.slice(p.ply, p.ply + p.length));
    }
  });

  it('klíčové tahy plánu jsou v pokračování a plán začíná prvním z nich nebo brzy po něm', () => {
    for (const p of MASTER_PLANS) {
      const line = planLine(p);
      expect(p.key.length, p.id).toBeGreaterThanOrEqual(2);
      // klíčové tahy hraje strana, za kterou hráč vybírá plán, a jdou v uvedeném pořadí
      let from = 0;
      for (const k of p.key) {
        const i = line.sans.findIndex((s, j) => j >= from && s === k && j % 2 === 0);
        expect(i, `${p.id}: tah ${k} chybí v ${line.sans.join(' ')}`).toBeGreaterThanOrEqual(0);
        from = i + 1;
      }
      // hned první tah partie patří k plánu
      expect(p.key[0], p.id).toBe(line.sans[0]);
    }
  });

  it('první tahy plánů pro kontrolu motorem: legální, různé, u správného plánu první tah partie', () => {
    for (const p of MASTER_PLANS.filter((x) => x.options.some((o) => o.first))) {
      const line = planLine(p);
      const firsts = p.options.map((o) => o.first);
      expect(firsts.every(Boolean), p.id).toBe(true);
      expect(new Set(firsts).size, p.id).toBe(3);
      for (const f of firsts) expect(() => new Chess(line.fen).move(f!), `${p.id}: ${f}`).not.toThrow();
      expect(p.options.find((o) => o.correct)!.first, p.id).toBe(line.sans[0]);
    }
  });

  it('tři možnosti, právě jedna správná, s vysvětlením; vysvětlení má 2–4 věty', () => {
    for (const p of MASTER_PLANS) {
      expect(p.options, p.id).toHaveLength(3);
      expect(p.options.filter((o) => o.correct), p.id).toHaveLength(1);
      for (const o of p.options) {
        expect(o.text.length, p.id).toBeGreaterThan(8);
        expect(o.why.length, p.id).toBeGreaterThan(30);
      }
      const sentences = p.explanation.split(/(?<=[.!?])\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])/).filter(Boolean);
      expect(sentences.length, `${p.id}: ${sentences.length} vět`).toBeGreaterThanOrEqual(2);
      expect(sentences.length, `${p.id}: ${sentences.length} vět`).toBeLessThanOrEqual(4);
      // texty jsou česky: žádné anglické značky figur v zápisu tahů (Nf3, Bb5, Qh3, Rb7)
      for (const t of [p.question, p.explanation, ...p.options.flatMap((o) => [o.text, o.why])])
        expect(t, p.id).not.toMatch(/\b[NBRQ]x?[a-h][1-8]/);
    }
  });

  it('správná možnost není pořád na stejném místě', () => {
    const at = new Set(MASTER_PLANS.map((p) => p.options.findIndex((o) => o.correct)));
    expect(at.size).toBe(3);
  });

  it('struktura úlohy odpovídá pěšcům: výchozí pozice nebo konec pokračování se tak rozpozná', () => {
    for (const p of MASTER_PLANS) {
      expect(STRUCTURE_IDS).toContain(p.structure);
      expect(STRUCTURES[p.structure]).toBeTruthy();
      const line = planLine(p);
      const ids = [classifyFen(line.fen)?.id, classifyFen(line.fens.at(-1)!)?.id];
      expect(ids, p.id).toContain(p.structure);
      // úloha se dá najít z přehledu struktur
      expect(STRUCTURES[p.structure].links.some((l) => l.href === `#/trenink/najdi-plan/${p.structure}`), p.id).toBe(true);
    }
  });

  it('každá struktura má úlohy a odkaz na ně; odkaz nikdy nevede na prázdný výběr', () => {
    for (const id of STRUCTURE_IDS) {
      const n = MASTER_PLANS.filter((p) => p.structure === id).length;
      expect(n, id).toBeGreaterThanOrEqual(1);
      for (const l of STRUCTURES[id].links.filter((x) => x.href.startsWith('#/trenink/najdi-plan/')))
        expect(l.href, id).toBe(`#/trenink/najdi-plan/${id}`);
    }
  });

  it('úroveň a strana na tahu', () => {
    for (const p of MASTER_PLANS) {
      expect([1, 2, 3]).toContain(p.level);
      const line = planLine(p);
      expect(line.side).toBe(p.ply % 2 === 0 ? 'w' : 'b');
      expect(line.firstMoveNo).toBe(Math.floor(p.ply / 2) + 1);
    }
  });
});

describe('úlohy Plány mistrů – logika', () => {
  it('popisek tahu', () => {
    expect(moveLabel(20, 'Vab1')).toBe('11. Vab1');
    expect(moveLabel(19, 'f5')).toBe('10… f5');
  });

  it('filtr struktury z adresy', () => {
    expect(parseStructure('iqp')).toBe('iqp');
    expect(parseStructure('nesmysl')).toBeNull();
    expect(parseStructure(undefined)).toBeNull();
  });

  it('fronta: od lehčích, filtr podle struktury', () => {
    const all = planQueue();
    expect(all).toHaveLength(MASTER_PLANS.length);
    for (let i = 1; i < all.length; i++) expect(all[i].level).toBeGreaterThanOrEqual(all[i - 1].level);
    const iqp = planQueue(MASTER_PLANS, 'iqp');
    expect(iqp.length).toBeGreaterThanOrEqual(3);
    expect(iqp.every((p) => p.structure === 'iqp')).toBe(true);
  });

  it('další úloha: nejdřív nedořešené, pak netrefené napoprvé, pak dokola', () => {
    const q = planQueue();
    let r = cleanResults({});
    expect(pickNext(q, r)).toBe(0);
    r = recordAttempt(r, q[0].id, true);
    expect(pickNext(q, r, 0)).toBe(1);
    r = recordAttempt(r, q[1].id, false);
    // všechno dořešené kromě posledních → nejdřív nedořešené
    for (const p of q.slice(2, -1)) r = recordAttempt(r, p.id, true);
    expect(pickNext(q, r, 0)).toBe(q.length - 1);
    r = recordAttempt(r, q.at(-1)!.id, true);
    // všechno dořešené: na řadě je ta, která nevyšla napoprvé
    expect(pickNext(q, r, 5)).toBe(1);
    r = recordAttempt(r, q[1].id, true);
    expect(pickNext(q, r, 5)).toBe(6);
    expect(pickNext([], r)).toBe(-1);
  });

  it('zápis pokusu a postup', () => {
    const q = planQueue();
    let r = recordAttempt({}, q[0].id, false);
    expect(r[q[0].id]).toEqual({ tries: 1, first: false, done: true });
    r = recordAttempt(r, q[0].id, true);
    expect(r[q[0].id]).toEqual({ tries: 2, first: true, done: true });
    r = recordAttempt(r, q[0].id, false);
    expect(r[q[0].id].first).toBe(true);
    r = recordAttempt(r, q[1].id, false);
    expect(planProgress(q, r)).toEqual({ total: q.length, done: 2, first: 1 });
  });

  it('poškozená data se vyčistí', () => {
    expect(cleanResults(null)).toEqual({});
    expect(cleanResults([1, 2])).toEqual({});
    expect(cleanResults({ a: 'x', b: { tries: '3', first: true } })).toEqual({ b: { tries: 3, first: true, done: true } });
  });

  it('synchronizace: výsledky ze dvou zařízení se sloučí', () => {
    const a = { x: { tries: 2, first: false, done: true }, y: { tries: 1, first: true, done: true } };
    const b = { x: { tries: 1, first: true, done: true }, z: { tries: 4, first: false, done: true } };
    const m = mergeResults(a, b);
    expect(m).toEqual({ x: { tries: 2, first: true, done: true }, y: a.y, z: b.z });
    expect(JSON.parse(mergeValue('sachmat.masterPlans', JSON.stringify(a), JSON.stringify(b)))).toEqual(m);
  });
});
