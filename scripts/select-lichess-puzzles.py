# Výběr úloh z otevřené databáze Lichess (CC0): https://database.lichess.org/#puzzles
# Použití: stáhni lichess_db_puzzle.csv.zst do aktuální složky, pip install zstandard,
# python3 scripts/select-lichess-puzzles.py && mv lichess-puzzles.json public/data/
import zstandard, io, csv, json, sys, collections
FOCUS = ['hangingPiece','fork','pin','skewer','discoveredAttack','doubleCheck','mateIn1','mateIn2','mateIn3',
         'backRankMate','smotheredMate','deflection','attraction','capturingDefender','intermezzo','defensiveMove',
         'trappedPiece','sacrifice','quietMove','xRayAttack','clearance','interference','exposedKing','attackingF2F7',
         'endgame','advancedPawn','promotion','zugzwang']
QUOTA = {t: 12 for t in FOCUS}
for t in ['hangingPiece','fork','pin','mateIn1','mateIn2','defensiveMove','discoveredAttack','skewer']: QUOTA[t] = 20
LO, HI, STEP = 500, 2300, 100
counts = collections.Counter()
chosen = {}
seen = 0
with open('puzzles.csv.zst','rb') as f:
    r = csv.reader(io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding='utf-8'))
    header = next(r)
    for row in r:
        seen += 1
        pid, fen, moves, rating, rd, pop, plays, themes = row[:8]
        rating, rd, pop, plays = int(rating), int(rd), int(pop), int(plays)
        if not (LO <= rating < HI) or rd > 80 or pop < 88 or plays < 800: continue
        ts = themes.split()
        if 'veryLong' in ts or len(moves.split()) > 8: continue
        b = (rating - LO) // STEP
        for t in ts:
            if t in QUOTA and counts[(t, b)] < QUOTA[t]:
                for t2 in ts:
                    if t2 in QUOTA: counts[(t2, b)] += 1
                chosen[pid] = [pid, fen, moves, rating, themes]
                break
print('seen', seen, 'chosen', len(chosen), file=sys.stderr)
out = sorted(chosen.values(), key=lambda x: x[3])
json.dump(out, open('lichess-puzzles.json','w'), ensure_ascii=False, separators=(',',':'))
dist = collections.Counter((p[3]-LO)//STEP*STEP+LO for p in out)
print(sorted(dist.items()), file=sys.stderr)
th = collections.Counter(t for p in out for t in p[4].split() if t in QUOTA)
print(th.most_common(), file=sys.stderr)
