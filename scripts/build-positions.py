# Sada ohodnocených pozic z otevřené databáze ohodnocení Lichess (CC0): https://database.lichess.org/
# Soubor lichess_db_eval.jsonl.zst obsahuje miliony pozic s hlubokou analýzou Stockfishe.
# Vybírá tři skupiny pozic:
#   eval – klidné pozice ze středu hry pro kvíz „kdo stojí lépe a proč“
#          (vyvážené do 5 pásem podle hodnocení z pohledu bílého)
#   win  – koncovky s výhodou +3 až +7 pro stranu na tahu (dotáhni výhru proti enginu)
#   hold – koncovky s mírnou nevýhodou −0,6 až −1,7 pro stranu na tahu (udrž remízu)
# Všechny pozice jsou „klidné“: strana na tahu není v šachu, nejlepší tah není braní,
# šach ani proměna, žádná figura nevisí a žádné braní nezískává materiál prostou výměnou (SEE).
# Výsledek: public/data/positions.json
#   { "source": ..., "eval": [{"fen", "cp" (pohled bílého), "best" (UCI), "depth"}],
#     "win": [... "cp" z pohledu strany na tahu ...], "hold": [...] }
# Použití (stačí začátek souboru, čte se proudem; vyžaduje pip install chess zstandard):
#   curl -s -r 0-400000000 https://database.lichess.org/lichess_db_eval.jsonl.zst \
#     | python3 -I scripts/build-positions.py - public/data/positions.json
import sys, io, json, random, zstandard
import chess

src, out_path = sys.argv[1], sys.argv[2]
SEED = 20261218
MIN_DEPTH = 24
EVAL_BUCKETS = 5         # <= -250, -250..-80, -80..80, 80..250, >= 250 (cp z pohledu bílého, |cp| <= 900)
EVAL_PER_BUCKET = 80
WIN_N, HOLD_N = 120, 120
POOL_FACTOR = 10         # sbíráme víc kandidátů a pak náhodně vybíráme kvůli pestrosti
MIN_SQUARE_DIFF = 3      # pozice se musí od již vybraných lišit aspoň na tolika polích

VAL = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 100}


def piece_count(placement):
    return sum(1 for c in placement if c.isalpha())


def hanging(board):
    """Visí nějaká figura (napadená a nekrytá, nebo napadená levnější figurou)?"""
    for sq, p in board.piece_map().items():
        if p.piece_type == chess.KING:
            continue
        att = board.attackers(not p.color, sq)
        if not att:
            continue
        if not board.attackers(p.color, sq):
            return True
        if min(VAL[board.piece_type_at(a)] for a in att) < VAL[p.piece_type]:
            return True
    return False


def see_square(board, sq):
    """Zisk strany na tahu z výměny na poli sq (nejlevnější útočník, lze přestat)."""
    target = board.piece_at(sq)
    if target is None:
        return 0
    best = None
    for m in board.generate_legal_captures(to_mask=chess.BB_SQUARES[sq]):
        v = VAL[board.piece_type_at(m.from_square)]
        if best is None or v < best[0]:
            best = (v, m)
    if best is None:
        return 0
    m = best[1]
    board.push(m)
    gain = VAL[target.piece_type] - see_square(board, sq)
    board.pop()
    return max(0, gain)


def winning_capture(board):
    """Existuje braní, které získá materiál prostou výměnou?"""
    for m in board.generate_legal_captures():
        if board.is_en_passant(m):
            cap = 1
        else:
            cap = VAL[board.piece_type_at(m.to_square)]
        board.push(m)
        gain = cap - see_square(board, m.to_square)
        board.pop()
        if gain > 0:
            return True
    return False


def quiet(board, best):
    if board.is_check():
        return False
    if board.is_capture(best) or best.promotion or board.gives_check(best):
        return False
    if hanging(board):
        return False
    if winning_capture(board):
        return False
    return True


def developed(board, color):
    """Strana už opustila zahájení: aspoň 2 lehké figury mimo výchozí pole, nebo rošáda."""
    r = 0 if color == chess.WHITE else 7
    home = [(chess.square(1, r), chess.KNIGHT), (chess.square(6, r), chess.KNIGHT),
            (chess.square(2, r), chess.BISHOP), (chess.square(5, r), chess.BISHOP)]
    moved = sum(1 for sq, pt in home if board.piece_at(sq) != chess.Piece(pt, color))
    if moved >= 2:
        return True
    king = board.king(color)
    castled = king != chess.square(4, r) and not board.has_castling_rights(color)
    return castled


def non_pawn_pieces(board, color):
    return sum(len(board.pieces(pt, color)) for pt in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN))


def squares_str(placement):
    out = []
    for c in placement:
        if c == '/':
            continue
        out.append('.' * int(c) if c.isdigit() else c)
    return ''.join(out)


def bucket(cp):
    if cp <= -250:
        return 0
    if cp < -80:
        return 1
    if cp <= 80:
        return 2
    if cp < 250:
        return 3
    return 4


def best_eval(evals):
    e = max(evals, key=lambda e: e.get('depth', 0))
    if e.get('depth', 0) < MIN_DEPTH or not e.get('pvs'):
        return None
    pv = e['pvs'][0]
    if 'cp' not in pv or not pv.get('line'):
        return None
    return pv['cp'], pv['line'].split()[0], e['depth']


eval_pools = [[] for _ in range(EVAL_BUCKETS)]
win_pool, hold_pool = [], []
seen = set()


def full():
    return (all(len(p) >= EVAL_PER_BUCKET * POOL_FACTOR for p in eval_pools)
            and len(win_pool) >= WIN_N * POOL_FACTOR and len(hold_pool) >= HOLD_N * POOL_FACTOR)


def handle(obj):
    fen4 = obj['fen']
    placement = fen4.split(' ', 1)[0]
    if placement in seen:
        return
    n = piece_count(placement)
    if n > 28 or (16 < n < 18):
        return
    be = best_eval(obj.get('evals') or [])
    if be is None:
        return
    cp, uci, depth = be
    if abs(cp) > 900:
        return
    white_to_move = fen4.split(' ')[1] == 'w'
    stm_cp = cp if white_to_move else -cp

    if n >= 18:
        bi = bucket(cp)
        if len(eval_pools[bi]) >= EVAL_PER_BUCKET * POOL_FACTOR:
            return
        kind = ('eval', bi)
    else:
        if 300 <= stm_cp <= 700 and len(win_pool) < WIN_N * POOL_FACTOR:
            kind = ('win', None)
        elif -170 <= stm_cp <= -60 and len(hold_pool) < HOLD_N * POOL_FACTOR:
            kind = ('hold', None)
        else:
            return

    fen = fen4 + ' 0 1'
    try:
        board = chess.Board(fen)
    except ValueError:
        return
    if not board.is_valid():
        return
    try:
        best = board.parse_uci(uci)  # rošáda je v DB zapsána jako „král bere věž“ (e1h1)
    except ValueError:
        return
    uci = board.uci(best)            # převod na standardní UCI (e1g1)

    if kind[0] == 'eval':
        if non_pawn_pieces(board, chess.WHITE) < 2 or non_pawn_pieces(board, chess.BLACK) < 2:
            return
        if not (developed(board, chess.WHITE) and developed(board, chess.BLACK)):
            return
    elif kind[0] == 'win':
        stm = board.turn
        pawn_ending = non_pawn_pieces(board, chess.WHITE) + non_pawn_pieces(board, chess.BLACK) == 0
        if not (non_pawn_pieces(board, stm) >= 1 or pawn_ending):
            return
    if not quiet(board, best):
        return

    seen.add(placement)
    if kind[0] == 'eval':
        eval_pools[kind[1]].append({'fen': fen, 'cp': cp, 'best': uci, 'depth': depth})
    else:
        entry = {'fen': fen, 'cp': stm_cp, 'best': uci, 'depth': depth}
        (win_pool if kind[0] == 'win' else hold_pool).append(entry)


def pick(pool, n, rng):
    rng.shuffle(pool)
    chosen, boards = [], []
    for e in pool:
        s = squares_str(e['fen'].split(' ', 1)[0])
        if any(sum(a != b for a, b in zip(s, t)) < MIN_SQUARE_DIFF for t in boards):
            continue
        chosen.append(e)
        boards.append(s)
        if len(chosen) >= n:
            break
    return chosen


inp = sys.stdin.buffer if src == '-' else open(src, 'rb')
reader = zstandard.ZstdDecompressor().stream_reader(inp, read_across_frames=True)
text = io.TextIOWrapper(reader, encoding='utf-8', errors='replace')
lines = 0
try:
    for line in text:
        lines += 1
        try:
            obj = json.loads(line)
        except ValueError:
            continue  # useknutý konec proudu
        handle(obj)
        if lines % 200000 == 0:
            print(f'{lines} řádků, eval {[len(p) for p in eval_pools]}, win {len(win_pool)}, hold {len(hold_pool)}',
                  file=sys.stderr, flush=True)
            if full():
                break
except (zstandard.ZstdError, EOFError, OSError) as ex:
    print(f'konec proudu: {ex}', file=sys.stderr)

rng = random.Random(SEED)
result = {
    'source': 'Lichess evaluation database (CC0), lichess_db_eval.jsonl.zst',
    'eval': [e for p in eval_pools for e in pick(p, EVAL_PER_BUCKET, rng)],
    'win': pick(win_pool, WIN_N, rng),
    'hold': pick(hold_pool, HOLD_N, rng),
}
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(result, f, separators=(',', ':'), ensure_ascii=False)
print(f'{lines} řádků; eval {len(result["eval"])} (pool {[len(p) for p in eval_pools]}), '
      f'win {len(result["win"])} (pool {len(win_pool)}), hold {len(result["hold"])} (pool {len(hold_pool)})',
      file=sys.stderr)
