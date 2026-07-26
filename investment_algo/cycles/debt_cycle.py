"""Short/long-term debt cycle staging, loosely following Ray Dalio's
framework in *Principles for Navigating Big Debt Crises* / *Big Debt
Cycles*: a ~5-8 year short-term (business/credit) cycle nested inside a
~50-100 year long-term debt supercycle that ends in either deflationary
deleveraging or inflationary deleveraging.

This is a heuristic rules engine, not a fitted statistical model -- the
thresholds below are reasonable starting points, not calibrated constants.
Adjust them as your own view of "high" debt service or "steep" yield curve
changes.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class DebtCycleResult:
    stage: str
    score: float  # -2 (crisis/deleveraging risk) .. +2 (early expansion tailwind)
    rationale: list[str]


def assess_debt_cycle(debt_inputs: dict, markets: dict, liquidity: dict) -> DebtCycleResult:
    debt_to_gdp = debt_inputs.get("private_debt_to_gdp_pct", 150.0)
    credit_growth = debt_inputs.get("credit_growth_yoy_pct", 4.0)
    debt_service_ratio = debt_inputs.get("household_debt_service_ratio_pct", 12.0)
    yield_curve_bps = markets.get("yield_curve_10y_2y_bps", 30.0)
    real_rate = liquidity.get("real_policy_rate_pct", 1.0)

    rationale = [
        f"private debt/GDP = {debt_to_gdp:.0f}%",
        f"credit growth = {credit_growth:.1f}% YoY",
        f"household debt service ratio = {debt_service_ratio:.1f}%",
        f"10y-2y yield curve = {yield_curve_bps:.0f}bps",
        f"real policy rate = {real_rate:.1f}%",
    ]

    inverted = yield_curve_bps < 0
    steep = yield_curve_bps > 75
    high_debt = debt_to_gdp > 180
    stretched_service = debt_service_ratio > 14
    strong_credit = credit_growth > 6
    weak_credit = credit_growth < 1
    very_negative_real_rate = real_rate < -1.0

    if high_debt and weak_credit and stretched_service:
        return DebtCycleResult(
            "Deleveraging / Debt Crisis Risk", -2.0,
            rationale + ["very high debt load with contracting credit and stretched debt service -> classic deleveraging setup"],
        )
    if inverted and stretched_service:
        return DebtCycleResult(
            "Late-Cycle Overheating / Pre-Deleveraging", -1.2,
            rationale + ["inverted yield curve plus stretched household debt service historically precedes credit-cycle downturns"],
        )
    if high_debt and very_negative_real_rate:
        return DebtCycleResult(
            "Financial Repression / Managed Deleveraging", -0.3,
            rationale + ["deeply negative real rates alongside high debt suggests policy is inflating/repressing debt away rather than a clean crisis"],
        )
    if steep and (strong_credit or credit_growth > 3) and not high_debt:
        return DebtCycleResult(
            "Early Expansion / Recovery", 1.6,
            rationale + ["steep yield curve with recovering credit growth and manageable debt load is the classic early-cycle setup"],
        )
    if strong_credit and not stretched_service and not high_debt:
        return DebtCycleResult(
            "Mid-Cycle Credit Expansion", 0.8,
            rationale + ["healthy credit growth without yet-stretched debt service points to mid-cycle, not late-cycle"],
        )
    return DebtCycleResult(
        "Mid-Cycle, Balanced", 0.0,
        rationale + ["no strong signal in either direction from debt-cycle inputs"],
    )
