// „Jak častá je tahle chyba u hráčů tvé úrovně?“ – volba ratingu, zaokrouhlení a věty (src/lib/humanShare.ts).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  SHARE_ELO_MIN,
  SHARE_ELO_MAX,
  SHARE_DOWNLOAD_MB,
  shareLevel,
  roundShare,
  shareText,
  shareKind,
  humanShare,
  sansToUci,
} from '../src/lib/humanShare';
import { ELO_MIN, ELO_MAX } from '../src/lib/maiaCodec';
import { MAIA_DOWNLOAD_MB } from '../src/lib/maia';
import { cz } from '../src/lib/chessutil';

describe('rating pro síť', () => {
  it('konstanty sedí s kódem Maii (soubor ho záměrně neimportuje)', () => {
    expect(SHARE_ELO_MIN).toBe(ELO_MIN);
    expect(SHARE_ELO_MAX).toBe(ELO_MAX);
    expect(SHARE_DOWNLOAD_MB).toBe(MAIA_DOWNLOAD_MB);
  });

  it('zaokrouhlí na stovky a mluví o „tvé úrovni“', () => {
    expect(shareLevel(1180)).toMatchObject({ elo: 1200, who: 'hráčů tvé úrovně' });
    expect(shareLevel(1249).elo).toBe(1200);
    expect(shareLevel(1250).elo).toBe(1300);
    expect(shareLevel(1180).note).toContain('kolem 1200');
    expect(shareLevel(600).who).toBe('hráčů tvé úrovně');
    expect(shareLevel(2600).who).toBe('hráčů tvé úrovně');
  });

  it('mimo rozsah sítě vezme kraj a nepředstírá, že jde o hráčovu úroveň', () => {
    expect(shareLevel(400)).toMatchObject({ elo: 600, who: 'hráčů s ratingem kolem 600' });
    expect(shareLevel(540).elo).toBe(600);
    expect(shareLevel(540).who).not.toContain('tvé úrovně');
    expect(shareLevel(560).who).toBe('hráčů tvé úrovně'); // zaokrouhlí se na 600
    expect(shareLevel(2900)).toMatchObject({ elo: 2600, who: 'hráčů s ratingem kolem 2600' });
    expect(shareLevel(NaN).elo).toBe(1500);
    expect(shareLevel(400).note).toContain('Blíž k tvé úrovni');
  });

  it('když aplikace hráčovu sílu ještě nezná, řekne to', () => {
    const l = shareLevel(1100, false);
    expect(l.elo).toBe(1100);
    expect(l.who).toBe('hráčů s ratingem kolem 1100');
    expect(l.note).toContain('zatím neznám');
  });
});

describe('zaokrouhlení podílu', () => {
  it('pod 1 % → „méně než 1 %“, do 10 % celá procenta, výš po pěti, nad 95 % → „přes 95 %“', () => {
    expect(roundShare(0)).toBe(0);
    expect(roundShare(0.004)).toBe(0);
    expect(roundShare(NaN)).toBe(0);
    expect(roundShare(0.01)).toBe(1);
    expect(roundShare(0.014)).toBe(1);
    expect(roundShare(0.034)).toBe(3);
    expect(roundShare(0.094)).toBe(9);
    expect(roundShare(0.096)).toBe(10);
    expect(roundShare(0.12)).toBe(10);
    expect(roundShare(0.13)).toBe(15);
    expect(roundShare(0.28)).toBe(30);
    expect(roundShare(0.41)).toBe(40);
    expect(roundShare(0.43)).toBe(45);
    expect(roundShare(0.94)).toBe(95);
    expect(roundShare(0.95)).toBe(95);
    expect(roundShare(0.96)).toBe(100);
    expect(roundShare(1)).toBe(100);
    // výsledek je vždy jedna z „vyslovitelných“ hodnot
    for (let p = 0; p <= 1; p += 0.001) {
      const r = roundShare(p);
      expect(r === 0 || (r >= 1 && r <= 9) || (r >= 10 && r <= 100 && r % 5 === 0), `${p} → ${r}`).toBe(true);
    }
    expect(shareText(0)).toBe('méně než 1 %');
    expect(shareText(3)).toBe('asi 3 %');
    expect(shareText(40)).toBe('asi 40 %');
    expect(shareText(100)).toBe('přes 95 %');
  });

  it('pásma: těžké místo od 40 %, častá chyba od 20 %, občasná od 10 %, jinak neobvyklá', () => {
    expect(shareKind(95)).toBe('hard');
    expect(shareKind(40)).toBe('hard');
    expect(shareKind(35)).toBe('common');
    expect(shareKind(20)).toBe('common');
    expect(shareKind(15)).toBe('occasional');
    expect(shareKind(10)).toBe('occasional');
    expect(shareKind(9)).toBe('rare');
    expect(shareKind(0)).toBe('rare');
  });
});

describe('věta k chybě', () => {
  const best = { uci: 'g8f6', san: 'Jf6' };

  it('častý tah = těžké místo; k tomu, kolik hráčů najde nejlepší tah', () => {
    const r = humanShare({ f6d5: 0.41, g8f6: 0.28, a7a6: 0.31 }, 'f6d5', best)!;
    expect(r).toMatchObject({ kind: 'hard', played: 40, best: 30 });
    expect(r.text).toBe('Tenhle tah tu hraje asi 40 % hráčů tvé úrovně – těžké místo, stejně by táhl skoro každý druhý.');
    expect(r.bestText).toBe('Nejlepší tah Jf6 najde asi 30 %.');
    expect(humanShare({ f6d5: 0.77, g8f6: 0.14 }, 'f6d5', best)!.text).toContain('těžké místo, stejně by táhla většina z nich.');
    expect(humanShare({ f6d5: 0.77, g8f6: 0.14 }, 'f6d5', best)!.bestText).toBe('Nejlepší tah Jf6 najde jen asi 15 %.');
    expect(humanShare({ f6d5: 0.93 }, 'f6d5', null)!.text).toContain('stejně by táhl skoro každý.');
    expect(humanShare({ f6d5: 0.5 }, 'f6d5', null)!.text).toContain('stejně by táhl zhruba každý druhý.');
  });

  it('když nejlepší tah najde aspoň polovina, není to „těžké místo“, i když je chyba častá', () => {
    const r = humanShare({ f6d5: 0.42, g8f6: 0.55 }, 'f6d5', best)!;
    expect(r.kind).toBe('hard');
    expect(r.text).toBe('Tenhle tah tu hraje asi 40 % hráčů tvé úrovně – častá chyba, stejně by táhl skoro každý druhý.');
    expect(r.bestText).toBe('Nejlepší tah Jf6 najde asi 55 %.');
  });

  it('častá a občasná chyba', () => {
    expect(humanShare({ d2c3: 0.26, g8f6: 0.72 }, 'd2c3', best)!).toMatchObject({
      kind: 'common',
      text: 'Tenhle tah tu hraje asi 25 % hráčů tvé úrovně – častá chyba, stejně by táhl zhruba každý čtvrtý.',
      bestText: 'Nejlepší tah Jf6 tu najde většina z nich (asi 70 %).',
    });
    expect(humanShare({ d2c3: 0.33 }, 'd2c3', null)!.text).toContain('zhruba každý třetí');
    expect(humanShare({ d2c3: 0.2 }, 'd2c3', null)!.text).toContain('zhruba každý pátý');
    expect(humanShare({ d2c3: 0.12 }, 'd2c3', null)!).toMatchObject({
      kind: 'occasional',
      text: 'Tenhle tah tu hraje asi 10 % hráčů tvé úrovně – občas se to stane, ale typická chyba to není.',
      bestText: null,
    });
  });

  it('vzácný tah: nepozornost – ledaže ani nejlepší tah skoro nikdo nenajde', () => {
    const easy = humanShare({ d8d7: 0.03, g8f6: 0.8 }, 'd8d7', best)!;
    expect(easy.kind).toBe('rare');
    expect(easy.text).toBe('Tenhle tah tu hraje jen asi 3 % hráčů tvé úrovně – nešlo o těžkou pozici, spíš o nepozornost.');
    expect(easy.bestText).toBe('Nejlepší tah Jf6 tu najde většina z nich (asi 80 %).');

    const hardToo = humanShare({ d8d7: 0.03, g8f6: 0.08 }, 'd8d7', best)!;
    expect(hardToo.text).toBe('Tenhle tah tu hraje jen asi 3 % hráčů tvé úrovně – neobvyklá chyba, i když snadné to tu nebylo.');
    expect(hardToo.bestText).toBe('Nejlepší tah Jf6 najde jen asi 8 %.');

    const unknown = humanShare({ d8d7: 0.03, g8f6: 0.3 }, 'd8d7', best)!;
    expect(unknown.text).toContain('neobvyklá chyba, spíš nepozornost než těžká pozice.');
    expect(humanShare({ d8d7: 0.03 }, 'd8d7', null)!.text).toContain('spíš nepozornost než těžká pozice.');

    const never = humanShare({ d8d7: 0.002, g8f6: 0.011 }, 'd8d7', best)!;
    expect(never.played).toBe(0);
    expect(never.text).toBe('Tenhle tah tu hraje méně než 1 % hráčů tvé úrovně – neobvyklá chyba, i když snadné to tu nebylo.');
    expect(never.bestText).toBe('Nejlepší tah Jf6 tu nehraje skoro nikdo (asi 1 %).');
    expect(humanShare({ d8d7: 0.3, g8f6: 0.001 }, 'd8d7', best)!.bestText).toBe('Nejlepší tah Jf6 tu nehraje skoro nikdo (méně než 1 %).');
  });

  it('nejlepší tah, který rozbor nezná nebo v pozici není legální, se vynechá; neznámý zahraný tah → nic', () => {
    const probs = { f6d5: 0.41, a7a6: 0.59 };
    expect(humanShare(probs, 'f6d5', best)!.bestText).toBeNull();
    expect(humanShare(probs, 'f6d5', best)!.best).toBeNull();
    expect(humanShare(probs, 'f6d5', { uci: null, san: null })!.bestText).toBeNull();
    expect(humanShare(probs, 'f6d5', { uci: 'a7a6', san: null })!.bestText).toBeNull();
    expect(humanShare(probs, 'f6d5', { uci: 'f6d5', san: 'Jxd5' })!.bestText).toBeNull();
    expect(humanShare(probs, 'f6d5', null)!.bestText).toBeNull();
    expect(humanShare(probs, 'h7h5', best)).toBeNull();
    expect(humanShare({}, 'f6d5', best)).toBeNull();
    expect(humanShare({ f6d5: NaN }, 'f6d5', best)).toBeNull();
  });

  it('věta mluví o tom, o kom se počítalo, a nikdy neuvádí přesná procenta', () => {
    const who = shareLevel(400).who;
    expect(humanShare({ f6d5: 0.41 }, 'f6d5', null, who)!.text).toBe(
      'Tenhle tah tu hraje asi 40 % hráčů s ratingem kolem 600 – těžké místo, stejně by táhl skoro každý druhý.',
    );
    for (let p = 0; p <= 1; p += 0.013)
      for (let b = 0; b <= 1 - p; b += 0.017) {
        const r = humanShare({ a: p, b }, 'a', { uci: 'b', san: 'Jf6' })!;
        const all = `${r.text} ${r.bestText ?? ''}`;
        expect(all).not.toMatch(/\d[.,]\d/);
        for (const m of all.matchAll(/(\p{L}+) (\d+) %/gu)) expect(['asi', 'než', 'přes'], all).toContain(m[1]);
        expect([...all.matchAll(/\d+ %/g)].length, all).toBe([...all.matchAll(/\p{L}+ \d+ %/gu)].length);
      }
  });
});

describe('zápis v české notaci → tahy UCI', () => {
  it('přehraje partii s rošádou, braním, proměnou a šachem', () => {
    const c = new Chess();
    const line = 'e4 d5 exd5 Nf6 Bb5+ c6 dxc6 Qb6 cxb7+ Qxb5 bxa8=N Qe5+ Ne2 Bg4 O-O e6 d4 Bd6';
    const uci: string[] = [];
    const sans: string[] = [];
    for (const san of line.split(' ')) {
      const m = c.move(san);
      uci.push(m.from + m.to + (m.promotion ?? ''));
      sans.push(cz(m.san));
    }
    expect(sans).toContain('bxa8=J');
    expect(sans).toContain('Sb5+');
    expect(sansToUci(new Chess().fen(), sans)).toEqual(uci);
    // jiná výchozí pozice (černý na tahu)
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1';
    expect(sansToUci(fen, ['O-O-O', 'Va7', 'Vd1+'])).toEqual(['e8c8', 'a1a7', 'd8d1']);
  });

  it('skončí u prvního tahu, který nejde zahrát; neplatná pozice → prázdný seznam', () => {
    expect(sansToUci(new Chess().fen(), ['e4', 'e5', 'Dxh7', 'Jf3'])).toEqual(['e2e4', 'e7e5']);
    expect(sansToUci('nesmysl', ['e4'])).toEqual([]);
    expect(sansToUci(new Chess().fen(), [])).toEqual([]);
  });
});
