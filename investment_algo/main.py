"""CLI entrypoint.

Usage:
    python3 -m investment_algo.main --demo
    python3 -m investment_algo.main --demo --output report.md
    python3 -m investment_algo.main --live --output report.md   # attempts live sources, falls back per-field
    python3 -m investment_algo.main --demo --region NZ --region Australia
"""
from __future__ import annotations

import argparse
import sys
from datetime import date

from . import config
from .report.generate import generate_report
from .scoring.composite import compute_all
from .scoring.signals import compute_region_signals


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Multi-factor macro/alternative-data investment signal dashboard")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--demo", action="store_true", help="use bundled illustrative snapshot only (default)")
    mode.add_argument("--live", action="store_true", help="attempt live data sources, falling back per-field on failure")
    parser.add_argument("--region", action="append", dest="regions", choices=config.REGIONS,
                         help="restrict to one or more regions (default: all)")
    parser.add_argument("--asset-class", action="append", dest="asset_classes", choices=config.ASSET_CLASSES,
                         help="restrict to one or more asset classes (default: all)")
    parser.add_argument("--year", type=int, default=date.today().year, help="year to use for cycle overlays (default: current year)")
    parser.add_argument("--output", type=str, default=None, help="write the Markdown report to this path (default: print to stdout)")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    demo = not args.live
    regions = args.regions or config.REGIONS
    asset_classes = args.asset_classes or config.ASSET_CLASSES

    signals_by_region = {region: compute_region_signals(region, args.year, demo) for region in regions}
    composite_results = compute_all(regions, asset_classes, signals_by_region)
    report = generate_report(signals_by_region, composite_results, args.year, demo)

    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(report)
        print(f"Report written to {args.output}", file=sys.stderr)
    else:
        print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
