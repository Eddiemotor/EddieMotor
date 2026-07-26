"""Raw inputs for the great-power / national-trajectory ("empire cycle")
scoring, loosely modelled on the 8 measures Ray Dalio uses in *The Changing
World Order* (reserve-currency status, innovation & technology, military
strength, share of world trade, financial-centre strength, education,
cost-competitiveness, and debt trajectory).

These move slowly (years, not days) and aren't published anywhere as a
single live feed -- Dalio's own team maintains a proprietary index. This
module is explicitly a manually-curated input: review and update the
scores in sample_data/snapshot.json (`empire_cycle` section) every 6-12
months using your own judgement plus sources like: IMF COFER (reserve
currency share), WIPO (patents/innovation), SIPRI (military spending),
WTO (trade share), World Economic Forum competitiveness reports.
"""
from __future__ import annotations

from .base import load_snapshot

EMPIRE_MEASURES = [
    "reserve_currency",
    "innovation_tech",
    "military",
    "trade_share",
    "financial_center",
    "education",
    "cost_competitiveness",
    "debt_trajectory",
]


def get_empire_inputs(region: str) -> dict:
    snapshot = load_snapshot()["empire_cycle"]
    value = dict(snapshot.get(region, {}))
    value["_source"] = "manually-curated snapshot (see module docstring)"
    return value
