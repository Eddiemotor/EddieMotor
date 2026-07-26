import unittest

from investment_algo.cycles.debt_cycle import assess_debt_cycle
from investment_algo.cycles.demographic import assess_demographics
from investment_algo.cycles.empire_cycle import assess_empire_cycle
from investment_algo.cycles.kondratiev import assess_kondratiev


class TestDebtCycle(unittest.TestCase):
    def test_crisis_setup_scores_strongly_negative(self):
        result = assess_debt_cycle(
            {"private_debt_to_gdp_pct": 210, "credit_growth_yoy_pct": -1.0, "household_debt_service_ratio_pct": 16},
            {"yield_curve_10y_2y_bps": -20},
            {"real_policy_rate_pct": 2.0},
        )
        self.assertEqual(result.stage, "Deleveraging / Debt Crisis Risk")
        self.assertLess(result.score, -1.0)

    def test_early_expansion_scores_positive(self):
        result = assess_debt_cycle(
            {"private_debt_to_gdp_pct": 120, "credit_growth_yoy_pct": 7.0, "household_debt_service_ratio_pct": 9},
            {"yield_curve_10y_2y_bps": 100},
            {"real_policy_rate_pct": 0.5},
        )
        self.assertEqual(result.stage, "Early Expansion / Recovery")
        self.assertGreater(result.score, 1.0)

    def test_score_always_within_bounds(self):
        result = assess_debt_cycle({}, {}, {})
        self.assertGreaterEqual(result.score, -2.0)
        self.assertLessEqual(result.score, 2.0)


class TestKondratiev(unittest.TestCase):
    def test_season_cycles_through_all_four(self):
        seasons = {assess_kondratiev(1982 + offset).season for offset in (0, 14, 28, 42)}
        self.assertEqual(len(seasons), 4)

    def test_periodicity(self):
        a = assess_kondratiev(2000)
        b = assess_kondratiev(2000 + 54)
        self.assertEqual(a.season, b.season)
        self.assertAlmostEqual(a.score, b.score)


class TestDemographics(unittest.TestCase):
    def test_dividend_scores_positive(self):
        result = assess_demographics({"working_age_ratio_pct": 66, "dependency_ratio_trend": "falling (demographic dividend)"}, 2026)
        self.assertGreater(result.score, 0)

    def test_fast_aging_scores_negative(self):
        result = assess_demographics({"working_age_ratio_pct": 58, "dependency_ratio_trend": "rising fast, high base"}, 2026)
        self.assertLess(result.score, 0)


class TestEmpireCycle(unittest.TestCase):
    def test_rising_power_has_positive_trajectory(self):
        result = assess_empire_cycle({
            "reserve_currency": 3, "innovation_tech": 8, "military": 8, "trade_share": 9,
            "financial_center": 5, "education": 7, "cost_competitiveness": 6, "debt_trajectory": 3,
            "trajectory": "rising power, decelerating growth",
        })
        self.assertGreater(result.trajectory_score, 0)

    def test_declining_power_has_negative_trajectory(self):
        result = assess_empire_cycle({"trajectory": "late-stage dominant, relative decline"})
        self.assertLess(result.trajectory_score, 0)

    def test_composite_within_bounds(self):
        result = assess_empire_cycle({m: 10 for m in ["reserve_currency", "innovation_tech", "military", "trade_share",
                                                        "financial_center", "education", "cost_competitiveness", "debt_trajectory"]} | {"trajectory": "rising"})
        self.assertLessEqual(result.score, 2.0)


if __name__ == "__main__":
    unittest.main()
