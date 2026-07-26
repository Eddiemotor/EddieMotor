"""Central configuration: regions, asset classes, category weights, and the
relevance matrix that says how much each signal category should matter for
each asset class.

Nothing here is fixed truth -- these are starting weights you should revisit
periodically (e.g. quarterly) as your own view of what matters changes.
"""
from __future__ import annotations

from dataclasses import dataclass, field

REGIONS = [
    "NZ",
    "Australia",
    "United States",
    "China",
    "Europe",
    "Japan",
    "Emerging Markets ex-China",
]

ASSET_CLASSES = [
    "Equities",
    "Government Bonds",
    "Real Estate / REITs",
    "Commodities",
    "Precious Metals",
    "Cash / FX",
]

# Signal categories the engine scores independently before combining them.
CATEGORIES = [
    "macro",            # GDP growth, inflation, unemployment trend
    "markets",           # yield curve, credit spreads, valuation, momentum
    "liquidity",          # money supply growth, central bank stance, real rates
    "debt_cycle",           # Dalio-style short/long-term debt cycle stage
    "kondratiev",             # long-wave (~50-60yr) season
    "demographics_empire",     # demographic dividend + great-power trajectory
    "geopolitical",              # conflict intensity, geopolitical risk index
    "climate",                     # weather/climate anomalies relevant to commodities
    "alternative",                   # freight rates, electricity demand, migration, etc.
    "smart_money",                     # 'follow the money': public disclosures of political-family
                                         # and family-office/SWF positioning (see data_sources/smart_money.py)
]

# Base weight of each category in the composite score. Must be positive;
# they are renormalised at combine-time so they don't need to sum to 1.
CATEGORY_BASE_WEIGHT = {
    "macro": 0.17,
    "markets": 0.17,
    "liquidity": 0.13,
    "debt_cycle": 0.13,
    "kondratiev": 0.04,
    "demographics_empire": 0.09,
    "geopolitical": 0.09,
    "climate": 0.05,
    "alternative": 0.05,
    "smart_money": 0.08,
}

# How relevant each category is to each asset class (0 = irrelevant,
# 1 = fully relevant). This lets e.g. climate matter a lot for Commodities
# but very little for Cash/FX.
ASSET_CLASS_RELEVANCE = {
    "Equities": {
        "macro": 1.0, "markets": 1.0, "liquidity": 0.9, "debt_cycle": 0.8,
        "kondratiev": 0.6, "demographics_empire": 0.8, "geopolitical": 0.7,
        "climate": 0.3, "alternative": 0.6, "smart_money": 0.9,
    },
    "Government Bonds": {
        "macro": 0.9, "markets": 1.0, "liquidity": 1.0, "debt_cycle": 1.0,
        "kondratiev": 0.4, "demographics_empire": 0.5, "geopolitical": 0.6,
        "climate": 0.1, "alternative": 0.3, "smart_money": 0.3,
    },
    "Real Estate / REITs": {
        "macro": 0.8, "markets": 0.7, "liquidity": 1.0, "debt_cycle": 0.9,
        "kondratiev": 0.3, "demographics_empire": 0.9, "geopolitical": 0.4,
        "climate": 0.4, "alternative": 0.6, "smart_money": 0.6,
    },
    "Commodities": {
        "macro": 0.7, "markets": 0.5, "liquidity": 0.6, "debt_cycle": 0.5,
        "kondratiev": 0.8, "demographics_empire": 0.5, "geopolitical": 0.9,
        "climate": 1.0, "alternative": 0.9, "smart_money": 0.4,
    },
    "Precious Metals": {
        # Negative weights mark an *inverse* relationship: category scores are
        # defined on a "growth/risk-on" polarity, but gold/safe-haven assets
        # tend to benefit when growth/risk-on scores are low (flight to safety,
        # deleveraging, negative real rates), so those categories flip sign here.
        "macro": 0.3, "markets": 0.3, "liquidity": 1.0, "debt_cycle": -0.9,
        "kondratiev": 0.6, "demographics_empire": 0.2, "geopolitical": -1.0,
        "climate": 0.1, "alternative": 0.3, "smart_money": 0.3,
    },
    "Cash / FX": {
        "macro": 0.6, "markets": 0.5, "liquidity": 0.8, "debt_cycle": -0.7,
        "kondratiev": 0.2, "demographics_empire": 0.5, "geopolitical": -0.8,
        "climate": 0.1, "alternative": 0.4, "smart_money": 0.3,
    },
}

# Composite score bands -> human recommendation labels.
# Score is on a -2 (strong underweight) .. +2 (strong overweight) scale.
RECOMMENDATION_BANDS = [
    (1.0, "Strong Overweight"),
    (0.35, "Overweight"),
    (-0.35, "Neutral"),
    (-1.0, "Underweight"),
    (float("-inf"), "Strong Underweight"),
]


def recommendation_for_score(score: float) -> str:
    for threshold, label in RECOMMENDATION_BANDS:
        if score >= threshold:
            return label
    return "Neutral"


@dataclass
class RunConfig:
    demo: bool = True
    regions: list = field(default_factory=lambda: list(REGIONS))
    asset_classes: list = field(default_factory=lambda: list(ASSET_CLASSES))
    fred_api_key: str | None = None
    output_path: str | None = None
