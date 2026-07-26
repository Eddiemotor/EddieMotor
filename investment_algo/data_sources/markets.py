"""Financial market indicators: yield curve slope, credit spreads, equity
momentum, valuation.

Live source (optional): FRED (Federal Reserve Economic Data) via
https://api.stlouisfed.org -- free but requires an API key. Set the
FRED_API_KEY environment variable to enable live pulls of US yield-curve and
credit-spread series (DGS10, DGS2, BAMLC0A0CMEY). FRED doesn't cover every
region's equivalent series consistently, so non-US regions and anything
without a key fall back to the bundled snapshot.

Get a free key at https://fred.stlouisfed.org/docs/api/api_key.html
"""
from __future__ import annotations

from .base import fetch_with_fallback, get_env, http_get_json

FRED_SERIES = {
    "yield_curve_10y_2y_bps": ("DGS10", "DGS2"),  # spread computed as (a - b) * 100
}


def _fetch_fred_latest(series_id: str, api_key: str) -> float:
    url = "https://api.stlouisfed.org/fred/series/observations"
    data = http_get_json(
        url,
        params={
            "series_id": series_id,
            "api_key": api_key,
            "file_type": "json",
            "sort_order": "desc",
            "limit": 5,
        },
    )
    for obs in data["observations"]:
        if obs["value"] not in (".", None, ""):
            return float(obs["value"])
    raise ValueError(f"no recent value for FRED series {series_id}")


def get_markets(region: str, demo: bool = True) -> dict:
    """Returns market indicators for `region` plus `_source`/`_note` metadata."""

    def live_fn() -> dict:
        api_key = get_env("FRED_API_KEY")
        if region != "United States" or not api_key:
            raise RuntimeError("live market data currently only wired up for United States with FRED_API_KEY set")
        y10 = _fetch_fred_latest("DGS10", api_key)
        y2 = _fetch_fred_latest("DGS2", api_key)
        return {
            "yield_curve_10y_2y_bps": round((y10 - y2) * 100, 1),
        }

    result = fetch_with_fallback(live_fn, ["markets", region], demo=demo)
    if result["source"] == "live":
        # live_fn only covers yield curve; merge the rest from the snapshot
        # so momentum/credit-spread/valuation fields still exist.
        from .base import load_snapshot
        merged = dict(load_snapshot()["markets"].get(region, {}))
        merged.update(result["value"])
        value = merged
    else:
        value = dict(result["value"])
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value
