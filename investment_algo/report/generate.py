"""Render the scoring results into a Markdown dashboard."""
from __future__ import annotations

from datetime import datetime, timezone

from .. import config
from ..cycles.kondratiev import assess_kondratiev
from ..data_sources import smart_money
from ..data_sources.base import load_snapshot


def _fmt_score(score: float) -> str:
    return f"{score:+.2f}"


def generate_report(signals_by_region: dict, composite_results: list, year: int, demo: bool) -> str:
    lines = []
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines.append("# Investment Signal Dashboard")
    lines.append("")
    lines.append(f"Generated {now}. Mode: **{'DEMO (illustrative placeholder data)' if demo else 'LIVE (best-effort; falls back to placeholders per-source on failure)'}**")
    lines.append("")
    lines.append("> **Not financial advice.** This is a transparent, rules-based decision-support")
    lines.append("> tool, not a predictive model -- nobody can reliably forecast markets from macro")
    lines.append("> indicators, historical cycles, or alternative data. Every score below is a hand-built")
    lines.append("> heuristic with a visible rationale so you can agree, disagree, or override it. Treat")
    lines.append("> this as one structured input into your own research, alongside professional advice for")
    lines.append("> anything material.")
    lines.append("")

    if demo:
        lines.append("**DEMO MODE**: figures below come from a bundled illustrative snapshot, not live data.")
        lines.append("Run with `--live` (and optionally `FRED_API_KEY` / `ACLED_API_KEY` env vars set) to pull")
        lines.append("real data where a live source is wired up; see each `data_sources/*.py` module for what's live vs. placeholder.")
        lines.append("")

    kond = assess_kondratiev(year)
    lines.append("## Long-cycle overlay (global, non-mainstream -- low weight)")
    lines.append("")
    lines.append(f"- **Kondratiev wave season**: {kond.season} -- {kond.implication}")
    for r in kond.rationale:
        lines.append(f"  - {r}")
    lines.append("")

    congress_sentiment = smart_money.get_congress_trade_sentiment(demo)
    lines.append("## Follow the money (public disclosures only)")
    lines.append("")
    lines.append("Built exclusively from public, legally-mandated disclosure regimes -- US Congress")
    lines.append("STOCK Act filings (which include spouses' trades), SEC 13F family-office filings, and")
    lines.append("sovereign wealth fund reporting. Not a surveillance feed of anyone's private finances,")
    lines.append("and inherently lagging (STOCK Act disclosures run 30-45 days behind).")
    lines.append("")
    lines.append(f"- **US Congress (STOCK Act) net-buy ratio**: {congress_sentiment.get('congress_net_buy_ratio', 'n/a')} "
                 f"_(source: {congress_sentiment.get('_source', 'n/a')})_")
    if congress_sentiment.get("top_sectors_bought_illustrative"):
        lines.append(f"  - sectors recently bought (illustrative): {', '.join(congress_sentiment['top_sectors_bought_illustrative'])}")
    if congress_sentiment.get("top_sectors_sold_illustrative"):
        lines.append(f"  - sectors recently sold (illustrative): {', '.join(congress_sentiment['top_sectors_sold_illustrative'])}")
    if congress_sentiment.get("_note"):
        lines.append(f"  - _data note: {congress_sentiment['_note']}_")
    lines.append("")
    fo_signal = smart_money.get_family_office_13f_signal(demo)
    tracked = fo_signal.get("tracked_family_offices")
    lines.append(f"- **Tracked family offices (SEC 13F)**: {tracked if tracked else 'none configured -- see FAMILY_OFFICE_CIKS in data_sources/smart_money.py'}")
    lines.append("")
    lines.append("Per-region family-office / sovereign-wealth context (manually curated -- refresh from")
    lines.append("public sources periodically, see `data_sources/smart_money.py`):")
    lines.append("")
    for region in config.REGIONS:
        region_flow = smart_money.get_smart_money(region, demo)
        if not (region_flow.get("family_office_flow_narrative") or region_flow.get("sovereign_wealth_flow_narrative")):
            continue
        lines.append(f"- **{region}** (flow score {region_flow.get('flow_score', 0):+.2f}):")
        if region_flow.get("family_office_flow_narrative"):
            lines.append(f"  - family offices: {region_flow['family_office_flow_narrative']}")
        if region_flow.get("sovereign_wealth_flow_narrative"):
            lines.append(f"  - sovereign wealth / dynastic capital: {region_flow['sovereign_wealth_flow_narrative']}")
    lines.append("")

    lines.append("## Allocation tilt matrix")
    lines.append("")
    header = "| Region | " + " | ".join(config.ASSET_CLASSES) + " |"
    sep = "|---|" + "---|" * len(config.ASSET_CLASSES)
    lines.append(header)
    lines.append(sep)
    by_region = {}
    for r in composite_results:
        by_region.setdefault(r.region, {})[r.asset_class] = r
    for region in config.REGIONS:
        if region not in by_region:
            continue
        row = [region]
        for ac in config.ASSET_CLASSES:
            res = by_region[region].get(ac)
            if res is None:
                row.append("n/a")
            else:
                row.append(f"{res.recommendation} ({_fmt_score(res.score)})")
        lines.append("| " + " | ".join(row) + " |")
    lines.append("")

    lines.append("## Per-region detail")
    lines.append("")
    for region in config.REGIONS:
        if region not in signals_by_region:
            continue
        lines.append(f"### {region}")
        lines.append("")
        lines.append("Category signals (growth/risk-on polarity, -2..+2):")
        lines.append("")
        for category in config.CATEGORIES:
            ind = signals_by_region[region][category]
            lines.append(f"- **{category}**: {_fmt_score(ind.score)} _(source: {ind.data_source or 'n/a'})_")
            for r in ind.rationale:
                lines.append(f"  - {r}")
            if ind.data_note:
                lines.append(f"  - _data note: {ind.data_note}_")
        lines.append("")
        lines.append("Top asset-class calls for this region:")
        lines.append("")
        for ac in config.ASSET_CLASSES:
            res = by_region.get(region, {}).get(ac)
            if not res:
                continue
            drivers = ", ".join(f"{cat} ({contrib:+.2f})" for cat, contrib, _ in res.top_drivers)
            lines.append(f"- **{ac}**: {res.recommendation} ({_fmt_score(res.score)}) -- top drivers: {drivers}")
        lines.append("")

    if "NZ" in signals_by_region:
        lines.append("## New Zealand deep dive")
        lines.append("")
        snapshot_alt = load_snapshot()["alternative"].get("NZ", {})
        lines.append("NZ-specific alternative indicators (dairy auction prices, migration, housing):")
        lines.append("")
        for k, v in snapshot_alt.items():
            lines.append(f"- `{k}`: {v}")
        lines.append("")
        lines.append("NZ is a small, open, commodity- and trade-exposed economy: its national-trajectory")
        lines.append("score is best read as a blend of its own institutional-quality strengths and its")
        lines.append("exposure to China (dairy/meat demand, tourism) and Australia (banking, labour, capital")
        lines.append("flows) -- see `empire_cycle.NZ.trajectory` in the snapshot and the China/Australia rows")
        lines.append("above for the wider context NZ's outlook is linked to.")
        lines.append("")

    lines.append("## Methodology summary")
    lines.append("")
    lines.append("- Category weights: " + ", ".join(f"{k}={v:.0%}" for k, v in config.CATEGORY_BASE_WEIGHT.items()))
    lines.append("- Composite per (region, asset class) = weighted average of category scores, weighted")
    lines.append("  by `category base weight x asset-class relevance`; relevance can be negative to flip")
    lines.append("  polarity for safe-haven assets (e.g. gold benefits from *worse* geopolitical/debt-cycle readings).")
    lines.append("- See README.md for the full methodology, data source list, and limitations.")
    lines.append("")

    return "\n".join(lines)
