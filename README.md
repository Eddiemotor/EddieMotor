# ReserveWatch

Global oil supply & strategic stockpile risk monitor. Tracks 20 major
economies' oil reserves against their own trailing norm, bands each 1
(Low)–5 (Severe), and rolls the result into a demand-weighted composite
score with a crisis classification.

Live at: `https://<your-org>.github.io/<repo>/` once GitHub Pages is enabled
(see below).

## How it's built

```
scripts/fetch-eia.js   → EIA API v2: US weekly commercial + SPR crude stocks
scripts/fetch-jodi.js  → JODI-Oil World Database: 19 other countries' closing stocks
scripts/build-data.js  → merges both into public/data/reserve-data.json
public/                → static frontend that reads that one JSON file
```

`public/data/reserve-data.json` is a committed, static file — the frontend
never calls EIA or JODI directly (browsers can't hold an API key safely, and
JODI's CSV isn't CORS-enabled anyway). A GitHub Action re-runs the fetch
pipeline on a schedule and commits the refreshed file.

All risk-band and composite-score logic lives in `scripts/lib/risk-model.js`
and runs once, server-side, in `build-data.js`. The frontend (`public/app.js`)
only renders precomputed numbers — it duplicates nothing.

## Data sources

- **United States** — [EIA Open Data API](https://www.eia.gov/opendata/)
  (free). Commercial crude stocks + Strategic Petroleum Reserve, weekly,
  going back decades.
- **Everyone else (19 countries)** — [JODI-Oil World
  Database](https://www.jodidata.org/oil/) (free, no key). Monthly closing
  stocks, ~90 countries, back to 2002. This is the free substitute for
  IEA's member-country stock data, which sits behind a paid Data Services
  subscription — see `AGENTS.md`-style note below if you have IEA access and
  want to swap it in instead.

A country with no usable data for a given run is shown as **"No data"** in
the UI, not silently filled in with a guess — see `dataQuality` in the
generated JSON and the footer's missing-countries note.

## ⚠️ Known verification gap

The sandbox this project was built in has no network access to
`api.eia.gov` or `jodidata.org` (blocked by egress policy), so
`scripts/lib/eia-client.js` and `scripts/lib/jodi-client.js` were written
from each API's published documentation/conventions but **could not be
exercised against the live services before being committed**. Both fail
loudly with diagnostic output (the actual API response, the header row it
saw, etc.) rather than silently producing wrong numbers if a route, facet
name, or CSV column guess is off — see the comments at the top of each file.

The first `workflow_dispatch` run of `.github/workflows/refresh-data.yml`
(from a real GitHub Actions runner, which does have normal internet access)
is the real test. If it fails, the job log will point at exactly which step
and why — most likely fixes:

- **EIA**: set `EIA_STOCKS_ROUTE` if the route path guess
  (`petroleum/stoc/wstk`) is wrong — check the [API
  browser](https://www.eia.gov/opendata/browser/petroleum/stoc/wstk).
- **JODI**: set `JODI_CSV_URL` to the real bulk CSV link from the [download
  page](https://www.jodidata.org/oil/database/data-downloads.aspx) — the
  default in `jodi-client.js` is a best guess.

## Setup

### 1. Get an EIA API key (free)

Register at <https://www.eia.gov/opendata/register.php> — instant, no cost.

### 2. Add repo secrets

Repo → Settings → Secrets and variables → Actions → New repository secret:

- `EIA_API_KEY` — from step 1
- `JODI_CSV_URL` — optional; only needed if the default guess in
  `scripts/lib/jodi-client.js` turns out to be wrong (see above)

### 3. Enable GitHub Pages

Repo → Settings → Pages → Source: **GitHub Actions**. One-time step;
`.github/workflows/deploy-pages.yml` handles the rest.

### 4. Run it

Locally:

```
cp .env.example .env   # fill in EIA_API_KEY
npm run fetch-data      # fetch:eia + fetch:jodi + build:data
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
