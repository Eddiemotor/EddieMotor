"""Geopolitical risk & conflict indicators.

There is no good free-and-keyless live feed for this category:
  - The Caldara-Iacoviello Geopolitical Risk Index (matteoiacoviello.com/gpr.htm)
    publishes a downloadable spreadsheet, updated monthly, no API.
  - ACLED (acleddata.com) has a real API with per-event conflict data but
    requires a free registered API key + email (set ACLED_API_KEY and
    ACLED_EMAIL env vars to enable the live path below).
  - GDELT (gdeltproject.org) is free and keyless but returns raw event
    streams that need non-trivial aggregation to turn into a region score.

Given that, this module genuinely attempts the ACLED live path when
credentials are configured, and otherwise (which will be the common case)
uses the bundled snapshot -- which itself should be refreshed periodically
from the sources above if you want this category to carry real weight.
"""
from __future__ import annotations

from .base import fetch_with_fallback, get_env, http_get_json

ACLED_REGION_QUERY = {
    # ACLED "region" filter values -- coarse, adjust as needed.
    "NZ": "Oceania",
    "Australia": "Oceania",
    "United States": "North America",
    "China": "East Asia",
    "Europe": "Europe",
    "Japan": "East Asia",
    "Emerging Markets ex-China": "South Asia",
}


def get_geopolitical(region: str, demo: bool = True) -> dict:
    def live_fn() -> dict:
        api_key = get_env("ACLED_API_KEY")
        email = get_env("ACLED_EMAIL")
        if not api_key or not email:
            raise RuntimeError("set ACLED_API_KEY and ACLED_EMAIL to enable live conflict-event counts")
        acled_region = ACLED_REGION_QUERY.get(region)
        if not acled_region:
            raise RuntimeError(f"no ACLED region mapping for {region}")
        url = "https://api.acleddata.com/acled/read"
        data = http_get_json(
            url,
            params={
                "key": api_key,
                "email": email,
                "region": acled_region,
                "limit": 500,
            },
        )
        events = data.get("data", [])
        return {"recent_conflict_event_count": len(events)}

    result = fetch_with_fallback(live_fn, ["geopolitical", region], demo=demo)
    from .base import load_snapshot
    base = dict(load_snapshot()["geopolitical"].get(region, {}))
    if result["source"] == "live":
        base.update(result["value"])
    value = base
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value
