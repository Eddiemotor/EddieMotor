"""Demographic indicators feeding the demographics/empire-cycle category.

Live source: World Bank Open Data (SP.POP.1564.TO.ZS -- working-age
population as % of total), free and keyless, same pattern as economic.py.
Median age and the qualitative dependency-ratio trend aren't cleanly
available as a single live call, so those stay on the bundled snapshot.
"""
from __future__ import annotations

from .base import fetch_with_fallback, http_get_json, load_snapshot
from .economic import WORLD_BANK_COUNTRY_CODE


def get_demographics(region: str, demo: bool = True) -> dict:
    country_code = WORLD_BANK_COUNTRY_CODE.get(region)

    def live_fn() -> dict:
        if country_code is None:
            raise RuntimeError(f"no World Bank aggregate mapped for {region}")
        url = f"https://api.worldbank.org/v2/country/{country_code}/indicator/SP.POP.1564.TO.ZS"
        data = http_get_json(url, params={"format": "json", "per_page": 5, "mrnev": 1})
        for point in data[1]:
            if point.get("value") is not None:
                return {"working_age_ratio_pct": round(float(point["value"]), 2)}
        raise ValueError("no non-null working-age ratio value returned")

    result = fetch_with_fallback(live_fn, ["demographics", region], demo=demo)
    base = dict(load_snapshot()["demographics"].get(region, {}))
    if result["source"] == "live":
        base.update(result["value"])
    value = base
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value
