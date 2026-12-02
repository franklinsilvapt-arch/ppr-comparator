"""
Universo de Fundos de Investimento Mobiliário (FIM) e Imobiliário (FII) do
Comparador de Instrumentos Financeiros da CMVM, para o comparador de fundos
do literaciafinanceira.pt.

Reutiliza o scraper de PPR (scrapers/cmvm.py): mesmo endpoint
(DataActionGetPPRs), mudando só o FundComparatorTypeId:
    2 = fundos de investimento mobiliário
    3 = fundos de investimento imobiliário

A lista não traz a sociedade gestora (NOM_ENT vem vazio). Para a obter,
lê-se a lista de gestoras (ScreenDataSetGetManagingEntitiesInPPR) e pede-se
a lista filtrada por cada uma. Se esse passo falhar, o ficheiro é publicado
na mesma, com a gestora anterior (se existir) ou a null.

Output: data/fundos.json (servido por GitHub Pages).

Correr: python -m scrapers.cmvm_fundos
"""
from __future__ import annotations

import copy
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

from . import cmvm

OUT_PATH = Path(__file__).parent.parent / "data" / "fundos.json"

TYPES = {
    "fim": {"id": 2, "label": "Fundos de investimento mobiliário"},
    "fii": {"id": 3, "label": "Fundos de investimento imobiliário"},
}

ENTITIES_API = (
    "https://investidor.cmvm.pt/pinvestidor/screenservices/"
    "PInvestidor/Comparator/PPRList/ScreenDataSetGetManagingEntitiesInPPR"
)
ENCRYPT_API = (
    "https://investidor.cmvm.pt/pinvestidor/screenservices/"
    "PInvestidor/Comparator/PPRList/ServiceAPIEncryptInputs"
)
# O DIF de cada fundo abre em /PInvestidor/PDF_fundo?Input=<token>, em que o
# token é o NUM_FUN cifrado pelo servidor (ServiceAPIEncryptInputs). O token é
# estável: o mesmo NUM_FUN dá sempre o mesmo valor e o link abre noutro browser.
_ENC_API_VERSION_RE = re.compile(
    r'callServerAction\(\s*"EncryptInputs"\s*,\s*"[^"]*"\s*,\s*"([^"]+)"'
)
_ENT_API_VERSION_RE = re.compile(
    r'"ScreenDataSetGetManagingEntitiesInPPR"(?:\s*,\s*"[^"]*")*?\s*,\s*"([^"]+)"\s*,\s*maxRecords'
)

# Uma queda grande no número de fundos é quase sempre um problema do pedido
# (filtro, redeploy da CMVM), não uma mudança real do mercado.
MIN_RATIO_VS_PREVIOUS = 0.6


def _headers() -> dict:
    return {
        "Accept": "application/json",
        "Content-Type": "application/json; charset=UTF-8",
        "Origin": "https://investidor.cmvm.pt",
        "Referer": cmvm.CMVM_PAGE,
        "User-Agent": "Mozilla/5.0",
        "OutSystems-Request-Token": cmvm.OS_REQUEST_TOKEN,
        "OutSystems-locale": "pt-PT",
        "X-CSRFToken": cmvm.CSRF_TOKEN,
    }


def _cookies() -> dict:
    tok = cmvm.CSRF_TOKEN.replace("+", "%2b").replace("=", "%3d")
    return {"nr2Users": f"crf%3d{tok}%3buid%3d0%3bunm%3d"}


def _body(type_id: int, module_version: str, api_version: str, entity: int | None = None) -> dict:
    body = copy.deepcopy(
        cmvm._build_body(1000, module_version=module_version, api_version=api_version)
    )
    v = body["screenData"]["variables"]
    v["PPRForPopUp"]["FundComparatorTypeId"] = type_id
    v["FetchDecryptInputs"]["FundComparatorTypeId"] = type_id
    if entity is not None:
        v["SelectedFilters"]["ManagingEntities"]["List"] = [{"NUM_ENT": entity}]
    return body


def _post(url: str, body: dict) -> dict:
    r = requests.post(url, headers=_headers(), cookies=_cookies(), json=body, timeout=60)
    r.raise_for_status()
    data = r.json()
    version = data.get("versionInfo") or {}
    if version.get("hasModuleVersionChanged") or version.get("hasApiVersionChanged"):
        raise cmvm.CMVMTokensExpired(
            "CMVM fez redeploy: moduleVersion/apiVersion desatualizados (ver scrapers/cmvm.py)."
        )
    return data


_BUNDLE: str | None = None


def _bundle() -> str:
    """Bundle JS do ecrã PPRList (onde vêm os apiVersion de cada chamada)."""
    global _BUNDLE
    if _BUNDLE is None:
        headers = {"User-Agent": "Mozilla/5.0"}
        r = requests.get(
            cmvm.MODULE_INFO_URL, headers={**headers, "Accept": "application/json"}, timeout=30
        )
        r.raise_for_status()
        url_versions = ((r.json() or {}).get("manifest") or {}).get("urlVersions") or {}
        path = next((p for p in url_versions if p.endswith("/" + cmvm.SCREEN_BUNDLE_NAME)), None)
        if not path:
            raise RuntimeError(f"{cmvm.SCREEN_BUNDLE_NAME} não está no manifest")
        bundle = requests.get(
            cmvm.CMVM_ORIGIN + path + url_versions[path], headers=headers, timeout=60
        )
        bundle.raise_for_status()
        _BUNDLE = bundle.text
    return _BUNDLE


def _api_version(regex: re.Pattern) -> str | None:
    try:
        m = regex.search(_bundle())
        return m.group(1) if m else None
    except Exception as e:  # noqa: BLE001
        print(f"[cmvm_fundos] aviso: leitura do bundle falhou ({e})")
        return None


def _entities_api_version() -> str | None:
    return _api_version(_ENT_API_VERSION_RE)


def fetch_dif_tokens(num_funs: list[int], module_version: str, known: dict[str, str]) -> dict[str, str]:
    """NUM_FUN -> token do link do DIF. Reutiliza os já conhecidos (são estáveis)."""
    out = {k: v for k, v in known.items() if v}
    todo = [n for n in num_funs if str(n) not in out]
    if not todo:
        return out
    enc_version = _api_version(_ENC_API_VERSION_RE)
    if not enc_version:
        print("[cmvm_fundos] aviso: apiVersion do EncryptInputs não encontrado; sem links de DIF novos")
        return out
    for n in todo:
        try:
            body = {
                "versionInfo": {"moduleVersion": module_version, "apiVersion": enc_version},
                "viewName": "Comparator.PPRList",
                "inputParameters": {"Input1": str(n), **{f"Input{i}": "" for i in range(2, 11)}},
            }
            token = ((_post(ENCRYPT_API, body).get("data") or {}).get("EncryptedText") or "").strip()
            if re.fullmatch(r"[0-9A-Fa-f]{16,}", token):
                out[str(n)] = token
            time.sleep(0.3)
        except Exception as e:  # noqa: BLE001
            print(f"[cmvm_fundos] aviso: token do DIF de {n} falhou ({e})")
            break
    print(f"[cmvm_fundos] DIF: {len(out)} fundos com link ({len(todo)} pedidos novos)")
    return out


def _num(item: dict, key: str, has_key: str) -> float | None:
    if not item.get(has_key):
        return None
    try:
        return round(float(item.get(key)), 2)
    except (TypeError, ValueError):
        return None


def _median(m: dict | None) -> dict:
    m = m or {}

    def f(k):
        try:
            return round(float(m.get(k)), 2)
        except (TypeError, ValueError):
            return None

    def n(k):
        try:
            return int(m.get(k))
        except (TypeError, ValueError):
            return None

    return {
        "r1": f("YearRentability_1"), "r2": f("YearRentability_2"),
        "r3": f("YearRentability_3"), "r5": f("YearRentability_5"),
        "r10": f("YearRentability_10"), "tec": f("TEC"),
        "risk": m.get("RiskClass") or None,
        "n": {
            "r1": n("CountYearRentability_1"), "r2": n("CountYearRentability_2"),
            "r3": n("CountYearRentability_3"), "r5": n("CountYearRentability_5"),
            "r10": n("CountYearRentability_10"), "tec": n("CountTEC"),
            "risk": n("CountRiskClass"),
        },
    }


def _clean_type(des_tip: str) -> str:
    """'FUNDOS DE INVESTIMENTO DE AÇÕES HARMONIZADOS' -> 'Ações (harmonizado)'. Só formatação."""
    return " ".join((des_tip or "").split())


def _fund(item: dict) -> dict:
    return {
        "id": str(item.get("Id")),
        "num_fun": item.get("NUM_FUN"),
        "name": " ".join((item.get("NOM_FUN") or "").split()),
        "type": _clean_type(item.get("DES_TIP") or ""),
        "manager": None,
        "dif": None,
        "ytd": _num(item, "REND_YTD", "HAS_REND_YTD"),
        "r1": _num(item, "REND_1Y", "HAS_REND_1Y"),
        "r2": _num(item, "REND_2Y", "HAS_REND_2Y"),
        "r3": _num(item, "REND_3Y", "HAS_REND_3Y"),
        "r5": _num(item, "REND_5Y", "HAS_REND_5Y"),
        "r10": _num(item, "REND_10Y", "HAS_REND_10Y"),
        "tec": _num(item, "TAXA_TEC", "HAS_TAXA_TEC"),
        "risk": item.get("PPRRiskClassId") or None,
    }


def fetch_type(key: str, module_version: str, api_version: str) -> dict:
    type_id = TYPES[key]["id"]
    data = _post(cmvm.CMVM_API, _body(type_id, module_version, api_version)).get("data") or {}
    items = (data.get("PPRList") or {}).get("List") or []
    if not items:
        raise cmvm.CMVMEmptyUniverse(f"CMVM devolveu 0 fundos para o tipo {key} ({type_id}).")
    funds = [_fund(i) for i in items]
    print(f"[cmvm_fundos] {key}: {len(funds)} categorias de fundos")

    # Gestoras: melhor esforço, nunca aborta o run.
    try:
        ent_version = _entities_api_version()
        if not ent_version:
            raise RuntimeError("apiVersion das gestoras não encontrado no bundle")
        ent_body = _body(type_id, module_version, ent_version)
        ent_body["inputParameters"] = {"StartIndex": 0, "MaxRecords": 999999999}
        ents = ((_post(ENTITIES_API, ent_body).get("data") or {}).get("List") or {}).get("List") or []
        by_id = {f["id"]: f for f in funds}
        for e in ents:
            num, name = e.get("NUM_ENT"), " ".join((e.get("NOM_ENT") or "").split())
            if not num or not name:
                continue
            time.sleep(0.4)
            sub = _post(cmvm.CMVM_API, _body(type_id, module_version, api_version, entity=num))
            for it in ((sub.get("data") or {}).get("PPRList") or {}).get("List") or []:
                f = by_id.get(str(it.get("Id")))
                if f:
                    f["manager"] = name
        missing = sum(1 for f in funds if not f["manager"])
        print(f"[cmvm_fundos] {key}: {len(ents)} gestoras, {missing} fundos sem gestora")
    except Exception as e:  # noqa: BLE001
        print(f"[cmvm_fundos] aviso: gestoras de {key} falharam ({e})")

    return {
        "label": TYPES[key]["label"],
        "count": len(funds),
        "median": _median(((data.get("MedianPPR") or {}).get("List") or [None])[0]),
        "cmvm_updated_on": data.get("UpdatedOn"),
        "funds": sorted(funds, key=lambda f: f["name"].lower()),
    }


def run() -> dict:
    module_version = cmvm._fetch_module_version()
    api_version = cmvm._fetch_api_version()

    previous = {}
    if OUT_PATH.exists():
        try:
            previous = json.loads(OUT_PATH.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            previous = {}

    out = {"generated_at": datetime.now(timezone.utc).isoformat(), "source": "CMVM, Comparador de Instrumentos Financeiros", "types": {}}
    for key in TYPES:
        cur = fetch_type(key, module_version, api_version)
        prev = (previous.get("types") or {}).get(key) or {}
        prev_funds = prev.get("funds") or []
        if prev_funds and len(cur["funds"]) < MIN_RATIO_VS_PREVIOUS * len(prev_funds):
            raise cmvm.CMVMEmptyUniverse(
                f"{key}: {len(cur['funds'])} fundos vs {len(prev_funds)} no ficheiro anterior; "
                "data/fundos.json não foi tocado."
            )
        # Gestora em falta neste run: mantém a do run anterior.
        prev_mgr = {f["id"]: f.get("manager") for f in prev_funds}
        for f in cur["funds"]:
            if not f["manager"]:
                f["manager"] = prev_mgr.get(f["id"])
        # Links do DIF (um por fundo, comum a todas as categorias).
        known = {str(f.get("num_fun")): f.get("dif") for f in prev_funds if f.get("dif")}
        nums = sorted({f["num_fun"] for f in cur["funds"] if f.get("num_fun")})
        tokens = fetch_dif_tokens(nums, module_version, known)
        for f in cur["funds"]:
            f["dif"] = tokens.get(str(f.get("num_fun")))
        cur["unique_funds"] = len(nums)
        out["types"][key] = cur

    out["cmvm_updated_on"] = out["types"]["fim"].get("cmvm_updated_on")
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[cmvm_fundos] escrito {OUT_PATH}")
    return out


if __name__ == "__main__":
    try:
        run()
    except (cmvm.CMVMError, requests.RequestException) as e:
        print(f"[cmvm_fundos] ERROR: {e}")
        sys.exit(1)
