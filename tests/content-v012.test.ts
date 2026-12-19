// v0.12: revize obsahu – názvy zahájení česky, přesné zápisy variant (šach/mat), nové pojmy,
// odkazy lekcí do knížky a jednotná terminologie.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { czechOpeningName } from '../src/lib/openings';
import { BOOK } from '../src/content/book';
import { QUIZZES } from '../src/content/quizzes';
import { GLOSSARY } from '../src/content/glossary';
import { LESSONS } from '../src/content/curriculum';
import { threatQuiz } from '../src/lib/why';
import { socraticSteps } from '../src/lib/socratic';

const strip = (s: string) => s.replace(/[!?]/g, '');

/** Přehraje variantu a ověří, že zapsané přípony + a # odpovídají skutečnosti. */
function replayExact(tag: string, fen: string | undefined, moves: string[] | undefined, line: string[]): Chess {
  const c = fen ? new Chess(fen) : new Chess();
  for (const m of moves ?? []) c.move(m);
  for (const m of line) {
    const r = c.move(m);
    expect(r.san, `${tag}: ${m}`).toBe(strip(m));
  }
  return c;
}

describe('v0.12: názvy zahájení česky', () => {
  const d = JSON.parse(readFileSync('public/data/openings.json', 'utf8')) as Record<string, string>;
  const names = [...new Set(Object.values(d).map((v) => v.split('|')[1]))];
  const EN = /\b(Opening|Defense|Variation|Attack|Line|Game|System|Accepted|Declined|King's|Queen's|Knight|Bishop|Pawn)\b/;

  it('anglických zbytků je pod 3 %', () => {
    const left = names.filter((n) => EN.test(czechOpeningName(n)));
    expect(names.length).toBeGreaterThan(3000);
    expect(left.length / names.length, left.slice(0, 10).join(' | ')).toBeLessThan(0.03);
  });
  it('běžné rodiny a vzory', () => {
    expect(czechOpeningName("King's Pawn Opening")).toBe('Hra královským pěšcem');
    expect(czechOpeningName("King's Knight Opening: Normal Variation")).toBe('Hra královského jezdce: hlavní varianta');
    expect(czechOpeningName('Grob Opening')).toBe('Grobovo zahájení');
    expect(czechOpeningName('Benkův gambit Accepted: Dlugy Variation')).toBe('Přijatý Benkův gambit: varianta Dlugy');
    expect(czechOpeningName('Sicilská obrana: Smith-Morra Gambit Declined')).toBe('Sicilská obrana: odmítnutý Smith-Morrův gambit');
    expect(czechOpeningName('Španělská hra: Steinitz Defense Deferred')).toBe('Španělská hra: odložená Steinitzova obrana');
    expect(czechOpeningName('Odmítnutý dámský gambit: Albin Countergambit, Bf5 Line')).toBe('Odmítnutý dámský gambit: Albinův protigambit, varianta Sf5');
    // české názvy zůstávají beze změny
    expect(czechOpeningName('Hra dámským pěšcem')).toBe('Hra dámským pěšcem');
    expect(czechOpeningName('Ruská hra (Petrovova obrana): Classical Attack')).toBe('Ruská hra (Petrovova obrana): klasický útok');
  });
});

describe('v0.12: zápisy variant v knížce a kvízech', () => {
  it('diagramy: přípony + a # sedí a varianta končící # je mat', () => {
    for (const ch of BOOK)
      ch.blocks.forEach((b, i) => {
        if (b.t !== 'board') return;
        const c = replayExact(`${ch.id}#${i}`, b.fen, b.moves, b.line ?? []);
        if ((b.line ?? []).at(-1)?.endsWith('#')) expect(c.isCheckmate()).toBe(true);
      });
  });
  it('kvízy: řešení mají přesný zápis včetně matu', () => {
    for (const [id, blocks] of Object.entries(QUIZZES))
      blocks.forEach((b, i) => {
        if (b.t !== 'quiz') return;
        const c = replayExact(`kvíz ${id}#${i}`, b.fen, b.moves, b.solution);
        if (b.solution.at(-1)!.endsWith('#')) expect(c.isCheckmate()).toBe(true);
      });
  });
  it('ukázky lekcí: přesný zápis', () => {
    for (const l of LESSONS) replayExact(`lekce ${l.id}`, l.example.fen, [], l.example.moves);
  });
});

describe('v0.12: trenérovy věty', () => {
  it('hrozba matu je česky a v české notaci', () => {
    const q = threatQuiz('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'h5f7')!;
    expect(q.text).toContain('matem');
    expect(q.text).toContain('Dxf7#');
    expect(q.text).not.toMatch(/Q/);
  });
  it('hrozba bez braní má správný pád', () => {
    const q = threatQuiz('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2', 'd1h5')!;
    expect(q.text).toBe('Soupeř hrozí tahem dámy na h5 napadnout pěšce na e5.');
  });
  it('sokratovská nápověda používá 4. pád', () => {
    const steps = socraticSteps('r2q1rk1/pp2bppp/2pp1n2/6B1/7Q/3B4/PPP2PPP/R4RK1 w - - 0 1', 'g5f6');
    expect(steps[0].why).toBe('Vyplatí se brát jezdce na f6.');
  });
});

describe('v0.12: nové pojmy, odkazy lekcí a terminologie', () => {
  it('slovníček má nové pojmy a sjednocené názvy', () => {
    const ids = new Set(GLOSSARY.map((t) => t.id));
    for (const id of ['okenko', 'pevnost', 'profylaxe', 'kvalita', 'baterie', 'tichy-tah', 'klicova-pole', 'prulom', 'vzdaleny-volny-pesec', 'chycena-figura', 'desperado', 'preruseni', 'uvolneni-pole'])
      expect(ids.has(id), id).toBe(true);
    const term = (id: string) => GLOSSARY.find((t) => t.id === id)!.term;
    expect(term('predsunuta-zakladna')).toBe('opěrný bod');
    expect(term('dvojity-utok')).toBe('dvojí úder');
    expect(term('mat-na-posledni-rade')).toBe('mat na základní řadě');
    expect(term('velka-rosada')).toBe('dlouhá rošáda');
    expect(term('slon-v-pasti')).toBe('sloní past');
    expect(GLOSSARY.find((t) => t.id === 'vidlicka')!.def).toMatch(/každá figura/);
  });
  it('lekce odkazují na kapitolu, která téma opravdu obsahuje', () => {
    const text = (id: string) => JSON.stringify(BOOK.find((c) => c.id === id)).toLowerCase();
    const want: Record<string, string> = {
      mezitah: 'mezitah',
      'tichy-tah': 'tichý tah',
      'odtazeny-utok': 'odtažený útok',
      'odlakani-vlakani': 'odlákání',
      'obracena-vazba-rentgen': 'rentgen',
      'realizace-vyhody': 'vyměňuj figury',
    };
    for (const [lesson, word] of Object.entries(want)) {
      const l = LESSONS.find((x) => x.id === lesson)!;
      expect(text(l.read!.chapter), `${lesson} → ${l.read!.chapter}`).toContain(word);
    }
  });
  it('„Myšlenkový postup“ má postup jako číslovaný seznam', () => {
    const l = LESSONS.find((x) => x.id === 'myslenkovy-postup')!;
    const paras = l.text.split(/\n\s*\n/);
    expect(paras.some((p) => p.split('\n').length === 4 && p.split('\n').every((line, i) => line.startsWith(`${i + 1}. `)))).toBe(true);
  });
  it('v textech nezůstaly opuštěné varianty pojmů', () => {
    const files = ['book', 'book-extra', 'book-extra2', 'book-extra3', 'curriculum', 'quizzes', 'plans', 'typical', 'games', 'repertoire', 'themes', 'endgames'];
    const banned = /řetězc|různostrann|menšinov|odtažn[ýáéí]|[Dd]vojit\w* šach|[Dd]vojit\w* útok|přiláká|[Uu]dušený mat|zadní řad|slon v pasti|Carlsbad|ve Španělské/;
    for (const f of files) {
      const src = readFileSync(`src/content/${f}.ts`, 'utf8')
        .split('\n')
        .filter((line) => !/^\s*\/\//.test(line) && !/^\s*id: /.test(line));
      const hit = src.find((line) => banned.test(line));
      expect(hit, `${f}: ${hit?.trim().slice(0, 80)}`).toBeUndefined();
    }
  });
  it('kvízy většinou netestují stejný diagram, jaký je v kapitole', () => {
    const key = (fen?: string, moves?: string[]) => {
      const c = fen ? new Chess(fen) : new Chess();
      for (const m of moves ?? []) c.move(m);
      return c.fen().split(' ').slice(0, 2).join(' ');
    };
    let same = 0;
    let total = 0;
    for (const [id, blocks] of Object.entries(QUIZZES)) {
      const ch = BOOK.find((c) => c.id === id)!;
      const diagrams = new Set(ch.blocks.flatMap((b) => (b.t === 'board' ? [key(b.fen, b.moves)] : [])));
      for (const b of blocks) {
        if ((b.t !== 'quiz' && b.t !== 'choice') || !(b.fen || b.moves)) continue;
        total++;
        if (diagrams.has(key(b.fen, b.moves))) same++;
      }
    }
    expect(total).toBeGreaterThan(40);
    expect(same / total).toBeLessThan(0.25);
  });
  it('hrozby popsané v nových otázkách platí', () => {
    const after = (moves: string[], fen?: string) => {
      const c = fen ? new Chess(fen) : new Chess();
      for (const m of moves) c.move(m);
      return c;
    };
    // Budapešťský gambit: axb4?? i h3?? dovolí Jd3 mat
    const bud = ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5'];
    expect(after([...bud, 'axb4', 'Nd3#']).isCheckmate()).toBe(true);
    expect(after([...bud, 'h3', 'Nd3#']).isCheckmate()).toBe(true);
    // útok na f2: Jf3?? i d3?? dovolí Dxf2 mat
    const f2 = ['e4', 'e5', 'Bc4', 'Bc5', 'Nc3', 'Qh4'];
    expect(after([...f2, 'Nf3', 'Qxf2#']).isCheckmate()).toBe(true);
    expect(after([...f2, 'd3', 'Qxf2#']).isCheckmate()).toBe(true);
    expect(after([...f2, 'Qe2', 'Qxf2+']).isCheckmate()).toBe(false);
    // „Co bílý hrozí?“: Dxg7 mat
    expect(after(['Qxg7#'], 'r2q1rk1/pp2bppp/2n1p3/8/2P3Q1/4PN2/PB3PPP/R4RK1 w - - 0 1').isCheckmate()).toBe(true);
    // dvojšach Réti–Tartakower
    expect(after(['Bg5+', 'Ke8', 'Rd8#'], 'rnbk1b1r/pp3ppp/2p5/4q3/4n3/8/PPPB1PPP/2KR1BNR w - - 0 10').isCheckmate()).toBe(true);
  });
});
