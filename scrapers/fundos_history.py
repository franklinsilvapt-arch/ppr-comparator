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


def _fetch_yahoo_adj(isin: str, symbol: str | None) -> tuple[pd.Series, str | None]:
    """Yahoo com o "Adj Close", que soma os rendimentos distribuídos ao preço.

    Nos fundos que distribuem, o "Close" cai em cada distribuição e a
    rentabilidade sai muito abaixo da da CMVM; o "Adj Close" bate com ela.
    """
    import yfinance as yf
    from . import yahoo
    symbol = symbol or (yahoo.search_ticker_by_isin(isin) if isin else None)
    if not symbol:
        return pd.Series(dtype=float), None
    hist = yf.Ticker(symbol).history(period="10y", auto_adjust=False)
    if hist is None or hist.empty or "Adj Close" not in hist.columns:
        return pd.Series(dtype=float), symbol
    return _close(hist[["Adj Close"]].rename(columns={"Adj Close": "Close"})), symbol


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


def _cache_key(c: dict) -> str:
    # séries ajustadas (com rendimentos) não se misturam com fechos simples
    return f"{c['id']}.adj" if c.get("adj") else c["id"]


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


def _calendar_years(prices: pd.Series, last_year: int) -> dict:
    """Rentabilidade de cada ano civil completo coberto pelas cotações (%).

    Só conta um ano quando há cotação a menos de 10 dias do fim do ano anterior.
    """
    out = {}
    for y in range(prices.index[0].year, last_year + 1):
        a, b = prices[: f"{y - 1}-12-31"], prices[: f"{y}-12-31"]
        if not len(a) or not len(b) or (pd.Timestamp(f"{y - 1}-12-31") - a.index[-1]).days > 10:
            continue
        if (pd.Timestamp(f"{y}-12-31") - b.index[-1]).days > 10:
            continue
        out[str(y)] = round((float(b.iloc[-1]) / float(a.iloc[-1]) - 1) * 100, 2)
    return out


def _cmvm_year(series: dict, cats: dict, today) -> int:
    """Ano civil a que se referem as rentabilidades a 1 ano da CMVM.

    Em janeiro a CMVM pode ainda mostrar o ano anterior ao último: compara-se o
    r1 com as cotações dos dois últimos anos e fica o ano que bate em mais fundos.
    """
    votes = {}
    for y in (today.year - 1, today.year - 2):
        votes[y] = sum(1 for fid, pr in series.items()
                       if (d := _calendar_diff(pr, cats[fid].get("cmvm_r1"), y)) is not None and abs(d) <= 0.3)
    best = max(votes, key=lambda y: (votes[y], y))
    return best if votes[best] else today.year - 1


def _ytd_diff(prices: pd.Series, cmvm_ytd, asof: str | None):
    """YTD da CMVM menos o YTD pelas cotações até à data da CMVM (p.p.).

    Valida fundos sem rentabilidade a 1 ano na CMVM (categorias recentes),
    como o BPI Imofomento.
    """
    if cmvm_ytd is None or not asof:
        return None
    end = pd.Timestamp(asof[:10])
    a, b = prices[: f"{end.year - 1}-12-31"], prices[:end]
    if not len(a) or not len(b) or (pd.Timestamp(f"{end.year - 1}-12-31") - a.index[-1]).days > 10:
        return None
    return round(float(cmvm_ytd) - (float(b.iloc[-1]) / float(a.iloc[-1]) - 1) * 100, 2)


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
            if (rec.get("isin") or rec.get("yahoo")) and not rec.get("reserved"):
                distrib = rec.get("rend") == "Distribui"
                out.append({"id": f["id"], "isin": rec.get("isin") or rec["yahoo"], "name": f["name"], "type": t,
                            "distrib": distrib, "cmvm_r1": f.get("r1"), "cmvm_ytd": f.get("ytd"),
                            # símbolo do Yahoo fixado à mão (quando a pesquisa por ISIN falha)
                            "yahoo": rec.get("yahoo"),
                            # nos fundos que distribuem só serve o Yahoo ajustado
                            "adj": distrib})
    return out


def run(limit: int | None = None) -> dict:
    import calc_metrics as cm

    HIST_DIR.mkdir(parents=True, exist_ok=True)
    SERIES_DIR.mkdir(parents=True, exist_ok=True)
    symbols = json.loads(SYMBOLS.read_text(encoding="utf-8")) if SYMBOLS.exists() else {}
    today = datetime.now(timezone.utc).date()
    cats = categories()[: limit or None]
    metrics, stats, misses = {}, {"ft": 0, "yahoo": 0, "yahoo_adj": 0, "cache": 0, "sem fonte": 0, "parada": 0}, []
    cmvm_asof = json.loads(FUNDOS.read_text(encoding="utf-8")).get("cmvm_updated_on")

    kept, by_id = {}, {c["id"]: c for c in cats}
    for i, c in enumerate(cats, 1):
        fid, isin = c["id"], c["isin"]
        skey = f"{isin}|adj" if c["adj"] else isin
        known = symbols.get(skey) or {}
        if c.get("yahoo"):
            known = {**known, "src": "yahoo_adj" if c["adj"] else "yahoo", "symbol": c["yahoo"]}
        fresh, src = pd.Series(dtype=float), None

        skip = False
        if known.get("src") == "none" and not c.get("yahoo"):
            try:
                age = (today - datetime.fromisoformat(known["checked"]).date()).days
            except Exception:  # noqa: BLE001
                age = RETRY_MISS_DAYS
            skip = age < RETRY_MISS_DAYS

        if not skip:
            order = [("yahoo_adj", _fetch_yahoo_adj)] if c["adj"] else SOURCES
            if known.get("src") in ("ft", "yahoo"):   # fonte já conhecida primeiro
                order = sorted(order, key=lambda x: x[0] != known["src"])
            for name, fn in order:
                try:
                    s, sym = fn(isin, known.get("symbol") if known.get("src") == name else None)
                except Exception as e:  # noqa: BLE001
                    print(f"[fundos_history] {isin} {name}: erro {e}")
                    s, sym = pd.Series(dtype=float), None
                if len(s) >= MIN_POINTS:
                    fresh, src = s, name
                    symbols[skey] = {"src": name, "symbol": sym, "checked": today.isoformat()}
                    break
                time.sleep(SLEEP)
            if src is None:
                symbols[skey] = {"src": "none", "checked": today.isoformat()}

        cached = _load_cache(_cache_key(c))
        if len(fresh):
            prices = pd.concat([cached, fresh])
            prices = prices[~prices.index.duplicated(keep="last")].sort_index()
            _save_cache(_cache_key(c), prices)
            stats[src] += 1
        elif len(cached):
            prices, src = cached, (known.get("src") if known.get("src") in ("ft", "yahoo", "yahoo_adj") else "cache")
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
        # "adj": a série já inclui os rendimentos distribuídos (Adj Close do Yahoo)
        metrics[fid]["adj"] = bool(c["adj"])
        kept[fid] = prices
        (SERIES_DIR / f"{fid}.json").write_text(
            json.dumps({"id": fid, "isin": isin, "asof": metrics[fid]["asof"], **_weekly(prices)},
                       separators=(",", ":")), encoding="utf-8")
        if i % 20 == 0:
            print(f"[fundos_history] {i}/{len(cats)}")

    # Validação contra a CMVM e anos civis, já com o ano de referência da CMVM
    cmvm_year = _cmvm_year(kept, by_id, today)
    for fid, prices in kept.items():
        c = by_id[fid]
        diff = _calendar_diff(prices, c.get("cmvm_r1"), cmvm_year)
        if diff is None and c.get("cmvm_r1") is None:
            diff = _ytd_diff(prices, c.get("cmvm_ytd"), cmvm_asof)
            if diff is not None:
                metrics[fid]["diff_basis"] = "ytd"
        metrics[fid]["cmvm_diff"] = diff
        metrics[fid]["years"] = _calendar_years(prices, cmvm_year)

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
             "cmvm_year": cmvm_year,
             "note": "Rentabilidades e risco calculados a partir das cotações diárias (FT e Yahoo Finance).",
             "funds": metrics}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[fundos_history] categorias com ISIN: {len(cats)} | com métricas: {len(metrics)} | {stats}")
    return {"metrics": metrics, "stats": stats, "misses": misses}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None)
    run(ap.parse_args().limit)
