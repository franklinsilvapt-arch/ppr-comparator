"""
Cotações diárias dos fundos de investimento (FIM e FII) e métricas calculadas
a partir delas, para o comparador de fundos do literaciafinanceira.pt.

A CMVM só dá rentabilidades por ano civil. Aqui vão-se buscar as cotações
diárias por ISIN (as mesmas fontes do comparador de PPR) para ter os últimos
12 meses, a evolução no tempo e as métricas de risco.

Fontes, por ordem: Financial Times (scrapers/ft.py) e Yahoo Finance
(scrapers/yahoo.py). O que nenhuma fonte tiver fica só com os dados da CMVM.

Entrada:  data/fundos.json (CMVM) e data/fundos-dif.json (ISIN por categoria)
Saída:    data/fundos-metrics.json          {id: {src, asof, n, ret, risk}}
          data/fundos_series/<id>.json      série semanal (base 100) para o gráfico
          data/fundos_history/<id>.csv      cache das cotações diárias
          data/fundos_history/_symbols.json ISIN -> fonte e símbolo (e falhas)

Correr: python -m scrapers.fundos_history            (todas as categorias com ISIN)
        python -m scrapers.fundos_history --limit 5  (teste rápido)
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent.parent
FUNDOS = ROOT / "data" / "fundos.json"
DIF = ROOT / "data" / "fundos-dif.json"
HIST_DIR = ROOT / "data" / "fundos_history"
SERIES_DIR = ROOT / "data" / "fundos_series"
SYMBOLS = HIST_DIR / "_symbols.json"
METRICS = ROOT / "data" / "fundos-metrics.json"

RETRY_MISS_DAYS = 28      # um ISIN sem fonte volta a ser procurado ao fim de 4 semanas
MIN_POINTS = 30           # menos do que isto não chega para métricas
MAX_STALE_DAYS = 45       # última cotação mais velha do que isto: série parada, não se publica
SLEEP = 0.6


def _close(df: pd.DataFrame | None) -> pd.Series:
    """Série de fecho (índice de datas) de um DataFrame de qualquer das fontes."""
    if df is None or len(df) == 0:
        return pd.Series(dtype=float)
    col = "Close" if "Close" in df.columns else next(
        (c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])), None)
    if col is None:
        return pd.Series(dtype=float)
    s = pd.to_numeric(df[col], errors="coerce").dropna()
    s.index = pd.to_datetime(s.index).tz_localize(None) if getattr(s.index, "tz", None) else pd.to_datetime(s.index)
    s = s[s > 0]
    return s[~s.index.duplicated(keep="last")].sort_index()


def _fetch_ft(isin: str, symbol: str | None) -> tuple[pd.Series, str | None]:
    from . import ft
    symbol = symbol or ft.resolve_ft_symbol(isin)
    if not symbol:
        return pd.Series(dtype=float), None
    time.sleep(SLEEP)
    return _close(ft.fetch_history(symbol, days=3650)), symbol


def _fetch_yahoo(isin: str, symbol: str | None) -> tuple[pd.Series, str | None]:
    from . import yahoo
    symbol = symbol or yahoo.search_ticker_by_isin(isin)
    if not symbol:
        return pd.Series(dtype=float), None
    time.sleep(SLEEP)
    return _close(yahoo.fetch_history(symbol, period="10y")), symbol


SOURCES = [("ft", _fetch_ft), ("yahoo", _fetch_yahoo)]


def _load_cache(fid: str) -> pd.Series:
    p = HIST_DIR / f"{fid}.csv"
    if not p.exists():
        return pd.Series(dtype=float)
    df = pd.read_csv(p, parse_dates=["Date"]).set_index("Date")
    return _close(df)


def _save_cache(fid: str, s: pd.Series) -> None:
    out = s.rename("Close").to_frame()
    out.index.name = "Date"
    out.to_csv(HIST_DIR / f"{fid}.csv", date_format="%Y-%m-%d", float_format="%.6g")


def _weekly(s: pd.Series) -> dict:
    """Série semanal (última cotação de cada semana), base 100 na primeira."""
    w = s.resample("W-FRI").last().ffill().dropna()
    if w.empty:
        return {"start": None, "values": []}
    base = float(w.iloc[0])
    return {"start": w.index[0].strftime("%Y-%m-%d"), "step": "W",
            "values": [round(float(v) / base * 100, 2) for v in w.values]}


def _calendar_diff(prices: pd.Series, cmvm_r1, year: int):
    """Rentabilidade da CMVM no último ano civil menos a calculada pelas cotações (p.p.)."""
    if cmvm_r1 is None:
        return None
    a, b = prices[: f"{year - 1}-12-31"], prices[: f"{year}-12-31"]
    if not len(a) or not len(b) or (pd.Timestamp(f"{year - 1}-12-31") - a.index[-1]).days > 10:
        return None
    return round(float(cmvm_r1) - (float(b.iloc[-1]) / float(a.iloc[-1]) - 1) * 100, 2)


def categories() -> list[dict]:
    data = json.loads(FUNDOS.read_text(encoding="utf-8"))
    dif = json.loads(DIF.read_text(encoding="utf-8")).get("funds", {}) if DIF.exists() else {}
    out = []
    for t, block in data["types"].items():
        for f in block["funds"]:
            rec = dif.get(f["id"]) or {}
            if rec.get("isin") and not rec.get("reserved"):
                out.append({"id": f["id"], "isin": rec["isin"], "name": f["name"], "type": t,
                            "distrib": rec.get("rend") == "Distribui", "cmvm_r1": f.get("r1")})
    return out


def run(limit: int | None = None) -> dict:
    import calc_metrics as cm

    HIST_DIR.mkdir(parents=True, exist_ok=True)
    SERIES_DIR.mkdir(parents=True, exist_ok=True)
    symbols = json.loads(SYMBOLS.read_text(encoding="utf-8")) if SYMBOLS.exists() else {}
    today = datetime.now(timezone.utc).date()
    cats = categories()[: limit or None]
    metrics, stats, misses = {}, {"ft": 0, "yahoo": 0, "cache": 0, "sem fonte": 0, "parada": 0}, []

    for i, c in enumerate(cats, 1):
        fid, isin = c["id"], c["isin"]
        known = symbols.get(isin) or {}
        fresh, src = pd.Series(dtype=float), None

        skip = False
        if known.get("src") == "none":
            try:
                age = (today - datetime.fromisoformat(known["checked"]).date()).days
            except Exception:  # noqa: BLE001
                age = RETRY_MISS_DAYS
            skip = age < RETRY_MISS_DAYS

        if not skip:
            order = SOURCES
            if known.get("src") in ("ft", "yahoo"):   # fonte já conhecida primeiro
                order = sorted(SOURCES, key=lambda x: x[0] != known["src"])
            for name, fn in order:
                try:
                    s, sym = fn(isin, known.get("symbol") if known.get("src") == name else None)
                except Exception as e:  # noqa: BLE001
                    print(f"[fundos_history] {isin} {name}: erro {e}")
                    s, sym = pd.Series(dtype=float), None
                if len(s) >= MIN_POINTS:
                    fresh, src = s, name
                    symbols[isin] = {"src": name, "symbol": sym, "checked": today.isoformat()}
                    break
                time.sleep(SLEEP)
            if src is None:
                symbols[isin] = {"src": "none", "checked": today.isoformat()}

        cached = _load_cache(fid)
        if len(fresh):
            prices = pd.concat([cached, fresh])
            prices = prices[~prices.index.duplicated(keep="last")].sort_index()
            _save_cache(fid, prices)
            stats[src] += 1
        elif len(cached):
            prices, src = cached, (known.get("src") if known.get("src") in ("ft", "yahoo") else "cache")
            stats["cache"] += 1
        else:
            stats["sem fonte"] += 1
            misses.append(f"{isin}\t{c['type']}\t{c['name']}")
            continue

        last = prices.index[-1]
        if len(prices) < MIN_POINTS or (pd.Timestamp(today) - last).days > MAX_STALE_DAYS:
            stats["parada"] += 1
            misses.append(f"{isin}\t{c['type']}\t{c['name']}\t(série parada em {last.date()})")
            (SERIES_DIR / f"{fid}.json").unlink(missing_ok=True)
            continue

        metrics[fid] = {
            "src": src, "asof": last.strftime("%Y-%m-%d"), "first": prices.index[0].strftime("%Y-%m-%d"),
            "n": int(len(prices)), "ret": cm.calc_returns(prices), "risk": cm.calc_risk(prices),
        }
        # A cotação não inclui rendimentos distribuídos: nesses fundos, e nos que
        # não batem com a CMVM no último ano civil, o front-end usa a CMVM.
        metrics[fid]["distrib"] = bool(c.get("distrib"))
        metrics[fid]["cmvm_diff"] = _calendar_diff(prices, c.get("cmvm_r1"), today.year - 1)
        (SERIES_DIR / f"{fid}.json").write_text(
            json.dumps({"id": fid, "isin": isin, "asof": metrics[fid]["asof"], **_weekly(prices)},
                       separators=(",", ":")), encoding="utf-8")
        if i % 20 == 0:
            print(f"[fundos_history] {i}/{len(cats)}")

    SYMBOLS.write_text(json.dumps(symbols, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    (HIST_DIR / "_sem-cotacoes.txt").write_text("\n".join(sorted(misses)) + ("\n" if misses else ""), encoding="utf-8")
    if limit is None:
        # só reescreve o ficheiro publicado numa corrida completa
        if METRICS.exists():
            prev = json.loads(METRICS.read_text(encoding="utf-8")).get("funds", {})
            if prev and len(metrics) < 0.6 * len(prev):
                print(f"[fundos_history] ERROR: {len(metrics)} categorias vs {len(prev)} antes; ficheiro não foi tocado")
                sys.exit(1)
        METRICS.write_text(json.dumps(
            {"generated_at": datetime.now(timezone.utc).isoformat(),
             "note": "Rentabilidades e risco calculados a partir das cotações diárias (FT e Yahoo Finance).",
             "funds": metrics}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[fundos_history] categorias com ISIN: {len(cats)} | com métricas: {len(metrics)} | {stats}")
    return {"metrics": metrics, "stats": stats, "misses": misses}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None)
    run(ap.parse_args().limit)
