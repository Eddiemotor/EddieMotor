"""Raw inputs for the short/long-term debt cycle staging model.

Live source: Bank for International Settlements (BIS) publishes
private-sector credit-to-GDP series free of charge, but as bulk CSV
downloads rather than a simple REST JSON API, so wiring up a one-call live
fetch isn't practical here. This stays on the bundled snapshot; refresh it
periodically from https://www.bis.org/statistics/totcredit.htm if you want
live-ish figures.
"""
from __future__ import annotations

from .base import load_snapshot


def get_debt_inputs(region: str) -> dict:
    snapshot = load_snapshot()["debt_cycle"]
    value = dict(snapshot.get(region, {}))
    value["_source"] = "demo snapshot (see module docstring for BIS refresh source)"
    return value
