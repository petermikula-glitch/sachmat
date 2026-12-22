# Benchmark: state of the art in chess training (research as of 2026-12-22)

Scope: web research plus a skim of the app's README (feature list only). No project file was modified.

## 0. How to read this report

**Evidence tags used on every factual claim**

| Tag | Meaning |
|---|---|
| **[P]** | I fetched the page / paper / source code itself today (2026-12-22) and read the passage. |
| **[S]** | I only saw a search-engine excerpt of the named page. The page itself could not be opened (lichess.org, chess.com, chesstempo.com and support.chess.com all refused direct fetches with HTTP 403). Treat as "probably right, not verified". |
| **[V]** | Vendor's own marketing claim, not independently verified. |
| **[D]** | My own derivation or simulation from sourced formulas; not a published result. |

Lichess mechanics are the best-verified part of this report: I read them directly in Lichess's open-source code on GitHub rather than in blog posts.

**What the app already has (from README, so I do not recommend it again):** 24-lesson course in three levels with gated tests; entry diagnostic (18 puzzles in six areas + 6 evaluation positions) and a 4-week re-test; coach mode vs rated mode ("naostro") with game rating counted only in rated mode; puzzle rating changed only by the first attempt without hints; Woodpecker sets; Socratic hints; "you first, then engine" review; explain-your-move prompts; error taxonomy ("why did I miss it"); daily plan with a minute budget; guess-the-move; position evaluation; technique/endgame drills; calculation and visualisation drills; opening repertoire trainer and import from Lichess/Chess.com; human-like opponent with rating-band opening books and an experimental Maia-3 (5M) opponent; LLM coach with a player profile; streak medals; friends-only online play with Elo (K=40 then 24), leaderboard, clocks, per-move day limits, matches, round-robin tournaments, spectating, shared analysis, puzzle duels, push notifications.

**What I did not find in the README (skim only, may exist in code):** a rules-from-zero course for people who have never played; any rating-uncertainty model (ratings are plain Elo with stepped K); a statement of which public scale the app's ratings are anchored to; a documented calibration of engine "Úroveň N" levels against humans; coach–student/class tools; a streak-repair mechanism.

---

## 1. State of the art in chess training products (2025–2026)

| Product | What it does best | Concrete mechanism | Weak points | Source (date) |
|---|---|---|---|---|
| **Lichess – puzzles** | Largest free, openly rated puzzle set; honest ratings | 6,217,718 puzzles generated from 600M analysed games, re-checked with Stockfish NNUE at 40 meganodes; "each attempt to solve is considered as a Glicko2 rated game between the player and the puzzle"; CSV has Rating, RatingDeviation, Popularity, NbPlays, Themes, OpeningTags; licence CC0 [P]. A repeated puzzle or a casual attempt does not change rating; when the user picked a theme the rating change is down-weighted (obvious themes such as mate-in-1: weight 0.1 on a win / 0.4 on a loss; other hinting themes 0.2 / 0.7; non-hinting such as "endgame" 0.7 / 0.8; mixed = 1.0); a puzzle's own rating is not updated by players whose RD ≥ 230; difficulty selector shifts target by −600/−300/0/+300/+600 [P, source code]. 77 theme keys in the theme file [P]. | Puzzles are auto-generated, so pedagogical quality varies (see Nie et al. below); no explanations in words; no curriculum order. | https://database.lichess.org/ (fetched 2026-12-22); https://github.com/lichess-org/lila/blob/master/modules/puzzle/src/main/PuzzleFinisher.scala and PuzzleDifficulty.scala (master, fetched 2026-12-22) |
| **Lichess – Puzzle Dashboard, Learn-from-mistakes** | Free per-theme strengths/weaknesses and replay of failed puzzles; post-game walk through your own mistakes | Dashboard shows performance and solve % per theme with "replay failed" [S]. "Learn from your mistakes" steps through each error and asks for a better move [S]. | Mistakes are not stored for later spaced review (users ask for it) [S]. | Search excerpts of lichess.org pages (undated; feature launched 2016/2020) |
| **Lichess – Learn** | Best free rules-from-zero flow | Order: pieces (rook → bishop → queen → king → knight → pawn, promotion) → Fundamentals (capture, protection, combat, check in one, out of check, mate in one) → Intermediate (board setup, castling, en passant, stalemate) → Advanced (piece value, check in two). Each stage is a tiny board task: "Grab all the stars! The fewer moves you make, the more points" [P, translation source file]. | Stops right after the rules; no bridge to a first full game; little explanation of *why*. | https://github.com/lichess-org/lila/blob/master/translation/source/learn.xml (fetched 2026-12-22) |
| **Lichess – Practice, Studies** | Free interactive drills vs engine on fixed positions | Practice sections: piece checkmates, checkmate patterns I–IV, fundamental tactics (pin, skewer, fork, discovered attack, double check, overloading, zwischenzug, x-ray), advanced tactics, pawn endgames, rook endgames; built from Study chapters [S]. | Static, not adaptive, no rating. | Search excerpt of lichess.org/practice |
| **Chess.com – Play Coach** | In-game teaching opponent | AI opponent near your level that comments during the game, flags mistakes as they happen, Hint button highlights relevant pieces, take back and retry; four personas [P, third-party review]. Announced as "first-ever AI opponent that actually teaches you while you play" [S]. | Per review: no memory of recurring mistakes across games, does not prioritise which weakness matters most, hints can replace calculation and are not tracked; free tier = 1 coach game per month [P, review with a commercial interest]. | https://mychessplan.com/chesscom-play-coach-review-2026-adult-improvers-coach-audit/ (Dec 2026, vendor-biased); https://www.chess.com/news/view/announcing-play-coach [S] |
| **Chess.com – Game Review** | Most polished post-game review for the mass market | Accuracy score (CAPS2), move classes, key moments, "Retry" a mistake with coach feedback and an adjusted accuracy score [S]; celebrity AI coach voices via ElevenLabs [S, GamesBeat]. | CAPS2 formula is undisclosed ("black box"); it ignores move difficulty, opponent strength and time spent [P]. Per-game "estimated rating" swings wildly (anecdote: 1600 and 300 at the same 92% accuracy) [S]. Reviews beyond a quota are paid [S]. | https://saychess.substack.com/p/what-chess-players-need-to-know-about (2024-05-17) [P] |
| **Chess.com – Puzzles, ratings** | Scale | Glicko with rating deviation for games [S]; puzzle ratings were re-computed with "the same Glicko-style rating logic" after the old ones were "significantly inflated", by replaying ~17 billion attempts [S]. | — | https://www.chess.com/news/view/announcing-new-puzzles-rating-system [S] |
| **Chessable (MoveTrainer)** | Memorising opening lines and book content | Per-move spaced repetition: correct answers lengthen the interval, a mistake resets it, 8 levels [S, official support article]. Commonly reported first intervals 4 h → 1 d → 3 d → 1 week [S, user blog]. | Trains recall of specific moves, not understanding; review debt piles up; full interval table not verified. | https://support.chess.com/en/articles/10319267 [S] |
| **ChessTempo** | Most rigorous tactics rating; custom sets | Solver and problem are both Glicko-rated opponents; separate Standard and Blitz ratings; in Blitz, slow solves earn less and very slow solves can lose points (never more than a wrong answer) [S, user guide]. Premium: custom sets by motif, sets of previously failed problems, spaced-repetition sets, problems extracted from your own rated games [S, manual]. | Dated UI; key features behind premium; custom sets must be built on the website, not in the app [S]. | https://chesstempo.com/user-guide/en/tacticRatingSystem.html [S] |
| **Aimchess** (Chess.com group) | Statistical weakness diagnosis from your online games | Scores six areas against players of the same rating: tactics, endgame, advantage capitalisation, resourcefulness, time management, opening performance; 13 trainers (Blunder Preventer, 360 Trainer, Intuition, Retry Mistakes, Defender, Time Trainer, Blindfold Tactics…); free = one 40-game report/month [P]. | Reports weaknesses rather than coaching through positions. Claim "personalized puzzles increase your rating 31% faster", attributed to a 12-week UBC randomised field experiment [V] – I could not find the paper. | https://aimchess.com (fetched 2026-12-22) |
| **Noctie.ai** | Human-like sparring with instant grading | Bot trained on "over a billion human games" imitates human openings, mistakes and move timing; 25 levels ≈ 400–2800; a one-game free rating test sets the start level; ranked mode moves difficulty up after a win and down after a loss; every move colour-graded; mistakes become flashcards returning by spaced repetition; 600+ openings or own PGN; €14/month [P, vendor site]. | No independent accuracy data for the rating test or the bot levels; paid. | https://noctie.ai (fetched 2026-12-22) |
| **Maia-3 / maiachess.com** | Best open human-move model | Chessformer transformer; predicts human moves for 600–2600 Lichess blitz; 57.1% move-match vs Maia-2 52.0% and Maia-1 51.6%; sizes 5M/23M/79M; takes both players' ratings as input (SelfElo/OppoElo); licence AGPL-3.0; site offers play, Maia+Stockfish analysis with "moves by rating", opening/endgame drills, tactics, hand-and-brain, bot-or-not [P]. | No published calibration of *playing strength* versus the conditioning rating. Earlier Maia-1 bots "play above the rating range they were trained on" [S]. AGPL obligations. | https://arxiv.org/abs/2605.19091 (2026-05-18, ICLR 2026); https://github.com/CSSLab/maia3; Lichess blog mirror (≈May 2026) |
| **Maia-2** | First single model across skill levels | Skill-aware attention; one model for all ratings (NeurIPS 2024) [P]. | Superseded by Maia-3. | https://arxiv.org/abs/2409.20553 (2024-09-30) |
| **ChessMood** | Human GM curriculum + study plan | 18 GM courses (500+ h) grouped by rating band; loop "Scan → Study → Practice → Fix → Track": AI scan of your games in 12 categories builds a plan; weekly goals; BlunderProof course built around a blunder log with the *reason* for each blunder [P, vendor; S]. | Video-heavy; success stories are marketing. | https://chessmood.com (fetched 2026-12-22) |
| **ChessKid** | Children's curriculum and classroom tools | Levels named after pieces: Pawn 1–6 = one piece per lesson (rook, bishop, queen, king, pawn, knight); Knight = check, checkmate, stalemate; Bishop = basic mates; Rook = castling, promotion, en passant, back rank, first moves; Queen = hanging pieces, counting attackers/defenders, forks, pins, skewers; King = 40+ lessons. Each level = short video + test questions + stars; coaches see mastered skills per student; free classroom planner [P; S]. | Child-oriented tone; video-first. | https://www.chesskid.com/learn/articles/lessons-guide-all-levels-topics (fetched 2026-12-22) |
| **Dr. Wolf** | Gentle spoken coaching during play | Coach explains his and your moves while you play, sometimes asks you to reconsider or asks a question at a critical moment; 50+ interactive lessons; practice-based rather than video [S, App Store text and reviews]. | Users report occasional wrong "mistake" labels and tedium of tapping "next"; subscription after 3 free coached games [S]. | App Store listing excerpts |
| **Duolingo Chess** | Best-in-class habit and scaffolding design for novices | Starts from piece moves; "75% puzzle-based"; guided prompts ("move your bishop here") fade into open problems ("find mate in two"); bite-sized lessons; mini and full matches against a character coach; spaced repetition of earlier tactics; aims at ~1500; at launch no placement test (listed as a future feature) [P]. | Shallow beyond beginner level; no serious game analysis. | https://blog.duolingo.com/chess-course (2025-06-10) |
| **Magnus Trainer / Play Magnus** | Historically: mini-games and age-based Magnus bots | Launched Nov 2016; Play Magnus Group bought by Chess.com (deal closed 2022-12-16) [S]. | Current availability not confirmed. | Wikipedia excerpts |
| **Listudy** | Free open-source spaced repetition | Openings by playing against your repertoire, tactics from real games, blind tactics, "pieceless" tactics, endgames vs Stockfish [P]. | Basic scheduling and UI. | https://listudy.org (fetched 2026-12-22) |
| **Chessbook** | Opening repertoire coverage | Computes coverage per opening and jumps to "your biggest gap" = most common line you have no answer to; spaced repetition; checks your online games for repertoire deviations; free up to 400 moves [S]. | Openings only. | App Store / review excerpts |
| **Chess Steps (Stappenmethode)** | Most proven structured curriculum from zero to ~2100 | Six steps, official method of the Dutch federation since 1987; scripted manuals + workbooks; tactics split into "building blocks", each with a search strategy; Extra/Plus/Mix workbooks, where Mix removes the theme hint and ordering; whole pages solved before checking answers [P; S]. | Paper-first, plain design; needs a trainer for best effect. | https://www.chess-steps.com/home.php; https://www.chesslife.com.au/the-method/ (fetched 2026-12-22) |
| **2026 LLM coaches** (Take Take Take, Chessvia, Chessigma, DecodeChess, BetterChess…) | Plain-language "why" | Mostly engine output passed to a language model; several are voice-enabled [S, vendor-written round-ups]. | Round-ups are written by vendors ranking themselves first. Research shows ungrounded LLM commentary is unreliable: GPT-5.4 without tools produced incorrect sub-claims 22.0% of the time, small open models >40%; tools substantially improve correctness [P]. 13 LLMs could not beat Maia-1100 [P]. | https://arxiv.org/abs/2608.04240 (2026-08-04, rev. 2026-12-01); https://arxiv.org/abs/2509.24239 (2025-09-29) |

Two research results from 2026 that no product has shipped yet but that matter for a trainer:

- **Puzzle selection as a learned policy.** Nie et al. (Stanford, Reinforcement Learning Journal 2026) argue that auto-generated puzzles are "often low in pedagogical value", learn a selection policy by offline RL on ~1.5 billion puzzle-solving histories, and report (by offline evaluation, not a live trial) a significant effect for beginners with puzzle ratings 100–1000, especially those who had stalled [P]. https://rlj.cs.umass.edu/2026/papers/Paper147.html
- **Small grounded explanation models.** "C1", a 4B-parameter model distilled from engine reasoning, 48.1% on their chess-reasoning tasks from a near-zero baseline (Tang et al., 2026-03-20) [P]. https://arxiv.org/abs/2603.20510

---

## 2. Measuring playing strength objectively and quickly

### 2.1 Elo vs Glicko / Glicko-2

- Glicko adds a **rating deviation (RD)**, "equal to one standard deviation"; a 95% interval is rating ± 1.96·RD (example: 1500 with RD 50 → about 1402–1598). RD shrinks with games and grows with inactivity: RD = min(√(RD₀² + c²t), 350) [P]. https://en.wikipedia.org/wiki/Glicko_rating_system
- Glicko-2 adds **volatility σ**. Glickman's own guidance: unrated player = 1500, RD 350, σ 0.06; system constant τ "between 0.3 and 1.2", smaller if upsets are common; the system "works best when the number of games in a rating period is moderate to large, say an average of at least 10–15 games per player" [P]. https://www.glicko.net/glicko/glicko2.pdf
- **Lichess's actual constants** (source code, master branch, fetched today) [P]: default 1500 with RD 500 and σ 0.09; τ = 0.75; RD floor 45, ceiling 500; max σ 0.1; a rating is **provisional (shown with "?") when RD ≥ 110**; leaderboards require RD ≤ 75 (standard chess); internal display interval = rating ± 2·RD; RD growth tuned so "a typical player's RD goes from 60 → 110 in 1 year"; max change in a single game 700; first pairing uses a virtual 1450; **students in a class start at 800 with RD 400**; bots start at 3000. https://github.com/lichess-org/lila/blob/master/modules/rating/src/main/Glicko.scala and https://github.com/lichess-org/scalachess/blob/master/rating/src/main/scala/glicko/model.scala
- Why sites use it (my summary of the mechanism): a high RD makes early games move the rating a lot, so new or returning players converge quickly, and a low RD keeps established ratings from jumping. Chess.com describes the same reason for its Glicko RD [S]. ChessTempo and Lichess both rate puzzles as opponents [S; P].
- Is it more *accurate*? Evidence is modest. One FIDE-data case study found Glicko 3.27% better than Elo with K = 27 on its metric [S]. A 2025 paper finds plain Elo often predicts as well as more complex models when data are sparse [P] (https://arxiv.org/abs/2502.10985, 2025-02-16). **Takeaway: the practical gain of Glicko is the uncertainty number and fast early convergence, not better long-run prediction.**
- A cheaper alternative from educational-software research: keep Elo but replace fixed K with an "uncertainty function" K = a/(1 + b·n) of the number of answers n. Pelánek (Masaryk University, Computers & Education 2016) concludes that this "provides a good starting point" and that more complex variants improve performance only slightly; estimates are "very similar" to a Bayesian treatment [P]. https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf

### 2.2 Puzzle rating vs game rating

| Finding | Sample | Source |
|---|---|---|
| Lichess puzzle rating averages **258 points above** Lichess rapid; R = 0.815 (against game ratings converted to Chess.com rapid) | 2,763 active players | chessanalysis.co research page [S, page refused fetch] |
| Correlation puzzle vs classical rating **0.74**; +1 puzzle point ↔ +0.7 classical point | 71,820 Lichess players, forum analysis | Lichess forum [S] |
| Puzzle rating explains 71.7% of blitz-rating variance, slope 0.86 | 100 players | Lichess user blog [S] |
| Pearson 0.57 between Chess.com puzzle and game ratings | small, 2021 | sdysch.github.io/Chess-Ratings [S] |
| Rapid rating correlates 0.835 with Puzzle Storm score but 0.684 with puzzle rating | players with >50 Storm runs | GitHub analysis [S] |

No peer-reviewed study was found. All are correlational and none shows that solving puzzles *causes* rating gains.

Consequence [D]: with r ≈ 0.75–0.8 and a rating spread of roughly 300–350 points, the leftover error when predicting one person's game rating from a perfectly known puzzle rating is about 180–230 points. **A puzzle-only test cannot place a player within ±100 game-Elo, however long it is.** It can only measure puzzle skill that precisely.

### 2.3 Accuracy / ACPL-based estimation

- Lichess publishes its formulas: Win% = 50 + 50·(2/(1+exp(−0.00368208·cp)) − 1); move accuracy = 103.1668·exp(−0.04354·ΔWin%) − 3.1669 [S, lichess.org/page/accuracy].
- Chess.com CAPS2 is unpublished and ignores difficulty, opponent and clock [P, Say Chess 2024].
- Best published single-game estimator I found: a CNN-LSTM on moves **and clock times** reaches a mean absolute error of **182 rating points** on Lichess games (Omori & Tadepalli, CG 2024) [P]. https://arxiv.org/abs/2409.11506
- Regan & Haworth's "intrinsic performance ratings" work on the order of 1,500 analysed moves, not one game [S]. https://cse.buffalo.edu/~regan/papers/pdf/Reg12IPRs.pdf
- **Takeaway:** accuracy from one game is good feedback but a poor rating. Do not show a per-game "you played like 1650" number as if it were a measurement; if shown at all, average over 10+ games and show a wide band.

### 2.4 Adaptive testing (IRT / CAT) for a placement test

- Elo/Glicko with items as opponents is a Rasch-type model updated online; educational systems use exactly this (Klinkenberg et al. 2011, Math Garden [S]; Pelánek 2016 [P]).
- Precision is driven by item count and targeting. Linacre's table of minimum items for a target standard error (in logits) [P], with my conversion 1 logit = 400/ln 10 ≈ 174 Elo [D]:

| Target SE (logits) | ≈ Elo | Items at P = 0.5 | at P = 0.7 | at P = 0.8 |
|---|---|---|---|---|
| 0.5 | ≈ 87 | 16 | 20 | 25 |
| 0.4 | ≈ 69 | 25 | 30 | 40 |
| 0.3 | ≈ 52 | 45 | 53 | 70 |
| 0.2 | ≈ 35 | 100 | 120 | 157 |

  https://rasch.org/rmt/rmt202f.htm
- My Monte-Carlo check of a Glicko-1 adaptive test [D] (start 1200, RD 350, item rating noise 80, true skill uniform 600–2200, items chosen at the current estimate): 12 items → RD ≈ 99, 52% of estimates within ±100; 18 items → RD ≈ 82, 64%; 24 items → RD ≈ 72, 72%; 30 items → RD ≈ 64, 80%; 50 items → RD ≈ 50, 91%; 60 items → 94%.
- **Answer to "how many items for ±100 Elo":** about 12–16 well-targeted puzzles for ±100 as one standard error (two-thirds confidence); about **50–60** for ±100 at 95% confidence; and this is ±100 on the *puzzle* scale only (see 2.2).
- Response time adds information, mainly on easy items (Amsterdam Chess Test, van der Maas & Wagenmakers 2005: "very reliable", "high predictive validity" against Elo; 259 players; 20 tactical, 10 positional, 10 endgame items) [S]. https://dare.uva.nl/id/44227bd6-730b-4f8d-885d-6c7d08d1eebf
- Target success rate is a trade-off: P = 0.5 is most informative; moving to 0.7 costs ~20% more items, 0.8 costs ~60% more [P, Linacre]. Pelánek's adaptive practice system used a 75% target for motivation [P]. Steps-method self-study advice is 60–80% correct [P, nextlevelchess.com]. The "85% rule" (Wilson et al., Nature Communications 2019) was derived for machine-learning models and simple perceptual tasks, not chess [S].

### 2.5 Rating scale conversions

ChessGoals table, "Updated July 2026", ~20,000 players, only active players and Lichess RD < 150 [P] https://chessgoals.com/rating-comparison/ :

| Chess.com blitz | Chess.com rapid | Lichess blitz | Lichess rapid | Lichess classical | USCF | FIDE |
|---|---|---|---|---|---|---|
| 500 | 815 | 1090 | 1290 | 1505 | 925 | – |
| 1000 | 1255 | 1425 | 1615 | 1690 | 1285 | – |
| 1500 | 1655 | 1755 | 1905 | 1900 | 1600 | 1740 |
| 2000 | 1995 | 2080 | 2165 | 2120 | 1890 | 1965 |

Half of players fall within about ±70 (Lichess blitz) to ±135 (Chess.com bullet) of the table value; FIDE below ~1550 was dropped as unreliable; the page itself contains an internal inconsistency [P]. The ChessDojo table (undated on the page; reported as September 2024 [S]) maps Chess.com rapid 1200–1300 ≈ Lichess classical 1630–1700 ≈ FIDE 1420–1475 ≈ USCF 1060–1150 [P] https://www.chessdojo.club/learn/ratings . The two tables disagree by ~200 points on low FIDE ratings.

**Takeaway:** the gap between Lichess and Chess.com is about 400–600 points at the bottom and shrinks to under 100 near 2000; any single-number conversion is wrong for half the players by 70+ points. An app must say which scale its number is on.

### 2.6 Calibrating engine levels to human Elo

- **Stockfish UCI_Elo:** range 1320–3190; source comment: "Skill 0 .. 19 now covers CCRL Blitz Elo from 1320 to 3190, approximately"; UCI_Elo is converted by a cubic formula into a fractional Skill Level; weakening = at search depth 1 + level, pick among MultiPV moves with a deterministic and a random bonus that grow with "weakness = 120 − 2·level" [P, source code]. https://github.com/official-stockfish/Stockfish/blob/master/src/search.h and search.cpp. Documentation says it was calibrated at 60 s + 0.6 s and anchored to CCRL 40/4 (one mirror says 120 s + 1 s) [S]. This is engine-versus-engine calibration; a well-known engine author points out it was not based on human tests [S, TalkChess].
  - Consequences [D]: (1) the floor of ~1320 CCRL is far too strong for novices; (2) the number is only valid at the calibration time control and hardware, so a phone running at fixed short movetime is on a different scale; (3) the error pattern (random among top engine moves) is not human.
- **Lichess levels 1–8** (fishnet source) [P]: movetime 50/100/150/200/300/400/500/1000 ms; skill −9/−5/−1/3/7/11/16/20; depth 5/5/5/5/5/8/13/22. https://github.com/lichess-org/fishnet/blob/master/src/api.rs . Lichess publishes no official Elo for these levels; community estimates conflict (e.g. "800, 1100, 1400, 1700, 2000, 2300" for levels 1–6 versus "1350…2500" for 1–8) [S].
- **Maia:** Maia-1 was one model per 100-point band (1100–1900); Lichess notes each "plays above the rating range it was trained on" because it plays the *most typical* move [S]. Maia-2/3 are conditioned on rating; Maia-3 covers 600–2600 Lichess blitz [P]. No published strength-vs-conditioning curve.
- **Noctie** claims 25 human-like levels 400–2800 [V].
- **Takeaway:** nobody publishes a trustworthy human calibration of bot levels. An app that wants an objective game rating must calibrate its own opponents (method in section (b)).

---

## 3. What learning science says works

| Topic | What the evidence says | Strength | Source |
|---|---|---|---|
| Deliberate practice | Meta-analysis: deliberate practice explains ~34% of variance in chess skill (corrected; r ≈ .57), "necessary … but not even close to sufficient". Reanalysis of Charness et al. 2005: serious study + formal instruction + serious starting age explain 63% of variance in peak rating. In the original study, total hours of **serious study** predicted rating better than tournament play or instruction; for players **over 40, only serious study** predicted current rating. | Solid, correlational | Hambrick et al. 2014, *Intelligence* 45 [S]; Burgoyne et al. 2019, *Am. J. Psychol.* 132 [P] https://englelab.gatech.edu/articles/2019/Burgoyne_et_al_2019_AJP.pdf |
| Starting age / adults | Starting age has a negative effect on peak rating (β = −.15); partial r = −.40 after controlling practice (Gobet & Campitelli 2007). Performance in elite games rises steeply to ~20 and peaks around 35 (Strittmatter et al., PNAS 2020). | Solid for elites; little on adult beginners | [P] Burgoyne 2019; [S] PNAS 2020 coverage |
| Spaced repetition | Large general literature; spacing reliably beats massed study for retention (Cepeda et al. 2006). No controlled chess study found. | Strong in general, untested in chess | [S] |
| Retrieval practice | Testing beats restudy for long-term retention (Rowland 2014 meta-analysis, g ≈ 0.50). | Strong in general | [S] |
| Interleaving | Mixed practice beats blocked practice on later tests by roughly half a standard deviation (Brunmair & Richter 2019). This is the logic of the Steps "Mix" workbooks and Lichess's lower weight for themed puzzles. | Moderate–strong in general | [S]; https://www.psychologie.uni-wuerzburg.de/fileadmin/06020400/2019/Brunmair_Richter_in_press__2019_META-ANALYSIS_OF_INTERLEAVED_LEARNING.pdf |
| Woodpecker method | No controlled study. Support = authors' own results and a self-report survey measuring *confidence*, confounded by more tactics study. Critics note its shrinking intervals are the opposite of spaced repetition. | Anecdotal | [S] Lichess/Substack blogs |
| Tactics training → game results | Only correlations (section 2.2). Aimchess cites an RCT but I could not locate it. Offline-RL evaluation suggests *which* puzzles are served matters for beginners (Nie et al. 2026). | Weak | [S]; [V]; [P] |
| Calculation / visualisation | Saariluoma's blindfold experiments are the main systematic work; one pilot reported gains from blindfold tactics and called for a larger trial. | Weak–moderate | [S] |
| Blunder-check routines | Universal coaching advice (checks, captures, threats before every move); no experimental evidence found. | Expert opinion | [S] |
| Own-game analysis vs puzzles | No quantitative comparison found. Indirect support from "serious study" findings and coaching tradition (Steps method: puzzles alone are insufficient; if game level lags puzzle level, repeat rather than advance). | Expert opinion | [P] https://www.chesslife.com.au/the-method/ |
| Feedback timing | Mixed. Some studies favour delayed feedback for retention (Butler, Karpicke & Roediger 2007), but with exposure-time confounds; Kulik & Kulik 1988 show the answer depends on the task. | Unsettled | [S] |
| Streaks | Seven studies: an intact logged streak raises later engagement versus a broken one (e.g. 66% vs 58% chose to continue); the drop is worse when people blame themselves and smaller when the streak can be repaired. Authors advise apps not to highlight broken streaks and to offer repair. | Moderate | Silverman & Barasch 2023, *J. Consumer Research* [S] |
| Tilt / stop after losses | Large hierarchical Bayesian study of online games finds "little evidence for experiential effects that are consistent across all players"; some individuals do show them. | Moderate, against a universal rule | Gee et al. 2025 [P] https://arxiv.org/abs/2503.21713 |
| LLM explanations | Ungrounded commentary contains many false statements; tool-checking fixes much of it but coverage of expert ideas stays limited. | Solid (2026) | [P] https://arxiv.org/abs/2608.04240 |

**Implications for this app.** Its core design (own-mistake review, explain-before-engine, first-attempt-only rating, mixed practice, fading help) is aligned with the best-supported principles. Three cautions: (1) Woodpecker cycles are the least evidence-backed training block it has and should not be over-weighted in plans; (2) a personal, data-driven tilt warning is better supported than a universal "stop after two losses" rule; (3) streak medals without a repair mechanism risk the documented broken-streak drop.

---

## 4. Novice onboarding (rules from zero, on a phone)

**Common pattern across the best products** (Lichess Learn [P], ChessKid [P], Duolingo [P], Dr. Wolf [S]):

1. One piece at a time on a nearly empty board; the learner *moves* within seconds, no reading first.
2. Order starts with straight-line pieces: Lichess rook → bishop → queen → king → knight → pawn; ChessKid rook → bishop → queen → king → pawn → knight.
3. A game-like goal instead of a quiz (Lichess: collect stars in as few moves as possible).
4. Then capture → protect → check → escape check → mate in one; special rules (castling, en passant, stalemate) come after the first mates.
5. Guided prompts that fade into open questions (Duolingo); about three-quarters of the content is doing, not explanation.
6. A first full game against a forgiving coach inside the first section (Duolingo: mini-matches; Dr. Wolf: coached games).

**Mini-games.** Used by the Steps method and ChessKid; argued to reduce load and give early wins. Evidence is mostly coaching advocacy; one 2024 pedagogy paper compares mini-games with traditional teaching but I could not read its results [S]. Typical forms: pawn game (first pawn to the last rank wins), capture-all-pieces, piece-versus-pawns races. Treat as low-cost, plausible, unproven.

**Steps method level structure.** Rating ceilings are the publisher's own "rough guide" [P, chess-steps.com]; topic lists and "expected rating" come from a 2009 summary [P, beginchess.com]. Ratings are over-the-board-like; a coach suggests adding ~200 for online scales [P].

| Step | Publisher: "rating up to" | 2009 summary: expected after | Main content |
|---|---|---|---|
| 1 | 800 | – | Board, moves, attack/capture/defend, check, mate, castling, profitable exchange, twofold attack, draws, mating with the queen, en passant, notation |
| 2 | 1400 | 1100–1200 | Piece activity, double attacks (queen, knight, others), pin, eliminating the defence, three golden opening rules, mate in two, mating with the rook, discovered attack, defending against mate |
| 3 | 1600 | 1300–1400 | Finishing the opening, discovered and double check, attacking a pinned piece, square of the pawn, defending against double attack and pin, mini-plans, x-ray, mobility, key squares, threats |
| 4 | 1750 | 1500–1600 | Opening advantage, interference, luring, blocking, thinking ahead, passed pawn, magnet, weak pawns, king attack, seventh rank, endgame strategy, clearing, queen vs pawn |
| 5 | 1900 | 1700–1800 | Material and time, breakthrough, pawn play and races, seventh rank, rook vs pawn, strong square, defending, rook endings, open file |
| 6 | 2100 | 2000–2100 | King in the centre, strategy, mobility, pawn endings, bishop vs knight, endgame advantage, defending, rook endings |

Method principles worth copying [P, chesslife.com.au]: a named *search strategy* for every tactical theme; move on only when game play keeps up with puzzle results; positional play is deferred "when games are decided by blunders"; three or more mistakes per page signals the need for help.

**Gap in this app:** its course starts at "attention and tactics", which corresponds to late Step 1 / Step 2. For true novices it needs a Step-1-equivalent track in front of the current level 1.

---

## 5. Online play in training apps

What matters for learners, and who does it:

- **Rated games that end in a review** – Chess.com (Game Review with Retry) and Lichess (learn from your mistakes) [S]. The app already has this.
- **Honest ratings with uncertainty and a threshold for leaderboards** – Lichess shows "?" above RD 110 and ranks only below RD 75 [P]. The app's friends ladder is plain Elo.
- **Slow (daily) games** – offered by both big sites; widely recommended for beginners because there is time to think, but I found no study. The app already has 1/3/7-day limits.
- **Coach–student tools** – Chess.com Classroom (shared board, load student games, hide engine lines from students) [S]; ChessKid (groups by level, per-student skill tracking, lesson planner) [S; P]; Lichess classes give students managed accounts starting at 800 ± 400 [P].
- **Small private events** – round-robin and Swiss suit friend groups better than open arenas; arena "berserk" mechanics create collusion questions even on Lichess [S]. The app already has matches and round-robins.
- **Fair play for small friend groups** – no research found. Big-site practice: never accuse publicly, use a private report, moderators decide [S, Lichess report FAQ]. For a friends-only pool the realistic measures are social and light-weight (see table item 23).
- **Human-like bots as the default opponent when no friend is online** – Noctie, maiachess, Duolingo's coach matches [P]. The app has this.

Reserves relative to the leaders: uncertainty-aware ratings; a separate "casual" versus "rated" switch per friend game (the README mentions a rating for online games and no casual option); coach/class view; anchoring the friends ladder so a closed group of 3–8 people does not drift to arbitrary numbers [D].

---

## (a) The 25 most valuable mechanisms

| # | Feature / mechanism | Who does it best | Adopt? | Why |
|---|---|---|---|---|
| 1 | Glicko-style rating with RD for puzzles, bot games and friend games | Lichess, ChessTempo | **Yes** | Fast honest convergence and an uncertainty number; replaces hand-tuned K steps (K=60/40/24). |
| 2 | Show uncertainty: "?" while provisional, a range instead of a point | Lichess (RD ≥ 110 → "?") | **Yes** | Makes the "objective score" goal true; stops users over-reading ±30 point moves. |
| 3 | Adaptive placement test with a standard-error stopping rule | Educational CAT practice (Math Garden, Pelánek); no chess product does it well | **Yes** | The current fixed 18 puzzles give about ±110 at best and 3 items per area, which is too few to rank areas [D]. |
| 4 | Context-weighted puzzle rating (theme chosen, obvious themes count less) | Lichess (weights 0.1–1.0) | **Yes** | Extends the v0.22 "first attempt only" rule; themed practice currently inflates rating. |
| 5 | Difficulty offset and a target success band of 60–80% | Lichess (±300/±600), Steps method | **Yes** | Lets training be easier than testing; measurement stays near 50–65%. |
| 6 | Explicit public anchor scale plus approximate equivalents with ranges | ChessGoals tables | **Yes** | Users will compare with Lichess/Chess.com; say "Lichess-like scale" and show ranges. |
| 7 | Engine levels calibrated as rated "players" against humans | Nobody publicly; Lichess bots have ratings | **Yes** | Game rating is only as objective as the opponent ratings behind it. |
| 8 | Rating-conditioned human-like opponent across 600–2600 | Maia-3, Noctie | **Yes** | Already experimental in the app; it is the only credible sub-1300 opponent. Needs iPhone testing and calibration. |
| 9 | Rules-from-zero interactive track (one piece at a time, star goals) | Lichess Learn, ChessKid, Duolingo | **Yes** | Required for the stated "from complete novice" goal; absent in README. |
| 10 | Guided-to-open scaffolding, ~75% doing | Duolingo | **Yes** (novice track) | Best-evidenced onboarding pattern; fits the existing Socratic hint system. |
| 11 | Mini-games (pawn game, capture all) | Steps method, ChessKid | **Yes**, small | Cheap, plausible, unproven; good first "wins". |
| 12 | Steps-style ladder: named search strategy per theme, "Mix" tests without theme hints, advance only when games keep up | Chess Steps | **Yes** | Gives the 24-lesson course an objective promotion rule and interleaving. |
| 13 | Quality filter on puzzles (popularity, plays, low RD) and later learned selection | Lichess data fields; Nie et al. 2026 | **Yes** now (filter) / **Later** (learned policy) | Auto-generated puzzles vary in teaching value; the filter is nearly free. |
| 14 | Mistakes → spaced flashcards with expanding intervals | Noctie, ChessTempo, Chessable | Exists – **verify intervals expand** | Spacing is among the best-supported principles. |
| 15 | Tool-grounded AI coach: every factual claim checked against engine/board | Research (ACT-Eval 2026) | **Yes** (audit) | 22%+ false sub-claims without tools; the README lists an engine check, confirm it covers all claims. |
| 16 | Weakness profile compared with peers of the same rating | Aimchess | **Later** | Needs reference data; Lichess open data could supply it. |
| 17 | Repertoire "biggest gap" finder | Chessbook | **Later** | Natural add-on to the existing repertoire trainer and human opening books. |
| 18 | Per-theme dashboard with performance rating and "replay failed" | Lichess Puzzle Dashboard | **Yes** if per-theme performance is not shown yet | Converts the error taxonomy into a measurable trend. |
| 19 | Streak repair / freeze and no "broken streak" messaging | Duolingo; Silverman & Barasch 2023 | **Yes** | The app has 7/30/100-day medals; repair reduces the documented drop-off. |
| 20 | Personal tilt/fatigue signal instead of a universal rule | Research (Gee et al. 2025) | Exists – **tune per player** | Effects are individual, not universal. |
| 21 | Per-game "estimated rating" | Chess.com | **No** | MAE ~180 even for the best published model; misleading. |
| 22 | Speed-scored puzzle rating (separate blitz rating) | ChessTempo | **No** / later | Adds complexity and rewards rushing, against the app's attention goal; keep time as a statistic. |
| 23 | Light fair play for friends: casual/rated switch, leaderboard only for established ratings, private report, honour note; optional post-game accuracy flag visible to both | Lichess conventions | **Yes** | Proportionate for small groups; no heavy detection needed. |
| 24 | Coach/class view: groups, assigned work, hide engine for students, students start at a low rating with high RD | ChessKid, Chess.com Classroom, Lichess classes | **Later** | Valuable if the app is used by a trainer or parent; The README lists a player-management item ("Správa hráčů", not read in detail) that might be a base. |
| 25 | "Moves by rating" analysis (what players of each level play here) and hand-and-brain | maiachess.com | **Later** | Extends "what players of your level play"; Maia-3 is already bundled. |

---

## (b) Specific recommendations

### B1. Rating system

**Algorithm.** Glicko-2 updated after every game/attempt (as Lichess does), or Glicko-1 with time-based RD growth if simplicity matters more. Implement from Glickman's public description rather than copying Lichess code (AGPL). If a full switch is too large for now, the minimum useful change is Pelánek's uncertainty function for K, plus storing an RD-like value for display.

**Three separate ratings, each with RD:**

1. *Puzzle rating* – player versus puzzle. Use the Lichess database Rating and RatingDeviation columns as the opponent's rating and RD; do **not** update puzzle ratings locally (too few users).
2. *Game rating* – player versus a calibrated opponent configuration (B3), rated mode only (as now).
3. *Friends rating* – player versus player. Seed each new player from their game rating with RD ≈ 200, otherwise a closed group of a few friends floats to arbitrary values [D].

**Suggested parameters** (starting points; Lichess values in brackets are verified, the rest are my judgement):

| Parameter | Suggested | Reference |
|---|---|---|
| Initial rating | From placement (B2); fallback 1200 for "knows the rules", 600 for novices | Lichess 1500; class students 800 |
| Initial RD | 350 without placement; the placement's final RD (about 75–110) with it | Glickman 350; Lichess 500 |
| Volatility σ₀ | 0.06 | Glickman 0.06; Lichess 0.09 |
| τ | 0.5 | Glickman 0.3–1.2; Lichess 0.75 |
| RD floor | 50–60 | Lichess 45; higher keeps improvers' ratings mobile |
| RD growth when inactive | so RD goes ~60 → 110 in a year | Lichess |
| Provisional flag | RD ≥ 110 | Lichess |
| Leaderboard eligibility | RD ≤ 100 for the friends ladder | Lichess 75 with far more games |
| Max change per game | cap around 150–200 after placement | Lichess 700 |

**Puzzle-rating rules** (most already match v0.22): only the first attempt counts; hints and repeats do not; when the user chose the theme, scale the change (Lichess: 0.2 on a win / 0.7 on a loss for hinting themes, 0.1 / 0.4 for obvious ones such as mate-in-1); daily-plan and Woodpecker sets count as themed or unrated.

**Combined "strength" for the profile.** Convert the puzzle rating to the game scale with a fitted line (literature: slope ≈ 0.7–0.86, puzzles ≈ 250 above Lichess rapid), add ~200 points of extra uncertainty for that conversion, then take the precision-weighted average with the game rating [D]. As rated games accumulate, the game rating dominates automatically. Re-fit slope and offset from the app's own users once there are enough.

**How to show uncertainty to the user:**

- Show a range, not a decimal-precise point: "1480 ± 90" or a bar from 1390 to 1570 (rating ± 2·RD is what Lichess uses internally; ± 1·RD is friendlier but should then be labelled "likely range").
- Add "?" and a line "estimate still settling – about N more rated games" while RD ≥ 110.
- Change the named level badge only when the *whole range* has crossed the boundary (hysteresis), so users are not promoted and demoted by noise.
- After each rated game show the expectation: "opponent 1520, expected score 44%, you won → +14".
- Name the scale ("comparable to Lichess rapid") and show approximate Chess.com rapid / FIDE equivalents as ranges from the July 2026 ChessGoals table, labelled approximate.
- Never present the puzzle rating as playing strength.

### B2. Placement test

1. **Prior from two questions.** "Have you played before?" and "Do you have an online rating?" If the user imports a Lichess/Chess.com account (already supported), convert to the app scale and start with RD ≈ 120–150. Self-described novices start at 600 ± 200; everyone else 1200 ± 350.
2. **Novice gate.** Three or four items that test the rules themselves (legal move, capture a hanging piece, mate in one). Failing them routes to the rules track and shows a level name, not a number.
3. **Adaptive puzzle block.** Next item rating = current estimate − ~75 (success chance ≈ 60–65%: a little easier than maximum information, for morale; cost ≈ 10–20% more items per Linacre). Rotate the six skill areas for content balance. Use only puzzles with low RatingDeviation (< 80), many plays and high popularity. No hints; soft time limit; record time but do not score it yet.
4. **Stopping rule.** Minimum 12 items; stop when RD ≤ 80 or at 24 items (≈ 8–10 minutes). Expect RD ≈ 70–80, i.e. a "likely range" of about ±75 and a 95% range of about ±150 on the puzzle scale [D]. Reaching ±100 at 95% would take 50–60 items, which is not an onboarding test; let the first week of ordinary first-attempt puzzles finish the job, with the "?" shown meanwhile.
5. **Two short rated games** against the calibrated human-like opponent at the estimated level (Noctie uses one game). These set the personal puzzle-to-game offset; start the game rating at the converted estimate with RD ≈ 200.
6. **Skill profile.** With 3–4 items per area the per-area numbers are noise (standard error above 200 points [D]). Show areas as "preliminary" and fill them from the following weeks of training rather than ranking weaknesses on day one.
7. **Evaluation positions** (the six "who is better" items) are a useful separate strategic score but should not move the Elo-type number until calibrated against rated users.
8. **Re-test.** A change between two tests is statistically meaningful only if it exceeds about 1.96·√(RD₁² + RD₂²); with RD 80 each that is ≈ 220 points [D]. A monthly 18-item re-test cannot detect normal monthly progress. Keep it as a ritual if users like it, but report progress from the continuous ratings and use fresh items each time.

### B3. Calibrating engine opponents

1. **Treat every opponent configuration** (style × level: Stockfish settings, human-like mix, Maia-3 at rating R) as a player with its own rating and RD.
2. **Make strength device-independent.** Limit by nodes or depth, not movetime (Lichess mixes depth and movetime; on phones movetime changes strength) [D].
3. **Stage 1 – offline round-robin** in Node with the exact WASM builds and limits used in the app, fitted with a Bayesian/Ordo-style tool (Stockfish's own calibration used Ordo [S]). About 200 games per neighbouring pair gives a standard error near 25 Elo [D: 347/√n]. This yields correct *spacing* between levels.
4. **Stage 2 – anchor to humans.** Engine-vs-engine spacing is not the human scale (Stockfish UCI_Elo is CCRL-anchored; Maia bots played above their target). Use rated ("naostro") results from all users, pooled server-side: update an opponent's rating only from games against players with low RD (Lichess ignores "clueless" players with RD ≥ 230 when re-rating puzzles), with a small step so it corrects slowly toward the human scale.
5. **External anchors.** Because puzzles (Lichess ratings), Maia-3 conditioning (Lichess blitz) and the opening books (Lichess bands) are all on the Lichess scale, declare the app scale "Lichess-like" and check it with users who import a Lichess account: their app game rating should match their Lichess rating after the fitted conversion.
6. **Below ~1300** do not use Stockfish UCI_Elo at all (its floor is ≈ 1320 CCRL); use Maia-3 at 600–1100 conditioning, optionally with an extra blunder layer, and calibrate those levels the same way.
7. **Monitor calibration.** Monthly: bucket rated games by predicted score and compare with actual score (reliability curve, Brier score). A level whose human win rate is far from the prediction is mis-rated.
8. **Keep adaptive opponent choice** (win → slightly stronger) but pick the opponent from the *range* of the player's rating so expected score stays near 50%.

---

## (c) Claims for which I could not find a solid source

1. **Aimchess "31% faster" and the UBC 12-week randomised experiment** – stated on aimchess.com; no paper, authors or data found. A third-party round-up quotes "40% faster" for the same product.
2. **Exact Chessable MoveTrainer interval table** – only a user blog (4 h, 1 d, 3 d, 1 week); the official support article could not be opened.
3. **Human Elo of Lichess computer levels 1–8** – no official figures; community estimates disagree by hundreds of points. Only the engine settings are verified.
4. **Stockfish UCI_Elo calibration time control** – 60 s + 0.6 s in most copies, 120 s + 1 s in one mirror; I verified only the 1320–3190 range and the CCRL comment in source code.
5. **How strongly Maia-3 actually plays at a given conditioning rating** – not published; Maia-1 is known to overperform its label.
6. **Puzzle-rating versus game-rating offsets** – all figures come from blogs and forum analyses, none peer-reviewed; the 258-point figure's page refused direct access.
7. **That tactics training causes rating gains** – no controlled study found; only correlations and an offline-RL evaluation.
8. **Woodpecker method effectiveness** – anecdote and a self-report survey only.
9. **Blunder-check routines, visualisation drills, own-game analysis versus puzzles, and daily/correspondence chess for beginners** – expert consensus; no quantitative studies located.
10. **Mini-games for teaching rules** – advocacy plus one 2024 paper whose results I could not read.
11. **Per-step ratings of the Steps method** – the publisher gives only "rating up to" ceilings as a rough guide; "expected rating after each step" comes from a 2009 third-party summary; which rating scale is meant is not stated.
12. **Chess.com 2026 coach features** (new coach personas, voice) and whether Chess.com's coach text is generated by a language model – only user blog posts and a vendor-biased review; official pages refused access.
13. **ChessTempo "mixed" rating mode and whether it displays a FIDE estimate** – not confirmed.
14. **Magnus Trainer's current status** – not confirmed either way.
15. **Lichess FAQ wording and Lichess accuracy aggregation (harmonic mean)** – from excerpts and forum posts; the constants in section 2.1 are verified from source code instead.
16. **Dates of the ChessDojo conversion table** – the page shows none; "September 2024" is from a search excerpt.
17. **Amsterdam Chess Test reliability coefficients and its correlation with Elo** – the abstract says "very reliable" and "high predictive validity" without numbers; full text not read.
18. **Cepeda 2006, Rowland 2014, Brunmair & Richter 2019, Silverman & Barasch 2023, Butler et al. 2007, Strittmatter et al. 2020, Gobet & Campitelli 2007, Wilson et al. 2019** – cited from abstracts, secondary summaries or search excerpts, not from full texts.

Items marked [D] in sections 2 and (b) (item counts, the ±180–230 puzzle-to-game residual, the 25-Elo calibration error, the 220-point re-test threshold, seeding of the friends ladder) are my calculations from the cited formulas and should be re-checked against the app's own data once available.
