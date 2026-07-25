# ReserveWatch

Global oil supply & strategic stockpile risk monitor. Tracks 20 major
economies' oil reserves against their own trailing norm, bands each 1
(Low)–5 (Severe), and rolls the result into a demand-weighted composite
score with a crisis classification.

Live at: `https://<your-org>.github.io/<repo>/` once GitHub Pages is enabled
(see below).

## How it's built

```
scripts/fetch-eia.js       → EIA API v2: US weekly commercial + SPR crude stocks
scripts/fetch-eurostat.js  → Eurostat: DE/FR/IT/ES/NL official monthly stock levels
scripts/fetch-jodi.js      → JODI-Oil World Database: remaining countries' closing stocks (+ fallback for the 5 above)
scripts/build-data.js      → merges all three into public/data/reserve-data.json
public/                    → static frontend that reads that one JSON file
```

`public/data/reserve-data.json` is a committed, static file — the frontend
never calls EIA, Eurostat, or JODI directly (browsers can't hold an API key
safely, and JODI's CSV isn't CORS-enabled anyway). A GitHub Action re-runs
the fetch pipeline on a schedule and commits the refreshed file.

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

## ⚠️ Known verification gap

The sandbox this project was built in has no network access to
`api.eia.gov`, `jodidata.org`, or `ec.europa.eu` (blocked by egress
policy — confirmed on two separately-isolated sessions, so it's the
platform's policy, not a one-off), so `scripts/lib/eia-client.js`,
`scripts/lib/jodi-client.js`, and `scripts/lib/eurostat-client.js` were
written from each API's published documentation/conventions but **could
not be exercised against the live services before being committed**. All
three fail loudly with diagnostic output (the actual API response, the
header/dimension list it saw, etc.) rather than silently producing wrong
numbers if a route, facet, or column guess is off — see the comments at the
top of each file. The Eurostat client is the least likely to be wrong: it
implements the open JSON-stat 2.0 spec generically rather than guessing
Eurostat-specific shortcuts, and only the category-code choices (e.g. which
code means "crude oil") are guessed, discovered fresh from the API's own
labels on every run.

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

## Setup

### 1. Get an EIA API key (free)

Register at <https://www.eia.gov/opendata/register.php> — instant, no cost.

### 2. Add repo secrets

Repo → Settings → Secrets and variables → Actions → New repository secret:

- `EIA_API_KEY` — from step 1
- `JODI_CSV_URL` — optional; only needed if the default guess in
  `scripts/lib/jodi-client.js` turns out to be wrong (see above)
- Eurostat needs no key or secret — it's fully open.

### 3. Enable GitHub Pages

Repo → Settings → Pages → Source: **GitHub Actions**. One-time step;
`.github/workflows/deploy-pages.yml` handles the rest.

### 4. Run it

Locally:

```
cp .env.example .env   # fill in EIA_API_KEY
npm run fetch-data      # fetch:eia + fetch:jodi + fetch:eurostat + build:data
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
