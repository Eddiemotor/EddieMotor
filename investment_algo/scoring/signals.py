"""Turn raw indicator dicts into per-category scores on a common -2..+2
"growth / risk-on" polarity scale: positive means the category currently
favours growth-sensitive, risk-on assets; negative means it favours
caution / safe havens. See config.ASSET_CLASS_RELEVANCE for how this
polarity gets flipped for assets like gold that behave the other way.

Every score here is a simple, transparent, hand-built heuristic -- not a
fitted or backtested model. Treat the weights/thresholds as a reasonable
starting opinion you should adjust, not ground truth.
"""
from __future__ import annotations

from . import Indicator, clip
from ..cycles.debt_cycle import assess_debt_cycle
from ..cycles.demographic import assess_demographics
from ..cycles.empire_cycle import assess_empire_cycle
from ..cycles.kondratiev import assess_kondratiev
from ..data_sources import alternative, debt, demographics, economic, empire, geopolitical, markets, money_flow, smart_money, weather_climate


def score_macro(macro: dict) -> Indicator:
    gdp = macro.get("gdp_growth_yoy_pct", 2.0)
    inflation = macro.get("inflation_yoy_pct", 2.5)
    unemployment = macro.get("unemployment_pct", 5.0)
    score = clip((gdp - 2.0) * 0.5 - abs(inflation - 2.5) * 0.25 - max(0.0, unemployment - 5.5) * 0.3)
    rationale = [
        f"GDP growth {gdp:+.1f}% YoY, inflation {inflation:.1f}% YoY, unemployment {unemployment:.1f}%",
        "score rewards above-trend growth near target inflation; penalises high inflation deviation and elevated unemployment",
    ]
    return Indicator("macro", score, rationale, macro.get("_source", ""), macro.get("_note"))


def score_markets(mkt: dict) -> Indicator:
    yc = mkt.get("yield_curve_10y_2y_bps", 30.0)
    momentum = mkt.get("equity_12m_momentum_pct", 0.0)
    credit_spread = mkt.get("credit_spread_ig_bps", 120.0)
    valuation_pctile = mkt.get("equity_valuation_percentile", 50.0)
    score = clip(
        yc / 100 * 0.6
        + momentum * 0.03
        - (credit_spread - 100) / 100 * 0.5
        - (valuation_pctile - 50) / 50 * 0.5
    )
    rationale = [
        f"yield curve {yc:+.0f}bps, 12m equity momentum {momentum:+.1f}%, IG credit spread {credit_spread:.0f}bps, valuation at {valuation_pctile:.0f}th percentile",
        "steep curve and positive momentum are supportive; wide credit spreads and stretched valuations are a headwind",
    ]
    return Indicator("markets", score, rationale, mkt.get("_source", ""), mkt.get("_note"))


def score_liquidity(liq: dict) -> Indicator:
    real_rate = liq.get("real_policy_rate_pct", 1.0)
    stance = liq.get("central_bank_stance", "neutral").lower()
    m2_growth = liq.get("m2_growth_yoy_pct", 4.0)
    stance_score = {"easing": 0.7, "neutral-to-easing": 0.4, "neutral": 0.0, "mixed": 0.0,
                     "tightening": -0.7}.get(stance, 0.0)
    score = clip(-real_rate * 0.35 + stance_score + (m2_growth - 4.0) * 0.08)
    rationale = [
        f"real policy rate {real_rate:+.1f}%, stance '{stance}', M2 growth {m2_growth:+.1f}% YoY",
        "lower/negative real rates and an easing stance are supportive of risk assets; tight real rates are restrictive",
    ]
    return Indicator("liquidity", score, rationale, liq.get("_source", ""), liq.get("_note"))


def score_debt_cycle(debt_inputs: dict, mkt: dict, liq: dict) -> Indicator:
    result = assess_debt_cycle(debt_inputs, mkt, liq)
    return Indicator("debt_cycle", result.score, [f"stage: {result.stage}"] + result.rationale, debt_inputs.get("_source", ""))


def score_kondratiev(year: int) -> Indicator:
    result = assess_kondratiev(year)
    return Indicator("kondratiev", result.score, [f"season: {result.season} -- {result.implication}"] + result.rationale, "heuristic model")


def score_demographics_empire(region_demographics: dict, empire_inputs: dict, year: int) -> Indicator:
    demo_result = assess_demographics(region_demographics, year)
    empire_result = assess_empire_cycle(empire_inputs)
    blended = clip((demo_result.score + empire_result.score) / 2)
    rationale = [f"demographic dividend: {demo_result.dividend_label}"] + demo_result.rationale + \
                [f"national trajectory score {empire_result.score:+.2f} (level {empire_result.level_score:+.2f}, trajectory {empire_result.trajectory_score:+.2f})"] + empire_result.rationale
    return Indicator("demographics_empire", blended, rationale,
                      f"{region_demographics.get('_source', '')} / {empire_inputs.get('_source', '')}")


def score_geopolitical(geo: dict, geo_global: dict) -> Indicator:
    risk = geo.get("geopolitical_risk_index", 45.0)
    global_risk = geo_global.get("geopolitical_risk_index", 50.0)
    trade_restrictions = geo.get("trade_restriction_count_yoy_change", 0)
    score = clip(-(risk - 45) / 25 - (global_risk - 50) / 60 - trade_restrictions * 0.02)
    rationale = [
        f"regional geopolitical risk index {risk:.0f} (global backdrop {global_risk:.0f}), conflict trend '{geo.get('conflict_intensity_trend', 'n/a')}'",
        f"trade restrictions added YoY: {trade_restrictions}",
        "higher risk/conflict/trade-restriction readings score negative on this growth/risk-on scale (positive for safe havens once asset-class polarity is applied)",
    ]
    return Indicator("geopolitical", score, rationale, geo.get("_source", ""), geo.get("_note"))


def score_climate(climate: dict) -> Indicator:
    drought = climate.get("drought_anomaly_index", 0.0)
    outlook = climate.get("growing_season_outlook", "").lower()
    extreme_events = climate.get("extreme_weather_events_yoy_change", 0)
    outlook_score = 0.0
    if "favorable" in outlook or "favourable" in outlook:
        outlook_score = 0.8
    elif "unfavorable" in outlook or "unfavourable" in outlook:
        outlook_score = -0.8
    elif "mixed" in outlook:
        outlook_score = -0.2
    score = clip(drought * 1.0 + outlook_score - extreme_events * 0.15)
    rationale = [
        f"drought anomaly index {drought:+.2f}, growing season outlook: '{climate.get('growing_season_outlook', 'n/a')}', extreme weather events YoY change {extreme_events:+d}" if isinstance(extreme_events, int) else
        f"drought anomaly index {drought:+.2f}, growing season outlook: '{climate.get('growing_season_outlook', 'n/a')}'",
        "favourable growing conditions score positive (supportive for agri output / negative for ag commodity prices); drought and more extreme events score negative",
    ]
    return Indicator("climate", score, rationale, climate.get("_source", ""), climate.get("_note"))


def score_alternative(alt: dict) -> Indicator:
    contributions = []
    total = 0.0
    count = 0

    def add(key: str, weight: float, center: float, divisor: float, label: str):
        nonlocal total, count
        if key in alt and isinstance(alt[key], (int, float)):
            contribution = weight * (alt[key] - center) / divisor
            total += contribution
            count += 1
            contributions.append(f"{label}: {alt[key]} (contrib {contribution:+.2f})")

    add("baltic_dry_index_change_pct_3m", 1.0, 0.0, 20.0, "Baltic Dry Index 3m change %")
    add("semiconductor_billings_yoy_pct", 1.0, 3.0, 10.0, "semiconductor billings YoY %")
    add("electricity_demand_yoy_pct", 1.0, 1.5, 5.0, "electricity demand YoY %")
    add("gdt_dairy_price_index_change_pct_3m", 1.0, 0.0, 8.0, "GDT dairy price 3m change %")
    add("copper_gold_ratio_percentile", 0.8, 50.0, 40.0, "copper/gold ratio percentile")
    add("container_freight_rate_change_pct_3m", 0.6, 0.0, 15.0, "container freight rate 3m change %")

    score = clip(total / count) if count else 0.0
    rationale = contributions or ["no alternative-data fields available for this region"]
    rationale.append("non-mainstream/leading indicators: freight, chips, power demand, commodity auctions, copper/gold ratio")
    return Indicator("alternative", score, rationale, alt.get("_source", ""), alt.get("_note"))


def score_smart_money(region: str, region_flow: dict, congress_sentiment: dict) -> Indicator:
    flow_score = region_flow.get("flow_score", 0.0)
    net_buy_ratio = congress_sentiment.get("congress_net_buy_ratio", 0.5)
    congress_score = clip((net_buy_ratio - 0.5) * 6)
    # Congress disclosures are US-specific; treat them as a full-weight
    # signal for the US and a damped global risk-sentiment spillover
    # elsewhere, since politically-connected US money moving into/out of
    # risk assets is informative but less directly relevant to, say, NZ.
    spillover_weight = 1.0 if region == "United States" else 0.4
    score = clip(flow_score * 0.7 + congress_score * spillover_weight * 0.3)
    rationale = [
        f"regional flow score (manually curated from family-office/SWF public disclosures): {flow_score:+.2f}",
        f"US Congress (STOCK Act) disclosed net-buy ratio: {net_buy_ratio:.0%} of recent transactions were buys "
        f"(sample size {congress_sentiment.get('sample_size', 'n/a')}) -> {'full weight' if region == 'United States' else 'damped global spillover'}",
        congress_sentiment.get("congress_disclosure_lag_note", "STOCK Act disclosures are lagging (30-45 days), not real-time"),
    ]
    if region_flow.get("family_office_flow_narrative"):
        rationale.append(f"family-office context: {region_flow['family_office_flow_narrative']}")
    if region_flow.get("sovereign_wealth_flow_narrative"):
        rationale.append(f"sovereign wealth / dynastic capital context: {region_flow['sovereign_wealth_flow_narrative']}")
    return Indicator("smart_money", score, rationale, region_flow.get("_source", ""), region_flow.get("_note"))


def compute_region_signals(region: str, year: int, demo: bool) -> dict:
    macro_d = economic.get_macro(region, demo)
    mkt_d = markets.get_markets(region, demo)
    liq_d = money_flow.get_liquidity(region, demo)
    debt_d = debt.get_debt_inputs(region)
    geo_d = geopolitical.get_geopolitical(region, demo)
    geo_global_d = geopolitical.get_geopolitical("global", demo) if region != "global" else geo_d
    climate_d = weather_climate.get_climate(region, demo)
    alt_d = alternative.get_alternative(region, demo)
    demo_d = demographics.get_demographics(region, demo)
    empire_d = empire.get_empire_inputs(region)
    smart_money_d = smart_money.get_smart_money(region, demo)
    congress_sentiment_d = smart_money.get_congress_trade_sentiment(demo)

    return {
        "macro": score_macro(macro_d),
        "markets": score_markets(mkt_d),
        "liquidity": score_liquidity(liq_d),
        "debt_cycle": score_debt_cycle(debt_d, mkt_d, liq_d),
        "kondratiev": score_kondratiev(year),
        "demographics_empire": score_demographics_empire(demo_d, empire_d, year),
        "geopolitical": score_geopolitical(geo_d, geo_global_d),
        "climate": score_climate(climate_d),
        "alternative": score_alternative(alt_d),
        "smart_money": score_smart_money(region, smart_money_d, congress_sentiment_d),
    }
