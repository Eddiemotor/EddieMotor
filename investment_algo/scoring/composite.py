"""Combine per-category signals into a composite score per (region, asset
class), using config.CATEGORY_BASE_WEIGHT and config.ASSET_CLASS_RELEVANCE.

composite = sum(category_score * base_weight * relevance) / sum(|base_weight * relevance|)

Dividing by the sum of absolute effective weights keeps the composite on
the same -2..+2 scale as the inputs regardless of how many categories had
data, and correctly handles the negative ("inverse polarity") relevance
values used for safe-haven assets like gold.
"""
from __future__ import annotations

from dataclasses import dataclass

from .. import config
from . import Indicator, clip


@dataclass
class CompositeResult:
    region: str
    asset_class: str
    score: float
    recommendation: str
    top_drivers: list  # list of (category, effective_contribution, Indicator)


def compute_composite(region: str, asset_class: str, signals: dict) -> CompositeResult:
    relevance = config.ASSET_CLASS_RELEVANCE[asset_class]
    weighted_sum = 0.0
    weight_total = 0.0
    contributions = []

    for category, indicator in signals.items():
        base_weight = config.CATEGORY_BASE_WEIGHT.get(category, 0.0)
        rel = relevance.get(category, 0.0)
        effective_weight = base_weight * rel
        contribution = indicator.score * effective_weight
        weighted_sum += contribution
        weight_total += abs(effective_weight)
        contributions.append((category, contribution, indicator))

    score = clip(weighted_sum / weight_total) if weight_total > 0 else 0.0
    recommendation = config.recommendation_for_score(score)
    top_drivers = sorted(contributions, key=lambda c: abs(c[1]), reverse=True)[:3]

    return CompositeResult(region, asset_class, score, recommendation, top_drivers)


def compute_all(regions: list, asset_classes: list, signals_by_region: dict) -> list:
    results = []
    for region in regions:
        signals = signals_by_region[region]
        for asset_class in asset_classes:
            results.append(compute_composite(region, asset_class, signals))
    return results
