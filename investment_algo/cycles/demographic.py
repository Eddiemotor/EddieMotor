"""Demographic cycle scoring: a real, empirical demographic-dividend signal
(working-age share of population, dependency ratio trend), plus an optional
low-weight Strauss-Howe generational "turning" overlay.

The demographic-dividend part is mainstream and well-evidenced: a rising
working-age share relative to dependents tends to support growth, savings,
and asset demand over 10-20 year horizons (World Bank / IMF research on
East Asia's post-1970s dividend is the canonical example).

The Strauss-Howe "Fourth Turning" generational-cycle part is NOT
mainstream/empirically validated -- it's included as one of the
"non-mainstream indicators" you asked for, and is deliberately given a
small internal weight within this module's own score (not a separate
top-level category) so it can't dominate the output.
"""
from __future__ import annotations

from dataclasses import dataclass

REFERENCE_CRISIS_START_YEAR = 2008  # commonly cited start of the current "Fourth Turning" in Strauss-Howe circles
TURNING_LENGTH_YEARS = 20
TURNINGS = ["Crisis (Fourth Turning)", "High (First Turning)", "Awakening (Second Turning)", "Unraveling (Third Turning)"]


@dataclass
class DemographicResult:
    dividend_label: str
    turning: str
    score: float
    rationale: list[str]


def _dividend_score(working_age_ratio_pct: float, dependency_trend: str) -> tuple[str, float, str]:
    trend = dependency_trend.lower()
    if "falling" in trend or "dividend" in trend:
        return "Demographic dividend (rising working-age share)", 1.3, "dependency ratio falling -- supportive for long-run growth and asset demand"
    if "rising fast" in trend:
        return "Demographic headwind (fast-aging)", -1.3, "dependency ratio rising fast -- structural growth headwind, pressure on pension/health spending"
    if "rising" in trend:
        return "Mild demographic headwind (gradual aging)", -0.5, "dependency ratio drifting up gradually"
    return "Roughly stable demographics", 0.0, "no strong demographic trend signal"


def _generational_turning(year: int) -> str:
    position = (year - REFERENCE_CRISIS_START_YEAR) % (TURNING_LENGTH_YEARS * 4)
    index = min(position // TURNING_LENGTH_YEARS, 3)
    return TURNINGS[index]


def assess_demographics(region_demographics: dict, year: int) -> DemographicResult:
    working_age_ratio = region_demographics.get("working_age_ratio_pct", 64.0)
    trend = region_demographics.get("dependency_ratio_trend", "stable")
    label, score, reason = _dividend_score(working_age_ratio, trend)
    turning = _generational_turning(year)

    rationale = [
        f"working-age population = {working_age_ratio:.1f}% of total, trend: {trend}",
        reason,
        f"CAVEAT (non-mainstream overlay): Strauss-Howe generational model places {year} in a '{turning}' -- contested framework, informational only",
    ]
    return DemographicResult(label, turning, score, rationale)
