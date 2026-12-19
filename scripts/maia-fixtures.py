#!/usr/bin/env python3
"""Vzorová data pro tests/maia.test.ts – spočítaná REFERENČNÍ implementací Maia3 (PyTorch).

Slouží jen k ověření, že náš převod pozice na vstup sítě, číslování tahů a maskování
legálních tahů (src/lib/maiaCodec.ts) dělá přesně totéž co originál, a že převedený
model (public/maia/*.onnx) dává stejné pravděpodobnosti jako původní váhy.

Spuštění (mimo běžný vývoj – výsledek je v repozitáři):
    git clone https://github.com/CSSLab/maia3 && cd maia3 && git checkout 1e13597c42d4858b7cfd7cfdae01e297263364b2
    pip install torch numpy python-chess          # + stáhnout maia3-5m.pt z huggingface.co/UofTCSSLab/Maia3-5M
    python scripts/maia-fixtures.py <cesta k maia3> <maia3-5m.pt> tests/fixtures/maia-reference.json
"""
import hashlib
import json
import sys
import types
from collections import deque

repo, checkpoint, out = sys.argv[1:4]
sys.path.insert(0, repo)

import chess  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from maia3.dataset import get_historical_tokens, get_legal_moves_mask, tokenize_board  # noqa: E402
from maia3.model_registry import apply_model_config, resolve_model_spec  # noqa: E402
from maia3.uci import load_model, parse_args  # noqa: E402
from maia3.utils import get_all_possible_moves, mirror_move  # noqa: E402

cfg = parse_args(['--model', '5m', '--checkpoint-path', checkpoint, '--device', 'cpu'])
model = load_model(cfg)
ALL = get_all_possible_moves()
INDEX = {m: i for i, m in enumerate(ALL)}


def board_of(case):
    board = chess.Board(case['fen']) if case.get('fen') else chess.Board()
    for uci in case.get('moves', []):
        board.push_uci(uci)
    return board


def history_tensor(board):
    """Vstup sítě se skutečnou historií (stejně jako uci.py s --use-uci-history)."""
    replay = board.root()
    history = deque(maxlen=cfg.history)
    history.append(tokenize_board(replay))
    for move in board.move_stack:
        replay.push(move)
        history.append(tokenize_board(replay))
    return get_historical_tokens(history, cfg, 0.0, 0.0, 0.0, 0.0)[:, : 12 * cfg.history]


def san_line(text):
    board = chess.Board()
    return [board.push_san(s).uci() for s in text.split()]


CASES = [
    {'name': 'základní postavení'},
    {'name': 'černý na tahu po 1.e4', 'moves': san_line('e4')},
    {'name': 'španělská, černý na tahu', 'moves': san_line('e4 e5 Nf3')},
    {'name': 'obě rošády možné, bílý', 'fen': 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 6 9'},
    {'name': 'obě rošády možné, černý', 'fen': 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 7 9'},
    {'name': 'braní mimochodem, bílý', 'moves': san_line('e4 a6 e5 d5')},
    {'name': 'braní mimochodem, černý', 'moves': san_line('a3 d5 a4 d4 e4')},
    {'name': 'proměny bílého (i braním)', 'fen': '1n2k3/P1P4P/8/8/8/8/8/4K3 w - - 0 1'},
    {'name': 'proměny černého (i braním)', 'fen': '4k3/8/8/8/8/8/p1p4p/1N2K3 b - - 0 1'},
    {'name': 'visící dáma, bílý bere', 'fen': 'r1b1kbnr/pppp1ppp/2n5/4p3/2B1P2q/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'},
    {'name': 'visící dáma, černý bere', 'fen': 'rnb1kbnr/pppp1ppp/8/4p3/4P1Q1/5q2/PPPP1PPP/RNB1KBNR b KQkq - 0 1'},
    {'name': 'dlouhá partie (historie delší než 8)', 'moves': san_line(
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7')},
    {'name': 'dlouhá partie, černý na tahu', 'moves': san_line(
        'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O')},
    {'name': 'koncovka, černý v šachu', 'fen': '8/8/8/3k4/8/3K4/3R4/7r w - - 0 1', 'moves': ['d3e3']},
]

result = {
    'source': 'https://github.com/CSSLab/maia3 @ 1e13597c42d4858b7cfd7cfdae01e297263364b2, váhy UofTCSSLab/Maia3-5M (maia3-5m.pt)',
    'vocab': {
        'size': len(ALL),
        'sha256': hashlib.sha256('\n'.join(ALL).encode()).hexdigest(),
        'samples': {str(i): ALL[i] for i in (0, 1, 63, 64, 796, 1837, 4095, 4096, 4097, 4099, 4100, 4223, 4351)},
    },
    'positions': [],
}

for case in CASES:
    board = board_of(case)
    tokens = tokenize_board(board).numpy()
    hist = history_tensor(board).numpy()
    mask = get_legal_moves_mask(board, INDEX).numpy()
    legal = {}
    for move in board.legal_moves:
        uci = move.uci()
        legal[uci] = INDEX[uci if board.turn == chess.WHITE else mirror_move(uci)]
    assert sorted(legal.values()) == np.nonzero(mask)[0].tolist()
    entry = {
        'name': case['name'],
        'startFen': case.get('fen', chess.STARTING_FEN),
        'moves': case.get('moves', []),
        'fen': board.fen(en_passant='fen'),
        # jedničky ve vstupu jedné pozice [pole 0..63 (a1 = 0), kanál 0..11] jako pole*12 + kanál
        'board': (np.nonzero(tokens.reshape(-1))[0]).tolist(),
        # jedničky v celém vstupu sítě (64 × 96) jako pole*96 + kanál
        'history': (np.nonzero(hist.reshape(-1))[0]).tolist(),
        'legal': dict(sorted(legal.items())),
        'policy': {},
    }
    for elo in (1100, 1900):
        with torch.no_grad():
            logits, _value, _ = model(torch.tensor(hist).unsqueeze(0), torch.tensor([elo]), torch.tensor([elo]))
        logits = logits[0].float().masked_fill(~torch.tensor(mask), float('-inf'))
        probs = torch.softmax(logits, dim=-1).numpy()
        ranked = sorted(legal.items(), key=lambda kv: -probs[kv[1]])
        entry['policy'][str(elo)] = [[uci, round(float(probs[idx]), 5)] for uci, idx in ranked[:6]]
    result['positions'].append(entry)

with open(out, 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')
print(f'{len(result["positions"])} pozic → {out}')
