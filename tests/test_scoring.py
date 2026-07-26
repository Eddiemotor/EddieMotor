import unittest

from investment_algo import config
from investment_algo.scoring import Indicator, clip
from investment_algo.scoring.composite import compute_composite
from investment_algo.scoring.signals import compute_region_signals, score_smart_money


class TestClip(unittest.TestCase):
    def test_clip_bounds(self):
        self.assertEqual(clip(5), 2.0)
        self.assertEqual(clip(-5), -2.0)
        self.assertEqual(clip(0.5), 0.5)


class TestConfig(unittest.TestCase):
    def test_every_asset_class_scores_every_category(self):
        for asset_class in config.ASSET_CLASSES:
            relevance = config.ASSET_CLASS_RELEVANCE[asset_class]
            for category in config.CATEGORIES:
                self.assertIn(category, relevance, f"{asset_class} missing relevance for {category}")

    def test_recommendation_bands_cover_full_range(self):
        for score in (-3, -1.5, -0.5, 0, 0.5, 1.5, 3):
            label = config.recommendation_for_score(score)
            self.assertIsInstance(label, str)


class TestComposite(unittest.TestCase):
    def test_all_positive_signals_give_positive_composite(self):
        signals = {cat: Indicator(cat, 1.5, ["test"]) for cat in config.CATEGORIES}
        result = compute_composite("NZ", "Equities", signals)
        self.assertGreater(result.score, 0)
        self.assertIn(result.recommendation, ("Overweight", "Strong Overweight"))

    def test_inverse_polarity_asset_flips_sign(self):
        # Precious Metals has negative relevance on geopolitical/debt_cycle,
        # so a very "risk-on" set of signals should NOT be a strong overweight for gold.
        signals = {cat: Indicator(cat, 1.8, ["test"]) for cat in config.CATEGORIES}
        equities = compute_composite("NZ", "Equities", signals)
        gold = compute_composite("NZ", "Precious Metals", signals)
        self.assertGreater(equities.score, gold.score)

    def test_score_within_bounds(self):
        signals = {cat: Indicator(cat, 2.0, []) for cat in config.CATEGORIES}
        for asset_class in config.ASSET_CLASSES:
            result = compute_composite("NZ", asset_class, signals)
            self.assertGreaterEqual(result.score, -2.0)
            self.assertLessEqual(result.score, 2.0)


class TestSmartMoney(unittest.TestCase):
    def test_us_gets_full_weight_spillover(self):
        region_flow = {"flow_score": 0.0}
        bullish_congress = {"congress_net_buy_ratio": 0.9, "sample_size": 100}
        us = score_smart_money("United States", region_flow, bullish_congress)
        nz = score_smart_money("NZ", region_flow, bullish_congress)
        self.assertGreater(us.score, nz.score)

    def test_positive_flow_score_dominates_when_congress_neutral(self):
        result = score_smart_money("NZ", {"flow_score": 1.5}, {"congress_net_buy_ratio": 0.5})
        self.assertGreater(result.score, 0)

    def test_score_within_bounds(self):
        result = score_smart_money("United States", {"flow_score": 5.0}, {"congress_net_buy_ratio": 1.0})
        self.assertLessEqual(result.score, 2.0)
        result = score_smart_money("United States", {"flow_score": -5.0}, {"congress_net_buy_ratio": 0.0})
        self.assertGreaterEqual(result.score, -2.0)


class TestSignalsDemoMode(unittest.TestCase):
    def test_computes_all_categories_for_every_region_offline(self):
        for region in config.REGIONS:
            signals = compute_region_signals(region, 2026, demo=True)
            self.assertEqual(set(signals.keys()), set(config.CATEGORIES))
            for indicator in signals.values():
                self.assertGreaterEqual(indicator.score, -2.0)
                self.assertLessEqual(indicator.score, 2.0)


if __name__ == "__main__":
    unittest.main()
