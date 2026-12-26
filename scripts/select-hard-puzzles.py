# Těžké úlohy pro pokročilé (0.98) z otevřené databáze Lichess (CC0): https://database.lichess.org/#puzzles
# Výstup public/data/puzzles/mistr.json – sada se načítá až na vyžádání (filtr „Těžké úlohy“ nebo mix hráče
# s vysokým ratingem úloh), není v offline precache. Stejný tvar řádků jako ostatní sady.
# Použití: python3 scripts/select-hard-puzzles.py lichess_db_puzzle.csv.zst public/data public/data/puzzles/mistr.json
import zstandard, io, csv, json, sys, collections, os, glob
src, data_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]
LO, HI, STEP, PER = 2300, 3200, 100, 300
# úlohy, které už aplikace má (základní výběr a tematické sady)
have = {p[0] for p in json.load(open(os.path.join(data_dir, 'lichess-puzzles.json')))}
for f in glob.glob(os.path.join(data_dir, 'puzzles', '*.json')):
    if os.path.abspath(f) != os.path.abspath(out):
        have |= {p[0] for p in json.load(open(f))}
counts = collections.Counter()
picked = []
seen = 0
with open(src, 'rb') as f:
    r = csv.reader(io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding='utf-8'))
    next(r)
    for row in r:
        seen += 1
        pid, fen, moves, rating, rd, pop, plays, themes = row[:8]
        if pid in have:
            continue
        rating, rd, pop, plays = int(rating), int(rd), int(pop), int(plays)
        # těžké úlohy hraje méně lidí – mírnější práh počtu řešení, přísný na ustálenost ratingu a oblibu
        if not (LO <= rating < HI) or rd > 85 or pop < 88 or plays < 150:
            continue
        # dlouhá řešení k těžkým úlohám patří; jen ne nekonečná
        if len(moves.split()) > 14:
            continue
        b = (rating - LO) // STEP
        if counts[b] < PER:
            counts[b] += 1
            picked.append([pid, fen, moves, rating, themes])
picked.sort(key=lambda x: x[3])
json.dump(picked, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('seen', seen, 'picked', len(picked), dict(sorted(counts.items())), file=sys.stderr)
