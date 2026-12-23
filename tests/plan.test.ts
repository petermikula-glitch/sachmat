// Typy přehlédnutí (Proč jsem to přehlédl?) a osobní denní plán.
import { describe, it, expect } from "vitest";
import { DIAG_MINUTES } from "../src/lib/courseutil";
import { mistakeKind } from "../src/lib/coach";
import type { Analysis, Score } from "../src/lib/engine";
import {
  buildPlan,
  dailyPlan,
  planProgress,
  weakestTheme,
  planBudget,
  needsProfile,
  gameMinutes,
  dayMinutes,
  pillarMinutes,
  deficits,
  shiftDay,
  BASE_WEIGHTS,
  OVER,
  type PlanInput,
  type RecentLog,
} from "../src/lib/plan";

function an(fen: string, pv: string[], score: Score): Analysis {
  return { fen, bestmove: pv[0] ?? null, lines: [{ score, pv, depth: 12 }] };
}

describe("mistakeKind", () => {
  it("vidlička jezdcem", () => {
    const fen = "4k3/8/8/8/3n4/8/7P/R3K3 w - - 0 1";
    expect(
      mistakeKind(
        fen,
        "h2h3",
        "a1a8",
        an("", ["d4c2"], { cp: -500 }),
        { cp: 0 },
        { cp: -500 },
      ),
    ).toBe("vidlicka");
  });
  it("mat na základní řadě", () => {
    const fen = "4r1k1/5ppp/8/8/8/8/P4PPP/6K1 w - - 0 1";
    expect(
      mistakeKind(
        fen,
        "a2a3",
        "h2h3",
        an("", ["e8e1"], { mate: -1 }),
        { cp: -50 },
        { mate: -1 },
      ),
    ).toBe("zakladni-rada");
  });
  it("dáma postavená pod pěšce", () => {
    const fen = "4k3/8/8/1p6/8/8/8/3QK3 w - - 0 1";
    expect(
      mistakeKind(
        fen,
        "d1a4",
        "d1d5",
        an("", ["b5a4"], { cp: -900 }),
        { cp: 900 },
        { cp: -900 },
      ),
    ).toBe("visici");
  });
  it("přehlédnutá vlastní taktika", () => {
    const fen = "4k3/8/8/3q4/8/2N5/7P/4K3 w - - 0 1";
    expect(
      mistakeKind(
        fen,
        "h2h3",
        "c3d5",
        an("", ["e8e7"], { cp: -800 }),
        { cp: 600 },
        { cp: -800 },
      ),
    ).toBe("prilezitost");
  });
  it("přehlédnutý vlastní mat", () => {
    const fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
    expect(
      mistakeKind(
        fen,
        "h2h3",
        "a1a8",
        an("", ["g8f8"], { cp: 400 }),
        { mate: 1 },
        { cp: 400 },
      ),
    ).toBe("prehlednuty-mat");
  });
  it("jinak strategická chyba", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(
      mistakeKind(
        fen,
        "g2g4",
        "e2e4",
        an("", ["e7e5"], { cp: -60 }),
        { cp: 30 },
        { cp: -60 },
      ),
    ).toBe("pozicni");
  });
});

const DATE = "2026-12-21";
const base: PlanInput = {
  dueMistakes: 0,
  themeStats: {},
  kinds: [],
  today: {
    puzzles: 0,
    games: 0,
    drills: 0,
    reading: 0,
    guard: 0,
    mistakesDone: 0,
  },
  nextChapter: { id: "zaklady", title: "Základy", minutes: 8 },
  puzzleRating: 1200,
  date: DATE,
  used: {},
};
const sum = (p: PlanInput) => buildPlan(p).reduce((a, s) => a + s.minutes, 0);
/** hráč s hrubými chybami z nepozornosti, většinou ve spěchu */
const HASTY: PlanInput = {
  ...base,
  dueMistakes: 7,
  kinds: [
    { kind: "visici", n: 6 },
    { kind: "pozicni", n: 6 },
    { kind: "vidlicka", n: 4 },
    { kind: "sach", n: 3 },
    { kind: "prilezitost", n: 2 },
  ],
  haste: { pct: 65, errors: 20 },
};
/** hráč, který chybuje hlavně strategicky */
const STRATEGIC: PlanInput = {
  ...base,
  dueMistakes: 3,
  kinds: [
    { kind: "pozicni", n: 20 },
    { kind: "visici", n: 3 },
    { kind: "prilezitost", n: 2 },
  ],
  lesson: { id: "slaba-pole", title: "Slabá pole", doneToday: false },
};
const NEW: PlanInput = {
  ...base,
  lesson: {
    id: "test",
    title: "Vstupní test",
    doneToday: false,
    diagnostic: true,
  },
};

describe("délka plánu (rozpočet)", () => {
  it("pevná volba platí, jak je", () => {
    expect(planBudget(30, {}, DATE)).toMatchObject({
      minutes: 30,
      auto: false,
      comeback: false,
    });
  });
  it("málo tréninkových dnů → 20 minut", () => {
    expect(planBudget("auto", {}, DATE).minutes).toBe(20);
    expect(
      planBudget(
        "auto",
        { "2026-12-20": 40, "2026-12-19": 40, "2026-12-18": 40 },
        DATE,
      ).minutes,
    ).toBe(20);
  });
  it("medián tréninkových dnů × 1,1, zaokrouhlený na 10/15/20/25/30/40", () => {
    const days = (ms: number[]) =>
      Object.fromEntries(ms.map((m, i) => [shiftDay(DATE, -1 - i), m]));
    // medián 17 → 18,7 → 20
    expect(planBudget("auto", days([12, 17, 17, 25, 30]), DATE)).toMatchObject({
      minutes: 20,
      auto: true,
      typical: 17,
    });
    // medián 12 → 13,2 → 15
    expect(planBudget("auto", days([10, 12, 12, 14]), DATE).minutes).toBe(15);
    // medián 28 → 30,8 → 30
    expect(planBudget("auto", days([28, 28, 28, 28, 2, 1]), DATE).minutes).toBe(
      30,
    );
    // hodně → nejvýš 40, málo → aspoň 10
    expect(planBudget("auto", days([70, 80, 90, 60]), DATE).minutes).toBe(40);
    expect(planBudget("auto", days([4, 5, 4, 6]), DATE).minutes).toBe(10);
    // dny starší než 14 dní a dnešek se nepočítají
    expect(
      planBudget(
        "auto",
        { ...days([28, 28, 28]), "2026-11-01": 28, [DATE]: 28 },
        DATE,
      ).minutes,
    ).toBe(20);
  });
  it("po třech dnech bez tréninku lehčí návrat (nejvýš 15 minut)", () => {
    const b = planBudget(
      "auto",
      {
        "2026-12-17": 30,
        "2026-12-16": 30,
        "2026-12-15": 30,
        "2026-12-14": 30,
        "2026-12-13": 30,
      },
      DATE,
    );
    expect(b.comeback).toBe(true);
    expect(b.minutes).toBe(15);
    // včera trénoval → žádný návrat
    expect(
      planBudget("auto", { "2026-12-18": 30, "2026-12-20": 2 }, DATE).comeback,
    ).toBe(false);
    expect(planBudget("auto", { "2026-12-18": 30 }, DATE).comeback).toBe(false);
  });
  it("minuty dne ze záznamu použití, partie a čtení ze statistik", () => {
    expect(
      dayMinutes(
        { ulohy: 8, strazce: 1, chyby: 5 },
        { puzzles: 8, games: 1, reading: 1 },
        15,
      ),
    ).toBe(6 + 3 + 4 + 15 + 5);
    // starší den bez záznamu použití: ze statistik
    expect(dayMinutes(undefined, { puzzles: 4, drills: 1, mistakes: 0 })).toBe(
      6,
    );
  });
  it("délka partie z vlastních partií, bez dat 15 minut", () => {
    expect(gameMinutes([])).toBe(15);
    const g = (avgMs: number) => ({ source: "hra", avgMs, moves: 30 });
    // 30 tahů × 16 s = 8 min × 1,25 + 2 = 12
    expect(gameMinutes([g(16_000), g(16_000), g(16_000)])).toBe(12);
    expect(gameMinutes([g(1000), g(1000), g(1000)])).toBe(8);
  });
});

describe("profil potřeb", () => {
  it("bez dat: cíle hráče – pozornost, pak propočet a taktika, pak strategie", () => {
    const n = needsProfile({ kinds: [] });
    expect(n.weights).toEqual(BASE_WEIGHTS);
    expect(n.order[0]).toBe("pozornost");
    expect(n.order.at(-1)).toBe("strategie");
  });
  it("hrubé chyby z nepozornosti ve spěchu → pozornost zřetelně nejvíc", () => {
    const n = needsProfile({ kinds: HASTY.kinds, haste: HASTY.haste });
    expect(n.order[0]).toBe("pozornost");
    expect(n.weights.pozornost).toBeGreaterThan(0.45);
    expect(n.reason.pozornost).toBe("6× nekrytá figura za 3 měsíce");
  });
  it("strategické chyby převažují → strategie", () => {
    const n = needsProfile({ kinds: STRATEGIC.kinds });
    expect(n.order[0]).toBe("strategie");
    expect(n.reason.strategie).toBe("20× strategická chyba za 3 měsíce");
  });
  it("chyby po rozmyslu → propočet nad výchozí vahou", () => {
    const n = needsProfile({
      kinds: [
        { kind: "visici", n: 5 },
        { kind: "prilezitost", n: 5 },
      ],
      haste: { pct: 10, errors: 10 },
    });
    expect(n.weights.propocet).toBeGreaterThan(BASE_WEIGHTS.propocet);
    expect(n.reason.propocet).toBe("90 % chyb až po rozmyslu");
  });
  it("málo chyb váží málo, váhy dávají dohromady 1", () => {
    const n = needsProfile({ kinds: [{ kind: "pozicni", n: 2 }] });
    expect(n.order[0]).toBe("pozornost");
    expect(Object.values(n.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(
      1,
      2,
    );
  });
});

describe("plán do rozpočtu", () => {
  it.each([10, 15, 20, 25, 30, 40, 45])(
    "rozpočet %i: součet nepřetáhne o víc než pár minut a sedí s celkem",
    (b) => {
      for (const p of [
        base,
        NEW,
        HASTY,
        STRATEGIC,
        { ...HASTY, recent: { [shiftDay(DATE, -1)]: { partie: 1 } } },
      ]) {
        const d = dailyPlan({ ...p, budget: b });
        expect(d.total).toBe(d.steps.reduce((a, s) => a + s.minutes, 0));
        // vstupní test se zkrátit nedá: při kratším rozpočtu je v plánu sám
        const floor = p === NEW ? Math.max(b, DIAG_MINUTES) : b;
        expect(d.total).toBeLessThanOrEqual(floor + OVER);
        // rozpočet se využije aspoň zhruba
        expect(d.total).toBeGreaterThanOrEqual(Math.min(b, 20) - 8);
        expect(new Set(d.steps.map((s) => s.id)).size).toBe(d.steps.length);
      }
    },
  );
  it("počet úloh a chyb roste s rozpočtem", () => {
    const goal = (b: number, id: string) =>
      buildPlan({
        ...HASTY,
        budget: b,
        recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
      }).find((s) => s.id === id)?.goal;
    expect([10, 20, 30].map((b) => goal(b, "chyby"))).toEqual([3, 5, 7]);
    expect([10, 20, 45].map((b) => goal(b, "ulohy"))).toEqual([5, 8, 12]);
  });
  it("nový hráč: vstupní test (čtvrt hodiny), pak už jen to, co se vejde", () => {
    const d = dailyPlan(NEW);
    // test zabere čtvrt hodiny (stejné číslo jako na obrazovce testu), zbytek se musí vejít do rozpočtu
    expect(d.steps[0].minutes).toBe(DIAG_MINUTES);
    expect(d.steps[0].why).toContain(`asi ${DIAG_MINUTES} minut`);
    expect(d.steps.map((s) => s.id)).toEqual(["lekce", "ulohy", "propocet"]);
    expect(d.steps[1].href).toBe("#/ulohy?filtr=pozornost");
    expect(d.steps[1].goal).toBe(5);
    expect(d.total).toBeLessThanOrEqual(20 + OVER);
    expect(d.summary).toMatch(
      /^Dnes ≈ \d+ min · nejdřív vstupní test, pak pozornost$/,
    );
    // krátký rozpočet: jen test, bez dalších kroků (dřív plán sliboval „≈ 8 min“ na test, který trvá dvakrát déle)
    const short = dailyPlan({ ...NEW, budget: 10 });
    expect(short.steps.map((s) => s.id)).toEqual(["lekce"]);
    expect(short.summary).toBe(`Dnes ≈ ${DIAG_MINUTES} min · vstupní test kurzu`);
    // lehký den po pauze: čtvrthodinový test se odloží, plán je bez něj a vejde se do rozpočtu
    const back = dailyPlan({ ...NEW, budget: 15, comeback: true });
    expect(back.steps.some((s) => s.href === "#/kurz/test")).toBe(false);
    expect(back.steps.length).toBeGreaterThan(0);
    expect(back.total).toBeLessThanOrEqual(15);
    expect(back.summary).toMatch(/^Návrat po pauze/);
  });
  it("pořadí: rozcvička → hlavní pilíř → druhý pilíř → partie → teorie", () => {
    const d = dailyPlan({ ...HASTY, budget: 45 });
    const pillars = d.steps.map((s) => s.pillar);
    expect(d.steps[0].id).toBe("chyby");
    expect(d.steps[1].id).toBe("ulohy");
    expect(pillars.indexOf("partie")).toBeGreaterThan(2);
    expect(pillars.lastIndexOf("teorie")).toBe(pillars.length - 1);
    expect(d.summary).toContain(
      "hlavně pozornost (6× nekrytá figura za 3 měsíce)",
    );
  });
  it("krok „Partie s trenérem“ jmenuje režim v odkazu (okno nové partie ho předvolí)", () => {
    const steps = [HASTY, NEW, base]
      .flatMap((p) => buildPlan({ ...p, budget: 45 }))
      .filter((s) => s.label === "Partie s trenérem");
    expect(steps.length).toBeGreaterThan(0);
    for (const s of steps) expect(s.href).toBe("#/hra?rezim=trener");
  });
  it("strategické chyby: hlavní krok je strategické cvičení, partie z typické pozice", () => {
    const d = dailyPlan({ ...STRATEGIC, budget: 30 });
    expect(d.main).toBe("strategie");
    expect(d.steps[1].pillar).toBe("strategie");
    expect([
      "#/trenink/najdi-plan",
      "#/trenink/plany",
      "#/trenink/hodnoceni",
    ]).toContain(d.steps[1].href);
    expect(d.steps.find((s) => s.id === "partie")?.href).toBe(
      "#/trenink/typicke",
    );
    expect(d.steps.find((s) => s.id === "lekce")).toBeTruthy();
  });
  it("bez chyb k opakování je rozcvička krátké cvičení pozornosti", () => {
    const s = buildPlan(base)[0];
    expect(s.id).toBe("rozcvicka");
    expect(["#/trenink/sken", "#/trenink/zmena"]).toContain(s.href);
    expect(s.minutes).toBeLessThanOrEqual(3);
  });
  it("splnění podle záznamu použití", () => {
    const s = buildPlan({ ...base, used: { sken: 1 } })[0];
    expect(s.href).toBe("#/trenink/sken");
    expect(s.done).toBe(s.goal);
  });
});

describe("partie, teorie a návrat", () => {
  const yesterday = shiftDay(DATE, -1);
  it("30+ minut: partie každý den; 20 minut: ob den; 10 minut: místo partie kontrola nanečisto", () => {
    const played = { [yesterday]: { partie: 1 } };
    expect(
      buildPlan({ ...HASTY, budget: 30, recent: played }).some(
        (s) => s.id === "partie",
      ),
    ).toBe(true);
    expect(
      buildPlan({ ...HASTY, budget: 20, recent: played }).some(
        (s) => s.id === "partie",
      ),
    ).toBe(false);
    expect(
      buildPlan({
        ...HASTY,
        budget: 20,
        recent: { [shiftDay(DATE, -2)]: { partie: 1 } },
      }).some((s) => s.id === "partie"),
    ).toBe(true);
    const short = buildPlan({
      ...base,
      dueMistakes: 3,
      budget: 10,
      recent: { [shiftDay(DATE, -5)]: { partie: 1 } },
    });
    expect(short.some((s) => s.id === "partie")).toBe(false);
  });
  it("partie má odhad z vlastních partií", () => {
    expect(
      buildPlan({ ...HASTY, budget: 30, gameMin: 12 }).find(
        (s) => s.id === "partie",
      )?.minutes,
    ).toBe(12);
  });
  it("kurz: lekce, den po lekci čtení", () => {
    const inCourse = {
      ...base,
      lesson: { id: "vidlicky", title: "Vidličky", doneToday: false },
      budget: 25,
      recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
    };
    expect(buildPlan(inCourse).some((s) => s.id === "lekce")).toBe(true);
    const after = buildPlan({
      ...inCourse,
      recent: { [yesterday]: { kurz: 6, partie: 1 } },
    });
    expect(after.some((s) => s.id === "lekce")).toBe(false);
    expect(after.some((s) => s.id === "cteni")).toBe(true);
  });
  it("návrat po pauze: lehčí den bez partie, nepřetahuje", () => {
    const d = dailyPlan({ ...HASTY, budget: 15, comeback: true });
    expect(d.total).toBeLessThanOrEqual(15);
    expect(d.steps.some((s) => s.id === "partie")).toBe(false);
    expect(d.summary).toMatch(/^Návrat po pauze · ≈ \d+ min zlehka/);
  });
});

describe("střídání pilířů podle toho, co chybělo", () => {
  it("minuty a deficit pilířů za týden", () => {
    const log: RecentLog = {
      [shiftDay(DATE, -1)]: { varianta: 2, ulohy: 8 },
      [shiftDay(DATE, -9)]: { plany: 10 },
    };
    const m = pillarMinutes(log, DATE);
    expect(m.propocet).toBe(10);
    expect(m.taktika).toBe(6);
    expect(m.strategie).toBe(0);
    const d = deficits(BASE_WEIGHTS, m);
    expect(d.strategie).toBeGreaterThan(d.propocet);
  });
  it("simulovaný týden: pozornost, propočet i strategie se dostanou na řadu", () => {
    for (const [profile, budget] of [
      [HASTY, 20],
      [base, 20],
      [HASTY, 10],
      [STRATEGIC, 30],
    ] as [PlanInput, number][]) {
      const recent: RecentLog = {};
      const seen = new Set<string>();
      for (let i = 0; i < 7; i++) {
        const date = shiftDay(DATE, i);
        const d = dailyPlan({
          ...profile,
          budget,
          date,
          recent,
          nextChapter: undefined,
        });
        for (const s of d.steps) if (s.pillar) seen.add(s.pillar);
        // hráč plán splní
        const day: Record<string, number> = {};
        for (const s of d.steps)
          if (s.ex) day[s.ex] = (day[s.ex] ?? 0) + s.goal;
        recent[date] = day;
      }
      expect([...seen]).toEqual(
        expect.arrayContaining(["pozornost", "propocet", "strategie"]),
      );
    }
  });
  it("druhý pilíř se mění podle týdne, ne podle data", () => {
    const a = dailyPlan({
      ...HASTY,
      budget: 20,
      recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
    });
    const b = dailyPlan({
      ...HASTY,
      budget: 20,
      recent: {
        [shiftDay(DATE, -1)]: {
          partie: 1,
          [a.steps.find((s) => s.pillar === a.second)!.ex!]: 3,
        },
      },
    });
    expect(b.second).not.toBe(a.second);
  });
});

describe("dosavadní chování", () => {
  it("chyby na řadě jdou první, počet podle rozpočtu", () => {
    const steps = buildPlan({ ...base, dueMistakes: 9 });
    expect(steps[0].id).toBe("chyby");
    expect(steps[0].goal).toBe(5);
    expect(buildPlan({ ...base, dueMistakes: 2 })[0].goal).toBe(2);
  });
  it("nejčastější přehlédnutí určí téma úloh", () => {
    const steps = buildPlan({ ...base, kinds: [{ kind: "vidlicka", n: 4 }] });
    expect(steps.find((s) => s.id === "ulohy")!.href).toBe(
      "#/ulohy?filtr=vidlicka",
    );
  });
  it("přehlédnutá vlastní taktika → taktika s kandidátními tahy", () => {
    const d = dailyPlan({
      ...base,
      kinds: [{ kind: "prilezitost", n: 6 }],
      recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
    });
    expect(d.main).toBe("taktika");
    expect(d.steps.find((s) => s.id === "ulohy")!.href).toBe(
      "#/ulohy?filtr=kombinace",
    );
    expect(d.steps.some((s) => s.href === "#/trenink/propocet/kandidati")).toBe(
      true,
    );
  });
  it("nejslabší téma úloh podle úspěšnosti", () => {
    // pár pokusů slabinu neudělá: jedno téma je vždycky „nejhorší“
    expect(
      weakestTheme({ fork: { ok: 2, fail: 6 }, pin: { ok: 8, fail: 2 } }),
    ).toBeNull();
    // stejně úspěšná témata žádnou slabinu nemají
    expect(
      weakestTheme({ fork: { ok: 12, fail: 8 }, pin: { ok: 13, fail: 7 } }),
    ).toBeNull();
    const stats = {
      fork: { ok: 4, fail: 16 },
      pin: { ok: 24, fail: 6 },
      mateIn1: { ok: 1, fail: 1 },
    };
    expect(weakestTheme(stats)?.id).toBe("vidlicka");
    expect(
      buildPlan({ ...base, themeStats: stats }).find((s) => s.id === "ulohy")!
        .href,
    ).toBe("#/ulohy?filtr=vidlicka");
  });
  it("měsíční plán určí téma úloh, i když hlavní pilíř je jiný", () => {
    const cycle = { focus: "koncovka", label: "Koncovky", week: 2 };
    expect(
      buildPlan({ ...HASTY, cycle }).find((s) => s.id === "ulohy")!.href,
    ).toBe("#/ulohy?filtr=koncovka");
    const s = buildPlan({ ...STRATEGIC, cycle, budget: 20 }).find(
      (s) => s.id === "ulohy",
    )!;
    expect(s.href).toBe("#/ulohy?filtr=koncovka");
    expect(s.why).toContain("týden 2 ze 4");
  });
  it("slabina, na kterou úlohy nezabírají → hlídání během hry jako první krok hlavního pilíře", () => {
    const steps = buildPlan({
      ...HASTY,
      stuck: { kind: "visici", trained: 60 },
      dayIndex: 20,
    });
    expect(steps[1].id).toBe("strazce");
    expect(["#/trenink/jetu", "#/trenink/zmena"]).toContain(steps[1].href);
    expect(steps[1].why).toContain("Úloh na tohle téma máš za měsíc 60");
  });
  it("cvičení, které pomáhá, má místo v hlavním pilíři", () => {
    const helpful = {
      id: "sken",
      label: "Rychlý sken",
      href: "#/trenink/sken",
      numbers: "nekryté figury 1,5 → 0,5 na partii",
      done: false,
    };
    const steps = buildPlan({
      ...base,
      kinds: [{ kind: "visici", n: 12 }],
      helpful,
    });
    const s = steps.find((x) => x.id === "cviceni")!;
    expect(s.label).toBe("Rychlý sken – jedno kolo");
    expect(s.why).toContain("nekryté figury 1,5 → 0,5");
    // rozcvička pak není stejné cvičení
    expect(steps.filter((x) => x.href === "#/trenink/sken")).toHaveLength(1);
  });
  it("většina chyb ze spěchu → „Taktika, nebo klid?“, typ přehlédnutí má přednost", () => {
    const big = {
      ...HASTY,
      kinds: [{ kind: "visici" as const, n: 6 }],
      budget: 45,
    };
    const s = buildPlan(big).find((x) => x.href === "#/trenink/jetu")!;
    expect(s.why).toContain("65 %");
    expect(
      buildPlan({ ...big, kinds: [{ kind: "sach", n: 6 }] }).some(
        (x) => x.href === "#/trenink/propocet/sachy",
      ),
    ).toBe(true);
  });
  it("chyby po rozmyslu → propočet s vysvětlením", () => {
    const d = dailyPlan({
      ...base,
      kinds: [
        { kind: "visici", n: 4 },
        { kind: "prilezitost", n: 4 },
      ],
      haste: { pct: 10, errors: 10 },
      recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
    });
    const s = d.steps.find((x) => x.pillar === "propocet")!;
    expect(s.why).toContain("Chybuješ i po rozmyslu");
  });
  it("splněný plán = 100 % a nabídne krok navíc z další potřeby", () => {
    const p = {
      ...base,
      nextChapter: undefined,
      recent: { [shiftDay(DATE, -1)]: { partie: 1 } },
    };
    const plan = dailyPlan(p);
    const used: Record<string, number> = {};
    for (const s of plan.steps) if (s.ex) used[s.ex] = s.goal;
    const done = dailyPlan({
      ...p,
      used,
      today: {
        puzzles: 12,
        games: 1,
        drills: 1,
        reading: 1,
        guard: 10,
        mistakesDone: 0,
      },
    });
    expect(planProgress(done.steps)).toBe(1);
    expect(done.extra).toBeTruthy();
    expect(done.steps.some((s) => s.ex === done.extra!.ex)).toBe(false);
    expect(done.extra!.done).toBe(0);
  });
});
