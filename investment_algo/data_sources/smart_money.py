"""'Follow the money': positioning of politically-connected families and
large family offices/sovereign wealth funds, built exclusively from public,
legally-mandated disclosure regimes -- never from private surveillance of
anyone's finances.

Scope and ethics, deliberately:
  - US Congress members and their spouses/dependents must disclose
    securities transactions under the STOCK Act within 30-45 days. This is
    the single most complete, machine-readable "political family money"
    dataset that exists, and it includes spouses -- i.e. the financial
    families of sitting legislators, not just the individuals themselves.
  - SEC Form 13F requires any institutional manager with >$100M in US
    equities (including most large family offices) to disclose quarterly
    holdings. This is how you'd track a specific named family office, once
    you know its CIK (SEC filer ID) -- looked up manually at
    https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company=<name>&type=13F,
    not guessed. `FAMILY_OFFICE_CIKS` below starts empty on purpose: don't
    populate it with unverified numbers, look each one up yourself.
  - Sovereign wealth funds tied to ruling families (Gulf states) or the
    state (Norway, Singapore, China) publish annual reports of varying
    transparency; Norway's NBIM/GPFG is the gold standard (full holdings,
    public, annually). These stay on the bundled snapshot as narrative
    context -- refresh manually from each fund's own disclosures.
  - This module will NOT and should not attempt to track private wealth,
    offshore trusts, or anything outside these public regimes -- that would
    cross from "follow public disclosures" into surveillance, is usually
    unreliable/unverifiable, and isn't something this tool does.
  - All of this is inherently lagging (disclosure delays of weeks) and
    covers only publicly-listed securities -- it's a sentiment/context
    signal, not a real-time feed of what anyone is doing right now.

Live sources (both free, keyless, no scraping of the official disclosure
sites themselves):
  - House Stock Watcher (community open-data project mirroring official
    House STOCK Act disclosures): https://housestockwatcher.com
  - Senate Stock Watcher (same, for the Senate): https://senatestockwatcher.com
  - SEC EDGAR (data.sec.gov) for 13F filings, once you've supplied a CIK.
    SEC requires a descriptive User-Agent header identifying the requester.
"""
from __future__ import annotations

from .base import fetch_with_fallback, http_get_json, load_snapshot

HOUSE_STOCK_WATCHER_URL = "https://house-stock-watcher-data.s3-us-west-2.amazonaws.com/data/all_transactions.json"
SENATE_STOCK_WATCHER_URL = "https://senate-stock-watcher-data.s3-us-west-2.amazonaws.com/aggregate/all_transactions.json"

SEC_USER_AGENT = "investment-algo research-tool contact@example.com"  # SEC asks for a real contact; update this before live use

# SEC CIK numbers for tracked family offices, deliberately empty by default.
# Look each one up yourself at:
# https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company=<name>&type=13F
# and add it here as {"Display Name": "0001234567"} before relying on this live.
FAMILY_OFFICE_CIKS: dict[str, str] = {}


def _fetch_congress_transactions() -> list[dict]:
    house = http_get_json(HOUSE_STOCK_WATCHER_URL)
    senate = http_get_json(SENATE_STOCK_WATCHER_URL)
    return list(house) + list(senate)


def _classify_transaction_type(raw_type: str) -> str:
    t = (raw_type or "").lower()
    if "purchase" in t or "buy" in t:
        return "buy"
    if "sale" in t or "sell" in t:
        return "sell"
    return "other"


def get_congress_trade_sentiment(demo: bool = True, lookback_count: int = 500) -> dict:
    """Aggregate net buy/sell sentiment from the most recently disclosed
    House + Senate STOCK Act transactions. `lookback_count` caps how many
    of the most recent records to use (the feeds are large historical
    dumps, not just recent activity).
    """

    def live_fn() -> dict:
        transactions = _fetch_congress_transactions()
        # Both feeds are roughly reverse-chronological; take a slice from
        # the front rather than parsing every possible date format they use.
        recent = transactions[:lookback_count]
        buys = sum(1 for t in recent if _classify_transaction_type(t.get("type") or t.get("transaction_type")) == "buy")
        sells = sum(1 for t in recent if _classify_transaction_type(t.get("type") or t.get("transaction_type")) == "sell")
        total = buys + sells
        if total == 0:
            raise ValueError("no classifiable buy/sell transactions in feed")
        return {
            "congress_net_buy_ratio": round(buys / total, 3),
            "sample_size": total,
        }

    result = fetch_with_fallback(live_fn, ["smart_money", "global"], demo=demo)
    base = dict(load_snapshot()["smart_money"].get("global", {}))
    if result["source"] == "live":
        base.update(result["value"])
    value = base
    value["_source"] = result["source"]
    value["_note"] = result["note"]
    return value


def get_family_office_13f_signal(demo: bool = True) -> dict:
    """Aggregate quarter-over-quarter position change across
    `FAMILY_OFFICE_CIKS`. Returns a neutral/no-data result until you
    populate that dict with verified CIKs -- see module docstring.
    """
    if demo or not FAMILY_OFFICE_CIKS:
        return {
            "tracked_family_offices": list(FAMILY_OFFICE_CIKS.keys()),
            "net_position_change_score": None,
            "_source": "demo" if demo else "no-cik-configured",
            "_note": "no family offices configured, or demo mode -- see FAMILY_OFFICE_CIKS in this module",
        }
    try:
        headers = {"User-Agent": SEC_USER_AGENT}
        changes = []
        for name, cik in FAMILY_OFFICE_CIKS.items():
            padded = cik.zfill(10)
            url = f"https://data.sec.gov/submissions/CIK{padded}.json"
            data = http_get_json(url, headers=headers)
            changes.append({"name": name, "recent_filing": data.get("filings", {}).get("recent", {})})
        return {"tracked_family_offices": changes, "_source": "live", "_note": None}
    except Exception as exc:  # noqa: BLE001
        return {
            "tracked_family_offices": list(FAMILY_OFFICE_CIKS.keys()),
            "net_position_change_score": None,
            "_source": "unavailable",
            "_note": f"live 13F fetch failed ({exc.__class__.__name__}: {exc})",
        }


def get_smart_money(region: str, demo: bool = True) -> dict:
    """Region-level smart-money view: the manually-curated flow narrative
    for this region, blended with the (US-centric) congress trade sentiment
    that applies globally as a lower-confidence spillover signal outside
    the US -- see scoring/signals.py:score_smart_money for how the blend works.
    """
    snapshot = load_snapshot()["smart_money"]
    value = dict(snapshot.get(region, {}))
    value["_source"] = "demo" if demo else "demo-fallback (manually-curated narrative; no live source for this part)"
    value["_note"] = "flow_score and narratives are manually curated -- refresh periodically from public disclosure sources (see module docstring)"
    return value
