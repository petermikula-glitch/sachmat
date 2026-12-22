# Šachmat – audit of every algorithm that scores the player

Read-only audit of `/home/user/sachmat` (working tree incl. the uncommitted 0.21.1 rating fixes). Nothing in the repo was modified.
Numbers marked **[sim]** come from throwaway scripts in the scratchpad (`sims.mjs`, `match.cjs`, `match3.cjs`, `pz.mjs` next to this file). Opponent matches replay the app's own opponent code paths (`engine.play` settings from `LEVELS`, `chooseHumanMove`, the Lichess opening book) with the repo's Stockfish wasm (`node_modules/stockfish`, lite-single) in Node.

Severity: **critical** = the headline number is wrong or meaningless for many users; **important** = systematically biased / gameable / claims not supported by the data; **minor** = cosmetic, rare, or small effect.
Effort: S ≤ ½ day, M = 1–3 days, L = a week or more.

---

## 0. The five things that matter most

1. **The opponent ladder is not a ladder.** Measured head-to-head [sim]: engine "Úroveň 4 ≈ 1300" beat "Úroveň 5 ≈ 1500" **10–0**, "Úroveň 3 ≈ 1100" beat "Úroveň 5 ≈ 1500" **10–0**, "Úroveň 2 ≈ 900" beat it 6½–3½, "Úroveň 3 ≈ 1100" drew level with "Úroveň 6 ≈ 1800" (4½–5½), and "Úroveň 4 ≈ 1300" beat "Úroveň 7 ≈ 2100" **7–1**. Order by measured strength: L1 < L5 ≲ L2 < L6 ≈ L3 < L7 < L4. The default *human-style* opponent beats the *engine-style* opponent with the same label **19–1** (L1 and L3). `gameRating` is Elo against these labels: the same player converges to ≈ 1100 or ≈ 1800 depending on which button they press (F3.1–F3.3).
2. **Fresh installs: the "rating from games" still enters the level without a single rated game**, because `ratedGames` falls back to `stats.games` (which counts coach games). A new user who self-declares "Jsem zkušený" and plays 10 coach games is shown ≈ 1700 "Klubový hráč" (F-FIX-1).
3. **The combined level averages three different scales** (bot labels, Lichess *puzzle* scale, a compressed test score) and names the result with club-strength tiers. The "−120" has no basis (F1.1).
4. **The entry test can only output 850–1750**, reuses the same 18 puzzles at every retest, and a single test has a 90 % interval of about ±120 (F2.1–F2.3).
5. **Nearly every "you are improving / this helps / your weakest theme" statement is below the noise floor** of the data behind it: with no real change the arrows fire in 76–88 % of cases [sim] (F1.3, F5.3, F5.4, F6.3).

---

## A. Mistakes in the already-applied fixes (0.21.1 working tree)

### F-FIX-1 — critical — `ratedGames` falls back to *all* games on fresh installs
- **What happens.** Default `stats` has `gameRatingBasis: 'naostro'` but no `ratedGames` (`src/lib/store.svelte.ts:174–198`). `levelInput()` uses `ratedGames: stats.ratedGames ?? stats.games` (`src/lib/profileData.svelte.ts:40`), and `stats.games` is incremented for every finished game incl. coach games (`src/views/Game.svelte:873–878`). The migration never runs on a fresh install (`needsFix()` is false, `src/lib/gameRatingFix.svelte.ts:12–19`).
  - Scenario: new user picks "Jsem zkušený" in onboarding → `stats.gameRating = 1700` (`src/components/Onboarding.svelte:48–57`). Plays 10 coach games, 0 naostro. `estimateRating` gets `ratedGames = 10` → game part `v = 1700, w = 3` → Profile shows **≈ 1700, Klubový hráč**, built from a self-declaration. With 60 puzzles at rating 1150: (1700·3 + 1030·2)/5 = **1430 "Pokročilý", confidence 2** ("Odhad vychází z tvých partií…").
  - Same fallback in `updateRating`: `rated = (stats.ratedGames ?? Math.max(0, stats.games − 1)) + 1` (`Game.svelte:1014`). After 12 coach games the *first* naostro game is counted as rated game #13 → K = 30 instead of 60 and `ratedGames = 13` → full weight 3 on a rating made of one game.
  - Same in sync: `rated = num(x.ratedGames ?? x.games)` (`src/lib/sync.ts:460`).
- **Fix (S).** Add `ratedGames: 0` to the default stats; replace the three `?? stats.games` fallbacks with `?? 0` whenever `gameRatingBasis === 'naostro'` (`src/views/Defend.svelte:55` already does `?? 0`). Add a unit test "10 coach games → estimateRating ignores gameRating".

### F-FIX-2 — important — the recompute creates a fake "drop" in trends, profile delta, chart and month report
- **What happens.** `profileLog` snapshots keep the old-basis `gr`, `gn`, `r` (`profileData.svelte.ts:60–73`). After migration `trends()` compares new `gameRating` with `old.snap.gr` whenever `old.snap.gn > 0` (`src/lib/level.ts:284`); `Profile.svelte:39,103` shows `▼ −N od …` against old `r`; "Odhad síly po týdnech" (`Profile.svelte:198`) shows a step; `monthReport.ratingChange(…, 'gr')` (`src/lib/monthReport.ts:170–186`) prints e.g. "Rating z partií 1450 → 1180". `verdict()` then says "Poslední měsíc se nedařilo (rating z partií)…" (`level.ts:295`). Lasts ≥ 4 weeks (trends) and up to two month reports.
- **Fix (S).** In `migrateGameRating()` strip `gr`/`gn` from existing snapshots (or stamp snapshots with `basis` and compare only equal bases); recompute `r` or cut the chart at the migration week with a note „Od 22. 12. se rating z partií počítá jen z partií naostro – starší hodnoty nejsou srovnatelné.“

### F-FIX-3 — important — puzzle rating: "hint ⇒ unrated" and free "Další úloha" make the rating self-selected
- **What happens.** A solve after a hint is unrated (`src/views/Puzzles.svelte:255–258`), and "Další úloha →" is available before answering (`Puzzles.svelte:586`, `next()` 417–423) with no record at all (the puzzle stays `firstSeen`). So the player can decline any puzzle they are unsure about; only confident attempts are rated. In a simple model (player answers only when they see the idea, otherwise hint/skip) the steady-state rating is **≈ +240** above the honest one [sim]. This is natural behaviour, not cheating.
- **Fix (S).** Lichess rule: hint or reveal = rated fail; leaving an unanswered puzzle after it has been on screen > ~5 s = rated fail (or ask „Přeskočit? Počítá se jako nevyřešená.“). Keep a separate "bez hodnocení" practice mode for people who want hints.

### F-FIX-4 — important — themed puzzle sets are rated like blind puzzles
- **What happens.** The daily plan sends the player to `#/ulohy?filtr=<theme>` (`src/lib/plan.ts:591–626`), the series and the filter dropdown do the same; all are rated (`firstSeen` only). Knowing "this is Mat 1 tahem / Vidlička" is a strong hint that the Lichess rating of the puzzle does not include. Most plan-driven puzzle volume is themed, so the rating drifts up.
- **Fix (S).** Rate only the mix ("Mix podle mého ratingu"), or rate themed puzzles with K/2 and show „téma znáš předem – počítá se poloviční vahou“. Simplest honest rule: themed = unrated practice.

### F-FIX-5 — important — the marker `gameRatingBasis` rides on a field old clients also write
- **What happens.** An un-updated device runs the old merge (`games`-based) and may write its old-basis `gameRating` while the merged object keeps `gameRatingBasis: 'naostro'` from the other side; updated devices then accept it as recomputed (`sync.ts:457–466`). Also, when both sides are `naostro`, the whole rating comes from the device with more rated games and the other device's rated games since the last sync are dropped from both rating and count (`sync.ts:461–465`).
- **Fix (M).** Store the new rating in new fields (`realRating`, `realGames`, plus a small log `realLog: [{at, opp, style, level, outcome}]` capped at ~300). Merge by union of the log and recompute — exact, order-independent, immune to old clients. Leave `gameRating` as a legacy field.

### F-FIX-6 — important — short rated games are free to lose
- **What happens.** `forfeitable()` and `updateRating` both require `isRated(game)` = from start position and ≥ 20 plies (`src/lib/game.ts:173–176`, `Game.svelte:1010,1120`). Hanging the queen on move 8 and resigning/abandoning costs nothing; winning requires ≥ 10 moves anyway. Losses are censored, wins are not.
- **Fix (S).** A naostro game from the start position is rated once the player has made ≥ 2 moves; resign/abandon at any later point is a rated loss. Keep "≥ 20 plies" only for *wins by opponent's early collapse* if desired (not needed).

### F-FIX-7 — minor — leftovers
- Progress tile "Rating z partií naostro" shows `stats.gameRating` even with 0 rated games (the default 1000 / onboarding value / migration start estimate) and underneath W/D/L of **all** games incl. coach and games from positions (`src/views/Progress.svelte:161–165`). Fix (S): show „zatím žádná partie naostro“ when `ratedGames === 0`; count W/D/L of rated games only (from the log in F-FIX-5).
- Migration start value = estimate from puzzles + test (`gameRatingFix.svelte.ts:25–32`); the puzzle rating it starts from was itself inflated by the old rules (repeats and hinted solves were rated) and is not recomputed. Fix (S): after migration raise puzzle K to 40 for the next 30 rated puzzles ("rekalibrace"), tell the user.
- Archive is capped at 200 games (30 on small storage, `src/lib/archivesync.ts:13–14`); the recompute silently uses only what is there. Acceptable; mention in What's new.
- A naostro game in progress can be replaced by another device's game through sync without forfeit (`mergeGame`, `sync.ts:402–417`). Rare; fix with the log from F-FIX-5 (an unfinished rated game that disappears = loss).
- `stats.puzzlesSolved/Failed` still count repeated puzzles (`Puzzles.svelte:277–288`), so K drops from 32 to 20 and the weight `puzzlesDone/60` in `estimateRating` fills up with repeats, and the medal text „Vyřeš sto úloh napoprvé“ (`src/lib/milestones.ts:22`) is not true. Fix (S): add `ratedPuzzles` counter and use it for K, weight and the medal.

---

## 1. Combined level (`level.ts`, `profileData.svelte.ts`, `Profile.svelte`)

### F1.1 — critical — three scales are averaged and labelled as playing strength
- **Evidence.** `estimateRating` (`level.ts:70–85`): game rating (w ≤ 3) + (puzzle rating − 120) (w ≤ 2) + test rating (w = 1).
  - `gameRating` lives on the scale of the `LEVELS` labels (`src/lib/engine.ts:41–50`) — an invented scale, see §3.
  - `puzzleRating` lives on the **Lichess puzzle** scale (puzzle ratings are taken verbatim from the Lichess DB, 504–2499 in the shipped data [`pz.mjs`]). Lichess puzzle ratings are a separate Glicko pool; players' puzzle ratings usually sit well above their own Lichess game ratings, and Lichess game ratings sit above FIDE/national Elo at club level. The size of the gap is not measured anywhere in the app — "−120" (`level.ts:79`) is a guess, and the app's solving conditions (untimed, retry allowed after fail, themed sets, hints) push the number further up.
  - `diagnosisRating` is a linear score squeezed into 850–1750 (§2).
  - The result is named with tiers like "Klubový hráč ≥ 1700" (`level.ts:55–62`), which a Czech reader takes as ELO ČR/FIDE. A puzzle rating of 1820 alone gives 1700.
- **Fix (M).** Pick one explicit reference scale and say so in the UI. Recommended: **Lichess rapid**, because (a) the puzzle data, the opening books and Maia are all Lichess-based, (b) imported Lichess/Chess.com games carry the player's real rating, which is the only human anchor the app can get. Map every source to that scale with a *measured* offset and an uncertainty (design in §11). Until then rename the number: „Tréninkové skóre“ and drop the club-strength tier names above "Pokročilý".

### F1.2 — important — weights are not based on precision; stale test weight; three-step confidence
- `w = 3·min(1, n/10)` after ten games treats a 10-game Elo (SD ≈ 60 after 10 games from a correct seed, ≈ 40 % of a wrong seed still in it [sim]: seed 1500 for a true-1200 player → 1343 after 10 games) as twice as reliable as 60 puzzles.
- The test weight is 1 forever (`level.ts:80`); a test from 11 months ago weighs the same as yesterday's. `retestDue` (28 days, `src/lib/courseutil.ts:38,64–67`) only suggests a retest.
- `confidence` is 0/1/2 from the weight sum (`level.ts:84`); the text for 2 is „Odhad vychází z tvých partií, úloh a vstupního testu; je orientační“ (`Profile.svelte:113–122`), yet the UI prints „≈ 1430“ and „Do úrovně … zbývá asi 70 bodů“.
- With zero data the function returns (1000 + 1200)/2 = 1100 and Home shows **„Úroveň: Mírně pokročilý“** to a brand-new user (`level.ts:81`, `src/views/Home.svelte:66,128`).
- **Fix (M).** Inverse-variance weighting with time decay (§11); show a range; no tier name until the range is narrower than a tier (≤ ±150).

### F1.3 — important — trend arrows and the "Jak se vyvíjíš" verdict fire on noise
- `trends()` (`level.ts:263–287`): ratings "improve/worsen" when they differ by > 12 points from the snapshot 4 weeks ago; game metrics need only 2 games per 30-day window (eps 0.15 blunders, 1.5 % accuracy). `Progress.svelte:131–136` uses 0.5 for both blunders and accuracy over 10 vs 10 games.
- [sim], player with constant true strength: game rating (K = 30) steady-state SD ≈ 51, change over 8 games exceeds 12 points in **76 %** of cases; puzzle rating (K = 20) SD ≈ 42, change over 100 puzzles exceeds 12 in **82 %**; "Přesnost" 2 vs 2 games shows an arrow in **85 %**; "Hrubé chyby" 2 vs 2 games **81 %**, 10 vs 10 games **76 %**.
- `verdict()` (`level.ts:290–298`) turns these into „Zlepšuješ se: rating úloh“ / „Poslední měsíc se nedařilo… Zvolni tempo partií a přidej Strážce.“
- The game windows mix coach games, naostro, online and imports (`history`, no filter), so switching from coach to naostro reads as getting worse.
- **Fix (M).** Show an arrow only when the change exceeds ~2 SE: ratings ≥ 60 points *and* ≥ 20 rated results in between; blunders via a Poisson rate test (the one already written in `effect.ts:93–96`); accuracy needs ≥ 8 games per side and ≥ 4 points. Compare like with like (naostro+online only). Otherwise print „Beze změny, kterou by šlo odlišit od náhody.“

### F1.4 — important — the six skill scores are not comparable, several measure the wrong thing
`skillScores` (`level.ts:125–219`), inputs from `profileData.svelte.ts:22–54`.
- **Pozornost** = 100 − 28·blunders − 6·mistakes over the last 10 history games of any kind. Coach games with Strážce record only blunders the player insisted on; stopped ones go to `guarded` and are ignored here → a player with Strážce on has ≈ 0 blunders → 100. Same class of bug as the old game rating. The Strážce part uses `drill.days`, which is written by four different drills (F6.4). Also blunders cannot be recorded once the position is lost (F4.2).
- **Taktika** = (puzzle rating − 600)/14 — fine as a re-scaling, inherits F-FIX-3/4.
- **Propočet** = lifetime success rate on multi-move themes (`level.ts:147–151`). Puzzles are served at the player's own rating (`Puzzles.svelte:92–95`), so this rate is ≈ 50–65 % for everybody by construction, and it is inflated by repeats and Woodpecker (F6.3). It does not measure calculation.
- **Strategie** = lifetime averages of the eval quiz and plan puzzles + accuracy of recent games (mixed modes).
- **Zahájení** = share of repertoire lines "known", where a first pass with the arrows shown counts as known (F6.6).
- **Koncovky** = share of endgames won at least once, hints and take-backs allowed (F6.5).
- Then `Profile.svelte:211` says „Nejvíc ti teď pomůže trénovat: <lowest score>“. A 1300 player with 2/20 endgames → Koncovky 10 → told to train endgames, whatever their games say.
- Lifetime averages barely move: after 500 attempts at 50 %, a month at 80 % over 100 attempts shows 55 %; the per-skill change vs 4 weeks ago (`Profile.svelte` skills list) is mostly dilution.
- **Fix (L).** Each skill = an estimate on the common rating scale with its own uncertainty, from unassisted first attempts only, over a rolling window (last 60 items or 90 days). Theme performance = Σ(result − expected | puzzle rating) → "Vidličky: o 110 ± 70 bodů pod tvým průměrem". Recommend the skill with the largest *significant* deficit; otherwise say nothing.

### F1.5 — minor
- Tier thresholds as such (800/1100/1400/1700/2000) are reasonable bands **on a FIDE-like scale**; on the Lichess puzzle scale they are each ~1–2 tiers too generous. "Začátečník" (< 800) cannot be reached through the test (min 850) and hardly through puzzles (floor 400, smallest puzzle 504, start 1200).
- `snapshotProfile` runs only when Home/Profile is opened; weeks without a visit have no snapshot — fine, but `snapshotBefore` then compares with an older one without saying how old in `trends` labels ("Ratingy: proti stavu z …" is shown – OK).
- `modeCompare` (`level.ts:301–309`) compares accuracy of naostro vs coach games although the two are analysed with different engine settings (F4.1).

---

## 2. Entry diagnostic (`Diagnostic.svelte`, `courseutil.ts`)

How it works: 18 Lichess puzzles = 6 areas × 3 fixed difficulties (900/1300/1700 ± 100, `courseutil.ts:159–175`) + 6 eval positions; one attempt each; rating = mean difficulty + 800·(share − ½) ± 50 eval bonus, clamped to 600–2200 (`courseutil.ts:178–193`); level 1/2/3 at 1150/1550. Not adaptive.

### F2.1 — critical — range 850–1750, slope ≈ 0.6, wide error
[sim], 20 000 simulated tests per true rating (true rating on the puzzle scale, Elo solve model):

| true | mean reported | SD | 5 %–95 % | placed in level 1/2/3 |
|---|---|---|---|---|
| 400 | 915 | 33 | 870–980 | 100/0/0 % |
| 600 | 945 | 47 | 880–1030 | 100/0/0 |
| 800 | 1012 | 62 | 920–1120 | 98/2/0 |
| 1000 | 1115 | 69 | 1000–1230 | 67/33/0 |
| 1200 | 1236 | 73 | 1120–1360 | 10/90/0 |
| 1400 | 1364 | 73 | 1240–1480 | 0/99/1 |
| 1600 | 1485 | 70 | 1370–1600 | 0/80/20 |
| 1800 | 1589 | 62 | 1480–1690 | 0/23/77 |
| 2000 | 1655 | 47 | 1570–1720 | 0/2/98 |
| 2400 | 1695 | 25 | 1650–1730 | 0/0/100 |

- Hard limits: 0/18 and 0/6 → **850**; 18/18 and 6/6 → **1750**. The clamp 600–2200 is unreachable. A 600 and a 1600 player are separated (945 vs 1485), but a 400 and an 800 player are not (915 vs 1012, overlapping intervals), nor 2000 vs 2400.
- A true novice gets ≈ 900 = "Hráč pro radost", and `Diagnostic.svelte:105–108` then sets `puzzleRating = 900` → their first puzzles are Lichess 750–1050, far too hard for someone who has just learned the moves.
- One puzzle = 44 points. The formula is a linearised performance rating; it is only valid when item difficulties are near the player.
- **Fix (M).** Adaptive staircase + maximum-likelihood estimate: start at the self-declared band, next item at current estimate (step 200 → 100 → 50), 16–20 items, estimate θ by ML on the Elo model with a weak prior, report θ ± 1.64·SE (≈ ±110 with 18 well-targeted items) as a range: „Odhad 1150–1400“. Stop early when SE < 80. Below 700 switch to a **rules/board-vision block** (mate in 1 with one piece, "which piece is hanging", capture the free piece) so that novices have items they can solve and the scale has a floor around 300–400.

### F2.2 — important — every retest is the same 18 puzzles and 6 positions
- `diagnosticPuzzles(all)` is called with the default `seed = 2026` (`Diagnostic.svelte:65`, `courseutil.ts:162`), eval positions with `seeded(7)` and an empty "seen" set (`Diagnostic.svelte:70`). Same pool ⇒ same items; solutions are shown after each item. A retest after 28 days measures memory. (When extra puzzle chunks happen to be loaded in the session, `loadPuzzles()` returns a bigger pool and the picks differ — so the set is not even reliably the *same*, i.e. neither a clean parallel form nor a clean repeat.)
- Items are not excluded from normal training, and "Začít znovu" restarts the same set mid-test.
- **Fix (S).** Seed with the test number; exclude puzzles in `sachmat.puzzles` progress and items of previous tests; always draw from the base set only.

### F2.3 — important — "improvement" claims built on single items
- Medal „Zlepšení v kontrolním testu“ for any increase (`milestones.ts:98`): with no real change P(second > first) = **0.48**, and |difference| ≥ 100 in **34 %** of retests [sim].
- Per-area comparison ▲▼ on 3 items (`courseutil.ts:79–92`); the monthly-plan verdict „Zlepšení je vidět.“ when the focus area went e.g. 33 % → 67 % = one puzzle, or blunders/game dropped by any amount (`src/lib/teacher.ts:378–388`). The UI does add „Každá oblast má jen tři úlohy…“ (`Diagnostic.svelte:186`) but the verdict and the medal ignore it.
- **Fix (S after F2.1).** Compare ranges: improvement only if the new lower bound exceeds the old estimate (or Δ ≥ 2·SE_diff ≈ 200 for the current test). Per area report only „slabší / v normě / silnější než tvůj průměr“ with ≥ 6 items per area accumulated over tests and training.

### F2.4 — minor
- Eval bonus ±50 mixes a different construct into the tactics rating (`courseutil.ts:189`); report it separately.
- The test result is double-counted in the level for newcomers: it seeds `puzzleRating` and also enters with weight 1.
- 15–20 minutes, no time information recorded; add median time per item to detect guessing.

---

## 3. Opponent strength (`engine.ts`, `human.ts`, `opponent.ts`, `maia*.ts`)

### F3.1 — critical — the engine ladder is non-monotonic; labels are not measured
`LEVELS` (`engine.ts:41–50`): L1–L4 use `Skill Level` 0/2/4/7 with depth 1/2/4/6; L5–L8 use `UCI_LimitStrength` with `UCI_Elo` 1500/1800/2100/2600 and only a move time.

Head-to-head, hash cleared before every search so that sides cannot read each other's search (this is the naostro situation) [sim, `match3.cjs`]:

| A | B | games | A score |
|---|---|---|---|
| engine L4 "≈1300" | engine L5 "≈1500" | 10 | **10 – 0** |
| engine L3 "≈1100" | engine L5 "≈1500" | 10 | **10 – 0** |
| engine L2 "≈900" | engine L5 "≈1500" | 10 | 6½ – 3½ |
| engine L1 "≈600" | engine L5 "≈1500" | 10 | 1½ – 8½ |
| engine L3 "≈1100" | engine L6 "≈1800" | 10 | 4½ – 5½ |
| engine L4 "≈1300" | engine L6 "≈1800" | 10 | **10 – 0** |
| engine L4 "≈1300" | engine L7 "≈2100" | 8 | **7 – 1** (6 wins, 2 draws) |
| human L1 "≈600" | engine L1 "≈600" | 20 | **19 – 1** |
| human L3 "≈1100" | engine L3 "≈1100" | 20 | **19 – 1** |
| human L1 "≈600" | engine L3 "≈1100" | 20 | 6 – 14 |
| human L1 "≈600" | engine L5 "≈1500" | 10 | 5½ – 4½ |

Earlier run with a shared hash (one engine instance for both sides, the way the app shares one engine between coach analysis and opponent) [sim, `match.cjs`]: engine L1–L2 2½–17½, L2–L3 3–17, L3–L4 3–17 (≈ 300 Elo per step, labels say 300/200/200), L4–L5 **11–1**, human L1 vs engine L1 14–6, vs engine L3 3½–16½, vs engine L4 4–16, vs engine L5 5–7, vs engine L6 3–7, human L1 vs human L3 ½–19½, human L3 vs engine L3 12–8, human L4 vs engine L4 10–10.

Reading:
- Within L1→L4 the engine ladder is ordered and steep (≈ 300 Elo per step in engine-vs-engine play; labels say 300/200/200).
- **The upper half does not continue it.** Measured strength order of the engine style: **L1 < L5 ≲ L2 < L6 ≈ L3 < L7 < L4** (L8 not measured). "Úroveň 5 ≈ 1500" loses 0–10 to L3 and to L4 and is not better than L2; "Úroveň 6 ≈ 1800" is level with "Úroveň 3 ≈ 1100" and loses 0–10 to L4; "Úroveň 4 ≈ 1300" beats "Úroveň 7 ≈ 2100" 7–1. So "Úroveň 4" is the strongest engine opponent up to level 7.
- **Why.** L1–L4 set `Skill Level` 0/2/4/7 directly; L5–L8 set `UCI_Elo`, which Stockfish converts internally to a skill level with a cubic formula (as in the Stockfish source I know; I did not re-read it for this wasm build): 1500 → skill ≈ 1.5, 1800 → ≈ 3.4, 2100 → ≈ 4.6, 2600 → ≈ 7.8. Sorting the eight levels by that effective skill gives L1 (0) < L5 (1.5) < L2 (2) < L6 (3.4) < L3 (4) < L7 (4.6) < L4 (7) < L8 (7.8) — exactly the measured order. The depth caps of L1–L4 cost less than the skill differences. In addition `UCI_Elo` is calibrated for long engine time controls (minimum 1320), not for 0.6–1.5 s per move on a phone, and L5–L8 have no depth cap, so their strength also depends on the device.
- **Same label, different opponent.** The default style is `'human'` (`store.svelte.ts:164`); it scores 95 % against the engine style with the same label (L1, L3). Maia is a third, different opponent. `updateRating` and the recompute use `LEVELS[level].rating` for all three (`Game.svelte:1015`, `src/lib/gameRating.ts:19–22`).
- Human-style L1 "≈ 600" loses on average only ≈ 2.2 win-% per move and plays a ≥ 15-point drop on 1–3 % of its moves [sim] — it never plays outside the engine's top 6 (`opponent.ts:49`, `human.ts:79–112`). Real 600-rated play contains several outright blunders per game, so this bot is probably well above 600 on any human scale; how far cannot be determined offline.
- **Concrete consequence.** A player who is an even match for engine "Úroveň 3" is also an even match for engine "Úroveň 6". Elo converges to the label of whoever you score 50 % against: playing L3 this player's `gameRating` settles near **1100**, playing L6 near **1800**. A player who is equal to L2 (900) and plays L5 settles at or above **1500**. A player who can beat L4 has already beaten the strongest engine opponent below L8, yet wins over L5–L7 are credited as wins over 1500–2100. With „Přizpůsobovat sílu“ on, the staircase goes L3 → L4 (hardest) and after one win to L5 (much easier, labelled higher) → L6 → L7.

**Fix.**
1. (S, now) Make the engine ladder one mechanism: all eight levels as `Skill Level` + depth cap (e.g. skill 0/2/4/7/10/13/16/20 with depth 1/2/4/6/8/10/12/–), never a mix with `UCI_Elo`; re-run the round-robin and require a monotonic result before shipping. A depth (or node) cap on every level also removes the dependence on the phone's speed.
2. (S, now) Store `style` with every rated result and keep a rating table **per style and level** (`rating: { engine: …, human: …, maia: … }`).
3. (M) Calibrate offline: a CI script (the scratchpad `match3.cjs` is a starting point) plays a round-robin of all 8 × 2 bot configurations plus **Maia at 800/1100/1400/1700/2000 as anchors** (Maia is trained to imitate Lichess players of a given rating, so it is the only opponent whose label has an empirical human meaning — with the caveat that sampling at temperature 0.8/top-p 0.95, `maia.ts:38`, makes it stronger than nominal; calibrate with temperature 1 or measure the offset). Fit all ratings jointly (Bradley–Terry / Elo MLE), ≥ 200 games per pair, publish the table with standard errors in the repo, and fail CI when a level's fitted rating moves > 75.
4. (M) Calibrate in the field: users who import Lichess/Chess.com games have a real rating; with consent, their naostro results against each bot are exactly the data needed to pin bot ratings to a human scale.
5. (S, honesty until 3 is done) Rename labels to „Úroveň 1–8“ without „≈ Elo“, and call the number „Skóre z partií naostro (proti počítači)“.

### F3.2 — important — the weak engine opponent plays stronger whenever the coach analyses
- One engine instance serves full-strength analysis and the weak opponent, and the hash is never cleared between them (`engine.ts` `search()`, `analyse()` 248–257, `play()` 260–272; `ucinewgame` only at `newGame()`). In coach mode the position the opponent moves from has just been analysed at depth 14 (`Game.svelte:577`). Measured effect of a shared hash in the simulator [sim]: human L1 vs engine L1 **14–6** with shared hash vs **19–1** with cleared hash; human L3 vs engine L3 12–8 vs 19–1 (there the weak side reads the other bot's depth-10 search; in coach mode the leak is more direct, because the exact position was just analysed at depth 14). So engine "Úroveň N" is one strength with the coach (and with the eval bar or hints) and a clearly lower one naostro. Magnitude in the real app not measured.
- **Fix (S).** Send `setoption name Clear Hash` before every `play()` (cost: milliseconds at 16–32 MB), or run the opponent in its own worker.

### F3.3 — important — rated games: colour, clock and opponent are free choices
- The player chooses colour (`Game.svelte:1272`), level, style and clock or no clock; all go into one rating. Always-white is worth a few dozen Elo; "Bez hodin" allows unlimited time (and a second device); beating L1 repeatedly gives +1 per win up to ≈ opp + 700 because deltas are rounded per game (`game.ts:182–187`: gap 700 → round(0.53) = 1).
- **Fix (S).** Rated naostro = random colour, opponent within ±300 of the player's estimate (app proposes it), a clock (default 15+10), fractional deltas internally. Anything else is „tréninková partie naostro“ without rating.

### F3.4 — minor
- Opening book bands 900/1200/1500/1800 are picked by the level label (`human.ts:17–21`, `opponent.ts:43–47`); L1 "600" uses the 900 book; fine.
- When Maia cannot move, the human-style bot plays that move inside the same rated game (`opponent.ts:33–40`). Mark such games unrated.
- Human bot never resigns/draws; mate-in-1 is never missed (`human.ts:95`) but mate-in-2 is at T = 12 — fine.

---

## 4. Move classification and accuracy (`coach.ts`, `chessutil.ts`, `review.ts`, `game.ts`)

Sound: `winPct` is the Lichess formula (`chessutil.ts:99–108`), thresholds 5/10/15 win-% = Lichess (`coach.ts:189–196`), `moveAccuracy` = Lichess per-move formula (`chessutil.ts:110–113`), mate scores map to 0/100 and cp is clamped at ±1000, stalemate/draw after my move is scored 50 (`coach.ts:271`).

### F4.1 — important — different engine settings per game type, and time-capped depth
- Coach game: before = depth 14 / 1500 ms / MultiPV 2 (`Game.svelte:297`), after = depth 14 / 1500 ms / MultiPV 1 (`Game.svelte:577`). Naostro, online, import: depth 12 / 900 ms / MultiPV 2 for both (`review.ts:51`). `go depth N movetime T` stops at whichever comes first, so on a slow phone the depth is lower.
- `drop = max(0, wBefore − wAfter)` (`coach.ts:275`) compares two different searches; truncation at 0 turns symmetric eval noise into positive average drop, more at lower depth. So accuracy and blunder counts are systematically different between coach and naostro games and between devices — yet they are compared (`modeCompare`, trends, week/month reports, "Co ti pomáhá").
- **Fix (M).** One review routine for all game types (the post-game pass is cheap); fixed node budget (`go nodes N`) instead of time; evaluate the played move inside the *same* search as the best move (`searchmoves` or MultiPV containing it) so drop is a within-search difference. For coach games recompute the stored review after the game with the common settings.

### F4.2 — important — "blunders per game" depends on game state and length
- A blunder needs a 15-point drop in win-%; once the player is below 15 % no blunder can be recorded, and at 97 % → 85 % (+10 → +5) the move is only a "mistake". Weak players who are lost by move 15 collect few blunders; staying in games longer produces more. Game length varies 20–80 moves. This is the main attention KPI (Pozornost skill, weekly goal, month report, plan, tilt gate).
- **Fix (S).** Report a rate over "live" positions: blunders per 40 own moves played while win-% was between 10 and 95, naostro/online only. Keep the raw count for the game report.

### F4.3 — minor
- Game accuracy is the plain mean of move accuracies (`game.ts:190–193`, `training.svelte.ts:271`); Lichess uses a volatility-weighted + harmonic mean, so the app's number is higher than what the player sees on Lichess for the same game. Say „průměrná přesnost tahů“ or implement the Lichess aggregation.
- The best move can get accuracy < 100 (class is forced to `best`, accuracy still uses `drop`, `coach.ts:274–276, 361`).
- Missing `before` score → `wBefore = 50` (`coach.ts:272`) → a normal move in a lost position becomes a "blunder". Skip the review instead.
- Positions are analysed from FEN without history (`review.ts:46–51`): a move allowing/claiming threefold repetition is judged by the engine eval, not as a draw.
- `only` ("Skvělý tah") needs MultiPV 2 and a 15-point gap (`coach.ts:347`) — fine.
- Coach-game accuracy includes moves played after hints (level 3 shows the best move), take-backs and Strážce corrections, and goes into `stats.accuracySum` and the Progress tiles (`Game.svelte:906–909`, `Progress.svelte:46–51`). Split coach vs unassisted everywhere.

---

## 5. Mistake kinds, haste, effect analysis, reports, goals, medals

### F5.1 — important — "12× nekrytá figura za 3 měsíce" is a count without a denominator, from mixed sources
- `logKind` is called from `addMistake` only when the position is new in "Moje chyby" (`training.svelte.ts:83–115`), for coach games (incl. moves Strážce stopped, `Game.svelte:585`), naostro, online and imported games alike, on the day of the review. Abandoned coach games contribute mistakes but no game. The plan prints the raw count (`plan.ts:265,268,273,599`).
- The classifier (`coach.ts:130–183`) is a fixed cascade: allowed mate → missed own mate → engine reply attacks two pieces worth ≥ 3 (`forkTargets`, not checking whether the fork wins anything) → reply captures something undefended or more valuable → reply is any check → a newly hanging piece → best move was a capture/check/fork (`prilezitost`) → everything else `pozicni`. "pozicni" is therefore "anything not caught above", including deep tactics; "sach" is assigned for any checking reply. Its accuracy has never been measured.
- **Fix (M).** Log kind events with game id and source; print rates with both numbers: „Nekrytá figura: 12× ve 31 partiích bez pomoci (0,4 na partii)“. Build a labelled set of ~150 own-game mistakes, measure the classifier, and rename `pozicni` to „ostatní / strategické“ unless eval swing is small and no tactic exists in the PV.

### F5.2 — important — haste: no base rate, fixed 5 s for every time control
- `fastShare` = share of mistakes played in < 5 s (`src/lib/tempo.ts:4,85–97`), shown as „Uspěchané chyby: 75 %“ from as few as 4 mistakes in 3 games (`Profile.svelte` haste block), and it drives plan weights and texts (`plan.ts:245–271`). It is not compared with the share of *all* moves played in < 5 s. In a 5+3 or an imported 3+0 game most moves are under 5 s, so most mistakes are too.
- **Fix (S).** Store fast/slow move counts per game; report relative risk: „Rychlé tahy (do 5 s): chyba v 9 % případů, pomalé: 4 % → spěch chyby zdvojnásobuje“ with a two-proportion test; scale the threshold to the time control (e.g. < ¼ of average move time); need ≥ 15 mistakes.

### F5.3 — important — "Co ti pomáhá" credits exercises without any dose contrast
- `effectRows` compares a per-game measure in the previous 30 days vs the last 30 days and counts exercise use **over both windows together** (`src/lib/effect.ts:113–123`, `useIn(…, before.from, now.to)`). An exercise done only in the first window, or equally in both, gets „vypadá to, že pomáhá“ when the measure fell. All exercises sharing a measure get the same verdict. The targeted mistake is chosen because it was frequent, so it regresses to the mean by itself; the game mix (coach vs naostro, opponent level) changes the measure too. The test is one-sided at 1.5 SE (`effect.ts:25,96`) ≈ p 0.07 per row.
- Numerator/denominator mismatch as in F5.1 (kinds from all reviewed positions vs games in `history` with ≥ 5 reviewed moves).
- The result is fed back into the plan with numbers: „…vypadá to, že pomáhá (nekryté figury 1,2 → 0,5 na partii)“ (`plan.ts:641–650`).
- **Fix (M).** Require a dose change: used ≥ 4 days in "now" and ≤ 1 day in "before" (or dose-response across ≥ 3 windows); unassisted games only; 2 SE; one verdict per measure, shared by its exercises („Po měsíci s cvičeními na pozornost: …“). Wording: „Souvislost, ne důkaz“ is already in the code comment — put it in the UI.

### F5.4 — important — transfer table "Projevuje se trénink v partiích?"
- "Reliable" from 3 games per window, trend ±0.15 per game (`teacher.ts:244–282`): with 3 games one mistake = 0.33 → ▲/▼. `trained` counts every puzzle with a matching theme tag incl. repeats, Woodpecker cycles and course tests (`themeDays`, `training.svelte.ts:310–315`). `stuckKind` then tells the player „Úloh na tohle téma máš za měsíc 40, a v partiích pořád…“ (`plan.ts:635`).
- **Fix (S).** Same statistics as F5.3 (Poisson rate test, ≥ 8 games per window, unassisted games); count only first attempts in `trained`.

### F5.5 — minor
- **Month report** (`monthReport.ts:139–163`): blunders/accuracy over all game types; kind trend ±0.15/game with 5 games per month; rating change from snapshots (F-FIX-2).
- **Weekly goal** „Nejvýš X hrubé chyby na partii“ (`src/lib/week.ts:63–93`) is met most easily by playing coach games with Strážce. Count unassisted games only.
- **Medals**: „Zlepšení v kontrolním testu“ (F2.3); „100 vyřešených úloh napoprvé“ counts repeats (F-FIX-7); „První výhra naostro“ counts a win against any level — fine.
- **Streak** (`store.svelte.ts:230–239`): any single puzzle or chapter keeps it; consistent with the medal text. Sound.
- **Blind spot of the week** (`training.svelte.ts:175–187`): ≥ 2 mistakes of a kind in 7 days — fine as a nudge; add the number of games.
- **Tilt gate** (`src/lib/tilt.ts`): rules are clear and conservative (last game lost or ≥ 2 blunders, within 15 min). Sound. Whether it helps is not measured — `tiltStats` could compare the next game's result after "reviewed" vs "skipped".

---

## 6. Drill scoring and adaptive difficulty

### F6.1 — important — puzzle rating (see F-FIX-3, F-FIX-4)
Additional points:
- Onboarding sets `puzzleRating = max(1200, declared)` (`Onboarding.svelte:55`): a declared beginner (800) starts at 1200; after the 14 hand-rated own puzzles (600–1300, `src/content/puzzles.ts`) they get Lichess 1050–1350 puzzles and need ~25 failures at −16 to come down. Fix (S): `puzzleRating = declared − 100` for the lowest two choices, K = 40 for the first 20 rated puzzles.
- Puzzles already seen in Bouřka, Woodpecker, course, test, tilt gate or as daily puzzle count as `firstSeen` in Úlohy (`Puzzles.svelte:215`). Small with 40 000 puzzles; fix by writing a "seen" mark from every runner.
- Elo with fixed K instead of Glicko: fine, but then show ± 2·SD ≈ ±85.

### F6.2 — important — theme statistics mix first attempts with repeats and known-answer runs
- `recordThemes` is called for repeated puzzles in Úlohy (a failed puzzle returns after 5 and is then solved from memory, `Puzzles.svelte:284–292`), for every Woodpecker cycle of the same set (`src/views/Woodpecker.svelte:96`) and for course practice, review and test puzzles chosen by theme (`src/views/Course.svelte:151,217,247`).
- One repeat alone turns a true first-try rate of 40 % into 59 %, 50 % into 63 % [sim].
- `weakestTheme` takes the minimum over 16 filters with ≥ 6 attempts (`plan.ts:427–442`); Progress uses ≥ 4 attempts per raw tag (`Progress.svelte:67–73`). With ten equally strong themes at 55 % and 12 attempts each, the "weakest" shows on average **33 %**, and is below 60 % in ~100 % of cases; even with 30 attempts each it shows 41 % [sim]. The plan then prints „Tvoje nejslabší téma úloh – úspěšnost 33 %“ and the mix serves 35 % of puzzles from it (`Puzzles.svelte:57–68`).
- **Fix (M).** Record per theme only rated first attempts, as Σ(result − expected). Rank by shrunk estimate (add a prior of 20 pseudo-attempts at the player's overall rate); call a theme weak only if its upper 90 % bound is below the player's average. Need ≥ 25 attempts.

### F6.3 — important — "Strážce 85 %" is four drills
- `recordDrill` writes the same `drill.days` from Strážce (`GuardDrill.svelte:141`), Rychlý sken (`ScanDrill.svelte:131`), Je tu vůbec něco? (`TacticOrNot.svelte:210`) and Co se změnilo? (`ChangedDrill.svelte:186`). The sum is shown as „Strážce (7 dní)“ (`Progress.svelte:53–66,89`) and feeds Pozornost (`profileData.svelte.ts:24–30`). Fix (S): key by drill id.

### F6.4 — important — endgames "zvládnuto" with unlimited hints and take-backs, forever
- `recordEndgame(eg.id, won, …)` ignores `hints` and `undo` (`src/views/Endgames.svelte:79–90,188–212`); "mastered" = won at least once ever (`profileData.svelte.ts:50`, `Progress.svelte:77,92`). Technique does it right (`Technique.svelte:78`: only without take-backs). Fix (S): clean win only; mastered = 2 clean wins on different days, expires after 90 days without a clean repeat (or SRS like Moje chyby).

### F6.5 — minor — lifetime totals and records only
- Eval quiz, plans, technique, line drills, defend, scan, lineend keep lifetime sums and a "best" (`src/lib/drills.svelte.ts`, `linedrills.svelte.ts`, `scan.ts:343–377`, `tacticornot.ts:352–367`, `lineend.ts:464–480`, `fullline.ts:336–346`). Records can only go up; averages are diluted by old results. `Drills.svelte:88–96,131–143` has no difficulty adaptation (fixed pool: puzzles < 1900) and only `drillBest`. Fix (M): keep a rolling log (last 20 rounds) per drill; show last-5 average vs previous-5; adapt difficulty by a per-drill rating or a 3-up/1-down staircase.

### F6.6 — minor — opening trainer
- First pass of a new line is played with arrows on every move (`OpeningTrainer.svelte:125–134`), finishes with 0 mistakes and is graded as a success → box 1 (`103–108, 209–218`); a failed review goes to box 1, not 0. Zahájení skill = 50·(cards/total) + 50·(avgBox/6) → 58/100 after tracing every line once. Fix (S): first pass creates the card in box 0 due tomorrow; fail → box 0.

### F6.7 — minor — Moje chyby
- A failed position is re-queued in the same session and graded again (`src/views/Mistakes.svelte:128–133`), moving the card forward minutes after the answer was shown, and incrementing `ok` and the day counter. FSRS handles the scheduling reasonably (`src/lib/srs.ts:138–155`), but the tile „Opravené chyby – vyřešené aspoň 2ב is `box ≥ 2` (`Progress.svelte:75,90`), i.e. interval ≥ 7 days. Fix (S): same-session repeats are ungraded; label the tile „v dlouhém rozestupu (7+ dní)“.
- Accepting any move with drop < 5 as correct (`Mistakes.svelte:96–104`) is sensible.

### F6.8 — minor — plan steps ticked by other activity
- The themed puzzle step counts every puzzle of the day, incl. Bouřka (`Storm.svelte:65` `bumpDay('puzzles', solved)`), Woodpecker and course (`plan.ts:621` `done: min(goal, today.puzzles)`). Fix (S): count by exercise id from the usage log, as other steps do.

Sound in this area: PuzzleRunner counts a hint as a fail (`src/components/PuzzleRunner.svelte:179–182`); the daily puzzle is not re-recorded (`Puzzles.svelte:266–270`); Woodpecker does not double-count a position (`Woodpecker.svelte:86–90`); Technique ignores wins with take-backs; Storm does not touch the rating; help-level decision counts Strážce-stopped blunders (`helpDecision` in `teacher.ts`).

---

## 7. Daily plan (`plan.ts`, `todayPlan.svelte.ts`)

### F7.1 — important — the plan never schedules the games that feed the level
- The game step is always „Partie s trenérem“ or „Partie z typické pozice“ → `#/hra` / coach (`plan.ts:816–840`); default `gameMode` is `'coach'` (`store.svelte.ts:170`). After the fix only naostro games are rated, so for a user who follows the plan the most heavily weighted input of the level stays empty forever.
- **Fix (S).** One or two „Měřená partie naostro“ steps per week (when ≥ 3 days since the last rated game): „Jednou týdně bez pomoci – podle ní se počítá tvoje úroveň.“ Opens the new-game dialog preset to naostro, random colour, proposed opponent.

### F7.2 — important — the plan does not depend on the player's level
- `puzzleRating` is passed in but never read (`plan.ts:336`). `BASE_WEIGHTS` (0.34/0.24/0.24/0.18, `plan.ts:193`) are one person's goals hard-coded for everybody; data can shift at most half of the weight, and only after 10 logged mistakes (`plan.ts:254`). A beginner gets „Varianta naráz“, „Najdi plán“, „Hodnocení pozice“ in the rotation (`plan.ts:524–529`) like an 1800 player.
- **Fix (M).** Level bands for the plan: < 800 rules/board vision/mate-in-1/hanging pieces + short coach games; 800–1200 attention + basic tactics + basic mates/endgames; 1200–1600 add calculation drills; 1600+ add strategy/plans. Base weights from an onboarding question („Na čem chceš pracovat?“) and from the level, not constants.

### F7.3 — important — printed reasons are stronger than the evidence
- „N× … za 3 měsíce“ from N ≥ 2 without denominator (F5.1); „úspěšnost X %“ from ≥ 6 attempts of the minimum over 16 themes (F6.2); „X % chyb do 5 s“ from ≥ 4 mistakes without base rate (F5.2); „vypadá to, že pomáhá“ (F5.3); „Úloh na tohle téma máš za měsíc N, a v partiích pořád…“ (F5.4).
- **Fix (S).** A reason is printed with its n and only above a minimum: „(8 z 31 chyb v posledních 20 partiích bez pomoci)“; below the minimum print the generic reason („zatím málo partií – jedu podle obecného plánu“).

### F7.4 — minor
- Minutes are constants per exercise (`plan.ts:59–83`) and the weekly pillar deficits are computed from them; the app already times some drills (`recordDrill` ms). Use measured medians.
- The structure itself (warm-up from due mistakes → main pillar → second pillar by 7-day deficit → game → theory, budget from the median of real training days) is coherent and well tested in spirit; `planBudget`'s comeback rule is sensible.

---

## 8. Sync (`sync.ts`)

Sound: counters are summed against a common base (`sumMerge`, `sync.ts:166–185`), without a base the higher value wins (no inflation), history is de-duplicated by a unique key (`sync.ts:437–443`, `training.svelte.ts:279`), ratings/records/streaks are excluded from summing by `NOT_COUNTER` and ratings are then set explicitly.

- **F8.1 — important.** Ratings come whole from one device (`sync.ts:449–466`); results played on the other device since the last sync are lost from the rating but kept in the counters. Phone 1500 → 1480 after 10 puzzles, tablet 1500 → 1600 after 50: merged = 1600 with 560 puzzles. Fix: F-FIX-5 for games; for puzzles merge by delta `base + (a − base) + (b − base)` (S) or by a rated-attempt log (M).
- **F8.2 — minor.** "Přidat do účtu" with an empty base sums all counters (`sync.ts:425, 884–891`). Correct for independent data; if the device holds a restored backup of the same account, games, puzzles, theme counts and per-day numbers double. Fix (S): detect overlap (same `history` keys / same `stats.days` values) and offer „Nahradit“.
- **F8.3 — minor.** `sachmat.puzzles` progress is merged with per-field max (`sync.ts:569`, not in `COUNTER_KEYS`): `fail` reset to 0 on one device comes back from the other. Harmless for ratings.
- **F8.4 — minor.** Profile snapshots: local wins per week (`sync.ts:517–519`) — fine.

---

## 9. Online rating on the server (`netlify/functions/api.mts`)

`updateRatings` (367–383): Elo, start 1200, K = 40 for the first 10 rated games then 24, rated when ≥ 2 plies, floor 100.

- **F9.1 — important — games without a clock and without a move limit can be abandoned forever.** Creating a game with neither is allowed (`api.mts:2243–2247`: `limit = null` when no clock and no valid `moveLimitHours`); `claim` then answers „Tato partie nemá limit na tah“ (`api.mts:2416–2417`). The losing side simply stops moving; no rating change, ever. Fix (S): default 72 h per move for every untimed game; a scheduled function (there is already `netlify/functions/remind.mts`) auto-flags expired games instead of waiting for a manual claim.
- **F9.2 — important — farming is cheap.** Anonymous players start at 1200 with K = 40, any game with 2 plies is rated, no limit per pair. Two friends (or one person with a second device) alternating resignations move one account up until the gap is ~700 (then deltas round to 0); with fresh anonymous accounts as victims the ceiling is ≈ 1850–1900 (a win over a 1200 stops paying when 24·(1 − E) rounds to 0). Also resign-on-move-2 lets a player dump rating. Fix (S–M): rated only between accounts with a login; ≥ 10 plies for a rated *loss by resignation to count for the winner* (the resigner still loses); at most 4 rated games per pair per day; show „rating mezi přáteli“ with games count (already shows „?“ under 10 games, `src/views/Online.svelte:251,291` — good).
- **F9.3 — minor.** Read-then-update without a transaction (`api.mts:371–382`): two games of the same player finishing together both use the old rating; a crash between the two UPDATEs changes one player only. Fix (S): one SQL statement / transaction with `FOR UPDATE`.
- **F9.4 — minor.** One pool for 5-minute games and 7-days-per-move games; a tiny closed pool has no anchor, so 1200 means "average of my friends". Do not mix this number into the level (it is not — good) and say so in the UI: „Rating jen mezi hráči Šachmatu.“
- Sound: timeout with insufficient mating material is a draw (`api.mts:315–322, 2419–2424`); the version lock makes the rating update run once (`api.mts:333–360`); account deletion resigns open games (`1581–1592`).

---

## 10. Checked and found sound

- `ratingDelta` Elo formula, K 60/30 (`game.ts:182–187`); `recomputeGameRating` replays in time order with the same function (`gameRating.ts:25–38`); `forfeit()` counts an abandoned rated game as a loss and does not adapt the level (`Game.svelte:1120–1140`); all three "new game" entry points call it (`confirmNew`, pending position, gate); undo, hints, AI coach and "Zahrát si tuto pozici znovu" are unreachable during a naostro game (`Game.svelte:1103`, `GameExtras.svelte:54–56`, `GameFeed.svelte:30,41`).
- Puzzle Elo update, floor 400, rated only on first attempt, daily puzzle recorded once.
- `winPct`, classification thresholds, per-move accuracy formula (Lichess-compatible).
- `weekKey`, `snapshotBefore`, date arithmetic at local noon (no DST slips); streak and medal streak logic agree.
- FSRS scheduling of mistakes incl. seeding from old boxes (`srs.ts`).
- Help-level ladder (`HELP_LEVELS`, `helpDecision`, `readyForReal` in `teacher.ts`) counts Strážce-stopped blunders, needs 5 coach games since the last change.
- Tilt gate, fatigue note, plan budget from real minutes.
- Sync: summed counters, unique history keys, mistakes union by position, course merge (passed never reverts).
- Server: single rating update per finished game, timeout/draw rule, long-poll and clock handling were only skimmed, nothing score-related found.

---

## 11. Prioritised top 10

| # | Finding | Severity | Effort |
|---|---|---|---|
| 1 | F3.1 Opponent ladder non-monotonic (L4 "1300" beats L5–L7 "1500–2100"); one label for three different bots → one mechanism for all levels, per-style ratings, drop "≈ Elo" until calibrated, CI round-robin with Maia anchors. Existing `gameRating` values from engine-style L5–L7 games are inflated; recompute after the new table exists | critical | S now + M |
| 2 | F-FIX-1 `ratedGames ?? stats.games` on fresh installs | critical | S |
| 3 | F1.1 One declared scale; remove "−120"; range instead of a point; no tier name without data | critical | M |
| 4 | F2.1/F2.2 Adaptive ML test with novice block, new items every time, range output | critical | M |
| 5 | F-FIX-3/4/6 Close the self-selection holes: hint/skip = fail, themed = unrated, short naostro losses rated | important | S |
| 6 | F1.3 + F5.3 + F5.4 + F6.2 One shared "is this change real?" helper (rate test / 2 SE / shrinkage); silence everything below it | important | M |
| 7 | F1.4 + F4.2 Skills and attention KPI from unassisted games and first attempts only, rolling window, per-live-move rates | important | M–L |
| 8 | F7.1/F7.2 Plan schedules a weekly rated game and depends on level | important | S + M |
| 9 | F-FIX-2/5 Rated-game log as the source of truth (sync by union, clean history, correct W/D/L, no fake drop) | important | M |
| 10 | F3.2 + F4.1 Clear hash before opponent moves; one node-budgeted review routine for all game types | important | S + M |

Then: F9.1/F9.2 (online abandon/farming), F6.3/F6.4/F6.6 (Strážce mix, endgames, openings), F5.2 (haste base rate).

---

## 12. Proposal: one honest "your level" number

**What it claims.** „Odhad tvé síly na stupnici Lichess (rapid): 1180–1420, nejspíš kolem 1300.“ One scale, stated; always a range; the midpoint is secondary.

**Model.** A single latent strength θ (Lichess-rapid points) with a normal belief N(μ, σ²), updated by independent evidence sources, each with its own measured mapping and uncertainty:

| Source | Raw measure | Mapping to θ | Per-item information | Notes |
|---|---|---|---|---|
| Imported / linked Lichess or Chess.com games | the platform's own rating (rapid/blitz) from game headers | Lichess rapid: identity; blitz/Chess.com: published or self-measured offsets | σ ≈ 60 when ≥ 20 recent games | strongest evidence; if present it dominates |
| Rated naostro games (fixed protocol: random colour, clock, opponent within ±300) | win/draw/loss vs bot `b` | opponent rating `R_b` ± `SE_b` from the calibration table (F3.1), per style | Glicko-style update, opponent RD = `SE_b` | uncalibrated bots get `SE_b = 250` → they barely move μ |
| Rated first-attempt puzzles in the blind mix | solve/fail vs puzzle rating | θ_puzzle = θ + δ, where δ (puzzle-scale offset) is **estimated**, not assumed: start δ ~ N(300, 150²), update from users who have both sources; show the current δ | Elo/Glicko item response | themed, hinted, repeated puzzles carry no information |
| Entry / control test (adaptive, §2) | ML estimate ± SE on the puzzle scale | same δ | SE from the test (~110) | acts as the prior for a new user |
| Self-declaration in onboarding | band | prior N(band mid, 300²) | — | only a prior; vanishes after ~10 items |

**Update rule.** Glicko-1 is enough: keep (μ, RD); each rated item updates μ with step ∝ RD² and shrinks RD; RD grows with time (`RD² += c²·days`, c ≈ 4 points/√day → a year of inactivity ≈ +75). Sources update the same (μ, RD) through their mappings; source uncertainty (bot `SE_b`, δ's SD) is added to the item variance, so badly calibrated sources automatically weigh little. No hand-set weights 3/2/1.

**Display.**
- Range = μ ± 1.64·RD (90 %), rounded to 10: „1180–1420“. Bar on a 400–2200 axis with the band shaded; tier label only when the band fits inside ≤ 1.5 tiers, otherwise „Zatím mezi úrovněmi Hráč pro radost a Mírně pokročilý“.
- Under it, the evidence in one line each, with counts: „Partie naostro: 14 (naposledy před 3 dny) · Úlohy naslepo: 212 · Test: 6. 12. · Lichess: nepřipojeno“.
- If sources disagree by more than their joint 2 SD, say it instead of averaging it away: „Úlohy ti jdou výrazně líp než partie (asi o 250 bodů) – typické pro hráče, kteří v partii přehlížejí hrozby. Trénuj pozornost v partiích.“ This is itself diagnostic information for a coach.
- Change over time: „Za poslední 4 týdny +40 (v rámci nejistoty)“ vs „+140 – skutečné zlepšení“ using the 2-SE rule.
- Zero data: „Úroveň zatím neznám. Udělej vstupní test (15 min) nebo si zahraj měřenou partii.“ — no number, no badge.

**Suggested Czech strings.**
- „Odhad síly: 1180–1420 (stupnice Lichess rapid)“
- „Čím víc měřených partií a úloh naslepo, tím užší rozsah.“
- „Do odhadu se počítají jen výkony bez pomoci: partie naostro, úlohy napoprvé bez nápovědy a test.“
- „Síla soupeřů je změřená v zápasech proti sobě; přesnost ± 75 bodů.“ (after calibration)
- „Úlohy s nápovědou, opakované a tematické úlohy jsou trénink – úroveň nemění.“

**Implementation order.** (1) rated-item logs for games and puzzles (F-FIX-5) → (2) Glicko state + range UI with today's mappings and honest large uncertainties → (3) bot calibration table → (4) adaptive test → (5) Lichess account link as anchor and estimation of δ.

---

## Appendix — scratch scripts (not in the repo)

- `sims.mjs` — diagnostic mapping, Elo noise, selection bias, weakest-theme, repeat inflation, trend arrows.
- `match.cjs` (shared hash) / `match3.cjs` (hash cleared per search, `CLEAR=1`) + `sf.cjs`/`sf2.cjs` — opponent head-to-head; raw results in `results.jsonl`, `results2.jsonl`.
- `pz.mjs` — rating distribution of the shipped puzzle sets (base 5 236 puzzles 516–2299; themed sets 3 100–3 860 each, 504–2499).

Limits of the opponent measurement: 8–20 games per pair (a 10–0 or 19–1 result is unambiguous; 6–14 has a 95 % interval of roughly ±150 Elo), Node wasm single thread rather than a phone, L5+ are time-based so absolute numbers shift with CPU speed. The ordering results (L3 and L4 beat L5 10–0, L4 beats L6 10–0 and L7 7–1) are far outside those uncertainties; L8 was not measured. No offline data can tell what human rating any bot corresponds to.
