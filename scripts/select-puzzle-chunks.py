# Rozšířená sada úloh z otevřené databáze Lichess (CC0): https://database.lichess.org/#puzzles
# Úlohy se rozdělí podle témat do samostatných souborů public/data/puzzles/<filtr>.json,
# které aplikace načítá až při výběru tématu (nejsou v offline precache).
# Použití: python3 scripts/select-puzzle-chunks.py lichess_db_puzzle.csv.zst public/data/lichess-puzzles.json public/data/puzzles
import zstandard, io, csv, json, sys, collections, os
src, base_path, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
# pořadí = priorita přiřazení úlohy do jednoho souboru (stejné id jako FILTERS v src/content/themes.ts)
GROUPS = [
    ('mat1', ['mateIn1']),
    ('mat2', ['mateIn2']),
    ('mat3', ['mateIn3']),
    ('odtazeni', ['discoveredAttack', 'doubleCheck']),
    ('vazba', ['pin', 'skewer', 'xRayAttack']),
    ('vidlicka', ['fork']),
    ('mezitah', ['intermezzo', 'quietMove']),
    ('kombinace', ['deflection', 'attraction', 'capturingDefender', 'sacrifice', 'interference', 'clearance']),
    ('pozornost', ['hangingPiece', 'defensiveMove', 'trappedPiece']),
    ('koncovka', ['endgame']),
]
LO, HI, STEP, PER = 500, 2500, 100, 200
base = {p[0] for p in json.load(open(base_path))}
counts = collections.Counter()
chunks = collections.defaultdict(list)
seen = 0
with open(src, 'rb') as f:
    r = csv.reader(io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding='utf-8'))
    next(r)
    for row in r:
        seen += 1
        pid, fen, moves, rating, rd, pop, plays, themes = row[:8]
        if pid in base:
            continue
        rating, rd, pop, plays = int(rating), int(rd), int(pop), int(plays)
        if not (LO <= rating < HI) or rd > 80 or pop < 85 or plays < 300:
            continue
        ts = themes.split()
        if 'veryLong' in ts or len(moves.split()) > 8:
            continue
        b = (rating - LO) // STEP
        for gid, gth in GROUPS:
            if any(t in ts for t in gth):
                if counts[(gid, b)] < PER:
                    counts[(gid, b)] += 1
                    chunks[gid].append([pid, fen, moves, rating, themes])
                break
os.makedirs(out_dir, exist_ok=True)
total = 0
for gid, lst in chunks.items():
    lst.sort(key=lambda x: x[3])
    total += len(lst)
    json.dump(lst, open(os.path.join(out_dir, gid + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(gid, len(lst), file=sys.stderr)
print('seen', seen, 'total', total, file=sys.stderr)
