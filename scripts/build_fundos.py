"""Gera comparador-fundos.js e comparador-fundos.css.

- CSS: cópia do comparador-ppr-v3.css com o id do host trocado
  (#lf-pc-calc -> #lf-fc-calc), seguida de comparador-fundos.extra.css.
- JS: comparador-fundos.src.js com os ícones do comparador de PPR.

Correr: python scripts/build_fundos.py
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).parent.parent
ppr_js = (ROOT / "comparador-ppr-v3.js").read_text(encoding="utf-8")
ppr_css = (ROOT / "comparador-ppr-v3.css").read_text(encoding="utf-8")


def svg(pattern: str) -> str:
    m = re.search(pattern, ppr_js, flags=re.S)
    if not m:
        raise SystemExit(f"ícone não encontrado: {pattern}")
    return re.sub(r"\s+", " ", m.group(1)).replace("'", '"')


icons = {
    "CHEVRON": svg(r'lpc-slot-chevron" aria-hidden="true">(<svg.*?</svg>)'),
    "EMPTY": svg(r'lpc-empty-state-icon" aria-hidden="true">\s*(<svg.*?</svg>)'),
    "CHECK": svg(r'lpc-updated-check" aria-hidden="true">\s*(<svg.*?</svg>)'),
    "SWIPE": svg(r'lpc-swipe-hint" aria-hidden="true">\s*(<svg.*?</svg>)'),
}
js = (ROOT / "comparador-fundos.src.js").read_text(encoding="utf-8")
for k, v in icons.items():
    assert f"%%{k}%%" in js
    js = js.replace(f"%%{k}%%", v)
assert "%%" not in js
(ROOT / "comparador-fundos.js").write_text(js, encoding="utf-8")

css = ppr_css.replace("#lf-pc-calc", "#lf-fc-calc")
css += "\n\n/* ===== Peças próprias do comparador de fundos (lfc-*) ===== */\n"
css += (ROOT / "comparador-fundos.extra.css").read_text(encoding="utf-8")
(ROOT / "comparador-fundos.css").write_text(css, encoding="utf-8")
print("ok", len(js), len(css))
