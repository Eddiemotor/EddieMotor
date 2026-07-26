# Investment Signal Dashboard

A transparent, rules-based multi-factor tool that turns macro, financial-market,
liquidity, geopolitical, climate, demographic, historical-cycle, and
"alternative" (non-mainstream) data into region x asset-class allocation
tilts -- for New Zealand and overseas -- with a full written rationale for
every number it produces.

## What this is not

**This is not a predictive model and not financial advice.** No algorithm,
however comprehensive, can reliably forecast markets. What this *does* give
you is a structured, repeatable, fully-explainable way to combine a lot of
inputs you'd otherwise have to juggle in your head -- with every score
traceable back to a plain-English reason. Treat the output as one input into
your own research and, for anything material, professional financial advice.
Nothing here constitutes personalised financial advice under NZ or any other
jurisdiction's regulations.

## Quick start

```bash
pip install -r requirements.txt

# Offline demo using bundled illustrative data (no network / API keys needed)
python3 -m investment_algo.main --demo

# Save the report to a file
python3 -m investment_algo.main --demo --output report.md

# Attempt live data sources (falls back per-field on failure)
python3 -m investment_algo.main --live --output report.md

# Filter to specific regions/asset classes
python3 -m investment_algo.main --demo --region NZ --region Australia --asset-class Equities

# Run the test suite
python3 -m unittest discover -s tests
```

## Architecture

```
investment_algo/
  config.py             regions, asset classes, category weights, asset-class relevance matrix
  data_sources/           one module per data category; each tries a real live
                           endpoint (where one exists, free/keyless or otherwise)
                           and falls back to sample_data/snapshot.json on failure
  cycles/                  historical-cycle models: debt supercycle, Kondratiev
                             long wave, demographic dividend, great-power trajectory
  scoring/                   turns raw data into -2..+2 category scores, then
                               combines them per (region, asset class)
  report/                     renders everything to a Markdown dashboard
  sample_data/snapshot.json     bundled illustrative offline dataset
  main.py                        CLI entrypoint
tests/                            unit tests for the scoring math and cycle models
```

### The pipeline

1. **Data sources** (`data_sources/*.py`) fetch raw indicators per category
   per region. Every source follows the same pattern
   (`data_sources/base.py:fetch_with_fallback`): attempt a live call, and on
   any failure (no network, no API key, endpoint changed) fall back to the
   bundled snapshot, tagging the result with where it came from.
2. **Signals** (`scoring/signals.py`) turn each category's raw numbers into a
   single score from -2 (bearish / risk-off) to +2 (bullish / risk-on),
   using simple, documented heuristics -- e.g. macro combines GDP growth,
   inflation deviation from target, and unemployment; markets combines yield
   curve slope, momentum, credit spreads, and valuation percentile.
3. **Cycles** (`cycles/*.py`) layer historical-cycle context on top: a
   Dalio-style debt-cycle stage classifier, a Kondratiev long-wave season
   estimator, a demographic-dividend score, and a great-power/national
   trajectory score.
4. **Composite** (`scoring/composite.py`) combines the 9 category scores into
   a single score per (region, asset class), weighted by
   `config.CATEGORY_BASE_WEIGHT x config.ASSET_CLASS_RELEVANCE`. Relevance
   can be *negative* -- e.g. gold's relevance to "geopolitical" and
   "debt_cycle" is negative because gold tends to do well when those
   readings are *bad* (flight to safety), unlike growth assets.
5. **Report** (`report/generate.py`) renders a dedicated "follow the money"
   section, an allocation tilt matrix, a per-region breakdown with every
   contributing factor and its rationale, and an NZ-specific deep dive.

## Signal categories and what feeds them

| Category | What it captures | Example inputs |
|---|---|---|
| `macro` | Growth/inflation/employment backdrop | GDP growth, CPI inflation, unemployment |
| `markets` | Financial-market pricing & positioning | Yield curve slope, equity momentum, credit spreads, valuation percentile |
| `liquidity` | Money & credit conditions | M2 growth, real policy rate, central bank stance |
| `debt_cycle` | Where we are in the short/long debt cycle | Private debt/GDP, credit growth, household debt service ratio |
| `kondratiev` | Long-wave (~50-60yr) "season" | Contested/non-mainstream; low default weight |
| `demographics_empire` | Demographic dividend + national/great-power trajectory | Working-age population share, dependency ratio trend, an 8-measure Dalio-style power score |
| `geopolitical` | Conflict & geopolitical risk | Geopolitical risk index, conflict intensity trend, trade-restriction count |
| `climate` | Weather/climate relevant to commodities & agriculture | Drought anomaly, growing-season outlook, extreme-weather event count, ENSO state |
| `alternative` | Non-mainstream leading indicators | Baltic Dry Index, semiconductor billings, electricity demand, GDT dairy auction prices, copper/gold ratio, container freight rates |
| `smart_money` | "Follow the money" -- political-family and family-office/SWF positioning | US Congress STOCK Act disclosed trades (incl. spouses), SEC 13F family-office filings, sovereign wealth fund narratives |

Weights live in `config.CATEGORY_BASE_WEIGHT` and default to: macro 17%,
markets 17%, liquidity 13%, debt_cycle 13%, demographics_empire 9%,
geopolitical 9%, smart_money 8%, climate 5%, alternative 5%, kondratiev 4%.
**These are starting opinions, not calibrated constants** -- revisit them
periodically.

## Follow the money: political families & family offices

You asked for a feature that tracks where powerful families and heads-of-state
families invest. Built the way this actually can be done responsibly: **only
from public, legally-mandated disclosure regimes**, never from tracking
anyone's private finances.

- **US Congress (STOCK Act)**: members of Congress *and their spouses* must
  disclose securities transactions within 30-45 days. `data_sources/smart_money.py`
  pulls this live and keyless from House Stock Watcher / Senate Stock Watcher
  (open-data mirrors of the official disclosures) and computes a net buy/sell
  ratio from the most recent filings. This is the most complete
  "politically-connected family money" dataset that exists in machine-readable
  form -- and it's US-specific, so it's applied at full weight to the United
  States and as a damped ("spillover") signal elsewhere.
- **Family offices (SEC 13F)**: any institutional manager with >$100M in US
  equities, including most large family offices, must file quarterly holdings
  with the SEC. `FAMILY_OFFICE_CIKS` in `data_sources/smart_money.py` is
  **empty by default on purpose** -- populate it yourself with CIKs you've
  verified at SEC EDGAR (instructions in the module) before relying on this
  part; the code refuses to fabricate or guess filer IDs.
- **Sovereign wealth funds**: a proxy for ruling-family/state capital
  (especially in the Gulf, where SWFs are closely tied to the ruling family)
  and state capital elsewhere (Norway's NBIM/GPFG, Singapore's GIC/Temasek,
  China's CIC). No uniform live API exists, so this stays as a manually
  curated per-region narrative in `sample_data/snapshot.json` -- refresh it
  from each fund's own annual disclosures.
- **What this deliberately does NOT do**: track private wealth, offshore
  trusts, or anything outside the disclosure regimes above. That would be
  unverifiable, likely inaccurate, and cross into surveillance of individuals
  rather than "follow the public record" -- not something this tool does.
- **Disclosure lag**: STOCK Act filings run 30-45 days behind actual trades.
  Treat this whole category as a lagging sentiment signal, not a real-time feed.

## Historical cycle models

- **Debt supercycle** (`cycles/debt_cycle.py`): a rules engine loosely
  following Ray Dalio's *Principles for Navigating Big Debt Crises* /
  *Big Debt Cycles* -- classifies the current stage (early expansion,
  mid-cycle, late-cycle overheating, deleveraging/crisis risk, financial
  repression) from debt/GDP, credit growth, debt service ratio, yield curve
  shape, and real rates.
- **Kondratiev long wave** (`cycles/kondratiev.py`): a ~54-year "season"
  model (Spring/Summer/Autumn/Winter) anchored on historically-cited troughs.
  **Explicitly non-mainstream/contested** -- included because you asked for
  non-mainstream indicators, but weighted at only 5% by default for exactly
  that reason.
- **Demographic dividend** (`cycles/demographic.py`): the mainstream,
  well-evidenced part -- a rising working-age population share relative to
  dependents supports growth and asset demand over 10-20 year horizons. Also
  includes an optional, clearly-caveated Strauss-Howe "generational turning"
  overlay (another contested framework), kept to informational-only status.
- **Great-power / national trajectory** ("empire cycle",
  `cycles/empire_cycle.py`): an 8-measure score (reserve-currency status,
  innovation/tech, military strength, trade share, financial-centre
  strength, education, cost-competitiveness, debt trajectory) loosely
  modelled on Dalio's *The Changing World Order*, blending current level
  with direction of travel. For small open economies like NZ and Australia
  this is really tracking institutional quality, competitiveness, and
  exposure to larger trading partners rather than literal "empire" status.

## Data sources: live vs. bundled

| Module | Live source | Requires key? |
|---|---|---|
| `data_sources/economic.py` | World Bank Open Data API | No |
| `data_sources/demographics.py` | World Bank Open Data API | No |
| `data_sources/money_flow.py` (FX) | Frankfurter.app (ECB rates) | No |
| `data_sources/money_flow.py` (M2, US only) | FRED | Yes -- `FRED_API_KEY` |
| `data_sources/markets.py` (yield curve, US only) | FRED | Yes -- `FRED_API_KEY` |
| `data_sources/weather_climate.py` | Open-Meteo | No |
| `data_sources/geopolitical.py` | ACLED | Yes -- `ACLED_API_KEY` + `ACLED_EMAIL` |
| `data_sources/alternative.py` | none wired up yet | n/a -- see module docstring |
| `data_sources/debt.py`, `data_sources/empire.py` | none (slow-moving, manually curated) | n/a |
| `data_sources/smart_money.py` (Congress STOCK Act sentiment) | House/Senate Stock Watcher (open data) | No |
| `data_sources/smart_money.py` (family-office 13F) | SEC EDGAR | No key, but requires you to supply verified CIKs -- see `FAMILY_OFFICE_CIKS` |
| `data_sources/smart_money.py` (SWF/family narratives) | none (manually curated) | n/a |

Get a free FRED key at https://fred.stlouisfed.org/docs/api/api_key.html and
a free ACLED key at https://acleddata.com/register/, then:

```bash
export FRED_API_KEY=...
export ACLED_API_KEY=...
export ACLED_EMAIL=you@example.com
python3 -m investment_algo.main --live --output report.md
```

Every source that isn't wired up to a live feed says so in its module
docstring along with where to get the real data (BIS for private-sector
credit, Global Dairy Trade for NZ dairy prices, the Baltic Exchange for
freight rates, SIPRI/WIPO/WTO for the great-power measures, etc.) -- refresh
`sample_data/snapshot.json` from those periodically if you want the
non-live categories to carry real signal rather than illustrative
placeholders.

## Extending it

- **Add a region**: add it to `config.REGIONS`, add an entry to every section
  of `sample_data/snapshot.json`, and add a country-code mapping in
  `data_sources/economic.py` / `demographics.py` if a World Bank live pull
  should cover it.
- **Add an asset class**: add it to `config.ASSET_CLASSES` and a relevance
  row to `config.ASSET_CLASS_RELEVANCE` (remember: negative relevance means
  "this asset benefits from the *opposite* of this category's growth/risk-on
  reading").
- **Change how a category is scored**: edit the relevant `score_*` function
  in `scoring/signals.py` -- each one is short, self-contained, and returns
  its own rationale strings.
- **Wire up a new live source**: follow the pattern in
  `data_sources/economic.py` (call `fetch_with_fallback` with a `live_fn`
  and the path into `sample_data/snapshot.json` to fall back to).

## Limitations (read before relying on this for real decisions)

- Category and asset-class weights are hand-picked starting points, not
  backtested or statistically fitted.
- Most live integrations only cover a subset of regions/fields today; the
  rest use the bundled illustrative snapshot until you refresh it or wire up
  a live source.
- The Kondratiev-wave and Strauss-Howe generational overlays are
  non-mainstream, contested frameworks with weak empirical support --
  they're included because you explicitly asked for non-mainstream
  indicators, and are deliberately weighted low.
- The great-power/"empire cycle" scores are subjective, slow-moving
  judgement calls that need periodic manual review, not a live feed.
- This tool has no knowledge of your personal financial situation, risk
  tolerance, time horizon, or tax position (NZ or otherwise) -- it produces
  generic regional/asset-class tilts, not personal advice.
