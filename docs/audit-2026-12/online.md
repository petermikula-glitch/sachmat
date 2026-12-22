# Šachmat – audit of online play

Snapshot: working tree at `b06a197` (online files unchanged since `55b060a`). Read-only audit; nothing in the repo was modified.
Method: full read of `netlify/functions/api.mts` (2482 lines), `remind.mts`, `netlify/lib/push.mts`, all migrations, `src/lib/online.ts`, `src/views/Online*.svelte`, `Duel.svelte`, `src/lib/duel.ts`, `public/push-sw.js`, plus `e2e/online.spec.ts`, `e2e/duel.spec.ts`, `tests/api.test.ts`.
Claims marked **[verified]** were reproduced by running the real `api.mts` on in-memory Postgres (PGlite, same mocks as `tests/api.test.ts`) from a scratch harness outside the repo (`/tmp/claude-0/s/743127856669/scratchpad/audit/verify/`; the test file was rewritten between runs, so only the last scenario is still there). Everything else is from reading the code. Nothing was tested on a real device or on Netlify.

Effort: S = up to half a day, M = 1–3 days, L = a week or more.

## Verdict

The core is sound: every move is validated on the server, the clock is server-authoritative, mutations are authorised, SQL is parameterised, and chat is presets only. The weak points are around the edges of the game flow, not in it:

1. **Games and events can get stuck with no way out** – a clocked game before both first moves, no-limit games, tournaments without a limit, and flags that nobody enforces unless someone opens the game.
2. **The Elo number is trivially farmable** and the head-to-head score counts games the rating ignores, so the leaderboard does not mean much yet.
3. **Live play is pure long-polling** that keeps a function and the database busy for as long as a game page is visible, including finished games.
4. **As a trainer, online play is still "just games"**: nothing lets two friends practise a chosen position, review together with substance, or let a stronger player coach a weaker one. That is where the unused potential is.

## What is solid (checked, no finding)

- Move validation: `replay()` + chess.js on every move, turn check, UCI regex, promotion letter required (`api.mts:2319-2334`). **[verified]** illegal, out-of-turn, spectator and letterless-promotion moves are rejected.
- Result detection: mate, stalemate, insufficient material, threefold, 50-move (`endState`, `api.mts:744-751`). **[verified]** repetition ends the game as a draw.
- Clock is computed from server timestamps (`clockLeft`, `api.mts:226-231`); going offline never gains time. Flag with insufficient material is a draw (`canMate`).
- Authorisation: only the two players can move, resign, offer a draw, react, analyse or rematch (**[verified]** spectator gets 403/409); invited games and events accept only the invitee; only the organiser starts a tournament; joining a running or finished event is refused.
- Double submit: a retried move gets 409 or "Nejsi na tahu", and the client then reloads the true state (`OnlineGame.svelte:376-404`).
- SQL: only tagged-template queries; the admin search escapes `%_\`.
- Accounts and admin: scrypt, constant-time compares, attempt buckets, admin key in a header and `sessionStorage` only. No issue found in the parts touching online play.
- Messages: fixed list of emoji and eight phrases, 2 s cooldown (`api.mts:305-316, 2448-2459`).
- Finished online games do reach the trainer: auto review, Moje chyby, history and Moje partie (`OnlineGame.svelte:186-193, 462-492`), deduplicated by `online-<id>`.

---

## (a) Bugs, security, robustness

### A1 · critical · A clocked game can be frozen forever before both first moves
- Scenario: Anna and Bára start a 5+3 game or a clocked match. White never plays move 1 (or Black never answers). The clock only starts after both have moved, so nothing ever expires; "claim" answers 409 and "cancel" only works for waiting games. In a match the whole match is stuck, and every rematch is such a game.
- **[verified]** after simulating 3 and 30 days: `claim` → `409 Soupeři ještě čas nedošel.`, `cancel` → `409 Partii už nelze zrušit.`, game still `active`.
- Evidence: `api.mts:218-223` (clock runs only from ply 2), `2408-2414` (claim on a clocked game only via `flagIfExpired`), `2382-2388` (cancel only when `waiting`), `476-487` (event games are created active).
- Fix: add an abort path for games with fewer than 2 plies: either player may abort („Zrušit partii – ještě se nezačalo“), and the side to move is auto-aborted after a first-move window (e.g. 2 min for a live game, the move limit otherwise). Aborted = no result, no rating, no head-to-head; in a match the game is replayed, and a second abort by the same player forfeits it. Text: „Partie zrušena – soupeř nezačal hrát.“
- Effort: S–M.

### A2 · important · Nobody enforces time unless a player has the game open
- Scenario 1: both players leave a clocked game. It stays `active` in lists and in the badge count until one of them opens it. **[verified]** a game whose clock ran out 10 minutes ago is listed as `active`; it is flagged only by `GET /games/:id`.
- Scenario 2: per-move limits are a manual claim only. In a tournament, one absent player blocks the final table until each opponent notices and claims; if two absent players face each other, the tournament never finishes.
- Scenario 3: tournaments may be created with no limit at all (**[verified]** `moveLimitHours = null`), and "Bez limitu" is the default for single games, so an abandoned game never ends.
- Evidence: flags only in `api.mts:2287, 2294-2297, 2413`; game list has no flag check (`2226-2240`); `remind.mts:84-108` cleans only waiting games and open events.
- Fix: in the hourly `remind.mts` run (1) flag expired clocked games, (2) auto-finish event games whose move limit passed more than ~12 h ago, (3) push a reminder at about 80 % of the limit („Na tah proti Báře ti zbývají 3 hodiny“) and tell the waiting player when it expires („Báře vypršel čas na tah – můžeš si vzít výhru“), (4) allow a claim after 14 days of silence in no-limit games, (5) require a move limit for tournaments.
- Effort: M.

### A3 · important · A reaction or shared-analysis update can reject the opponent's legal move
- Scenario: in a blitz game Bára taps an emoji while Anna's move is in flight. Reactions bump `games.version` unconditionally; Anna's save is `WHERE version = <loaded>` and fails with 409. The client shows „Tah se neodeslal – zkus to znovu“ and Anna must replay the move while her clock runs. Bára can do this every 2 seconds. The same applies to resign, draw accept, claim and rematch.
- **[verified]** the consequence: a version bump injected between the handler's load and save returns `409 Partie se mezitím změnila, načítám znovu.` for a legal move. The real-world frequency was not measured (the in-process harness does not interleave requests); the window is the two database round trips between `loadGame` and the `UPDATE`.
- Evidence: `api.mts:2445, 2456-2457` (unconditional `version + 1`), `335-355` (optimistic lock on version), `2303` (load); client has no retry (`OnlineGame.svelte:346-404`).
- Fix: guard the move save on the move list instead of the version (`WHERE id = … AND moves = <previous> AND status = 'active'`), or retry once inside the handler when the ply count is unchanged. Keep `version` only as the change signal for polling.
- Effort: S.

### A4 · important · Push is silently dropped while the game is open, which Safari punishes
- Scenario: two friends play a no-clock game live. Every move sends a push; the service worker sees the game is visible and returns without showing anything. Apple's Web Push documentation says Safari revokes the push permission of a site that does not show a notification for a push; Chrome shows a generic "site updated in the background" notice once its budget is spent. The player then stops getting turn notifications without knowing why.
- Evidence: `public/push-sw.js:22-27` (`if (watching && data.gameId) return;`), `api.mts:766-778` (push for every move in non-clock games). Not tested on a device.
- Fix: decide on the server. Record `seen_w_at` / `seen_b_at` on each long-poll and skip `notify()` when the recipient polled this game within the last ~30 s. In the service worker always call `showNotification`.
- Effort: S–M. The same presence field also fixes C5.

### A5 · important · Rematch starts a real game without the opponent agreeing
- Scenario: after a 1-day-per-move game Bára taps „Odveta“. A new **active** game exists immediately with Anna's limit running. Anna ignores it; 24 h later Bára claims the win. **[verified]** claim → `1-0 timeout`, head-to-head goes from 1:0 to 2:0. With a clock the rematch becomes the frozen game of A1. Either player can chain this indefinitely.
- Evidence: `api.mts:2389-2406` (insert with `status 'active'`, `turn_started_at NOW()`), notification text „chce odvetu! Barvy se prohodily.“ (`791-793`).
- Fix: make the rematch an invitation: create it as `waiting` with `invited_id` = opponent and the creator's colour preset. The existing join/decline flow (`2307-2317`, `2382-2388`) already handles that shape. Buttons: „Přijmout odvetu“ / „Teď ne“.
- Effort: S.

### A6 · important · Push spam and no way to block someone
- **[verified]** 25 repeated draw offers → 25 pushes to the opponent; 30 challenges to the same friend → 30 games and 30 pushes. Neither has a limit beyond Netlify's 300 requests/min per IP.
- Free text does reach the other person despite the presets: the nickname (24 chars, changeable any time) is the push title, and the event name (40 chars) is in the match/tournament push (`api.mts:92-99, 653, 660, 758`).
- There is no block, mute or "remove friend"; anyone who once joined one of my games can challenge me forever (`api.mts:2250-2260`).
- Fix: one draw offer per 10 plies and no push when an offer is already pending; at most 3 open challenges per target and ~10 open waiting games per player (as duels already have, `1896`); a block list checked in challenge, event invite and duel invite; „Ztlumit reakce“ in the game; one rename per day.
- Effort: S for limits, M with block list and UI.

### A7 · important · Long-polling keeps a function and the database busy the whole time a game is visible
- How moves arrive: `GET /api/games/:id?since=N` holds the request up to 20 s and queries the version every 450 ms (clocked) or 1200 ms (other) (`api.mts:27, 2283-2299`). The client re-issues it immediately (`OnlineGame.svelte:297-322`).
- Cost per viewer (players and spectators alike), derived from the code: about 180 invocations/hour with close to 100 % function wall-time, and roughly 8 600 queries/hour in a clocked game or 3 600/hour otherwise. The database never idles while any game page is visible.
- A **finished** game keeps polling too: 4 s pause, then another 20 s poll, for as long as the page is open (`OnlineGame.svelte:312-315`). Reading the review for 20 minutes costs as much as playing.
- The lobby refreshes three endpoints every 15 s; `GET /events` runs 2–3 queries per event for up to 30 events (`Online.svelte:209-214`, `api.mts:626-634`).
- Polling stops while the tab is hidden (`OnlineGame.svelte:299-302, 325-327`), which is right for battery and iOS.
- Fix, cheap first: (S) stop polling a finished game after ~2 min unless shared analysis is on; for no-clock games fall back to a 15–30 s interval after a few idle minutes and let push wake the app; lobby every 45–60 s plus on focus and on push; drop `headToHead` from poll responses. (M) cache event views or batch the queries. (L) if live play grows, move the wait to an edge function or a realtime channel. Check the numbers against the Netlify plan in use; I did not.
- Effort: S for the first tier.

### A8 · minor · A tournament organiser's "Moje partie" fills with other people's games
- **[verified]** 4-player tournament: the organiser's list has 6 games, 3 of them not theirs, shown as „Táhne soupeř“. With 8 players it is 21 of 28, and the `LIMIT 50` can push out real games.
- Evidence: `api.mts:2234` (`OR g.creator_id = me`), `484` (all event games get the organiser as creator), `Online.svelte:162-167, 494-512`.
- Fix: list a game by `creator_id` only while it is `waiting`. Effort: S.

### A9 · minor · Making a move cancels your own draw offer
- Offer on your own turn, then move: the opponent already got „nabízí remízu“ but the offer is gone. **[verified]** `drawOffer: null` after the offerer's move.
- Evidence: `api.mts:2356-2357`. Fix: clear only an offer made by the other side. Effort: S.

### A10 · minor · Finishing a game is three separate steps with no repair
- `saveIfVersion` → `updateRatings` → `advanceEvent` (`api.mts:356-360`). If the second or third throws, the game is finished but the rating or the next match game is missing, and nothing retries. Push sending for a finished match is awaited inside the mover's request (`603-617`).
- Fix: call `advanceEvent` idempotently from `GET /events/:id` too; add a unique index on `(event_id, event_round)` for matches; send those pushes with `waitUntil`. Effort: S.

### A11 · minor · Nicknames: duplicates, invisible characters, unlimited renames
- **[verified]** a player can rename to exactly a friend's name, and `U+202E` / zero-width characters are accepted. Names can change mid-game and mid-tournament.
- Evidence: `api.mts:92-99, 2105-2111`. Fix: NFKC + strip `\p{Cf}`, refuse a name equal (ignoring case and diacritics) to one of your friends', one rename per day, show the account login as a secondary label where it exists. Effort: S.

### A12 · minor · Smaller hardening items
- No cap on open waiting games or events per player (rows live 7 / 30 days). `api.mts:2242-2281, 636-668`.
- `req.json()` runs before auth for every POST (`api.mts:2088`); body size is whatever the platform allows.
- `/link/claim` has no attempt bucket (`1097-1108`); the 6-character code lives 10 minutes, so the risk is low, but it is the one credential endpoint without a limit.
- Game, event and duel codes are 6 characters from 31 symbols (~887 million). Fine as invitation codes; note that a code is also read access to the game.
- The device token is in `localStorage` and the site sends no Content-Security-Policy (`netlify.toml`), so any XSS is an account takeover. A CSP would be M because of the external imports.
- Concurrent joins to a match are a count-then-insert (`api.mts:678-681`); not reproducible in the harness, theoretical.

### A13 · minor · Anyone I ever played can watch all my live games
- `friends()` returns the friend's most recent active game against anybody (`api.mts:406-408`), and any signed-up player can read any game by code (`2283-2299`). There is no private-game switch and no way to hide the online dot. Nothing leaks during play beyond the moves (shared-analysis arrows exist only after the game).
- Fix: setting „Přátelé mohou sledovat moje partie“ (default on) and a spectator count in the game. Effort: S.

### A14 · minor · Clock edge cases
- The move path grants 400 ms lag grace, but the opponent's poller flags at exactly 0 without it (`api.mts:2340` vs `244, 2294-2297`), so the grace applies only when the poller happens not to look. Use the same grace in `flagIfExpired`.
- `now` is taken after auth and `loadGame` (`2335`), so server latency is charged to the mover; take the timestamp at the top of the handler.
- The displayed clock is ahead of the server by the response latency (`OnlineGame.svelte:121`).
- Effort: S.

### A15 · minor · Client housekeeping
- The wake lock is held for every active online game, including 7-days-per-move ones (`OnlineGame.svelte:622-624`). Hold it only for clocked games.
- `warmUp()` runs once at start (`main.ts:14`); a PWA resumed after hours gets the slow first request again. Ping on return to foreground.
- Outdated text: „Partie nemají časový limit…“ (`Online.svelte:523`).

---

## (b) Fairness of rating and results

### B1 · critical for the leaderboard · Rating can be farmed in seconds
- **[verified]** two players, 30 games of `1. e4 e5` + resign chained by rematch, took 0.55 s in the harness: 1393 vs 1007. A second identity costs nothing (nickname only, 20 sign-ups per IP per day).
- Evidence: `api.mts:367-384` (rated from 2 plies, any result), `2389-2406` (instant rematch).
- Fix, all small: rate a game only if it has at least 20 plies or ended in mate (the local rating already uses the 20-ply rule, `src/lib/gameRating.ts:27`); count at most ~5 rated games per pair per day; rematch by consent (A5); add a „Přátelská (bez ratingu)“ switch.
- Effort: S.

### B2 · important · In a no-limit game the loser can simply stop moving
- "Bez limitu" is the default (`Online.svelte:30`). No claim, no adjudication, no expiry: the game stays active forever and nobody's rating moves. See A2 for the fix; also make 3 days the default.

### B3 · important · Head-to-head and event tables count games the rating ignores
- **[verified]** resigning at ply 0 gives the opponent 1:0 in the mutual score with rating unchanged. Together with A5 this pads the score without the other person playing. In a match such a game also counts as a point.
- Evidence: `api.mts:274-291, 398-405, 522-544` (all finished games) vs `370` (rating needs 2 plies).
- Fix: one shared rule "this game counts" (the B1 threshold) for rating and head-to-head; aborted games count nowhere. Effort: S.

### B4 · important · One rating for blitz and week-per-move games, everyone starts at 1200
- A 3+2 result and a 7-day correspondence result move the same number (`api.mts:367-384`). K is 40 then 24 with no uncertainty, so with two or three friends the number mostly reflects who played whom last.
- Fix: separate ratings for „Na hodiny“ and „Bez spěchu“; seed a new player's rating from the app's own level estimate (bounded, marked provisional). In the leaderboard show games played, last five results and a 30-day change next to the number.
- Effort: M.

### B5 · important · Online rating and the trainer's level estimate do not know about each other
- The level estimate uses only games against the computer in "naostro" mode (`src/lib/gameRating.ts:25-28`); wins and losses against humans change nothing in it. The online Elo is shown only in Online.
- Fix: feed rated online games into the level estimate with the opponent's rating, or at least show both on the profile with one sentence explaining the difference. Effort: M.

### B6 · important · Puzzle duels are on the honour system
- Same ten puzzles for both: yes. Everything else is reported by the client. **[verified]** `{answers: 10×true, ms: 1}` is accepted; a guest sees the puzzle ids before joining, and the solutions ship in `/data/lichess-puzzles.json`.
- Time counts only while a puzzle is on screen and restarts if the app is closed mid-puzzle (`Duel.svelte:103-130`, „Přerušit (rozdělané se uloží)“), so an interrupted solver gets a free think.
- Difficulty follows the creator's puzzle rating only (`Duel.svelte:73-83`, `duel.ts:16-36`); nothing avoids puzzles either player has already solved.
- Unfinished duels never expire.
- Fix: send the played moves and let the server check them (it can load the same JSON); stamp start and submit times on the server and use wall-clock as the tiebreak; pick puzzles around the average of both ratings after the join; expire after 7 days. Duels do not touch Elo, so this is about trust, not damage.
- Effort: M.

### B7 · minor · Round-robin colours are uneven with 5 and 7 players
- **[verified]** n = 5: one player gets 3 whites and 1 black, another 1 and 3. n = 7: 4–2 and 2–4. With an odd field everyone should get the same number of each.
- Evidence: `api.mts:490-510`. The unit test allows a difference of 2 and skips n = 7 (`tests/api.test.ts:222-231`).
- Fix: standard Berger colour rule; tighten the test to "difference ≤ 1, and 0 for odd n". Effort: S.

### B8 · minor · Tied tournaments are decided alphabetically
- **[verified]** three players beating each other in a circle (all 1 point, same Sonneborn–Berger, same wins) are ranked Adam, Míla, Zora, and the first gets the trophy.
- Evidence: `api.mts:543` (name as last sort key), `OnlineEvent.svelte:221-222` (rank = index, trophy on row 0).
- Fix: shared ranks („1.–3.“), direct encounter before wins, „Dělené 1. místo“. Sonneborn–Berger itself is computed correctly (`api.mts:541`). Effort: S.

### B9 · important · Nothing notices engine help, and the data to notice it is not kept
- No per-move times are stored on the server (only the mover's own device keeps them, last 8 clocked games, `src/lib/onlineTimes.ts`). Accuracy is computed per device for the player's own moves only.
- Cheap signals, in order of value for a friends app: (1) show **both** players' accuracy in the post-game report, since transparency between friends does most of the work; (2) store ms per ply on the server, which also gives time graphs in shared review; (3) count how often the page lost focus during the player's own turn in clocked games; (4) flag accuracy far above what the rating suggests over several games together with flat move times, for the admin page only.
- For correspondence games state the rule at the start: „Hraje se bez enginu. Knížku zahájení použít můžeš.“
- Effort: M.

### B10 · minor · Match and flag details
- Even-length matches can end level with no tiebreak (`api.mts:595-606`). Offer one deciding game.
- Flag on time is a draw only when the winner has a bare king or one minor piece (`319-324`); a simplification, acceptable.

---

## (c) UX shortcomings

| # | Sev. | Shortcoming | Evidence | Fix | Effort |
|---|---|---|---|---|---|
| C1 | important | Home screen never shows that I am to move online; the count updates only inside Online or via push. | `Online.svelte:66-67`; no other caller of `myGames` | Card on Home from the cached list: „Jsi na tahu ve 2 partiích →“ | S |
| C2 | important | Rating change after a game is not shown, and there is no rating history. | `view()` returns current ratings only (`api.mts:176-177`) | Store the delta on the game; show „+14 → 1234“ and a small chart | S–M |
| C3 | important | Correspondence play has no reminder before the limit, no "next game where I am to move", no notes, no analysis board without engine, no conditional moves. | `OnlineGame.svelte:734-771` | Start with the reminder (A2) and a „Další partie na tahu →“ button | S, then M |
| C4 | important | In clocked games there is no push at all, so stepping out of a 15+10 or 30+0 game means losing on time unnoticed; no sign whether the opponent is connected. | `api.mts:768` | Presence from A4: push „Soupeř táhl, běží ti čas“ when away; dot „připojen / odpojen“ | S–M |
| C5 | important | A game that ended while I was away is reviewed and saved to Moje partie only if I open it; after 14 days it leaves the list. Every reopening re-runs the engine review. | `OnlineGame.svelte:186-193`; `api.mts:2235` | In the lobby: „Máš 2 dohrané partie k rozboru“; load stored reviews from the archive | M |
| C6 | minor | No abort in the first moves; "Vzdát" is the only exit. | see A1 | „Zrušit partii“ while fewer than 2 plies | with A1 |
| C7 | minor | An incoming challenge shows clock or „Bez spěchu“ but not the move limit, nor whether it is rated. | `Online.svelte:268-279` | Show full tempo and „hodnocená / přátelská“ | S |
| C8 | minor | Friends exist only by having played; no add by name or QR, no remove. The leaderboard is me plus those people. | `api.mts:385-431` | „Přidat přítele“ by account name or QR code; remove and block | M |
| C9 | minor | Tournament organiser cannot remove a player or forfeit an absent one; no end date; all games start at once (seven parallel games with 8 players). | `api.mts:701-733` | „Vyřadit hráče“ (remaining games forfeited), optional end date | M |
| C10 | minor | Shared analysis is position and arrows only: no variations off the game line, no evaluation, and the text suggests phoning each other. | `OnlineGame.svelte:533-606, 875-900` | see D2 | M |
| C11 | minor | After a duel there is no walk through the puzzles I missed, they do not go to Moje chyby, and there is no „Odveta“. | `Duel.svelte:124-130, 233-253` | Result screen: „Projít úlohy, které mi nešly“ + save to Moje chyby | S–M |
| C12 | minor | Offline: a correspondence move is not queued, and the game page shows only „Načítám partii…“ although the lobby cache holds the moves. | `OnlineGame.svelte:392-402, 694-696` | Render from cache; „Tah se odešle, až budeš online“ | M |
| C13 | minor | Spectators cannot get a trainer review of a friend's finished game. | `OnlineGame.svelte:463, 856` | „Rozebrat partii“ for spectators, from White's or Black's view | S |
| C14 | minor | Signing in to an account on a device that already has an anonymous online identity leaves that identity's games and rating behind. | `e2e/account.spec.ts:347` | Offer a merge, or say clearly what stays | M |

---

## (d) Feature ideas, ranked by value for a learner

Ranking takes into account the owner's stated profile from project memory: knows the rules, main weakness is inattention, wants calculation and strategy.

1. **Tematická partie – a game from a chosen position** (S–M). Two friends play a position both need: a line from the repertoire, an endgame from the course, a position from Moje chyby, or any FEN from the editor; then swap colours. The schema already has `start_fen` and `replay`/`turnOf` honour it; only creation hard-codes the start position (`api.mts:2262-2270, 476-487, 2389-2406`). Needs: validate the FEN with chess.js, mark the game unrated, carry the position into the rematch. Text: „Zahrajte si oba tuhle pozici – pak si prohoďte barvy.“
2. **Společný rozbor 2.0** (M). After the game show both players' key moments on the shared board, let either side play variations, and reveal the engine line only on request („Ukázat, co navrhuje trenér“). Before the reveal ask each player „Co jsi tady plánoval(a)?“ so the review trains thinking, not reading. Save one takeaway each to the journal.
3. **Přátelská partie s domluvou** (M). Unrated games where a takeback or a hint is possible when the opponent agrees, plus time or material odds for uneven pairs (parent and child, club player and beginner). Today every game from 2 plies is rated and identical.
4. **Trenér a žák** (L). A stronger friend links to a learner: assigns homework (puzzle set, positions, an opening line), sees the weekly report and the mistake profile the app already computes and syncs, comments on games, and opens a shared board for any position. The shared-analysis sync is a starting point; it currently works only on a finished game between its two players.
5. **Souboj v pozornosti** (M). The duel format applied to the owner's actual weakness: the same ten "is this move safe?" / Strážce positions for both, plus a weekly mini-league among friends on a shared daily set. Also makes duels more than puzzle speed.
6. **One picture of strength** (M). B4 + B5: online results feed the level estimate, ratings per tempo, seeded start. The learner then sees one honest number and what moved it.
7. **Fair-play transparency** (M). B9: both accuracies after the game, move times kept on the server and shown as a time graph in review ("where did each of us spend time, where did we rush").
8. **Correspondence toolkit** (M). Notes per game, a board to try lines without the engine, conditional moves, deadline reminders, a holiday pause. Slow games are the best online format for someone who blunders from haste, so they deserve the comfort.
9. **Skupina / oddíl** (L). A group code for a family, class or club: shared leaderboard, group tournaments, double round-robin and Swiss for more than 8, an evening with clocked rounds.
10. **Simultánka** (M) on the tournament machinery: one stronger player against several.
11. **Strangers at my level** (L, deliberately last). It needs moderation, reporting and real anti-cheat, none of which exist; the friends-only design is a strength for a trainer. If wanted later, start with opt-in pairing inside a group.

Time controls: the offered set (3+2 … 30+0; none / 1 / 3 / 7 days) is fine. For training value add one slow option (45+15) and nudge towards 15+10 rather than blitz: „Pomalejší partie tě naučí víc.“

---

## Test coverage (e2e + API tests)

Covered: invitation by code and link, live moves on two devices, clock display and increment, draw offer declined, resign, result and head-to-head on both sides, push payloads for join and resign, review and archive after the game, rematch with swapped colours, illegal / out-of-turn / stale moves in the UI and directly on the API, spectator view (`e2e/online.spec.ts`); challenge to a friend, decline, reactions, 3-game match, 3-player tournament, shared analysis, cleanup, duel create/join/result (`tests/api.test.ts`, `e2e/duel.spec.ts`).

Not covered anywhere:
- any timeout: clock flag, late move, `claim` on a move limit, flag with insufficient material;
- draws other than a declined offer: accept, stalemate, repetition, 50-move, insufficient material;
- promotion; premove;
- the first-move period of a clocked game (A1) and abandoned games;
- concurrency: two actions on one game, reaction during a move (A3), simultaneous rematch or join;
- rating rules beyond one game: K switch after 10 games, floor, 2-ply games, repeated pairs;
- matches ending early or level, tournaments with 5 or 7 players (B7), ties (B8), cancel / leave / full event, a deleted player inside an event;
- the event page and the duel-invite flow in the browser; the organiser's game list (A8);
- push for correspondence moves and the service worker's suppression (A4);
- failed move submission and offline behaviour inside a game;
- rate limits for offers, challenges and renames (none exist yet);
- duel result validation (B6).

---

## Prioritised top 10

| # | Item | Why first | Effort |
|---|---|---|---|
| 1 | A1 – abort and first-move timeout for clocked games | Hard dead-end today; freezes matches | S–M |
| 2 | B1 + B3 – one "this game counts" rule (20 plies or mate), per-pair daily cap | Makes rating and mutual score mean something | S |
| 3 | A5 – rematch by consent | Removes forced games and the score-padding trick; tiny change | S |
| 4 | A2 + B2 – hourly sweep: flags, expired limits in events, reminders; default 3 days; limit required in tournaments | Games and tournaments actually finish | M |
| 5 | A3 – save moves against the move list, not the version | A reaction can no longer cost a move in time trouble | S |
| 6 | A4 + C4 – presence per game: no silent pushes, push in clocked games when away, connection dot | Notification reliability on iPhone; fewer accidental flags | S–M |
| 7 | A7 (first tier) – stop polling finished games, slow down idle no-clock games and the lobby | Cuts most of the function and database load for a day's work | S |
| 8 | D1 – thematic game from a chosen position, with colour swap | The single most trainer-like thing online play can do; mostly plumbing | S–M |
| 9 | A6 – limits on draw offers and challenges, block and mute | Needed before the circle of players grows | S–M |
| 10 | D2 + B9 – shared review with both players' key moments and accuracies, move times stored on the server | Turns every online game into a lesson for two, and adds fair-play transparency | M |

Quick wins outside the top 10: A8, A9, B7, B8, A11, C1, C2, the outdated lobby text.
