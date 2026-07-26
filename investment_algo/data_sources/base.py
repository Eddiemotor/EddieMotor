"""Shared plumbing for data sources: a uniform fetch-with-fallback pattern so
every source behaves the same way when the network is unavailable, an API
key is missing, or an upstream endpoint changes shape.

Design intent: every function in the sibling modules (markets.py,
economic.py, ...) should genuinely attempt a live HTTP call against a real,
documented endpoint. If that call fails for any reason, it falls back to the
bundled illustrative snapshot so the rest of the pipeline still runs. Callers
always know which happened via the `source` field on the returned dict.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Callable

import requests

SAMPLE_DATA_PATH = Path(__file__).resolve().parent.parent / "sample_data" / "snapshot.json"

REQUEST_TIMEOUT_SECONDS = 8

_snapshot_cache: dict | None = None


def load_snapshot() -> dict:
    """Load the bundled illustrative snapshot used as an offline fallback."""
    global _snapshot_cache
    if _snapshot_cache is None:
        with open(SAMPLE_DATA_PATH, "r", encoding="utf-8") as f:
            _snapshot_cache = json.load(f)
    return _snapshot_cache


def fetch_with_fallback(
    live_fn: Callable[[], Any],
    fallback_path: list[str],
    demo: bool,
) -> dict:
    """Run `live_fn` unless `demo` is True. On any exception (network error,
    missing API key, unexpected response shape), fall back to the value
    found by walking `fallback_path` through the bundled snapshot.

    Returns a dict: {"value": ..., "source": "live"|"demo-fallback", "note": str|None}
    """
    if not demo:
        try:
            value = live_fn()
            return {"value": value, "source": "live", "note": None}
        except Exception as exc:  # noqa: BLE001 - deliberately broad, this is a resilience boundary
            fallback = _walk(load_snapshot(), fallback_path)
            return {
                "value": fallback,
                "source": "demo-fallback",
                "note": f"live fetch failed ({exc.__class__.__name__}: {exc}); using illustrative snapshot",
            }
    fallback = _walk(load_snapshot(), fallback_path)
    return {"value": fallback, "source": "demo", "note": "demo mode: illustrative snapshot, not live data"}


def _walk(data: dict, path: list[str]) -> Any:
    node = data
    for key in path:
        node = node[key]
    return node


def get_env(name: str) -> str | None:
    return os.environ.get(name)


def http_get_json(url: str, params: dict | None = None, headers: dict | None = None) -> Any:
    resp = requests.get(url, params=params, headers=headers, timeout=REQUEST_TIMEOUT_SECONDS)
    resp.raise_for_status()
    return resp.json()
