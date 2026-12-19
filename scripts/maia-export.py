#!/usr/bin/env python3
"""Připraví model Maia3-5M pro prohlížeč: public/maia/maia3-5m-history-w16.onnx.

Zdroj:  https://huggingface.co/bqrio/maia3-onnx  (soubor maia3-5m.fp32.onnx,
        sha256 02944645ab2454f628aa814887e5d4bdcd1b4f58b1aed6cfdbd1bbfbc55b7e4a, revize 923df9a2e939)
        – převod původních vah https://huggingface.co/UofTCSSLab/Maia3-5M do ONNX (opset 17), licence AGPL-3.0.

Úpravy (váhy se nemění, jen jejich uložení a vstup grafu):
  1) Historie pozic je skutečný vstup. Zdrojový graf bere jednu pozici [batch, 64, 12] a uvnitř ji
     osmkrát zopakuje (uzel Tile). Ten uzel vyjmeme a jeho výstup nahradíme vstupem
     `history` [batch, 64, 96] (8 pozic × 12 kanálů, nejstarší první) – tak, jak síť trénovali.
  2) Velké váhy se uloží jako float16 a hned za nimi je uzel Cast zpět na float32. Soubor je
     poloviční (10,7 MB místo 21 MB), počítá se dál ve float32 (žádné float16 operace za běhu).

Výsledek je bajt po bajtu opakovatelný (onnx 1.24.0, numpy 2.x):
    pip install onnx==1.24.0 numpy
    python scripts/maia-export.py maia3-5m.fp32.onnx public/maia/maia3-5m-history-w16.onnx
    → 10659676 bajtů, sha256 9f0c6496ac83cf7ae20b323734069ed87943fd766ad6483ca9feb89c1b3ea0b6

Shodu s původním modelem v PyTorchi (včetně skutečné historie) hlídají vzorová data
tests/fixtures/maia-reference.json (scripts/maia-fixtures.py) a test tests/maia.test.ts.
"""
import hashlib
import sys

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

SOURCE_SHA256 = '02944645ab2454f628aa814887e5d4bdcd1b4f58b1aed6cfdbd1bbfbc55b7e4a'

src, dst = sys.argv[1], sys.argv[2]
raw = open(src, 'rb').read()
if hashlib.sha256(raw).hexdigest() != SOURCE_SHA256:
    sys.exit('Zdrojový soubor není maia3-5m.fp32.onnx z bqrio/maia3-onnx (jiný sha256).')
model = onnx.load_from_string(raw)
graph = model.graph

# 1) historie jako vstup: tokens → Expand → Tile([1, 1, 8]) → …  ⇒  history → …
by_output = {o: n for n in graph.node for o in n.output}
tile = next(n for n in graph.node if n.op_type == 'Tile')
repeats = numpy_helper.to_array(next(i for i in graph.initializer if i.name == tile.input[1]))
assert repeats.tolist() == [1, 1, 8], repeats
expand = by_output[tile.input[0]]
assert expand.op_type == 'Expand' and expand.input[0] == 'tokens'
tiled = tile.output[0]
graph.node.remove(tile)
graph.node.remove(expand)
graph.input.remove(next(i for i in graph.input if i.name == 'tokens'))
graph.input.insert(0, helper.make_tensor_value_info('history', TensorProto.FLOAT, ['batch_size', 64, 96]))
for node in graph.node:
    for k, name in enumerate(node.input):
        if name == tiled:
            node.input[k] = 'history'

# 2) velké váhy jako float16 + Cast na float32
casts = []
for init in list(graph.initializer):
    if init.data_type != TensorProto.FLOAT:
        continue
    values = numpy_helper.to_array(init)
    if values.size < 256:
        continue
    half = values.astype(np.float16)
    assert np.isfinite(half).all(), init.name
    graph.initializer.remove(init)
    graph.initializer.append(numpy_helper.from_array(half, init.name + '_f16'))
    casts.append(helper.make_node('Cast', [init.name + '_f16'], [init.name], name='w_' + init.name, to=TensorProto.FLOAT))
for cast in reversed(casts):
    graph.node.insert(0, cast)

# úklid: nepoužité konstanty, popisy zrušených tenzorů, deklarace nepoužitých sad operátorů
used = {i for n in graph.node for i in n.input}
for init in [i for i in graph.initializer if i.name not in used]:
    graph.initializer.remove(init)
produced = {o for n in graph.node for o in n.output}
for info in [v for v in graph.value_info if v.name not in produced or v.name == tiled]:
    graph.value_info.remove(info)
assert {n.domain for n in graph.node} <= {''}
for opset in [o for o in model.opset_import if o.domain != '']:
    model.opset_import.remove(opset)
model.doc_string = (
    'Maia3-5M (UofTCSSLab/Maia3-5M, AGPL-3.0). From bqrio/maia3-onnx maia3-5m.fp32.onnx: '
    'history exposed as input, weights stored as float16.'
)

onnx.checker.check_model(model)
data = model.SerializeToString(deterministic=True)
with open(dst, 'wb') as f:
    f.write(data)
print(len(data), hashlib.sha256(data).hexdigest())
