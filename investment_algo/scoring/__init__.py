from dataclasses import dataclass, field


@dataclass
class Indicator:
    category: str
    score: float  # -2 (bearish/underweight tilt) .. +2 (bullish/overweight tilt)
    rationale: list = field(default_factory=list)
    data_source: str = ""
    data_note: str | None = None


def clip(value: float, lo: float = -2.0, hi: float = 2.0) -> float:
    return max(lo, min(hi, value))
