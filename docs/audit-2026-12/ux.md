# Šachmat – UX/UI audit (v0.21.0, build of 22 Dec 2026)

Hands-on walkthroughs in Chromium (Playwright, touch emulation) against the production build, with the real API on PGlite for online play. Primary viewport 402×874, light and dark; also 360×740, 874×402 landscape and 1280×800.

- Screenshots: `/tmp/claude-0/s/743127856669/scratchpad/audit/ux/shots/` (file names below are relative to it)
- Scripts and raw logs: `/tmp/claude-0/s/743127856669/scratchpad/audit/ux/` (`out-*.txt` hold the on-screen text of each run)
- Nothing in the repo was changed.

Severity: **C** critical, **I** important, **M** minor. Effort: S (< ½ day), M (1–3 days), L (a week or more).

## Verdict in one paragraph

The app is already well built: nothing crashed, there was not a single console error in about three hours of clicking, no horizontal overflow at any size, dark theme is clean, dialogs trap focus, and the daily plan with its session bar is the right backbone. Three things stand between it and the owner's goal. **(1) Level recognition is not accurate:** the entry test can only output roughly 830–1725, onboarding has no "I don't know the rules" option, and a perfect-score player, an improver and someone who answered "don't know" 18 times all get the same daily plan. **(2) Numbers are unexplained and contradict each other:** one player sees four different "my rating" values, and "91 % – Výborně odehraná partie" after resigning a lost game. **(3) There is too much of everything:** 29 destinations on Trénink, 11 cards on Profile, about 10 follow-ups after a game, an interruption on almost every move of a coached game. Fix those three and the rest is polish.

---

## What I did (personas)

| | Walkthrough | Result |
|---|---|---|
| A novice | Fresh launch → "Učím se" → 4 intro cards → "Zahrát první partii" → hint, illegal tap, first move; then Home, Trénink, Knížka, Kurz; 4 plan puzzles; entry test answering "Nevím" 18× | No rules content anywhere. First puzzles rated 900–1146. Test verdict "860 – Hráč pro radost". |
| B improver (~1100) | Fresh launch → "Hraju občas" → entry test (6 easiest right, rest wrong) → "Spustit dnešní trénink" through all 3 steps (Rychlý sken, 5 puzzles, coached game to mate) → game naostro 15+10 (55 moves, resigned) → report → Úlohy, Profil, Pokrok, Nastavení, Kurz lesson 1, Strážce, a book chapter | Whole loop works. Findings below. |
| C advanced (~1800) | "Jsem zkušený" → entry test with all 18 puzzles solved → Home/plan/Trénink/Kurz → 14-move coached game with a stronger bot | Demoted from "Klubový hráč" to "Pokročilý ≈ 1660"; same plan as the novice; interrupted on almost every move. |
| D online | Two browser contexts: nickname → create 10+5 game → join by code → 6 moves → reaction menu → draw offer declined → resign → review → rematch → friends/leaderboard → tournament and match forms → event page from both sides → duel page | Everything worked; moves reached the opponent in 0.5–0.7 s. A few IA and copy issues. |

Measured facts used below:
- Entry test: **24 questions** (18 puzzles in 3 fixed tiers of ~850–985, ~1216–1351, ~1601–1730, then 6 "who is better" positions). Pure UI overhead with zero thinking time is 103–106 s (≈ 4.4 s per question for animations and "Další"). With realistic thinking it is 15–20 min, which is what the test's own intro says.
- Trénink: 8 visible tiles + 13 behind four "Další (n)" + 7 list rows + 1 "Na řadě" = **29 links**; 2.1 screens collapsed, 2.9 expanded.
- Home: 10 tappable items for a fresh user (about 17 with "Další" open), 1.3 screens.
- Profil: **4.1 screens, 11 cards**. Nastavení: 3.1 screens collapsed, **6.9 expanded**, 66 controls. Knížka index: 4.3 screens. Game-over page: 2.2 screens, 55–134 controls.

---

## 1. Navigation and information architecture

**1.1 (I, M) Trénink is a catalogue, not a path.** 29 destinations in 5 groups (`A11-trenink-expanded-full.png`). Four tiles carry "doporučuji" at the same time, so the recommendation does not pick anything. The names are internal jargon a newcomer cannot decode: "Varianta naráz", "Woodpecker", "Bouřka úloh", "Je tu vůbec něco?", "Jak to skončí?", "Najdi plán" vs "Nejlepší plán" vs "Typické pozice" vs "Moje typické pozice". Fix: see the wireframe in §9 – one "Na řadě" card, four skill rows with one recommended drill each, everything else behind "Všechna cvičení".

**1.2 (I, S) Profile and Progress have no home.** They are reachable from the Home hero chip, the Home "Další" card, two rows at the bottom of Trénink, and each other – but not from the tab bar. Both highlight the "Trénink" tab and both say "← Trénink" even when you came from Home. They also overlap heavily (week numbers, ratings, accuracy, "what to train"). Fix: merge into one screen "Já" with two segments (Přehled / Podrobnosti) and give it a tab.

**1.3 (I, S) Six tabs, and Nastavení holds one of them.** At the app's largest font (125 %) "Nastavení" ends 5 px from the screen edge; at 130 % it is clipped (`X4-nav-font125.png`, `V4-font-home.png`). Fix: five tabs – Domů, Hrát, Trénink, Knížka, Já. Online becomes a segment inside Hrát ("S počítačem / S kamarádem"), settings a gear on "Já" and in the Home header.

**1.4 (I, S) The Hra tab opens a 7-decision modal.** With no game in progress, tapping Hra immediately shows "Nová partie": mode, colour, strength slider, opponent style (with "Maia (zkušební)"), Strážce select, a tip link, and "Začít" below the fold of the sheet (`A03-first-game-landing.png`). Fix: show two big buttons ("S trenérem" / "Naostro") with a one-line summary of the current defaults and "Upravit" for the rest.

**1.5 (I, S) "Úroveň" means three different things.** Player tier ("Úroveň: Hráč pro radost"), opponent strength ("Úroveň 3 (≈ 1100)") and course stage ("Úroveň 1: … (700–1300)", "začni na úrovni 1"). Fix: keep "Úroveň" for the player only; "Soupeř ≈ 1100" for the engine; "Stupeň 1/2/3" for the course.

**1.6 (M, S) Back links are fixed, not history-based.** Test → "← Kurz" and Profil → "← Trénink" even when opened from Home. Browser back works correctly. `#/ulohy` has no title or back link at all. Fix: label back links by where the user came from, or drop the label ("← Zpět").

**1.7 (M, S) Duplicated entry points.** Moje partie (Hra, Trénink), Přidat partii (Trénink, Moje partie, Profil), Moje zásady (new-game dialog tip, Trénink), Kurz (plan, Trénink tile, Pokrok, Profil), Taktika dne and Úlohy as separate things. Each is harmless; together they make the app feel bigger than it is.

**1.8 (I, S) Online lobby buries the game where it is your move.** Order is Přátelé → Žebříček → the whole "Nová partie" form → Souboj → code entry → Upozornění → Zápasy a turnaje → **Moje partie (na tahu: 1)** at the very bottom, about two screens down (`D02-online-lobby-full.png`, text in `out-D3.txt`). Fix: "Jsi na tahu" games first, then "Nová partie" as one button that opens the form.

**1.9 (M, S) Dead-ish ends.** The test result offers "Začít měsíční plán" and "Pokračovat do kurzu" but no way back to today's plan (`B07-test-result.png`). The tilt gate ("Nejdřív krátký rozbor") replaces the whole Hra screen until dealt with, which is intended, but there is no "Nová partie" there if you came for something else.

## 2. Step-by-step guidance

What works: Home has one primary button, the session bar shows "2/3 · step · progress", finishing a step flips it to "Další krok →", and Home after completion shows a trophy and one optional extra (`V2-home.png`). Keep all of that.

**2.1 (C, M) Everyone gets the same plan.** After their tests the novice (0/18), the improver (6/18) and the advanced player (18/18) all got: "Rychlý sken – jedno kolo · 5 úloh: Pozornost: visící figury a obrana · Partie s trenérem", subtitle "hlavně pozornost (proti přehlédnutím)". Puzzle difficulty adapts through the puzzle rating; the content of the plan, the Trénink recommendations ("Koncovky – zbývá 16", starting at "Mat dámou" for an 1800 player) and the coach's help level do not. Evidence: `out-C1.txt`, `B08-home-after-test.png`, `A22-novice-home-after-test.png`. Fix: three plan templates keyed to the recognised level (rules and one-move tactics / attention and tactics / calculation and strategy), and say why on the card: "Protože v testu ti nejvíc unikly visící figury."

**2.2 (I, S) The next step is at the top of the screen, the wrong button is under the thumb.** When a step is done, "Další krok →" appears in the small sticky bar at the top (36 px high), while the big primary button at the bottom is "Další úloha →" or "Znovu" (`B16-puzzles-step-done.png`, `B11-scan-summary.png`). Fix: while a session is running, the page's bottom primary button becomes "Další krok →" and the repeat action becomes secondary.

**2.3 (I, S) Finishing the test resets the plan and counts for nothing.** Before the test the plan had 4 steps (≈ 22 min). After 15–20 minutes of test, Home shows 0 %, "Začni dnes sérii tréninku" and a brand-new 3-step plan (≈ 21 min). Fix: keep the test as a ticked first step and count it as today's training.

**2.4 (I, S) A plan step can be completed without doing it.** "5 úloh" reached 5/5 ✓ with zero puzzles solved (every one failed or revealed), and each failure cost about 20 rating points, 1110 → 1011 in five puzzles (`B16-puzzles-step-done.png` shows "Rating úloh 1011 −22" next to the ticked step). "Další úloha →" is also available before solving and skips with no feedback. Fix: count attempts but say so ("5 pokusů, 0 vyřešeno – zkus ještě dvě lehčí"), and label the pre-solve button "Přeskočit".

**2.5 (I, S) Steps inside a guided session still ask for setup.** The "≈ 2 min" warm-up opens a screen with two modes, three time limits, "Začít" and a help block (`B09-session-step1.png`). Ten positions at 10 s plus feedback is not 2 minutes either. Fix: in a session start straight away with the remembered or recommended setting; show "Změnit" as a small link.

**2.6 (I, M) After a game there are about ten things to do and no single next one.** Report rows, "Najdi lepší tah – 3 klíčové momenty", three "Přehraj si zlom znovu" buttons, "Projít partii s trenérem", graph, move list, "Stáhnout Maiu (asi 14 MB)", "Zahrát si tuto pozici znovu", share, Lichess, "Nová partie" (styled as the primary), "Moje partie" (`B33-real-report-full.png`, `B21-gameover-full.png`). Before that, three overlays in a row: last blunder popup → "Nejdřív ty, pak engine" → "Konec partie". Fix: one result card with one primary action ("Projdi si 3 klíčové chvíle") and "Další možnosti" for the rest; in a session the primary is "Další krok →".

**2.7 (I, S) "Nová partie" is the most prominent button during a live game** (`A08-after-move1-full.png`, `V4-desk-game-move1.png`). It is the one action that abandons the game. Make it secondary while a game is running.

**2.8 (M, S) The self-review dialog does not scale.** "Kde byl podle tebe zlom partie?" lists every move as a chip – 55 chips for my naostro game in a small scrolling box, plus two more questions (`B32-real-reflect.png`). Fix: ask "V které části?" (zahájení / střední hra / koncovka / žádný zlom), or let the user tap the graph.

**2.9 (M, S) Session bar is lost when the app is closed.** It survives a reload in the same tab, but not a fresh launch (which is what iOS does to a backgrounded PWA). Home then offers "Pokračovat v tréninku", so nothing is lost – only the continuity.

## 3. Clarity of numbers

The owner's complaint is justified. The only "Jak se počítá" in the whole app is on Rychlý sken. The online lobby has one explanatory sentence under the leaderboard. Everything else is a bare number.

**3.1 (C, M) Four different "my rating" values for one player.** After one session the improver saw: test "Odhad tvé síly: 1110", Profile "≈ 1080", Pokrok "Rating z partií 1043" and "Rating úloh 1011" (plus "rating 1200?" in Online). Nothing says which one is "me" or how they relate (`B40-profil-full.png`, `out-B40.txt`). Fix: one headline number everywhere ("Tvoje úroveň ≈ 1080"), with the others shown only as its ingredients inside the explanation.

**3.2 (C, S) Accuracy contradicts the result.** "91 % přesnost – Výborně odehraná partie" after three blunders and resignation (`B33-real-report-full.png`); "81 % – Dobrá partie, pár míst šlo zahrát lépe" after being mated in 14 moves (`B20-gameover.png`); "97 % – Výborně odehraná partie. Tvých tahů: 3" for a 3-move online game. Accuracy is an average over all moves, so many easy moves in a lost position inflate it. Fix: make the verdict depend on result and blunders first ("Partii rozhodly 3 hrubé chyby. Zbytek jsi hrál přesně – 91 %."), and suppress the verdict under ~10 moves.

**3.3 (I, S) Rating changes come with no reason.** "Rating úloh: 1085 −25" (`B14-puzzle-wrong.png`), "Odhad tvého ratingu: 1070 (−30)" in the end-of-game popup. Early K-factors are large (32 for puzzles, 60 for games), so the first session swings wildly. Fix: tap on the delta → one sentence; and soften the first-session swing or label it "zatím hrubý odhad".

**3.4 (I, S) "Strážce 0 %" is not about Strážce.** I never opened the Strážce drill, yet Profile says "Pozornost 20 – 2,5 hrubé chyby na partii, Strážce 0 %" and Pokrok shows "Strážce (7 dní) 0 % · 1,2 s na pozici". The figure comes from Rychlý sken: `recordDrill` is shared by ScanDrill, GuardDrill, TacticOrNot and ChangedDrill, and the tile is hard-labelled "Strážce" (`src/views/Progress.svelte:89`). Fix: label it "Cvičení pozornosti (7 dní)" or split per drill.

**3.5 (I, S) Durations are wrong.** Home: "Vstupní test kurzu · Krátký test · ≈ 8 min". The test's own intro: "asi 15–20 minut". A code comment and the retest prompt also say twenty minutes. The day total "≈ 22 min" is built on the 8.

**3.6 Inventory of unexplained numbers and where the help belongs**

| # | Where | What is shown | Explained today? | Proposed "Jak se to počítá" (Czech) |
|---|---|---|---|---|
| 1 | Home hero | Ring "0 % / 67 % / 100 %" | Only in an aria-label | Caption under the ring: „dnešní plán“ |
| 2 | Home / Profil | Tier name, "≈ 1080", "zbývá asi 20 bodů" | "Odhad je zatím hrubý" only | „Úroveň skládám ze tří věcí: partie (nejvíc), úlohy (rating úloh minus 120, protože u úloh nehraje čas ani soupeř) a vstupní test. Čím víc partií, tím víc rozhodují partie.“ |
| 3 | Home plan | "Dnes ≈ 22 min", "≈ 8 min" | No (and wrong) | Fix the estimates; no help needed |
| 4 | Home | "Taktika dne · obtížnost 1231" | No | „Obtížnost je rating úlohy. Kolem tvého ratingu úloh ji vyřešíš zhruba napůl.“ Also pick the daily puzzle near the user's rating – the novice gets 1231 too. |
| 5 | Home / Profil week card | "2,5 hr. chyby / partie" | No | „Hrubá chyba = tah, kterým jsi ztratil aspoň figuru nebo výhru. Průměr za partie tohoto týdne.“ |
| 6 | Úlohy | "Rating úloh 1085 −25", "Série", "obtížnost 902" | No | „Za vyřešenou úlohu rating roste, za nevyřešenou klesá – tím víc, čím větší překvapení. Nápověda nebo ukázané řešení se počítá jako nevyřešeno.“ |
| 7 | Game end popup | "Odhad tvého ratingu: 1070 (−30)" | No | „Počítá se jako v turnajích (Elo) proti síle soupeře. Prvních 10 partií se mění rychleji.“ |
| 8 | Game report | "81 % přesnost"; ★ ✓ · ?! ? ?? counts | Only in Zdroje a licence | „Přesnost = jak blízko byly tvoje tahy nejlepším tahům počítače, průměr za všechny tvoje tahy. Jedna hrubá chyba ji sníží jen málo – proto sleduj hlavně počet hrubých chyb.“ + legend „?! nepřesnost · ? chyba · ?? hrubá chyba (ztráta figury nebo výhry)“ |
| 9 | Game report | "Průměrně 7,3 s na tah… neuspěchal (5,2 s)" | No, and reads as a contradiction | State the rule: „Uspěchaný = zahraný do 5 s.“ |
| 10 | New game | "Úroveň 3 (≈ 1100)" | No | „≈ 1100 je odhad síly soupeře na stejné stupnici jako tvoje úroveň.“ |
| 11 | Test result | "Odhad tvé síly: 1110", 3 dots per area | No | „Z 18 úloh jsi vyřešil 6. Odhad vychází z obtížnosti úloh a z toho, kolik jich bylo správně. Test měří zhruba 850–1700.“ |
| 12 | Test position quiz | "½", "Engine: … (−4.3)", "(47 : 36 tahů)" | No | „−4,3 = černý má navíc asi 4 pěšce.“ Drop the move-count figure. |
| 13 | Profil | Dovednosti 0–100, "málo dat" | Partly (detail line) | Per skill: „Pozornost: z hrubých chyb na partii a z cvičení pozornosti.“ |
| 14 | Profil | "Naostro a s trenérem" table | Partly | Fine once #8 exists |
| 15 | Pokrok | 8 tiles: Přesnost, Hrubé chyby/partie, Rating z partií, Rating úloh, Série, Zachráněné hrubé chyby, Strážce (7 dní), Opravené chyby "0/6 vyřešené aspoň 2×" | No | One „?“ per tile opening the same help sheet |
| 16 | Online | "rating 1200?", "skóre 1:0" | Yes, but only once you have a friend | Show the sentence from the first visit |
| 17 | Moje partie | Pink "0" badge per game | No | Use „Prohra / Výhra / Remíza“ colour chip, or 0 / ½ / 1 with a legend |
| 18 | Kurz | "(700–1300)" after level names | No | „pro hráče s úrovní 700–1300“ |

Where to put it: one shared bottom-sheet component, opened by a small "?" next to each number, plus one page "Jak se to počítá" linked from Profil and Nastavení that holds all the entries. Effort M for the component and copy; each call site is S.

## 4. Visual design

Overall the look is coherent and warm; cards, radius, shadows and the serif headings are consistent. Dark theme had almost no issues.

**4.1 (C, S) Strážce blurs the board it asks you to look at.** "✋ Zastav se! … Podívej se na pozici očima soupeře" appears over a dimmed, blurred board (`B20-guard-step0.png`, `B20-guard-step1.png`). `GuardDialog.svelte` lightens the backdrop for phones but inherits `backdrop-filter: blur(3px)` from `.overlay` in `app.css:287`. Fix: `backdrop-filter: none` on `.overlay.sheet`, and keep the board above the dim layer.

**4.2 (I, S) Contrast failures (measured, WCAG AA 4.5:1 for normal text).**

| Element | Colours | Ratio |
|---|---|---|
| Active move chip in the move list ("Vf8") | #1C1A17 on #8A5C0C | 2.99 |
| Report icons "·" / "?!" / "★" (light) | #74B816 / #F08C00 / #2F9E44 on white | 2.44 / 2.48 / 3.45 |
| Home streak chip "1 den v řadě" (light) | #D9480F on ≈ #F0D6C7 | ≈ 3.1 |
| Same chip, dark | #FFA94D on #6C5434 | 3.75 |
| Locked lesson hint "Otevře se po splnění…" | light 2.54, dark 3.19 | |
| Report "??" (dark) | #E03131 on #24211C | 3.55 |

Fix: white text on the active chip; darken the three status colours for text use (keep the bright ones for bars).

**4.3 (I, M) Three icon languages.** SVG line icons (tab bar, Trénink tiles), painted illustrations (headers, medals), and emoji everywhere else: game toolbar 💡 ⚠️ next to text glyphs ↶ ⇅ ◀ ▶; dialogs 🎓 ✋ ℹ️ ⚠️ ✅ 💡 ☕; buttons 📤 🔬 🧩 🔁 👥 🏳 ½; Online form 🥊 🏆 📬 ⏱; Settings 👤 🔄 🔔 📱 ⬇ ⬆; Profil ♞ 🔥. Emoji render differently on iOS and Android and clash with the illustration style. Fix: use the existing `Icon.svelte` set for all controls; keep emoji only for celebration (🎉).

**4.4 (M, M) Typography has 24 distinct font sizes** between 11.2 and 25.6 px across the main screens (11.2, 11.5, 12, 12.5, 12.8, 13, 13.6, 14.1, 14.4, 14.7, 15.7, 16, 16.1, 16.8, 17.6, 17.9, 18, 18.4, 18.7, 19.2, 21.6, 22.4, 24, 25.6). Tab labels are 11.5 px. Fix: six tokens (12 / 14 / 16 / 18 / 22 / 26) and nothing in between.

**4.5 (M, S) Tap targets.** Buttons are 44 px on touch devices (good). Below that: session bar "Další krok →", "Přeskočit" and ✕ (36 px, and they sit at the top of the screen); report category rows (36 px); move chips (29–40 × 32–40); "Doplnit jméno" (32); and about 20 inline "→" text links 16–20 px tall (Zopakovat test, Prověřit úroveň testem znovu, Co je nového, Do kurzu, + Zadat vlastní partii…).

**4.6 (M, S) Coach popup duplicates the card behind it.** Each coach message appears in the feed and again in a bottom sheet over it; during the fade both are legible and overlap (`B20-dialog-1.png`, `A04-game-start.png`). Fix: when the popup is on, do not add the same card to the feed until the popup is dismissed.

**4.7 (M, S) Onboarding card changes height on every step** (step 0 is 660 px tall, step 3 about 320 px), so the "Dál" button jumps (`A01-onboarding-step0.png` vs `A02-onboarding-step3.png`). Steps 3 and 4 have no illustration, only an icon. The same tip line about Nastavení repeats on all four steps. Fix: fixed-height card, button pinned to the bottom, tip once.

**4.8 (M, S) Long pages.** Profil 4.1 screens with four "not enough data yet" cards on day one (Jak se vyvíjíš, Projevuje se trénink, Co ti pomáhá, Moje typické pozice). Fix: hide empty analytic cards until they have data; show one line "Další přehledy se odemknou po 5 partiích".

**4.9 (M, S) Small inconsistencies.** Test caption sits under the board for puzzles and above it for position questions; no progress bar for 24 questions. The session bar truncates the step name ("5 úloh: Pozornost: vis…"). Resign uses the browser's native `confirm()` while everything else uses styled dialogs. In Online, "Nabídnout remízu / Vzdát" are below the fold under the tab bar (`D07-game-anna-mid.png`).

**4.10 Other viewports.** 360×740: no overflow, board 320 px, toolbar visible (`V4-360-game-move1.png`). Landscape 874×402: tab bar becomes a left rail, board fills the height, coach popup covers the feed but not the board – fine (`V4-land-game-move1.png`). Desktop 1280×800: two-column layouts work; pages are simply wide and airy (`V4-desk-home.png`, `V4-desk-game-move1.png`). Layout shift on Home: 0 unthrottled, 0.036 throttled.

## 5. Text

Tone is friendly and consistently informal; Czech is good. The problem is quantity and jargon.

**5.1 (I, M) Coach explanations are engine lines, not explanations.** Typical: "Soupeř teď může hrát g5 c4 dxc4 Sxc4 a jeho pozice se zlepší. Lepší bylo c4 (c4 Jf6 Ve1 Sc5 cxd5)." A 1100 player cannot read nine moves of notation; it says nothing about why. The good ones are concrete ("Soupeř může tahem Jxe4 zadarmo vzít tvého jezdce na e4"). Fix: when there is no concrete motif, say less: "Tenhle tah nic nekazí, ale c4 bylo aktivnější." and put the line behind "Ukázat tah".

**5.2 (I, S) Praise states the obvious.** "✅ exd5 – Výborný tah. Solidní volba. Tahem exd5 bereš soupeřova pěšce na d5." as a modal popup. Good moves should not interrupt; a ★ in the move list is enough.

**5.3 (I, S) The first hint is generic.** At move 1: "Najdi svou nejhůř postavenou figuru a zlepši ji. Nebo zjisti, co chce soupeř, a zabraň tomu. Táhni figurou na e2 (pěšec)." (`A07-hint.png`). For a first move say "Začni pěšcem do středu – uvolníš střelce a dámu."

**5.4 (M, S) Places where text can be halved.**
- Game start card (3 paragraphs, shown twice): → "Hraješ bílými proti soupeři ≈ 1100. U hrubé chyby tě zastavím."
- New-game dialog: drop the "Tip: vyber si tři zásady" line and the Maia paragraph; move both to "Upravit".
- Test intro: two paragraphs → "24 otázek, asi 15 minut. Bez nápověd, jeden pokus."
- Úlohy footer ("Úloh v aplikaci: přes 40 000. Vyřešeno… Lichess (CC0)") → move to Zdroje a licence.
- Strážce footer about the Lichess database, repeated under every position → show once on the intro.
- Profil "Co ti pomáhá": five sentences of statistical caveats → one sentence plus "?".
- Nastavení: 6.9 screens when expanded; "Trenér v partii" has 13 switches plus a 4-step "Míra pomoci" that overlaps them ("Bez Strážce" vs Strážce "Vypnuto").

**5.5 (M, S) Jargon without a glossary link:** Maia, Woodpecker, engine, PGN, Elo, "bilance", "kandidáti", "tempo", "(−4.3)". The glossary exists (107 terms) – link the words.

**5.6 (M, S) Czech errors and stale copy.**
- "0 dny" → "0 dní" (`Home.svelte:126`, `WeekCard.svelte:37` use `days < 5 ? 'dny'`).
- "4 úloh" → "4 úlohy" (week card).
- "0 výher · 0 remíz · 2 proher" → "2 prohry" (`Profile.svelte:272`, `Progress.svelte:164`).
- "Rozebírám každý tvůj tah (4/110)" – 110 is both players' half-moves; say "tah 4 z 110" or count own moves.
- Online footer: "Partie nemají časový limit, takže můžete hrát i korespondenčně" – contradicts the clock and per-move limits on the same screen.
- "Po špatné partii (1×) chyby sis zatím ani jednou neprošel, 1× jsi hrál hned." – hard to parse; and it scolds on day one.
- "Doporučuji začít na úrovni 1… Lekce před ní jsou otevřené" – there are no lessons before level 1.
- "Nejvíc ti zatím chybí: pozornost, dvojitý útok, vazba, průvlek, matové útoky, kombinace a oběti, propočet, koncovky" – that is all six areas; show at most two.
- Position quiz: red "½ Verdikt sedí, ale hlavní důvod ne." followed directly by "Přesně." (`B06b-test-eval-result.png`).
- "Vstupní test kurzu" (Home) vs "Vstupní diagnostika" (page title) vs "Vstupní test" (caption).

## 6. Performance feel

| Measure | Desktop CPU, local | 4× CPU throttle + slow 4G (1.6 Mbps, 150 ms) |
|---|---|---|
| First paint / first content | 0.14 s / 0.36 s | 0.6 s / **2.8 s** |
| Home usable | 0.40 s | 2.9 s |
| Tab switches (Trénink, Knížka, Hra, Online) | 44–224 ms | 69–379 ms |
| Nastavení first open | 74 ms | **1.9 s** |
| First engine reply (cold) | 1.3 s | **8.5 s** |
| Later engine replies | 0.76 s | 0.86 s |
| Úlohy first board | 79 ms | 242 ms |

- First load is 77 requests and 0.8–1.5 MB; `lichess-puzzles.json` (743 kB gzipped) and the 100 kB book chunk are fetched on Home. After that the service worker precaches 297 files (7 MB), so repeat launches are instant.
- **(M, S)** Between first paint and content there are about 2 s of empty background on a slow phone. Add a static shell (greeting + plan skeleton) to `index.html`.
- **(M, S)** The cold engine start shows only "Soupeř přemýšlí…" for up to 8 s. Warm the engine up when the new-game dialog opens, and say "Připravuji soupeře…" the first time.
- **(M, S)** Post-game analysis of a 55-move game took roughly 10 s, with a progress counter – acceptable.
- No jank seen. Online moves arrive in 0.5–0.7 s.

## 7. Accessibility basics

Good: `lang="cs"`, one `h1` per screen, labelled nav, visible 2 px focus outline, logical tab order on Home, dialogs have `aria-modal`, `aria-labelledby`, initial focus on the primary button and a working focus trap (0 escapes in 24 Tabs); icon-only buttons ◀ ▶ ✕ 😊 have `aria-label`; reduced-motion rules exist for board, coach sheet and popup; at 125–130 % text size I found no clipped text apart from the tab bar.

- **(I, L)** The chessboard is not reachable by keyboard or screen reader (no tabindex, role or label on the board). Moves need a pointer. A text move input ("e4", "Jf3") would cover both.
- **(M, S)** Esc does not close dialogs (tested on "Nová partie").
- **(M, S)** Only one live region. Coach messages and "Soupeř zahrál…" are not announced.
- **(M, S)** Radio inputs are 13 px inside chips; the chip is the target, so it works. The chips in the Online and new-game forms look shorter than 44 px in the screenshots (not measured).
- **(M, S)** At 130 % (system text size beyond the app's own maximum) the tab bar clips "Nastavení" and the hero chip runs under the ring (`V4-font-home.png`). Five tabs fixes the first.
- **(M, S)** No skip link; minor for a PWA.
- Contrast: see 4.2.

## 8. Bugs and broken states (with repro)

No console errors or page exceptions in any run.

| # | Sev | Bug | Repro |
|---|---|---|---|
| B1 | C | Strážce dialog blurs the board | Coached game → play a blunder → "Zastav se!" sheet. Board behind is blurred. (`B20-guard-step0.png`) |
| B2 | C | Entry test cannot recognise a novice or a strong player | Answer "Nevím" to all 18 puzzles → "Odhad tvé síly: 860" (`A21-novice-test-result.png`); Profil then says "Hráč pro radost – Vidíš jednoduché hrozby…". Solve all 18 → 1660 "Pokročilý", lower than the self-declared "Klubový hráč" (`C02-test-result-perfect.png`). Formula `avg + 800·(share − 0.5) ± 50` over a fixed set averaging ~1275 → range ≈ 825–1725 (`courseutil.ts:178`). |
| B3 | I | "Učím se" does not lower puzzle difficulty | Onboarding → "Učím se" → `puzzleRating` stays 1200 (`Math.max(stats.puzzleRating, l.rating)` in `Onboarding.svelte`). First four plan puzzles were rated 900, 1000, 1140, 1146. Trénink tile says "Taktické úlohy · 1200". |
| B4 | I | One game naostro silently changes the default mode | Play any game "Naostro" → Nastavení shows "Jak hrát novou partii: Naostro", and the next "Nová partie" – including the plan step called "Partie s trenérem" – opens with Naostro preselected (`X3-newgame-default-after-real.png`). |
| B5 | I | "Strážce" statistics are fed by other drills | Do only Rychlý sken → Profil "Strážce 0 %", Pokrok "Strážce (7 dní) 0 % · 1,2 s na pozici". |
| B6 | I | Test duration: "≈ 8 min" on Home vs "15–20 minut" on the test page | Fresh profile → Home plan card vs `#/kurz/test`. |
| B7 | I | Plan step counts unsolved puzzles | Session → puzzle step → "Ukaž řešení" five times → "5/5 ✓". |
| B8 | M | "(4/110)" counts both sides' moves under "každý tvůj tah" | Finish a naostro game. |
| B9 | M | Opponent's clock in a game vs the computer drops by minutes although the dialog says "Čas běží jen tobě na tahu" | 15+10 naostro game: after 55 moves "Soupeř 8:05 · Ty 19:41". Either intended (simulated thinking) and the text is wrong, or the other way round. |
| B10 | M | Resign uses native `confirm("Opravdu se vzdát?")` | Hra and Online → Vzdát. |
| B11 | M | Stale footer in Online ("Partie nemají časový limit") | `#/online`. |
| B12 | M | Plural errors: "0 dny", "4 úloh", "2 proher" | Home week card with 0 days / 4 puzzles; Profil with 2 losses. |
| B13 | M | Test "one attempt" still makes you solve the puzzle | Wrong move → "To není ono. Úloha se počítá jako nevyřešená, ale dořeš ji" – the only way on is to find the move or tap "Nevím – ukaž řešení a pokračuj" and watch the replay. Adds minutes to a diagnostic. |
| B14 | M | Guided session bar disappears after the app is closed | Start session → close browser → reopen on the step. |

## 9. Proposals

### 9.1 Simplified Home (402 px)

```
┌──────────────────────────────────────┐
│ Dobré ráno, Petře            🔥 3  ⚙ │
│ Úroveň ≈ 1080 · Hráč pro radost   ?  │
├──────────────────────────────────────┤
│ DNES · 20 min · 1 ze 3 hotovo        │
│ ▓▓▓▓▓▓▓░░░░░░░░░░░░░                 │
│                                      │
│ Na řadě: 5 úloh – visící figury      │
│ Protože ti v partiích utekly 2 figury│
│                                      │
│ [      ▶ Pokračovat (≈ 5 min)      ] │
│                                      │
│ ✓ Rozcvička   ● Úlohy   ○ Partie     │
│                      Změnit plán ›   │
├──────────────────────────────────────┤
│ ♞ Rozehraná partie – jsi na tahu   › │   (only when one exists)
├──────────────────────────────────────┤
│ Tento týden: 2 dny · 1 partie · 12 úloh │
└──────────────────────────────────────┘
  Domů    Hrát    Trénink    Knížka    Já
```

One card, one button, one reason. Taktika dne becomes a plan step or the "Ještě 5 minut?" extra. Deník, slepé místo and the numbers move to "Já". Plan length moves under "Změnit plán".

### 9.2 Simplified Trénink

```
Trénink
┌──────────────────────────────────────┐
│ Na řadě: 5 úloh – visící figury    › │
└──────────────────────────────────────┘
Co chceš zlepšit?
┌──────────────────────────────────────┐
│ 👁  Pozornost      Strážce · 5 min  › │
│ ⚔  Taktika        Úlohy · tvůj rating │
│ 🧠 Propočet        Varianta naráz    › │
│ 🗺  Strategie      Kurz · lekce 3    › │
│ ♔  Koncovky       Mat dámou         › │
│ 📖 Zahájení        Můj repertoár     › │
└──────────────────────────────────────┘
Moje chyby (6 čeká na zopakování)      ›
Všechna cvičení (21)                   ›
```

Each row opens the skill with its one recommended drill on top and the others listed below. "Partie a rozbor" (Moje partie, Přidat partii, Editor) moves to Hrát; Profil, Pokrok, Zásady and Typické pozice move to Já. That takes Trénink from 29 links to 9. (Icons above stand for the existing SVG set, not emoji.)

### 9.3 First 10 minutes – novice

1. **0:00** "Vítej. Jak jsi na tom?" – five options, the new first one: **"Šachy teprve poznávám"** (the others as today).
2. **0:20** No feature tour. Straight to "Naučím tě tahy – 8 krátkých lekcí." One piece per screen: animation, then "Dojdi věží na hvězdu" (3 taps). Pawn, rook, bishop, queen, king, knight, then check and mate.
3. **5:00** "Seber figuru zadarmo" – five one-move captures on a nearly empty board.
4. **7:00** "Mat jedním tahem" – three puzzles from the existing 600-rated set (`m1-zakladni-rada` etc.).
5. **9:00** "Zahraj si první partii" against the weakest opponent, legal-move dots on, Strážce on, hints in words. Speciální tahy (rošáda, braní mimochodem, proměna) come as cards on days 2–3.
6. **10:00** Home shows "1 den v řadě" and tomorrow's step. No entry test for this path; the level starts at "Začátečník" and the test is offered after about a week.

Needed: a "Pravidla" mini-course (new content, L), a fifth onboarding option (S), a plan template for it (M).

### 9.4 First 10 minutes – improver

1. **0:00** Same question; picks "Hraju občas".
2. **0:15** "Zjistím to přesněji – 8 úloh, asi 4 minuty. [Začít] [Později]". Adaptive: start at the declared level, step up after a correct answer and down after a miss; stop when two neighbours bracket the level. No forced solving after a miss.
3. **4:30** Result on one screen: "Tvoje úroveň ≈ 1100 · Mírně pokročilý. Nejvíc ti unikají: visící figury." with "?" for how it was computed, and one button: **"Spustit první trénink (≈ 8 min)"**.
4. **5:00** Step 1: five attention puzzles around 1000–1100. Bottom button is "Další krok →" when done.
5. **8:00** Step 2: Strážce, 6 decisions.
6. **10:00** "Dnešní plán splněn 🎉 – zítra: partie s trenérem." The coached game is offered as "Ještě 15 minut?".

The current 24-question test stays as the optional "Podrobný test" for the monthly check.

### 9.5 Advanced player

- Extend the test range (add a 1900–2100 tier, reached only adaptively) and never show a level lower than the self-declared one without saying why.
- Default "Míra pomoci" from the level: ≥ 1500 → "Menší pomoc": no popups for good moves, no "Pozor, dívej se!", no opening proverbs, at most one question per game. In my 14-move game there were at least 9 popup cards, 2 quizzes, 1 pre-move check and 1 Strážce stop (`out-C10.txt`).
- Plan template: calculation ("Varianta naráz", "Jak to skončí?"), strategy ("Najdi plán"), endgames from own games, and a game naostro. Skip "Mat dámou".

## 10. Prioritised top 15

| # | What | Sev | Effort |
|---|---|---|---|
| 1 | Remove the blur from the Strážce sheet so the board stays readable (B1) | C | S |
| 2 | One headline level number everywhere + a shared "Jak se to počítá" sheet behind a "?" (3.1, 3.6) | C | M |
| 3 | Make the report verdict follow result and blunders, not the accuracy average (3.2) | C | S |
| 4 | Short adaptive entry test (8–10 questions) with a wider range; keep the 24-question one as optional (B2, B6, B13) | C | M |
| 5 | Three plan templates by recognised level, with a one-line "proč" on the plan card (2.1) | C | M |
| 6 | "Šachy teprve poznávám" option + a rules mini-course (9.3) | C | L |
| 7 | Onboarding level sets puzzle rating down as well as up (B3) | I | S |
| 8 | In a session, the bottom primary button becomes "Další krok →"; make "Nová partie" secondary during a game (2.2, 2.7) | I | S |
| 9 | Trénink reduced to "Na řadě" + six skill rows + "Všechna cvičení" (1.1) | I | M |
| 10 | Five tabs: Domů, Hrát (with Online), Trénink, Knížka, Já (Profil + Pokrok + settings gear) (1.2, 1.3) | I | M |
| 11 | Quieter coach: no popups for good moves, no notation dumps, help level from player level (5.1, 5.2, 9.5) | I | M |
| 12 | One result card with one next action after a game; shorten the self-review dialog (2.6, 2.8) | I | M |
| 13 | New-game sheet: two buttons + "Upravit"; stop the last game mode from overwriting the default (1.4, B4) | I | S |
| 14 | Fix mislabelled and wrong numbers and copy: "Strážce" stat, plural forms, stale Online footer, "4/110", test naming (B5, B8, B11, B12, 5.6) | I | S |
| 15 | Visual consistency pass: contrast fixes, one icon set instead of emoji, six font sizes, 44 px session-bar buttons (4.2–4.5) | M | M |

Not verified: real iOS Safari (everything here is Chromium with touch emulation, so the blur, safe-area and font rendering should be rechecked on a phone), VoiceOver, push notifications, the AI coach (needs an access code), a full tournament, and timing with a human solving the test.
