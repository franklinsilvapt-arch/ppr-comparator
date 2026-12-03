"""ETFs de referência para o comparador de fundos.

Lê as cotações diárias dos ETFs usados no comparador de PPR (data/latest.json,
chave "benchmarks") e grava séries semanais (sexta-feira, último fecho até esse
dia) no mesmo formato de data/fundos_series/<id>.json.

Output: data/fundos-etfs.json
  {generated_at, etfs: {TICKER: {name, start, step: "W", asof, values: [...]}}}
"""
import datetime as dt
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "latest.json"
OUT = ROOT / "data" / "fundos-etfs.json"


def weekly(labels, data):
    pts = [(dt.date.fromisoformat(l), v) for l, v in zip(labels, data) if v is not None]
    pts.sort()
    if len(pts) < 10:
        return None
    first, last = pts[0][0], pts[-1][0]
    fri = first + dt.timedelta(days=(4 - first.weekday()) % 7)
    out, i, cur = [], 0, None
    while fri <= last + dt.timedelta(days=6):
        while i < len(pts) and pts[i][0] <= fri:
            cur = pts[i][1]
            i += 1
        out.append(round(cur, 4))
        fri += dt.timedelta(days=7)
    start = first + dt.timedelta(days=(4 - first.weekday()) % 7)
    return {"start": start.isoformat(), "step": "W", "asof": last.isoformat(), "values": out}


def main():
    bench = json.loads(SRC.read_text(encoding="utf-8")).get("benchmarks") or {}
    etfs = {}
    for t, b in bench.items():
        w = weekly(b.get("labels") or [], b.get("data") or [])
        if w:
            etfs[t] = {"name": b.get("name") or t, **w}
    OUT.write_text(json.dumps({"generated_at": dt.date.today().isoformat(), "etfs": etfs},
                              ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("[fundos-etfs]", {t: (e["start"], e["asof"], len(e["values"])) for t, e in etfs.items()})


if __name__ == "__main__":
    main()
