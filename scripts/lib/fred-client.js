// Minimal client for the Federal Reserve Bank of St. Louis's FRED API —
// https://fred.stlouisfed.org/docs/api/fred/ — used here for real
// credit-market indicators to overlay against the oil-reserve risk score.
//
// IMPORTANT — same caveat as the other clients in this directory: this
// sandbox has no network access to api.stlouisfed.org, so this was written
// from FRED's published API docs but not exercised against the live
// service. Rather than hardcode the two series IDs this app wants (an
// energy-sector high-yield credit spread, and a broad financial stress
// index) from memory — which is exactly the kind of "looks right but
// unverified" guess that caused a real bug in the heatmap earlier in this
// project — this client *searches* FRED by keyword and picks the series
// whose title matches, the same discovery-over-guessing approach used in
// eia-client.js and eurostat-client.js. FRED_ENERGY_HY_SERIES_ID /
// FRED_STRESS_SERIES_ID env vars bypass search entirely if the discovered
// pick is ever wrong.

const FRED_BASE = "https://api.stlouisfed.org/fred";

function buildUrl(path, params, apiKey) {
  const url = new URL(`${FRED_BASE}/${path}`);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("api_key", apiKey);
  for (const [key, value] of Object.entries(params)) {
    if (value != null) url.searchParams.set(key, value);
  }
  return url;
}

async function fredGet(path, params, apiKey) {
  const url = buildUrl(path, params, apiKey);
  const res = await fetch(url);
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`FRED API returned non-JSON (status ${res.status}) for ${path}: ${text.slice(0, 300)}`);
  }
  if (!res.ok) {
    throw new Error(`FRED API error (status ${res.status}) for ${path}: ${body?.error_message || JSON.stringify(body).slice(0, 300)}`);
  }
  return body;
}

function textIncludesAll(text, terms) {
  const lower = (text || "").toLowerCase();
  return terms.every((t) => lower.includes(t));
}

/**
 * Searches FRED for a series and picks the best match by trying keyword
 * groups in priority order (first group with exactly one match wins).
 * Throws with the full candidate list if nothing resolves confidently.
 */
async function discoverSeries(apiKey, searchText, keywordGroups, label) {
  const body = await fredGet("series/search", { search_text: searchText, limit: 50 }, apiKey);
  const candidates = body?.seriess || [];
  if (!candidates.length) {
    throw new Error(`FRED search for "${searchText}" (${label}) returned zero series.`);
  }

  for (const group of keywordGroups) {
    const matches = candidates.filter((s) => textIncludesAll(s.title, group));
    if (matches.length === 1) return matches[0];
  }

  throw new Error(
    `FRED discovery for ${label}: couldn't confidently pick one series from the search for "${searchText}". ` +
    `Candidates: ${JSON.stringify(candidates.map((s) => ({ id: s.id, title: s.title })), null, 2)}. ` +
    `Set an override env var (see fetch-credit.js) once you can see the real candidate list.`
  );
}

/**
 * Fetches all observations for a FRED series, filtering out "." (no data)
 * points. Returns { id, title, units, observations: [{period, value}] }.
 */
async function fetchSeriesObservations(apiKey, seriesId, { start, end }, meta) {
  const body = await fredGet("series/observations", {
    series_id: seriesId,
    observation_start: start,
    observation_end: end
  }, apiKey);

  const observations = (body?.observations || [])
    .map((o) => ({ period: o.date, value: Number(o.value) }))
    .filter((o) => Number.isFinite(o.value));

  if (!observations.length) {
    throw new Error(`FRED series ${seriesId} (${meta?.title || ""}) returned zero usable observations for ${start}..${end}.`);
  }

  return { id: seriesId, title: meta?.title || seriesId, units: meta?.units || null, observations };
}

export { discoverSeries, fetchSeriesObservations };
