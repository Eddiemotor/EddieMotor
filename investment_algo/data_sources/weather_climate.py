"""Weather & climate indicators relevant to commodity/agri investing.

Live source: Open-Meteo (https://open-meteo.com) -- free, no API key. Used
here to pull current precipitation for a representative location per region
as a lightweight live signal. Computing a proper drought/growing-season
anomaly needs a historical baseline (30-year normals), which is beyond what
a single API call gives you -- that part stays on the bundled snapshot
until you wire up a baseline (e.g. NOAA CPC or copernicus climate data
store).

ENSO (El Nino / La Nina) state is a genuinely global, slow-moving indicator
that matters a lot for agri commodities (esp. NZ dairy, Australian grain,
Asian rice) -- track it from NOAA's ONI index CSV if you want a live feed;
it's bundled as a snapshot value here since it updates monthly at most.
"""
from __future__ import annotations

from .base import fetch_with_fallback, http_get_json, load_snapshot

REGION_COORDS = {
    "NZ": (-41.29, 174.78),        # Wellington
    "Australia": (-35.28, 149.13),  # Canberra
    "United States": (38.90, -77.04),  # Washington DC
    "China": (39.90, 116.41),        # Beijing
    "Europe": (50.85, 4.35),          # Brussels
    "Japan": (35.68, 139.65),          # Tokyo
    "Emerging Markets ex-China": (28.61, 77.21),  # Delhi, as a rough proxy
}


def get_climate(region: str, demo: bool = True) -> dict:
    def live_fn() -> dict:
        lat, lon = REGION_COORDS[region]
        url = "https://api.open-meteo.com/v1/forecast"
        data = http_get_json(
            url,
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "precipitation,temperature_2m",
            },
        )
        current = data["current"]
        return {
            "current_precipitation_mm": current.get("precipitation"),
            "current_temperature_c": current.get("temperature_2m"),
        }

    result = fetch_with_fallback(live_fn, ["climate", region], demo=demo)
    base = dict(load_snapshot()["climate"].get(region, {}))
    if result["source"] == "live":
        base.update(result["value"])
    else:
        base = dict(result["value"]) if isinstance(result["value"], dict) else base
    base["_source"] = result["source"]
    base["_note"] = result["note"]
    return base
