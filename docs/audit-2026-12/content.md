# Šachmat – audit of teaching content and learning path

Read-only audit of `/home/user/sachmat`. The tree was at 55b060a plus uncommitted 0.22 changes when the audit started; another session committed them during the audit (HEAD is now cadfc96). The only content file that differs is `whatsnew.ts`, and the cited line numbers were re-checked against cadfc96. Nothing in the repository was modified by this audit. Report language: English; proposed user-facing strings: Czech.

## 0. Verdict in one page

**What is there is good. What is missing is the two ends of the path and the path itself.**

- **Chess correctness is strong.** I machine-checked 282 positions for legality and FEN sanity, 106 move lines with Stockfish 19, 32 endgame positions against the 7-man tablebase, all 48 plan puzzles and all 14 typical positions. I found **no wrong move, no illegal position and no wrong win/draw claim**. The errors I did find are one factual statement, one misleading rule of thumb, three inconsistent definitions and two mislabelled motifs (section 3).
- **The content fits the current primary user well** (knows the rules, blunders from inattention, wants calculation, combinations and strategy). Level 1 of the course, the chapter „Myšlenkový postup“ and the attention drills are exactly on target.
- **It is not yet a path "from complete novice to mastery".** The honest range of the content is roughly 800–1700 playing strength:
  - **Below ~800 there is nothing.** No lesson teaches how pieces move, check, mate, castling, en passant, promotion or notation. The lowest onboarding choice is „Učím se – Znám pravidla, hraju málo“.
  - **Above ~1800 there is almost nothing.** The top course level is labelled 1500–2000, the puzzle database ends at 2299 (Lichess puzzle rating) and there is no advanced calculation, endgame theory or dynamic-play material.
- **The app cannot yet "accurately recognise the player's level".** The entry test can only output 830–1730, uses 3 items per area, and a retest serves the same 18 puzzles and the same 6 evaluation positions again.
- **Rich content, weak sequencing.** There are 24 lessons, 19 book chapters, 77 quiz items, 16 endgames, 48 plan puzzles, 32 master-plan tasks, 14 typical positions, 12 structures, 18 annotated games and 33 repertoire lines. Only the 24 lessons are sequenced. Openings, the endgame trainer, plan puzzles and master games are not part of the course, and the course itself is one tile inside the „Strategie“ group of the Training screen.

The single most valuable change is to turn the existing material into **one visible path with measured gates**, and to add a **Level 0 („První kroky“)** in front of it. Most of levels 1–4 can be assembled from content that already exists.

## 0.1 Method and what was verified

| Check | Scope | Result |
|---|---|---|
| FEN validity, piece counts, side-not-to-move in check, castling and en-passant fields, legality of every move | 282 positions (24 lesson examples, 103 book diagrams, 45 quiz positions, 16 endgames, 48 plan puzzles, 14 typical positions, 32 master-plan tasks), 18 famous games, 16 plan games, 33 repertoire lines | 0 errors. 1 cosmetic: en-passant square `b6` set where no white pawn can capture (`curriculum.ts`, lesson `visici-figury`) |
| Stockfish 19, depth 18, MultiPV 3: is the taught first move best, is every `#` a mate | 106 lines: 24 lesson examples, 58 book diagrams with a line, 24 quiz solutions | all confirmed; the 11 lines flagged by the script are deliberate "this is the mistake" demonstrations |
| Stockfish depth 24 on claims made in captions ("best defence is…", "also wins…", "Black must give the queen") | 21 sub-positions | all confirmed |
| Lichess 7-man tablebase: win/draw and "only move" claims | 32 positions (endgame trainer, book endgame chapters, quizzes, 2 lesson examples) | all confirmed, including every "jediný tah" claim |
| Stockfish depth 20 on plan puzzles (correct plan's first move vs. wrong plans) | 48 puzzles | consistent; one puzzle looked wrong at depth 20 and is correct at depth 26 |
| Stockfish depth 22 on typical positions | 14 positions | playable; two are only about +0.3 while the text implies a win (minor, section 3) |
| Read in full | all 24 lessons, all 19 chapters (10 571 words), all 77 quiz items, all 107 glossary entries, 28 of 48 plan puzzles, 5 master-plan tasks, 1 annotated game | – |
| Simulation of the entry test (`courseutil.ts`) | output range, repeatability | section 2 |

Throwaway scripts are in `/tmp/claude-0/s/743127856669/scratchpad/work/` (`legal.mjs`, `eng.mjs`, `sub.mjs`, `tb.mjs`, `plans.mjs`, `typ.mjs`).

Not verified: the 40 000 Lichess puzzles themselves, the texts of the remaining 27 master-plan tasks and 17 annotated games (moves were checked for legality only), and how anything looks on a phone (no server was started).

---

## 1. Curriculum coverage and ordering

### 1.1 What is taught where

**Course** (`src/content/curriculum.ts`, 24 lessons, linear):

| Level (label in app) | Lessons |
|---|---|
| 1 „Pozornost a základní taktika“ 700–1300 | 1 Myšlenkový postup · 2 Visící figury · 3 Mat jedním tahem · 4 Vidlička · 5 Vazba · 6 Mat na základní řadě · 7 Co hrozí? Obrana · 8 Mat dvěma tahy |
| 2 „Kombinace a propočet“ 1200–1700 | 9 Odtažený útok a dvojšach · 10 Obrácená vazba a rentgen · 11 Odlákání a vlákání · 12 Odstranění obránce · 13 Mezitah · 14 Tichý tah · 15 Propočet do konce · 16 Hodnocení pozice |
| 3 „Strategie a technika“ 1500–2000 | 17 Pěšcová struktura a slabá pole · 18 Útok na krále · 19 Plán ve střední hře · 20 Realizace výhody · 21 Obrana horší pozice · 22 Pěšcové koncovky · 23 Věžové koncovky · 24 Oběť a útok: mat třemi tahy |

Each lesson: 500–870 characters of text, one playable example, 3–4 „Postup v partii“ steps, practice (17× Lichess puzzles by theme, 7× a link to a drill), a test (21× 6–8 puzzles, 3× six generic evaluation positions) and three reviews of 3 puzzles.

**Book** (`book*.ts`, 19 chapters, 188 stated minutes, 103 diagrams, 4–5 quiz items each): Jak trénovat · Myšlenkový postup · Zahájení: zásady a pasti · Přehled zahájení · Italská · Londýnský systém · Černými proti 1.e4 · Černými proti 1.d4 · Taktika · Matové obrazce · Kombinace · Útok na krále · Propočet · Strategie · Plány ve střední hře · Pěšci a slabá pole · Koncovky: první kroky · Věžové koncovky · Praktická hra.

**Other content, not sequenced:** endgame trainer (16 positions), plan puzzles (48, nine themes), master-plan tasks (32, twelve structures), typical positions (14), structures (12), annotated games (18, only 2 at level 1), repertoires (4, 33 lines of 11–14 plies), glossary (107 terms, text only).

### 1.2 What a complete novice gets

Nothing that teaches the game.

- Onboarding's weakest option is „Učím se – Znám pravidla, hraju málo“ (`Onboarding.svelte:11`).
- The book opens with „Když umíš pravidla a chceš hrát lépe…“ (`book.ts:73`).
- `src/views/Rules.svelte` is „Moje zásady“ (three personal principles), not the rules of chess.
- A search of `src/` for piece movement, „braní mimochodem“, „proměna“ as taught topics finds only four glossary definitions (rošáda, en passant, pat, proměna) – text only, no diagram, and the rošáda entry gives no conditions.
- Piece values are first stated in the course in lesson 16 (`curriculum.ts:436`), although lesson 2 already relies on them („útočí levnější figura na dražší“).
- Czech notation (K D V S J, x, +, #, O-O) is used from the first caption („Da4+“, „Sxa8“) and never explained.
- The entry test's floor is 830; the easiest puzzle in the bundled base set is rated 516; the weakest opponent is „≈ 600“.

Useful pieces that already exist for a first-steps track: mate with the queen and with two rooks (endgame trainer and `maty` chapter), the drill „Cesta jezdce“, about 450 puzzles rated under 800, the stalemate quiz item, the „Co hrozí?“ button.

### 1.3 Ordering problems in the existing course

1. **Endgames come last and too late.** Opposition, key squares and the rule of the square are in lesson 22, labelled 1500–2000 (`curriculum.ts:603`). In the Steps method they are Step 2–3 material (about 1000–1400). Mate with queen and with rook are not in the course at all.
2. **Openings are absent from the course.** Seven book chapters are referenced by no lesson: `jak-trenovat, zahajeni, prehled-zahajeni, italska, londynsky-system, obrana-e4, obrana-d4`. The five opening principles have no lesson, practice or test.
3. **Counting attackers and defenders has no lesson.** It is the core skill against hanging pieces. It is explained well in the book (`propocet`, „Výměna na jednom poli“) and has a drill („Spočítej a ohodnoť“) but sits outside the path.
4. **Motifs taught in the book but not in the course:** chycená figura, přetížení, přerušení, uvolnění pole, desperado. Lichess themes exist for three of them (`trappedPiece`, `interference`, `clearance`).
5. **Lessons 15 and 24 overlap.** Both are "calculate a forced mate in three" (`mateIn3`), eight lessons apart, with near-identical steps.
6. **Converting an advantage is at level 3** („Vyměňuj figury, ne pěšce“, lesson 20), though a 1000-rated player needs it as soon as they start winning pieces.
7. **Strategy is three lessons** (17, 18, 19) while the app holds 48 plan puzzles in nine themes, 32 master-plan tasks and 12 structures that are not attached to any lesson.

### 1.4 Gap table by level band

Bands are approximate playing strength. "Have" lists what exists today, wherever it lives.

| Band | Have | Missing |
|---|---|---|
| **0–600** complete novice | Glossary text for rošáda, en passant, pat, proměna; mate with Q and with 2R (trainer); „Cesta jezdce“; ~450 puzzles under 800 | **Everything else:** board and coordinates, how each piece moves and captures, check and the three ways out, mate vs. stalemate, castling rules, en passant, promotion, piece values, notation, draw rules, "take the free piece" and "is it protected?" exercises, a first game against a very weak opponent with full guidance |
| **600–1000** | Lessons 1–4 and 7; chapters Myšlenkový postup, Zahájení, Taktika, Matové obrazce (5 patterns), Koncovky: první kroky; trainer: K+P on the 6th, čtverec, krajní pěšec; drills Strážce, Rychlý sken, Co se změnilo? | Lesson on counting attackers/defenders; opening principles as a tested lesson; mate with the rook as a lesson; a fuller mate-pattern set (Anastasia, Boden, hook, corner, opera, Damiano, Greco, Lolli – the theme names already exist in `themes.ts`); safe trades; avoiding stalemate when winning; draw rules |
| **1000–1400** | Lessons 5, 6, 8, 9–12; chapters Kombinace, four repertoire chapters; repertoire trainer; trainer: opozice (2), obrana proti pěšci; 8 level-1 plan puzzles | Opposition and key squares at this level (now at 1500+); trapped piece, overloading; basic rook-ending rules; "when ahead, trade pieces"; a first repertoire inside the path; time management and tilt as a lesson (one section in `prakticka-hra`); first plans (worst piece, open file) as lessons |
| **1400–1800** | Lessons 13–24; chapters Propočet, Strategie, Plány, Pěšci a slabá pole, Útok na krále, Věžové koncovky; 28 level-2 plan puzzles; master plans; typical positions; structures; Technika; Ubraň horší pozici; Lucena, Philidor, Vančura | Calculation beyond "checks and captures first" (elimination, comparison, opponent's resources, when to stop); prophylaxis, exchanges, bishop pair, space, pawn majority, two weaknesses as lessons (they exist only as isolated puzzles); minor-piece endings; opposite-coloured bishops; queen endings; defence beyond one lesson; model games tied to lessons |
| **1800–2200** | Top slice of level 3; 12 level-3 plan puzzles; 11 level-3 master plans; 10 level-3 games; ~930 puzzles rated 2000–2299 | **A whole level:** advanced calculation, initiative and compensation, positional sacrifice, transformation of advantages, rook endings II (4 v 3, short/long side, rook + rook pawn), pawn endings III (triangulation, corresponding squares, Réti, shouldering), Q v pawn on the 7th, R v minor piece, repertoire depth beyond move 7, practical play (clock, preparation, psychology), puzzles above 2300 |
| **2200+** | Nothing | Everything. Realistically out of scope for now – say so honestly in the app rather than imply it |

---

## 2. Pedagogy

### 2.1 Explain → example → guided practice → test → spaced review

| Stage | State | Evidence |
|---|---|---|
| Explain | Good. Short, concrete, second person, ends with „Typická chyba:…“ | all 24 lessons; average 606 characters |
| Example | Thin. **One** auto-played example per lesson, no second or contrasting example, no "now you try" on the example itself | `Lesson.example` is a single object (`curriculum.ts:14`) |
| Guided practice | Partly. Puzzles have Socratic hints and an automatic explanation; 7 lessons instead link out to a drill and the learner has to find the way back | `Course.svelte:486` |
| Test | Weak as a mastery gate (2.2) | `Course.svelte:127–145` |
| Spaced review | Minimal: 3 puzzles at +3, +10, +30 days, then never again | `teacher.ts:19–24` |

### 2.2 Gating is completion, not mastery

- **Pass mark 5 of 6 (level 3: 6 of 8), unlimited immediate retries with fresh puzzles** (`Course.svelte:127–145`, `course.svelte.ts:46–60`). A learner who really solves 70 % of such puzzles passes a single attempt with probability 0.42 and within three attempts with 0.80; at 60 % it is still 0.55 within three attempts. The gate measures persistence.
- **Practice is optional.** One can open a lesson and press „Test“.
- **Three strategy lessons are tested with content unrelated to the lesson.** Lessons 17 (weak squares) and 19 (plan) are passed by 4 of 6 random "who is better?" positions (`test: { kind: 'eval', count: 6, pass: 4 }`). Lesson 20 (converting an advantage) is tested with `endgame/advancedPawn/promotion` puzzles; lesson 21 (defending worse positions) with `defensiveMove` tactics.
- **Lesson 1 (thought process) is tested by finding hanging pieces**, not by the pre-move check it teaches. The drill that does measure it (Strážce) is not the test.
- **No time component.** For an attention problem, speed and consistency matter as much as accuracy.

### 2.3 Prerequisites

Linear unlock only (`courseutil.ts:107–113`). The entry test places by one overall number into level 1, 2 or 3 (`rating < 1150 ? 1 : rating < 1550 ? 2 : 3`, `courseutil.ts:191`). It does not open or close individual lessons by area, so a 1500 player with no endgame knowledge starts at lesson 9 and reaches opposition 13 lessons later.

### 2.4 The entry test cannot do the job it is given

Simulated with the real code and the bundled puzzle set:

- **Output range is 830–1730.** Three fixed difficulties (900/1300/1700, `courseutil.ts:159`) and the formula `avg + 800·(share − 0.5) ± 50`. All wrong → 830; all right → 1730. A novice and a 2100 player are both outside what it can report.
- **Coarse and noisy.** One puzzle moves the estimate by 44 points; the 95 % interval is about ±185 points. Level boundaries are at 1150 and 1550.
- **Three items per area.** A player who truly solves 60 % in an area is reported as "weak" there (0 or 1 of 3) 35 % of the time. That label then drives „Na tyhle oblasti se zaměří i denní plán“ and the proposed monthly focus (`teacher.svelte.ts:184–187`).
- **The retest is the same test.** `diagnosticPuzzles(all)` is called with its default seed 2026 (`Diagnostic.svelte:65`) and the evaluation positions with `seeded(7)` and an empty "seen" set (`:70`). I ran it twice: identical 18 puzzles. The 28-day „kontrolní test“, the medal „zlepšení v kontrolním testu“ and the monthly-plan verdict therefore partly measure memory of the answers.
- **The „Koncovky“ area does not measure endgame knowledge.** It selects by the Lichess phase tag `endgame`; the three puzzles drawn are a capturing-defender tactic, a rook-ending defensive move and a discovered attack.
- **No knowledge items at all** (opening principles, basic mates, opposition, plans), so placement into level 3 says nothing about strategy or endgames.

### 2.5 Forgetting

| Content | Review mechanism |
|---|---|
| Own mistakes from games | FSRS, target retention 0.93 (`srs.ts`) – excellent |
| Repertoire lines | Leitner boxes (`OpeningTrainer.svelte:75–106`) |
| Failed puzzles | return after 5 puzzles; hinted ones after 20 |
| Course lessons | 3 theme puzzles at +3/+10/+30 days, then nothing |
| Book quizzes, plan puzzles, master plans, endgame positions, typical positions | none – solved once, flagged done |

The scheduler already exists and is used for one content type only.

### 2.6 Cognitive load for a phone session

- Lessons are well sized: about 100 words, one board, 8–10 practice puzzles, 6–8 test puzzles (15–25 minutes, resumable).
- **Lesson 22 „Pěšcové koncovky“ packs five concepts** (opozice, klíčová pole, vzdálený volný pěšec, průlom, zugzwang) into 872 characters with one example (the breakthrough). Its steps mention the rule of the square, which the lesson text does not explain. Practice is tactical puzzles rated 1500–2000, not the opposition positions in the endgame trainer.
- **Lesson 23 „Věžové koncovky“ names Lucena and Philidor without showing them.** The example is the a7 skewer trick; practice is `rookEndgame` puzzles. The Lucena and Philidor trainer positions exist and are not linked.
- **„Přehled zahájení“ is a wall:** 2 382 words, 62 blocks, 18 diagrams, labelled 14 minutes. For comparison „Taktika“ is 611 words and labelled 16 minutes, „Koncovky“ 231 words and 8 minutes. The `minutes` values are not on one scale.
- The entry test is 24 items in one sitting; resumable, which helps.

---

## 3. Chess correctness

### 3.1 Sampled items (all passed unless listed in 3.2)

Far more than 40 items; representative list:

- **Lesson examples (24/24):** e.g. `Qa4+` winning the g4 bishop; `Bc4` pinning the queen; `Qe8+ Bxe8 Rxe8#`; `g6!` against `Qh5+` (engine: only move, +2.4 for Black; `Kd8` −8.6); quiet `Qf6` (best defence `Re1+ Rxe1 Qf8` loses the queen, as stated); perpetual `Qf4+/Qc1+` (0.00, everything else −9.7); breakthrough `b6!`; `Rh8!` skewer trick (tablebase: only winning move); Greek gift in lesson 18 (+2.2 to +3.6, `Kg6` is indeed the best defence as the caption says).
- **Book diagrams (58 with lines):** Légal's mate, Noah's Ark, Elephant trap, Lasker trap in the Albin, Siberian trap, Fried Liver, the `…Nd4` Blackburne trap, the French `Bb5+` trap, Dutch `Qxh5+/Bg6#`, Caro-Kann `Nd6#`, QGA `Qf3`, London `Nxd5` (+7.1, best), all five mate patterns, desperado `Nxd7`, interference `Nd6+`, clearance `Bg6+`, `Rxg7+` (the note „Vyhrává i 1.Dxh6“ is right: mate in 4).
- **Endgames (32 tablebase checks):** Lucena in three versions, Philidor in two, Vančura, king cut off by two files (win) vs. one (draw), `Ke3` only winning move, `Kc7` only drawing move, `Kd7` only drawing move against the rook pawn, `Ke6/Ke7` the only draws with the wrong bishop, `Rd1` the only win in „odříznutí krále“, the quiz remark that `Rf8?` leads to stalemate after `…Kxf8`, and that after `Rc1?? Rxc1` only `Ke7` draws. All exactly as written.
- **Quizzes (24 board solutions, 21 diagram multiple-choice):** Budapest `…Nd3#` trap, Réti–Tartakower double check, `…Qxc3!` overload, the "does the Greek gift work here?" item (`…Bxg5` refutes, correct), stalemate `Qf7`.
- **Plan puzzles (48):** correct plan's first move within 0.25 of the engine's best in all but 4 old puzzles where several moves are equal; wrong plans that claim a concrete refutation (`…e5?` losing a piece, `e4?` losing a piece, `Rd7??` back-rank mate) are all real.
- **Glossary (107 definitions read):** accurate apart from 3.2.

### 3.2 Errors and misleading statements found

| # | Sev. | Where | Problem | Fix |
|---|---|---|---|---|
| E1 | important | `book-extra3.ts:96`; glossary `book-extra3.ts:444` | „Sicilská obrana (1.e4 c5) je **na všech úrovních nejčastější** odpovědí na 1.e4.“ False for the app's audience. The app's own data (`public/data/book/*.json`) gives after 1.e4: band 900 – e5 61 %, c5 5 %; 1200 – e5 54 %, c5 9 %; 1500 – e5 45 %, c5 14 %; 1800 – e5 33 %, c5 22 %. | „Sicilská obrana (1.e4 c5) je nejčastější odpovědí na 1.e4 mezi mistry. V klubových partiích potkáš častěji 1…e5, ale čím silnější soupeř, tím častěji sicilská.“ Glossary: „Nejostřejší odpověď na 1.e4 a mezi mistry i nejčastější.“ |
| E2 | minor | `book-extra.ts:337`, `book-extra2.ts:646`, `glossary.ts:492`, `curriculum.ts:467` | „Jezdec na opěrném bodě **bývá silnější než věž**.“ Stated four times as a general rule. It is true only for a deep, supported outpost in a closed position and invites bad exchange sacrifices. | „Jezdec na opěrném bodě hluboko v soupeřově táboře má někdy cenu věže.“ |
| E3 | minor | `book.ts:578` vs `book.ts:570`, `glossary.ts:645`, `quizzes.ts:306` vs `book-extra.ts:314` | Three different definitions of a passed pawn. `book.ts:578` („nemá před sebou soupeřovy pěšce“) omits the adjacent files and is wrong; the glossary and quiz omit "in front"; only `book-extra.ts:314` is right. | One wording everywhere: „Pěšec, před kterým – na jeho sloupci ani na sousedních sloupcích – nestojí žádný soupeřův pěšec.“ |
| E4 | minor | `book-extra.ts:210` | Heading „Oběť na základní řadě (vlákání)“ over `Qxe8+ Rxe8 Rxe8#`. That is a plain back-rank exchange combination, not attraction; the true attraction example is in `taktika` (`Qg8+ Rxg8 Nf7#`). | Rename to „Oběť na základní řadě“ and drop „(vlákání)“, or replace the example. |
| E5 | minor | `curriculum.ts:355` (lesson Mezitah) | The goal says „před ‚samozřejmým‘ braním zpět najít silnější vložený tah“, but in the example (`…Bxc3+` before `…Qxd5`) nothing is being recaptured; it is removal of the defender with check. The book's example (`Rxe8+!` before `Nxd4`) is a clean zwischenzug. | Use the book position `4r1k1/ppp2pp1/7p/8/3q4/5N1P/PPP2PP1/4R1K1 w` as the lesson example and move the current one to „Odstranění obránce“. |
| E6 | minor | `typical.ts` – `dobry-jezdec-spatny-strelec`, `jezdec-proti-strelci-cerny` | Text implies a win („Koncovka se vyhrává trpělivostí“, „černý nemá žádnou protihru“); engine evaluation is about +0.3 for the learner's side at depth 22, and the learner plays it against the engine. | Say what success is: „Cíl: zlepšit pozici a nic nepustit. Proti přesné obraně to může skončit remízou.“ |
| E7 | minor | `book-extra2.ts:524` (Věžové koncovky, „Odříznutý král“) | „O dva sloupce … obvykle vyhraje. O jeden sloupec to často nestačí.“ True for a pawn on the 4th rank as shown; with the pawn on the 5th one file is enough. | Add: „Čím dál je pěšec, tím méně stačí: s pěšcem na 5. řadě už jeden sloupec.“ |
| E8 | cosmetic | `curriculum.ts` lesson `visici-figury` FEN | En-passant field `b6` although no white pawn can capture. Harmless in chess.js; some tools reject or normalise it. | Replace `b6` with `-`. |

No wrong evaluations and no wrong moves were found.

---

## 4. Czech language quality

**Overall: very good.** Natural, direct, consistent „ty“ address, encouraging without being childish. Piece names (král, dáma, věž, střelec, jezdec, pěšec) and notation letters (K D V S J) are used consistently; I found no „kůň“ or „královna“. Black's moves are written with „…“. The issues are consistency and a few gaps.

| # | Sev. | Evidence | Fix |
|---|---|---|---|
| L1 | minor | Entry-test area label „Dvojitý útok, vazba, **průvlek**“ (`courseutil.ts:153`). Everywhere else: „dvojí úder“, „obrácená vazba“. „Průvlek“ appears once in the whole app. | „Dvojí úder, vazba, obrácená vazba“ |
| L2 | minor | „zaostalý pěšec“ 18× (plans, games) vs „opožděný pěšec“ 6× (book, glossary term). The glossary alias list has only „opožděného pěšce“, so the commoner form is never linked. | Pick one (the standard term is „opožděný“; if „zaostalý“ stays, add it as an alias). |
| L3 | minor | „úhlopříčka“ 5× (lessons) vs „diagonála“ 74×; „vázaná figura“ (lesson 5) vs „svázaná“ (book); „dlouhá figura“ (`curriculum.ts:264, 266`) vs „dalekonosná figura“ (glossary); „řetězec pěšců“ (`plans.ts:90`) vs „pěšcový řetěz“ (60×); „nestejnobarevní“ 3× vs „nestejnopolní“ 3× střelci. | One term each: diagonála, svázaná, dalekonosná, řetěz, nestejnopolní. |
| L4 | minor | „Šachový **engine** se nepodařilo spustit“ (`Defend.svelte:196`) vs „Šachový **motor** se nepodařilo spustit“ (`Game.svelte:1520`, `Replay.svelte:223`, `GameReport.svelte:99`, `OwnGame.svelte:164`). „engine“, „motor“, „počítač“ and „Stockfish“ all appear in user-facing text. | „motor“ in running text; „Stockfish“ only in About. |
| L5 | minor | „Londýnský systém“ capitalised 16×, lower-case 8×; also „Londýn“. | „londýnský systém“ (lower case), „Londýn“ as the colloquial short form. |
| L6 | minor | Plural bugs in `Course.svelte:338` (`${st.tries} pokusy` → „5 pokusy“) and `:341` (`procvičeno {st.practice} úloh` → „procvičeno 1 úloh“). The app has a correct three-way plural pattern elsewhere (`Home.svelte:125`). | 1 pokus / 2–4 pokusy / 5+ pokusů; 1 úloha / 2–4 úlohy / 5+ úloh. |
| L7 | minor | Masculine-only forms: „Prošel jsi celým kurzem“, „kdyby sis chtěl“, „zvolil“, „dodržel“. | Neutral rewrites: „Máš za sebou celý kurz. Gratuluji!“, „kdyby sis chtěl(a)“ → „pro případ, že si chceš něco zopakovat“. |
| L8 | minor | Jargon used in level-1 texts but absent from the glossary: „lehká figura“, „těžká figura“, „základní řada“, „šach“, „mat“, „sloupec/řada/diagonála“, „dvojice střelců“, „iniciativa“, „kompenzace“, „prostor“, „pěšcová většina“. Lesson 6 says „mat druhou těžkou figurou“. | Add about 15 basic entries; needed anyway for Level 0. |
| L9 | minor | „Úroveň“ names five different scales: course level 1–3, opponent „Úroveň 1–8“, profile tier („Úroveň: Začátečník“), stars 1–3 on puzzles/endgames/games, onboarding's four choices. | Course: „Stupeň 1–6“; opponent: „Soupeř ≈ 900“; profile: „Výkonnost“. |
| L10 | minor | Theme name „Nevýhoda tahu“ (`themes.ts:40`) while lessons, glossary and the filter say „zugzwang“. „Woodpecker“ is untranslated although the route is `/trenink/datel`. | „Zugzwang (nevýhoda tahu)“; „Datel (Woodpecker)“. |
| L11 | minor | Rating numbers („700–1300“) are shown without saying which scale. They are Lichess puzzle ratings, noticeably higher than over-the-board or Chess.com ratings. | One line under the course title: „Čísla odpovídají obtížnosti úloh, ne turnajovému ratingu.“ |

I noticed no spelling errors in the lessons, book, quizzes or glossary.

---

## 5. Step-by-step guidance

### 5.1 First launch

1. Onboarding asks „Jak silně hraješ?“ with four options, the lowest presuming the rules, then shows four feature slides and ends with **„Zahrát první partii“** or „Rozhlédnu se sám“ (`Onboarding.svelte:111–112`).
2. Home then shows „Tvůj plán na dnes“ whose first step is **„Vstupní test kurzu“** (`plan.ts:675–685`).

So the app gives two different first steps within a minute, and the self-declared level (which sets opponent and puzzle rating) is later overwritten by the test only if fewer than 30 puzzles were solved (`Diagnostic.svelte:106`). A novice has no branch at all.

### 5.2 Home – good

One primary button („Spustit dnešní trénink“), steps with minutes, the reason shown only for the current step, rarely used cards collapsed. This is the strongest guidance element in the app and should become the spine of the path.

Remaining weakness: the plan answers "what today?" but nothing answers "where am I on the way and what comes after?". The profile tier (6 names) and the course level (3) are unrelated scales.

### 5.3 Training – too many choices

Counted in `Training.svelte`:

- 1 „today“ card
- **21 exercise tiles** in 4 groups (5 + 6 + 6 + 4)
- 7 links under „Partie a rozbor“
- inside „Propočet“ another 6 drills plus 2 linked ones

That is **29 entries on one screen and about 35 destinations**. The default view shows 2 tiles per group, which helps, but the logic that decides which tiles are hidden is invisible to the user.

**The course is one of those 21 tiles and sits in the group „Strategie“** (`Training.svelte:107–111`), although its first 16 lessons are attention and tactics. It is not in the bottom navigation (Domů, Hra, Online, Trénink, Knížka, Nastavení). The book, which duplicates much of the course, is.

### 5.4 Where a learner gets lost

- After a lesson whose practice is a drill (7 lessons): the link leaves the course and nothing leads back.
- After finishing level 3: „Prošel jsi celým kurzem. Gratuluji! 🎉“ and no next step, while 48 plan puzzles, 32 master plans and 16 endgames may be untouched.
- Book vs. course: two tables of contents for largely the same material, with no statement of which is the main line.
- Openings: six chapters and a trainer, reachable only by browsing.

---

## 6. What the best products do better in content terms – and what to adopt

| Product | What it does better | Adopt concretely |
|---|---|---|
| **Lichess Learn / Practice** | Interactive basics: one board task per rule (move the rook to the star, capture, protect, get out of check, mate in one, castle, en passant, stalemate). Practice: curated positions per motif with an objective goal played against the engine. | Level 0 as 12 micro-lessons of 5–8 board tasks each, no reading longer than two lines. Reuse the endgame trainer's goal/limit mechanism for curated motif positions. Add the missing mate patterns as a curated set. |
| **ChessKid** | Tiny steps, immediate reward, mini-games for piece movement, nothing assumed. | „Seber všechny hvězdy“ per piece; pawn-only and pawn-plus-king mini-games before full chess. |
| **Dr. Wolf** | A first game in which the coach explains every move in plain sentences and offers take-backs; lessons = explanation → guided examples → practice. | A „První partie“ mode for Level 0: opponent ≈ 400, coach comments every move, unlimited take-backs, no rating. The app already has the coach, Strážce and „Co hrozí?“. |
| **Chess Steps (Stappenmethode)** | Strict order with board vision before tactics (attack, defend, count); every theme followed by **mixed** exercise sheets where the theme is not announced; separate „thinking ahead“ work; explicit level targets per step. | (a) A counting lesson before „Visící figury“. (b) After every 3–4 lessons a „Smíšený test“ of 12 unlabelled puzzles from all earlier lessons as the real gate. (c) Endgame basics moved into steps 1–3. |
| **Yusupov (Build / Boost / Evolution)** | Themes interleaved across tactics, strategy, endgame, calculation and openings in every block; each chapter ends with 12 graded positions scored in points with pass / good / excellent marks; full solutions required, not just the first move. | Interleave: each level gets tactics, endgame, opening and strategy units instead of three single-topic levels. Score tests in points with three marks; the app already has „Zapiš celou variantu“ and „Varianta naráz“ – use them as the test for calculation lessons. |
| **Chessable MoveTrainer** | Every taught position is a card on a spaced-repetition schedule; "learn" and "review" are separate queues; difficult items come back sooner. | Put every taught item (lesson example, book quiz position, endgame position, plan puzzle, repertoire line) on the existing FSRS scheduler. One daily „Opakování“ queue instead of five separate mechanisms. |
| **Chess.com Lessons** | A visible ladder (New to Chess → Beginner → Intermediate → Advanced → Master) with one obvious „next lesson“ and per-move feedback inside the lesson. | One path screen with levels and units, current unit highlighted, one button „Pokračovat“. Make the lesson example interactive: the learner plays the key move, the coach reacts. |
| **Aimchess** | Scores from the user's own games in several categories compared with players of the same rating; exercises generated per weakness. | The app already classifies mistakes and tracks „Co ti pomáhá“. Missing: comparison with a reference for the user's level, and using the game-derived profile (not 3 test puzzles) to open or prioritise path units. |

---

## 7. Findings

Severity: critical = blocks the stated goal; important = clearly weakens learning or trust; minor = polish. Effort: S ≤ 1 day, M = several days, L = weeks.

| ID | Sev. | Finding | Evidence | Fix | Effort |
|---|---|---|---|---|---|
| F1 | critical | No rules / first-steps track; a complete novice cannot start | §1.2; `Onboarding.svelte:11`, `book.ts:73` | Level 0 „První kroky“ (12 interactive micro-lessons, §8) and a fifth onboarding choice: **„Šachy ještě neumím“ – „Naučím tě pravidla krok za krokem.“** | L |
| F2 | critical | Entry test cannot recognise level: range 830–1730, ±185 points, 3 items per area, no knowledge items | §2.4; `courseutil.ts:159–193` | Adaptive test: start at the self-declared level, step ±150 after each answer, 20–24 items, range 500–2300, report „odhad 1250 ± 100“. Add 6 knowledge items per stage (rules, basic mate, opposition, opening principle, plan). Feed game results and puzzle rating into placement, with the test as one input | M |
| F3 | critical | Retest is identical (same 18 puzzles, same 6 positions) | `Diagnostic.svelte:65, 70`; simulation | Seed by test number and exclude every puzzle id and position already used in earlier tests. Interim: `diagnosticPuzzles(all, 2026 + hist.length * 101)` and pass the seen set to `pickFresh` | S |
| F4 | critical | No single path: course hidden under „Strategie“, most content not sequenced, no next step after lesson 24 | §1.1, §5.3–5.4; `Training.svelte:107–111` | One screen „Cesta“ (§8) reachable from Home and the bottom navigation; every content type attached to a unit; book becomes the reference shelf of the path | M |
| F5 | important | Ordering: endgames last and late, basic mates and openings absent from the course, piece values first in lesson 16, lessons 15/24 duplicate | §1.3 | Re-sequence as in §8; mostly moving and wrapping existing content | M |
| F6 | important | Gate is completion, not mastery: 5/6, unlimited instant retries, practice optional | §2.2; `Course.svelte:127–145` | Pass = two successful tests on different days, or ≥ 80 % over the last 20 first-try items of the unit's themes at the unit's rating band; after a failed test require 5 practice items first. Message: **„Skoro. Zopakuj si 5 úloh a zkus test znovu.“** | S–M |
| F7 | important | Strategy and technique lessons are tested with unrelated items | §2.2; lessons 17, 19, 20, 21 | Test 17 with plan puzzles of themes `sloupce` + `pesci`, 19 with `kridlo` + `prulomy`, 20 with `koncovka` + Technika positions, 21 with „Ubraň horší pozici“. All exist | S |
| F8 | important | Overloaded and under-illustrated lessons: 22 (five concepts, one example), 23 (Lucena/Philidor named, not shown); one example per lesson overall | §2.6; `curriculum.ts:603–656` | Split 22 into „Opozice a klíčová pole“ and „Průlom a vzdálený pěšec“; 23 into „Aktivní věž“ and „Lucena a Philidor“. Use the endgame-trainer positions as practice. Allow 2–3 examples per lesson: shown → guided → solo | M |
| F9 | important | Forgetting handled for mistakes and openings only; lesson reviews stop after three | §2.5; `teacher.ts:19–24`, `srs.ts` | All taught items on FSRS; one daily queue **„Opakování: 6 pozic“** as the first step of the plan | M |
| F10 | important | Too many choices; five meanings of „úroveň“; onboarding and plan disagree on the first step | §5.1, §5.3, L9 | Onboarding ends with **„Zjistit, kde začít“** (the test) for those who know the rules and „První kroky“ for those who do not. Training: four groups with one recommended tile each plus **„Všechna cvičení“**. Rename the scales | S–M |
| F11 | important | Nothing above ~1800; puzzles end at 2299 | §1.4 | Level 5 (§8) and import of puzzles rated 2300–2800 with the existing script; until then state the range honestly: **„Kurz tě dovede zhruba k úrovni silného klubového hráče.“** | L |
| F12 | important | Factual error on the Sicilian, contradicted by the app's own data | E1 | Text in E1 | S |
| F13 | minor | Misleading outpost rule; three passed-pawn definitions; two mislabelled motifs; two over-promising typical positions; rook cut-off simplification; FEN ep field | E2–E8 | As listed | S |
| F14 | minor | Terminology and grammar inconsistencies | L1–L11 | As listed; add a short terminology list to the repo so new texts follow it | S |
| F15 | minor | „Přehled zahájení“ is 2 382 words labelled 14 minutes; `minutes` not on one scale | §2.6; `book-extra3.ts:12` | Split into five chapters by section (otevřené, polootevřené, zavřené, indické, křídelní + gambity); compute minutes as words/150 + 0.5 per diagram | S |
| F16 | minor | Entry-test area „Koncovky“ measures a phase tag | §2.4; `courseutil.ts:157` | Use `pawnEndgame`, `rookEndgame`, `zugzwang` only, plus two knowledge positions from the endgame trainer | S |
| F17 | minor | Only 2 of 18 annotated games are level 1; 5 mate patterns taught | §1.1 | Add 4–6 short level-1 games (Légal, a Fried Liver game, a back-rank game); extend „Matové obrazce“ to about 12 patterns | M |
| F18 | minor | Glossary has no diagrams and lacks basic terms | L8 | Add an optional `fen` to `Term` and about 15 basic entries | S–M |

---

## 8. Proposed complete curriculum skeleton

Six levels plus an honest "beyond". Each level mixes tactics, endgame, opening and strategy (Steps/Yusupov principle) and ends with a mixed, unlabelled test. Legend: **E** = existing lesson, used as is · **A** = assemble from existing content (wrap as lesson, add test) · **N** = new content to write.

### Stupeň 0 – První kroky (0 → 600) · all new, 12 micro-lessons

| Unit | Goal in one line | Source |
|---|---|---|
| 0.1 Šachovnice | Find any square by name; sloupce, řady, diagonály | N |
| 0.2 Věž, střelec, dáma | Move and capture with the long-range pieces | N |
| 0.3 Jezdec | Move and capture with the knight | N + drill „Cesta jezdce“ |
| 0.4 Pěšec | Move, capture, promote | N |
| 0.5 Král a šach | Recognise check and the three ways out | N |
| 0.6 Mat a pat | Tell mate from stalemate; give mate in one | N + ~450 puzzles under 800, quiz item `koncovky[2]` |
| 0.7 Rošáda a braní mimochodem | Castle correctly; take en passant | N (glossary texts exist) |
| 0.8 Hodnota figur | Know 1-3-3-5-9 and judge a trade | A: `propocet` section, glossary „hodnota figur“ |
| 0.9 Notace | Read and write K D V S J, x, +, #, O-O | N |
| 0.10 Remízy | Pat, opakování, 50 tahů, málo materiálu | N |
| 0.11 Mat dámou a dvěma věžemi | Mate a lone king | A: trainer `mat-damou`, `mat-dvema-vezemi`; `maty` „schody“ |
| 0.12 První partie | Play a full game with three opening rules | A: `zahajeni` „Pět zásad“; new guided-game mode |
| Zkouška | 15 mixed tasks | N |

### Stupeň 1 – Nepřehlížej (600 → 1000)

| Unit | Goal | Source |
|---|---|---|
| 1.1 Útočníci a obránci | Count attackers and defenders of a square | A: `propocet` „Počítej útočníky…“, drill „Spočítej a ohodnoť“ |
| 1.2 Visící figury | Spot unprotected pieces on both sides | E lesson 2 + Rychlý sken |
| 1.3 Myšlenkový postup | Checks, captures, threats before every move | E lesson 1; test = Strážce |
| 1.4 Co hrozí? Pět obran | Find the threat and the right defence | E lesson 7 + Co se změnilo? |
| 1.5 Mat jedním tahem a matové obrazce I | Recognise 8 basic mating pictures | E lesson 3 + `maty`; N: 3 more patterns |
| 1.6 Zásady zahájení a pasti na f7 | Develop, castle, avoid early traps | A: `zahajeni` + quiz; games Morphy, Réti–Tartakower |
| 1.7 Vidlička | Attack two things at once | E lesson 4 |
| 1.8 Mat věží | Mate with king and rook | A: trainer `mat-vezi` |
| 1.9 Král a pěšec I | Rule of the square; king in front of the pawn | A: `koncovky`, trainer `ctverec`, `pesec-sesta-rada`, `krajni-pesec` |
| Smíšený test 1 | 12 unlabelled items | A |

### Stupeň 2 – Základní taktika (1000 → 1400)

| Unit | Goal | Source |
|---|---|---|
| 2.1 Vazba | Use and avoid pins | E lesson 5 |
| 2.2 Mat na základní řadě | Exploit and prevent back-rank mates | E lesson 6 |
| 2.3 Mat dvěma tahy | Calculate a forced two-mover | E lesson 8 |
| 2.4 Obrácená vazba a rentgen | Skewers and x-rays | E lesson 10 |
| 2.5 Odtažený útok a dvojšach | Discovered attacks | E lesson 9 |
| 2.6 Chycená figura | Trap pieces; count escape squares | A: `taktika` „Chycená figura“; theme `trappedPiece` |
| 2.7 Odstranění obránce a přetížení | Remove or overload the defender | E lesson 12 + `kombinace` „Přetížená figura“ |
| 2.8 Opozice a klíčová pole | Win or hold K+P v K | A: first half of lesson 22; trainer `opozice-vyhra`, `opozice-obrana`, `obrana-pesec` |
| 2.9 Můj první repertoár | One opening as White, one defence each to 1.e4 and 1.d4 | A: `italska`/`londynsky-system`, `obrana-e4`, `obrana-d4`; repertoire trainer |
| 2.10 Mám navíc – jak vyhrát | Trade pieces, make luft, avoid stalemate | A: lesson 20 simplified; 8 level-1 plan puzzles |
| 2.11 Čas a nervy | Use the clock; stop after a loss | A: `prakticka-hra`; the app's tempo and tilt data |
| Smíšený test 2 | | A |

### Stupeň 3 – Kombinace a propočet (1400 → 1700)

| Unit | Goal | Source |
|---|---|---|
| 3.1 Odlákání a vlákání | Deflect and attract | E lesson 11 |
| 3.2 Mezitah | Look before recapturing | E lesson 13 (new example, E5) |
| 3.3 Tichý tah | Find the non-forcing killer | E lesson 14 |
| 3.4 Přerušení, uvolnění, desperado | The rarer motifs | A: `kombinace`, `propocet` „Desperado“; themes `interference`, `clearance` |
| 3.5 Propočet I | Candidates, tree, final position | E lesson 15 + `propocet`; test = Varianta naráz |
| 3.6 Hodnocení pozice | Say who is better and why | E lesson 16 |
| 3.7 Útok na krále | Count attackers; Greek gift; g7/h6 sacrifices | E lessons 18 + 24 merged; `utok-na-krale`; typical `recky-dar`, `sloupec-h` |
| 3.8 Věžové koncovky I | Active rook, rook behind the pawn, cutting off | A: half of lesson 23; trainer `vez-za-pescem`, `odriznuti-krale` |
| 3.9 Pěšcové koncovky II | Outside passed pawn, breakthrough, zugzwang | A: second half of lesson 22; trainer `vzdaleny-pesec` |
| 3.10 Obrana | Perpetual, stalemate, fortress, counter-attack | E lesson 21; test = Ubraň horší pozici |
| Smíšený test 3 | | A |

### Stupeň 4 – Strategie a technika (1600 → 1900)

| Unit | Goal | Source |
|---|---|---|
| 4.1 Slabá pole a opěrný bod | Create and occupy an outpost | E lesson 17; plan theme `sloupce`; Smyslov–Rudakovskij |
| 4.2 Nejhorší figura, dobrý a špatný střelec | Improve the worst piece | A: `strategie`, `plany-stredni-hry`; plan theme `figury` |
| 4.3 Otevřené sloupce a sedmá řada | Use the heavy pieces | A: `plany-stredni-hry`; Capablanca–Tartakower; Fischer–Petrosjan |
| 4.4 Slabí pěšci | Isolated, backward, doubled, hanging | A: `struktura`; plan theme `pesci`; Botvinnik games; structures `iqp`, `hanging` |
| 4.5 Plán ze struktury | Play where the pawns point; minority attack; breaks | E lesson 19; plan themes `kridlo`, `prulomy`; Smyslov–Keres, Tajmanov–Najdorf |
| 4.6 Profylaxe | Ask what the opponent wants | A: plan theme `profylaxe`; Karpov–Unzicker |
| 4.7 Výměny | Decide what to trade | A: plan theme `vymeny` |
| 4.8 Realizace výhody | Convert without counterplay | E lesson 20; Technika |
| 4.9 Lucena, Philidor, Vančura | The three key rook positions | A: `vezove-koncovky`; trainer `lucena`, `philidor` |
| 4.10 Lehké figury v koncovce | Knight v bishop, wrong rook pawn, opposite bishops | A: typical (2), trainer `spatny-strelec`, plan `nestejnopolni-strelci-zachrana`; N: lesson text |
| 4.11 Dvanáct struktur | Know the plans of the main structures | A: structures (12), master plans (32) |
| Smíšený test 4 | | A |

### Stupeň 5 – Mistrovská třída (1900 → 2200) · mostly new

| Unit | Goal | Source |
|---|---|---|
| 5.1 Propočet II | Elimination, comparison, opponent's resources, when to stop | N; puzzles 2000+ and import of 2300–2800 |
| 5.2 Iniciativa a kompenzace | Judge material against activity; exchange sacrifice | N |
| 5.3 Dvě slabiny a transformace výhody | Switch targets; trade one advantage for another | N; Englisch–Steinitz, Fischer–Petrosjan exist |
| 5.4 Útok II | Opposite castling, typical piece sacrifices | A/N: typical `draci-varianta-ruzne-rosady`; Byrne–Fischer |
| 5.5 Věžové koncovky II | 4 v 3, short and long side, rook + rook pawn | N |
| 5.6 Pěšcové koncovky III | Triangulation, corresponding squares, Réti, shouldering | N |
| 5.7 Dáma a věž proti figurám a pěšcům | Q v pawn on the 7th, R v minor piece, Q endings | N |
| 5.8 Repertoár II | From structure to plan to model game; own lines | A: custom repertoire, „Co hrají hráči tvé úrovně“ |
| 5.9 Rozbor vlastních partií | A fixed method of self-analysis | A: „Nejdřív ty, pak engine“, journal |
| 5.10 Turnajová praxe | Clock, preparation, psychology | N |
| Smíšený test 5 | | N |

### Dál (2200+)

Not built. Recommended wording in the app: **„Odtud dál tě vedou hlavně vlastní partie, rozbor a klasická literatura. Šachmat ti k tomu dává rozbor partií, repertoár a techniku proti motoru.“**

### Size of the work

| | Units | E (as is) | A (assemble) | N (write) |
|---|---|---|---|---|
| Stupeň 0 | 12 + test | 0 | 3 | 10 |
| Stupeň 1 | 9 + test | 5 | 4 | 3 mate patterns in 1.5 |
| Stupeň 2 | 11 + test | 6 | 5 | 0 |
| Stupeň 3 | 10 + test | 7 | 3 | 0 |
| Stupeň 4 | 11 + test | 3 | 8 | lesson text for 4.10 |
| Stupeň 5 | 10 + test | 0 | 3 | 7–8 |

All 24 existing lessons are kept: lesson 24 merges with 18 into unit 3.7, and lessons 22 and 23 are each split in two (2.8 + 3.9, 3.8 + 4.9). Stages 1–4 need almost no new chess content, only wrapping, tests and re-ordering. New writing is concentrated in stage 0 and stage 5.

---

## 9. Prioritised top 10

1. **Fix the retest (F3).** Different puzzles and positions on every test. One day; removes a measurement that currently flatters the user.
2. **Correct the content errors (F12, F13).** Sicilian frequency, outpost rule, passed-pawn definition, motif labels. One day.
3. **Make tests measure the lesson (F7) and tighten the gate (F6).** Strategy lessons tested with the plan puzzles that already exist; two passes on different days.
4. **One path (F4, F10).** „Cesta“ screen, course out of the „Strategie“ group, onboarding ending in the test, „úroveň“ renamed.
5. **Re-sequence and split (F5, F8).** Endgame and opening units moved down into stages 1–3; lessons 22 and 23 split; endgame trainer wired in as practice.
6. **Adaptive entry test with knowledge items (F2, F16).** Range 500–2300, error band shown, placement per area.
7. **Stupeň 0 – První kroky (F1).** The largest piece of new content and the precondition for "from a complete novice".
8. **One review queue on FSRS for everything taught (F9).**
9. **Mixed tests at the end of every stage** and 2–3 examples per lesson (shown → guided → solo).
10. **Stupeň 5 and puzzles above 2300 (F11);** until then state the app's honest range.

Language clean-up (F14, F15, F18) can ride along with items 2 and 5.

For the current primary user the order of benefit is 3 → 5 → 8 → 9: the attention and tactics content they need is already there and correct; what they lack is a gate that proves a habit has stuck, earlier endgame basics, and review that does not stop after a month.
