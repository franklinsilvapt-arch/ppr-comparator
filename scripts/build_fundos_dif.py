"""Cruza a extração dos DIF (data/dif/extracao-*.txt) com data/fundos.json.

Cada linha da extração é `tipo:NUM_FUN=cat,ISIN,minimo;...` (uma entrada por
DIF encontrado no PDF do fundo). Só se atribui um valor a uma categoria quando
a correspondência é inequívoca:
  - o fundo tem 1 categoria e o PDF tem 1 DIF, ou
  - a letra da categoria no DIF é igual à do nome na CMVM.
O resto fica por preencher (None) e é listado em data/dif/por-confirmar.txt.

Por cima da extração aplica-se data/dif/manual.json (valores lidos à mão nos
documentos, incluindo prazo de resgate, categorias reservadas e fechadas).

Output: data/fundos-dif.json  {id_categoria: {isin, min, unit, resgate?, reserved?, closed?}}
"""
import glob, json, re
from pathlib import Path

ROOT = Path(__file__).parent.parent
data = json.loads((ROOT / "data/fundos.json").read_text(encoding="utf-8"))
src = sorted(glob.glob(str(ROOT / "data/dif/extracao-*.txt")))[-1]
CAT_RE = re.compile(r"\s+[-–]\s+(?:Categoria|Classe)\s+(.+)$", re.I)


def parse_min(v):
    if not v:
        return None, None
    unit = "EUR"
    if v.endswith("u"):
        unit, v = "UP", v[:-1]
    elif v.endswith("$"):
        unit, v = "USD", v[:-1]
    v = v.replace(",", "")
    return (float(v) if "." in v else int(v)), unit


ext = {}
for part in Path(src).read_text(encoding="utf-8").strip().split("|"):
    key, _, rest = part.partition("=")
    secs = []
    for s in rest.split(";"):
        # "cat,ISIN,min" (min pode ter vírgula inglesa: 100,000)
        cat, isin, mn = (s.split(",", 2) + ["", ""])[:3]
        secs.append({"cat": cat.strip(), "isin": isin.strip() or None, "min": parse_min(mn.strip())})
    ext[key] = secs

out, todo, stats = {}, [], {"cats": 0, "isin": 0, "min": 0}
for t, block in data["types"].items():
    by_fund = {}
    for f in block["funds"]:
        by_fund.setdefault(f["num_fun"], []).append(f)
    for num, cats in by_fund.items():
        secs = ext.get(f"{t}:{num}")
        for f in cats:
            stats["cats"] += 1
            m = CAT_RE.search(f["name"])
            label = m.group(1).strip() if m else ""
            hit = None
            if secs:
                if len(cats) == 1 and len(secs) == 1:
                    hit = secs[0]
                else:
                    same = [s for s in secs if s["cat"] and s["cat"].upper() == label.upper()]
                    if len(same) == 1:
                        hit = same[0]
                    elif len(same) > 1 and len({(s["isin"], s["min"]) for s in same}) == 1:
                        hit = same[0]
            rec = {"isin": None, "min": None, "unit": None}
            if hit:
                rec["isin"] = hit["isin"]
                rec["min"], rec["unit"] = hit["min"]
            if rec["isin"]:
                stats["isin"] += 1
            if rec["min"] is not None:
                stats["min"] += 1
            else:
                todo.append((f["id"], f"{t}:{num}\t{f['manager']}\t{f['name']}"))
            out[f["id"]] = rec

# ISIN repetido em categorias diferentes do mesmo ficheiro = extração duvidosa
seen = {}
for i, r in out.items():
    if r["isin"]:
        seen.setdefault(r["isin"], []).append(i)
dups = {k: v for k, v in seen.items() if len(v) > 1}
for ids in dups.values():
    for i in ids:
        out[i]["isin"] = None
        stats["isin"] -= 1

# Valores lidos à mão (data/dif/manual.json) têm prioridade sobre a extração.
manual_path = ROOT / "data/dif/manual.json"
manual_all = json.loads(manual_path.read_text(encoding="utf-8")) if manual_path.exists() else {}
manual = manual_all.get("funds", {})
# Valores por fundo (NUM_FUN), iguais para todas as categorias.
by_fund = manual_all.get("by_fund", {})
for t, block in data["types"].items():
    for f in block["funds"]:
        rec = by_fund.get(str(f["num_fun"]))
        if rec and f["id"] in out:
            for k in ("prazo", "resgate", "rend", "sub", "res", "res_rhp", "min", "unit", "inicio"):
                if k in rec:
                    out[f["id"]][k] = rec[k]
for i, rec in manual.items():
    if i not in out:
        continue
    for k in ("min", "unit", "isin", "isin_check", "resgate", "prazo", "rend", "sub", "res", "res_rhp", "reserved", "closed", "inicio", "yahoo"):
        if k in rec:
            if k == "min" and out[i]["min"] is None:
                stats["min"] += 1
            out[i][k] = rec[k]
done = {i for i, r in out.items() if r["min"] is not None or r.get("reserved") or r.get("closed")}
todo = [line for i, line in todo if i not in done]

(ROOT / "data/fundos-dif.json").write_text(
    json.dumps({"source": "DIF de cada fundo (CMVM)", "extracted_on": Path(src).stem[-10:], "funds": out},
               ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
(ROOT / "data/dif/por-confirmar.txt").write_text("\n".join(sorted(todo)) + "\n", encoding="utf-8")
print(stats, "isin duplicados removidos:", len(dups), "por confirmar:", len(todo))
