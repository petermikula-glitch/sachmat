# Maia 3 – model pro zkušebního soupeře „Maia“

Soubor `maia3-5m-history-w16.onnx` je neuronová síť **Maia3-5M** (5 milionů parametrů), která pro
šachovou pozici a rating hráče předpovídá, jaký tah by zahrál člověk té síly.

| | |
| --- | --- |
| Autoři | CSSLab, University of Toronto – D. Monroe, G. Eilender, P. Chalmers, Z. Tang, A. Anderson: *Chessformer: A Unified Architecture for Chess Modeling* (ICLR 2026), <https://openreview.net/forum?id=2ltBRzEHyd> |
| Kód | <https://github.com/CSSLab/maia3> (revize `1e13597c42d4858b7cfd7cfdae01e297263364b2`) |
| Původní váhy | <https://huggingface.co/UofTCSSLab/Maia3-5M> – `maia3-5m.pt`, sha256 `ba14208b2992d85502f5fb501934abf6aaaeb355e9f3fdf90e326911f562524f` |
| Převod do ONNX | <https://huggingface.co/bqrio/maia3-onnx> (revize `923df9a2e9396b54a09b168bb858ebbd5e5b76bc`) – `maia3-5m.fp32.onnx`, sha256 `02944645ab2454f628aa814887e5d4bdcd1b4f58b1aed6cfdbd1bbfbc55b7e4a` |
| Tento soubor | `maia3-5m-history-w16.onnx`, 10 659 676 bajtů, sha256 `9f0c6496ac83cf7ae20b323734069ed87943fd766ad6483ca9feb89c1b3ea0b6` |
| Licence | **GNU AGPL-3.0** (licence repozitáře CSSLab/maia3, kterou se řídí i váhy) – plné znění v `LICENSE-AGPL-3.0.txt` |

## Co je oproti zdroji změněno

Soubor vznikl ze zdrojového ONNX skriptem [`scripts/maia-export.py`](https://github.com/petermikula-glitch/sachmat/blob/main/scripts/maia-export.py)
(výsledek je bajt po bajtu opakovatelný). Hodnoty vah se nemění, jen:

1. historie posledních 8 pozic je skutečný vstup `history` [1, 64, 96] (zdrojový graf jednu pozici
   uvnitř osmkrát opakoval);
2. velké váhy jsou uložené jako float16 a při načtení se převedou zpět na float32 (poloviční soubor).

Shodu s původním modelem v PyTorchi hlídá test `tests/maia.test.ts` (vzorová data
`tests/fixtures/maia-reference.json` spočítaná referenční implementací, `scripts/maia-fixtures.py`).

Upravený soubor je šířen pod stejnou licencí AGPL-3.0. Zdrojový kód aplikace včetně převodního skriptu:
<https://github.com/petermikula-glitch/sachmat>.

## Běhové prostředí

Síť počítá [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (WebAssembly, licence MIT),
balíček npm `onnxruntime-web`.
