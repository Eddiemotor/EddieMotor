"""Kondratiev long-wave ("K-wave") season estimator.

IMPORTANT CAVEAT: the Kondratiev wave is a contested, non-mainstream
economic theory (most mainstream economists don't think a ~50-60 year
techno-economic cycle is real/tradeable). It's included here deliberately
as one of the "non-mainstream indicators" you asked for, but it is given a
low default weight in the composite score (see config.CATEGORY_BASE_WEIGHT)
precisely because the evidence for it is weak. Treat it as a loose
narrative overlay, not a forecast.

Commonly cited troughs (dating varies a lot by author): ~1848, ~1896,
~1945, ~1982. We anchor on 1982 (start of the post-stagflation upswing)
with an average cycle length of 54 years, giving four "seasons" of
roughly 13-14 years each:
  Spring (recovery):      new technology adoption, disinflation, broad growth
  Summer (overheating):   growth + rising inflation, commodity boom
  Autumn (plateau):       debt-fuelled financial excess, asset bubbles
  Winter (deleveraging):  deflationary pressure, debt writedowns, restructuring
"""
from __future__ import annotations

from dataclasses import dataclass

REFERENCE_TROUGH_YEAR = 1982
CYCLE_LENGTH_YEARS = 54

SEASONS = [
    ("Spring (recovery)", "favours new-technology equities, cyclicals; disinflationary backdrop", 1.2),
    ("Summer (overheating)", "favours commodities, real assets, inflation hedges", 0.3),
    ("Autumn (plateau / financial excess)", "favours defensives, caution on leveraged assets", -0.6),
    ("Winter (deleveraging)", "favours cash, gold, high-quality bonds; risk assets vulnerable", -1.4),
]


@dataclass
class KondratievResult:
    season: str
    implication: str
    score: float
    rationale: list[str]


def assess_kondratiev(year: int, reference_trough_year: int = REFERENCE_TROUGH_YEAR,
                        cycle_length_years: int = CYCLE_LENGTH_YEARS) -> KondratievResult:
    position = (year - reference_trough_year) % cycle_length_years
    fraction = position / cycle_length_years
    season_index = min(int(fraction * 4), 3)
    season, implication, score = SEASONS[season_index]
    rationale = [
        "CAVEAT: Kondratiev waves are a contested/non-mainstream theory, weighted low by default",
        f"anchored on a reference trough year of {reference_trough_year} and a {cycle_length_years}-year cycle",
        f"{year} is {position} years ({fraction*100:.0f}%) into the current cycle -> {season}",
    ]
    return KondratievResult(season, implication, score, rationale)
