"""Great-power / national-trajectory ("empire cycle") scoring, loosely
modelled on the 8 measures Ray Dalio uses in *The Changing World Order*
(reserve-currency status, innovation & technology, military strength,
share of world trade, financial-centre strength, education,
cost-competitiveness, and debt trajectory).

Dalio's own thesis: empires/great powers rise and fall in long cycles
(centuries), and being overweight the currently-dominant but late-stage
power (high absolute score, declining trajectory) is a different bet than
being overweight a rising power (lower absolute score, improving
trajectory). This module scores both the *level* (are they currently
strong across these measures?) and the *trajectory* (are they gaining or
losing ground?), and blends them -- a rising-but-not-yet-dominant power and
a still-dominant-but-declining power can end up with similar composite
scores for very different reasons, which is why the rationale strings
matter as much as the number.
"""
from __future__ import annotations

from dataclasses import dataclass

_TRAJECTORY_KEYWORDS = [
    ("rising", 1.2),
    ("improving", 0.8),
    ("stable", 0.0),
    ("decelerating", -0.5),
    ("declining", -1.2),
    ("decline", -1.2),
    ("late-stage", -0.8),
]


@dataclass
class EmpireCycleResult:
    level_score: float     # -1..+1, current absolute strength across the 8 measures
    trajectory_score: float  # -1.5..+1.5, direction of travel
    score: float             # blended -2..2 composite
    rationale: list[str]


def assess_empire_cycle(empire_inputs: dict) -> EmpireCycleResult:
    measures = ["reserve_currency", "innovation_tech", "military", "trade_share",
                "financial_center", "education", "cost_competitiveness", "debt_trajectory"]
    values = [empire_inputs.get(m, 5) for m in measures]
    mean_level = sum(values) / len(values)
    level_score = (mean_level - 5.0) / 5.0  # -1..+1

    trajectory_text = empire_inputs.get("trajectory", "").lower()
    trajectory_score = 0.0
    matched = []
    for keyword, weight in _TRAJECTORY_KEYWORDS:
        if keyword in trajectory_text:
            trajectory_score += weight
            matched.append(keyword)
    trajectory_score = max(-1.5, min(1.5, trajectory_score))

    composite = level_score * 0.9 + trajectory_score * 0.9
    composite = max(-2.0, min(2.0, composite))

    rationale = [
        f"mean score across 8 power measures = {mean_level:.1f}/10 (level score {level_score:+.2f})",
        f"trajectory keywords matched {matched or ['none']} in '{empire_inputs.get('trajectory', 'n/a')}' -> trajectory score {trajectory_score:+.2f}",
        "framework: Dalio-style 8-measure great-power scoring (level + direction of travel)",
    ]
    return EmpireCycleResult(level_score, trajectory_score, composite, rationale)
