# „Lidská“ kniha zahájení z otevřené databáze partií Lichess (CC0): https://database.lichess.org/
# Pro každé ratingové pásmo spočítá, jak často hráči té síly volí jednotlivé tahy
# v prvních PLIES půltazích. Výsledek: public/data/book/<pásmo>.json
#   { "<tahy SAN oddělené mezerou>": [["e4", 1234, 610, 52], ["d4", 800, 380, 40], ...], ... }
#   = tah, počet partií, z toho výher bílého, remíz (prohry bílého = počet − výhry − remízy)
# Použití (stačí začátek souboru, čte se proudem):
#   curl -s -r 0-1500000000 https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst \
#     | python3 scripts/build-human-book.py - public/data/book
import sys, io, re, json, os, collections, zstandard

src, out_dir = sys.argv[1], sys.argv[2]
PLIES = 16
MIN_POS = 25      # pozice musí mít aspoň tolik partií
MIN_MOVE = 3      # a tah aspoň tolik výskytů
BANDS = [('900', 0, 1100), ('1200', 1100, 1400), ('1500', 1400, 1700), ('1800', 1700, 2000)]
MAX_PER_BAND = 400_000

counts = {b[0]: collections.defaultdict(collections.Counter) for b in BANDS}
# výsledky partií po tahu (z pohledu bílého)
wins = {b[0]: collections.defaultdict(collections.Counter) for b in BANDS}
draws = {b[0]: collections.defaultdict(collections.Counter) for b in BANDS}
games = collections.Counter()
COMMENT = re.compile(r'\{[^}]*\}')
NUM = re.compile(r'^\d+\.+$')

def band(avg):
    for name, lo, hi in BANDS:
        if lo <= avg < hi:
            return name
    return None

def handle(h, movetext):
    ev = h.get('Event', '')
    if not ev.startswith('Rated') or 'Bullet' in ev or 'UltraBullet' in ev:
        return
    if h.get('Variant', 'Standard') != 'Standard' or 'FEN' in h:
        return
    try:
        avg = (int(h['WhiteElo']) + int(h['BlackElo'])) / 2
    except (KeyError, ValueError):
        return
    b = band(avg)
    if not b or games[b] >= MAX_PER_BAND:
        return
    toks = [t for t in COMMENT.sub(' ', movetext).split() if not NUM.match(t) and t not in ('1-0', '0-1', '1/2-1/2', '*')]
    toks = [re.sub(r'[!?]+$', '', t) for t in toks[:PLIES]]
    if len(toks) < 6:
        return
    games[b] += 1
    c = counts[b]
    res = h.get('Result', '*')
    for i, t in enumerate(toks):
        pos = ' '.join(toks[:i])
        c[pos][t] += 1
        if res == '1-0':
            wins[b][pos][t] += 1
        elif res == '1/2-1/2':
            draws[b][pos][t] += 1

f = sys.stdin.buffer if src == '-' else open(src, 'rb')
reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f, read_across_frames=True), encoding='utf-8', errors='replace')
h, moves = {}, []
n = 0
try:
    for line in reader:
        line = line.rstrip('\n')
        if line.startswith('['):
            if moves:
                handle(h, ' '.join(moves)); h, moves = {}, []
            m = re.match(r'\[(\w+) "(.*)"\]', line)
            if m:
                h[m.group(1)] = m.group(2)
        elif line:
            moves.append(line)
        elif moves:
            handle(h, ' '.join(moves)); h, moves = {}, []
            n += 1
            if n % 200000 == 0:
                print(n, dict(games), file=sys.stderr, flush=True)
                if all(games[b[0]] >= MAX_PER_BAND for b in BANDS):
                    break
except (zstandard.ZstdError, OSError, EOFError) as e:
    print('konec proudu:', e, file=sys.stderr)

os.makedirs(out_dir, exist_ok=True)
for name, c in counts.items():
    book = {}
    for pos, ctr in c.items():
        if sum(ctr.values()) < MIN_POS:
            continue
        mv = [[m, k, wins[name][pos][m], draws[name][pos][m]] for m, k in ctr.most_common() if k >= MIN_MOVE]
        if mv:
            book[pos] = mv
    with open(os.path.join(out_dir, f'{name}.json'), 'w') as o:
        json.dump(book, o, separators=(',', ':'), ensure_ascii=False)
    print(name, games[name], 'partií,', len(book), 'pozic', file=sys.stderr)
