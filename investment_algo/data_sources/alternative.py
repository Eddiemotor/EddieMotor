"""Non-mainstream / "alternative data" indicators: shipping & freight rates,
electricity demand, migration, commodity auction prices, and other things
that tend to lead the mainstream headline numbers.

None of these have a solid free+keyless live API today:
  - Baltic Dry Index: published by the Baltic Exchange (licensed data);
    various financial data terminals carry it, no free API.
  - Global Dairy Trade (GDT) auction results (a major NZ export driver):
    globaldairytrade.info publishes results but not as an open API.
  - Semiconductor billings: Semiconductor Industry Association (SIA),
    monthly PDF/press release, no API.
  - Electricity demand: often available per-country from grid operators
    (e.g. NZ: Transpower / EMI; US: EIA has a free API with a key) but not
    uniformly.

This module is deliberately honest about that: it always serves the
bundled snapshot for now, with clear extension points documented per field.
If you get access to a data vendor (e.g. a Bloomberg/Refinitiv terminal, or
EIA's free API for US electricity), swap in a live_fn here following the
same pattern used in economic.py / markets.py.
"""
from __future__ import annotations

from .base import load_snapshot


def get_alternative(region: str, demo: bool = True) -> dict:
    snapshot = load_snapshot()["alternative"]
    value = dict(snapshot.get(region, {}))
    global_value = dict(snapshot.get("global", {}))
    merged = {**global_value, **value}
    merged["_source"] = "demo" if demo else "demo-fallback (no live source wired up for this category yet)"
    merged["_note"] = "alternative-data category has no free/keyless live API; see module docstring for extension points"
    return merged
