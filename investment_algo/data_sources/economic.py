"""Macro-economic indicators: GDP growth, inflation, unemployment.

Live source: World Bank Open Data API (https://api.worldbank.org) -- free,
no API key required. Only works for single-country regions; "Europe" (using
the EU aggregate) is attempted too, but "Emerging Markets ex-China" has no
clean single World Bank aggregate so it always uses the bundled snapshot.
"""
from __future__ import annotations

from .base import fetch_with_fallback, http_get_json, load_snapshot

WORLD_BANK_COUNTRY_CODE = {
    "NZ": "NZL",
    "Australia": "AUS",
    "United States": "USA",
    "China": "CHN",
    "Europe": "EUU",
    "Japan": "JPN",
}

WORLD_BANK_INDICATORS = {
    "gdp_growth_yoy_pct": "NY.GDP.MKTP.KD.ZG",
    "inflation_yoy_pct": "FP.CPI.TOTL.ZG",
    "unemployment_pct": "SL.UEM.TOTL.ZS",
}


def _fetch_worldbank_indicator(country_code: str, indicator: str) -> float:
    url = f"https://api.worldbank.org/v2/country/{country_code}/indicator/{indicator}"
    data = http_get_json(url, params={"format": "json", "per_page": 5, "mrnev": 1})
    series = data[1]
    for point in series:
        if point.get("value") is not None:
            return round(float(point["value"]), 2)
    raise ValueError(f"no non-null value in World Bank series for {country_code}/{indicator}")


def get_macro(region: str, demo: bool = True) -> dict:
    """Returns macro indicators for `region` plus `_source`/`_note` metadata."""
    country_code = WORLD_BANK_COUNTRY_CODE.get(region)

    if country_code is None:
        result = fetch_with_fallback(lambda: None, ["macro", region], demo=True)
        value = dict(result["value"])
        value["_source"] = "demo-fallback (no World Bank aggregate for this region)"
        value["_note"] = result["note"]
        return value

    def live_fn() -> dict:
        out = {}
        for field, indicator in WORLD_BANK_INDICATORS.items():
            out[field] = _fetch_worldbank_indicator(country_code, indicator)
        # World Bank doesn't give us a qualitative trend label; keep the
        # illustrative one as a soft overlay rather than fabricate one.
        out["gdp_growth_trend"] = load_snapshot()["macro"].get(region, {}).get("gdp_growth_trend", "unknown")
        return out

    result = fetch_with_fallback(live_fn, ["macro", region], demo=demo)
    value = dict(result["value"])
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value
