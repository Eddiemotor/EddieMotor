"""Liquidity & money-flow indicators: money supply growth, policy rates,
real rates, central bank stance, and live FX levels.

Live sources:
  - FRED (M2SL for US M2), same optional FRED_API_KEY as markets.py.
  - Frankfurter.app (https://www.frankfurter.app) for FX rates -- free,
    keyless, backed by ECB reference rates. Used to compute a simple
    currency-strength read for the Cash/FX asset class.
"""
from __future__ import annotations

from .base import fetch_with_fallback, get_env, http_get_json, load_snapshot

REGION_CURRENCY = {
    "NZ": "NZD",
    "Australia": "AUD",
    "United States": "USD",
    "China": "CNY",
    "Europe": "EUR",
    "Japan": "JPY",
}


def get_liquidity(region: str, demo: bool = True) -> dict:
    def live_fn() -> dict:
        api_key = get_env("FRED_API_KEY")
        if region != "United States" or not api_key:
            raise RuntimeError("live liquidity data currently only wired up for United States with FRED_API_KEY set")
        url = "https://api.stlouisfed.org/fred/series/observations"
        data = http_get_json(
            url,
            params={
                "series_id": "M2SL",
                "api_key": api_key,
                "file_type": "json",
                "sort_order": "desc",
                "limit": 14,
            },
        )
        obs = [o for o in data["observations"] if o["value"] not in (".", None, "")]
        if len(obs) < 13:
            raise ValueError("insufficient M2SL history returned")
        latest = float(obs[0]["value"])
        year_ago = float(obs[12]["value"])
        growth_pct = round((latest / year_ago - 1) * 100, 2)
        return {"m2_growth_yoy_pct": growth_pct}

    result = fetch_with_fallback(live_fn, ["liquidity", region], demo=demo)
    if result["source"] == "live":
        merged = dict(load_snapshot()["liquidity"].get(region, {}))
        merged.update(result["value"])
        value = merged
    else:
        value = dict(result["value"])
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value


def get_fx_rate(base_currency: str, quote_currency: str = "USD", demo: bool = True) -> dict:
    """Live spot FX rate via Frankfurter.app (ECB reference rates, no key needed).

    There is no bundled offline fallback for spot FX (a snapshot rate would
    go stale immediately and be misleading), so in demo mode / on failure
    this simply reports the rate as unavailable rather than fabricating one.
    """
    pair = f"{base_currency}/{quote_currency}"
    if demo:
        return {"pair": pair, "rate": None, "_source": "demo", "_note": "FX spot rates are not bundled in demo mode; run with --live and network access"}
    try:
        url = "https://api.frankfurter.app/latest"
        data = http_get_json(url, params={"from": base_currency, "to": quote_currency})
        rate = float(data["rates"][quote_currency])
        return {"pair": pair, "rate": rate, "_source": "live", "_note": None}
    except Exception as exc:  # noqa: BLE001
        return {"pair": pair, "rate": None, "_source": "unavailable", "_note": f"live fetch failed ({exc.__class__.__name__}: {exc})"}
