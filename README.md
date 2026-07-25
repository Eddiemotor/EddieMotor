# ReserveWatch

Global oil supply & strategic stockpile risk monitor. Tracks 20 major
economies' oil reserves against their own trailing norm, bands each 1
(Low)–5 (Severe), and rolls the result into a demand-weighted composite
score with a crisis classification — then compares that score against real
credit-market stress data to see whether the two actually move together.

Live at: `https://<your-org>.github.io/<repo>/` once GitHub Pages is enabled
(see below).

## How it's built

```
scripts/fetch-eia.js       → EIA API v2: US weekly commercial + SPR crude stocks
scripts/fetch-eurostat.js  → Eurostat: DE/FR/IT/ES/NL official monthly stock levels
scripts/fetch-jodi.js      → JODI-Oil World Database: remaining countries' closing stocks (+ fallback for the 5 above)
scripts/fetch-credit.js    → FRED: energy high-yield credit spread + a financial stress index
scripts/build-data.js      → merges all four into public/data/reserve-data.json
public/                    → static frontend that reads that one JSON file
```

`public/data/reserve-data.json` is a committed, static file — the frontend
never calls EIA, Eurostat, JODI, or FRED directly (browsers can't hold an
API key safely, and JODI's CSV isn't CORS-enabled anyway). A GitHub Action
re-runs the fetch pipeline on a schedule and commits the refreshed file.

All risk-band and composite-score logic lives in `scripts/lib/risk-model.js`
and runs once, server-side, in `build-data.js`. The frontend (`public/app.js`)
only renders precomputed numbers — it duplicates nothing.

## Data sources

- **United States** — [EIA Open Data API](https://www.eia.gov/opendata/)
  (free). Commercial crude stocks + Strategic Petroleum Reserve, weekly,
  going back decades.
- **Germany, France, Italy, Spain, Netherlands** — [Eurostat
  `nrg_stk_oilm`](https://ec.europa.eu/eurostat/web/energy/database) (free,
  no key). Official monthly oil stock levels reported directly by those
  governments to the EU's statistics office — the highest-quality source on
  the board where it's available. Falls back to that country's JODI figure
  if a given run's Eurostat fetch misses it.
- **Everyone else (14 countries)** — [JODI-Oil World
  Database](https://www.jodidata.org/oil/) (free, no key). Monthly closing
  stocks, ~90 countries, back to 2002. This is the free substitute for
  IEA's member-country stock data, which sits behind a paid Data Services
  subscription.

A country with no usable data for a given run is shown as **"No data"** in
the UI, not silently filled in with a guess — see `dataQuality` in the
generated JSON and the footer's missing-countries note. Each country card
also shows which source actually backed its number that run (e.g. "JODI
(Eurostat fallback)").

**One limit no data source fixes:** China does not publicly disclose its
strategic reserve levels — that's classified government policy, not a data-
access gap. Its figure here is JODI's market estimate, not an official
number; the in-app profile text says so.

### Credit-market comparison

- **[FRED](https://fred.stlouisfed.org/)** (Federal Reserve Bank of St.
  Louis, free, no key cost). Two series, discovered by keyword search rather
  than hardcoded IDs (see verification gap below): an energy-sector
  high-yield credit spread, and a broad financial stress index.

This is deliberately kept **separate from the risk score** — it doesn't
change any country's band or the composite classification. It's rendered as
a second chart in the "Financial-market linkage" section: both the
composite score and the financial stress index are indexed to standard
deviations from their own 20-year mean (never a dual-axis chart) so they're
visually comparable despite being on unrelated scales, plus the actual
Pearson correlation coefficients. With ~20 annual data points this is a
small sample — read it as "these moved together historically," not a
validated predictive or causal relationship. The in-app disclaimer says the
same thing.

## ⚠️ Known verification gap

The sandbox this project was built in has no network access to
`api.eia.gov`, `jodidata.org`, `ec.europa.eu`, or `api.stlouisfed.org`
(blocked by egress policy — confirmed on two separately-isolated sessions,
so it's the platform's policy, not a one-off), so `scripts/lib/eia-client.js`,
`scripts/lib/jodi-client.js`, `scripts/lib/eurostat-client.js`, and
`scripts/lib/fred-client.js` were written from each API's published
documentation/conventions but **could not be exercised against the live
services before being committed**. All four fail loudly with diagnostic
output (the actual API response, the header/dimension/candidate list it
saw, etc.) rather than silently producing wrong numbers if a route, facet,
column, or series-ID guess is off — see the comments at the top of each
file. The Eurostat and FRED clients are the least likely to be wrong: both
*search or introspect* the API for the right identifier by keyword at
runtime rather than hardcoding one from memory (Eurostat via its
self-describing dimension metadata; FRED via `series/search`) — only the
keyword-matching logic is a guess, and it fails loud with the full
candidate list when it can't pick confidently.

The first `workflow_dispatch` run of `.github/workflows/refresh-data.yml`
(from a real GitHub Actions runner, which does have normal internet access)
is the real test — but note that GitHub only lets you manually dispatch a
workflow that already exists on the repo's **default branch**, so this
can't be triggered until this branch is merged (or the workflow file is
otherwise on `main`). If a fetch fails, the job log will point at exactly
which step and why — most likely fixes:

- **EIA**: set `EIA_STOCKS_ROUTE` if the route path guess
  (`petroleum/stoc/wstk`) is wrong — check the [API
  browser](https://www.eia.gov/opendata/browser/petroleum/stoc/wstk).
- **JODI**: set `JODI_CSV_URL` to the real bulk CSV link from the [download
  page](https://www.jodidata.org/oil/database/data-downloads.aspx) — the
  default in `jodi-client.js` is a best guess.
- **Eurostat**: failures here are self-diagnosing — the error message lists
  every candidate category code and label it saw for whichever dimension it
  couldn't confidently resolve. Adjust the keyword groups in
  `eurostat-client.js`'s `pickCategory()` calls accordingly.
- **FRED**: same pattern — the error lists every candidate series `id` +
  `title` from the search. Adjust the keyword groups in `fetch-credit.js`,
  or set `FRED_ENERGY_HY_SERIES_ID` / `FRED_STRESS_SERIES_ID` directly to
  skip search entirely.

## Setup

### 1. Get an EIA API key (free)

Register at <https://www.eia.gov/opendata/register.php> — instant, no cost.

### 2. Add repo secrets

Repo → Settings → Secrets and variables → Actions → New repository secret:

- `EIA_API_KEY` — from step 1
- `JODI_CSV_URL` — optional; only needed if the default guess in
  `scripts/lib/jodi-client.js` turns out to be wrong (see above)
- `FRED_API_KEY` — free, from <https://fred.stlouisfed.org/docs/api/api_key.html>.
  Optional: without it, the credit-market comparison section just doesn't
  appear rather than breaking anything else.
- Eurostat needs no key or secret — it's fully open.

### 3. Enable GitHub Pages

Repo → Settings → Pages → Source: **GitHub Actions**. One-time step;
`.github/workflows/deploy-pages.yml` handles the rest.

### 4. Run it

Locally:

```
cp .env.example .env   # fill in EIA_API_KEY (and FRED_API_KEY for the credit overlay)
npm run fetch-data      # fetch:eia + fetch:jodi + fetch:eurostat + fetch:credit + build:data
npm run serve            # http://localhost:8080
```

Or trigger `Refresh reserve data` from the Actions tab (`workflow_dispatch`)
to run it on GitHub's infrastructure instead.

## Methodology

See the in-app footer for the full writeup. Short version: each country's
reserve ratio is `current stock ÷ mean of all available real data for that
country`, banded at 85/65/35/20%. The composite score weights each
country's band by its approximate share of global oil demand. "Crisis
Territory" triggers if the composite crosses 3.5, or if two or more
systemically-important economies (G7 + China) are independently at High
(4/5) or worse — deliberately not a claim that any single country's
stockpile level causes a financial crisis on its own.

The credit-market comparison (composite score vs. FRED's financial stress
index, both z-scored) is a separate overlay, not an input to the score
above — see "Credit-market comparison" under Data sources.
