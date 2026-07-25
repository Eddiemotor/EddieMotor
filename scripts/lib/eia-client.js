// Minimal client for the EIA (U.S. Energy Information Administration) Open
// Data API v2 — https://www.eia.gov/opendata/documentation.php
//
// IMPORTANT — read before "fixing" a failure here:
// This project's dev sandbox has no network access to api.eia.gov (blocked
// by the session's egress policy), so this client was written from EIA's
// published API v2 conventions and could not be exercised against the live
// API before being committed. It is deliberately self-discovering rather
// than hard-coding facet IDs, specifically so a wrong guess about the exact
// route/facet layout surfaces as a clear error instead of silently wrong
// numbers. If it fails, the error message tells you which step failed and
// what the API actually returned — start there, and cross-check against the
// interactive browser at https://www.eia.gov/opendata/browser/petroleum/stoc/wstk
//
// v2 API shape: every route responds to a bare GET with metadata describing
// itself (child routes or, for a data route, its available facets/frequency).
// A leaf data route's `/data/` sub-path accepts frequency, data[], facets,
// start, end, sort, offset, length, api_key.

const EIA_BASE = "https://api.eia.gov/v2";
const STOCKS_ROUTE = process.env.EIA_STOCKS_ROUTE || "petroleum/stoc/wstk";

function buildUrl(path, params) {
  const url = new URL(`${EIA_BASE}/${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const v of value) url.searchParams.append(key, v);
    } else if (value != null) {
      url.searchParams.set(key, value);
    }
  }
  return url;
}

async function eiaGet(apiKey, path, params = {}) {
  const url = buildUrl(path, { ...params, api_key: apiKey });
  const res = await fetch(url);
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`EIA API returned non-JSON (status ${res.status}) for ${path}: ${text.slice(0, 300)}`);
  }
  if (!res.ok) {
    const msg = body?.error || body?.message || JSON.stringify(body);
    throw new Error(`EIA API error (status ${res.status}) for ${path}: ${msg}`);
  }
  return body;
}

function textIncludesAll(text, terms) {
  const lower = text.toLowerCase();
  return terms.every((t) => lower.includes(t));
}

async function discoverFacetValues(apiKey, route, facetId) {
  const body = await eiaGet(apiKey, `${route}/facet/${facetId}/`);
  return body?.response?.facets || [];
}

function pickOne(values, mustIncludeAll, context) {
  const matches = values.filter((v) => textIncludesAll(v.name || v.id || "", mustIncludeAll));
  if (matches.length === 1) return matches[0];
  throw new Error(
    `EIA facet discovery for ${context}: expected exactly one match for [${mustIncludeAll.join(", ")}], found ${matches.length}. ` +
    `Candidates seen: ${JSON.stringify(values.slice(0, 30))}. ` +
    "Set EIA_STOCKS_ROUTE or adjust scripts/lib/eia-client.js once you can see the real facet list."
  );
}

/**
 * Fetches weekly U.S. crude oil stocks (commercial and SPR, separately) for
 * the given date range. Returns
 *   { commercial: [{period, value}], spr: [{period, value}] }
 * where value is in thousand barrels and period is an ISO date string.
 */
export async function fetchUSCrudeStocks(apiKey, { start, end }) {
  if (!apiKey) throw new Error("EIA_API_KEY is not set. Get a free key at https://www.eia.gov/opendata/register.php");

  const meta = await eiaGet(apiKey, `${STOCKS_ROUTE}/`);
  const facets = meta?.response?.facets || [];
  const facetIds = facets.map((f) => f.id);

  let seriesFilters; // { facetKey: value } pairs to identify commercial vs SPR

  if (facetIds.includes("series")) {
    const values = await discoverFacetValues(apiKey, STOCKS_ROUTE, "series");
    const commercial = pickOne(values, ["ending stocks", "excluding spr", "crude oil"], "commercial series");
    const spr = pickOne(values, ["ending stocks", "spr", "crude oil"], "SPR series");
    seriesFilters = { facetKey: "series", commercial: commercial.id, spr: spr.id };
  } else if (facetIds.includes("product") && facetIds.includes("process")) {
    const products = await discoverFacetValues(apiKey, STOCKS_ROUTE, "product");
    const processes = await discoverFacetValues(apiKey, STOCKS_ROUTE, "process");
    const crude = pickOne(products, ["crude oil"], "crude oil product");
    const commercialProc = pickOne(processes, ["ending stocks"], "commercial process")
      || processes.find((p) => textIncludesAll(p.name, ["ending stocks"]) && !textIncludesAll(p.name, ["spr"]));
    const sprProc = pickOne(processes, ["spr"], "SPR process");
    seriesFilters = {
      facetKey: "product+process",
      product: crude.id,
      commercialProcess: commercialProc.id,
      sprProcess: sprProc.id
    };
  } else {
    throw new Error(
      `EIA route ${STOCKS_ROUTE} has neither a 'series' facet nor 'product'+'process' facets (found: ${facetIds.join(", ")}). ` +
      "This client doesn't know how to filter it — inspect the route in the API browser and update eia-client.js."
    );
  }

  let duoareaFilter = null;
  if (facetIds.includes("duoarea")) {
    const areas = await discoverFacetValues(apiKey, STOCKS_ROUTE, "duoarea");
    const us = areas.find((a) => (a.name || "").trim().toLowerCase() === "u.s." || a.id === "NUS") ||
      pickOne(areas, ["u.s"], "United States area");
    duoareaFilter = us.id;
  }

  async function queryValue(extraFacets, label) {
    const facetsParam = { ...extraFacets };
    if (duoareaFilter) facetsParam.duoarea = [duoareaFilter];
    const params = {
      frequency: "weekly",
      "data[0]": "value",
      start,
      end,
      "sort[0][column]": "period",
      "sort[0][direction]": "asc",
      offset: 0,
      length: 5000
    };
    for (const [k, v] of Object.entries(facetsParam)) {
      params[`facets[${k}][0]`] = v;
    }
    const body = await eiaGet(apiKey, `${STOCKS_ROUTE}/data/`, params);
    const rows = body?.response?.data || [];
    if (rows.length === 0) {
      throw new Error(`EIA query for ${label} returned zero rows. Request params: ${JSON.stringify(params)}`);
    }
    return rows.map((r) => ({ period: r.period, value: Number(r.value) })).filter((r) => Number.isFinite(r.value));
  }

  if (seriesFilters.facetKey === "series") {
    const [commercial, spr] = await Promise.all([
      queryValue({ series: seriesFilters.commercial }, "commercial stocks"),
      queryValue({ series: seriesFilters.spr }, "SPR stocks")
    ]);
    return { commercial, spr };
  }

  const [commercial, spr] = await Promise.all([
    queryValue({ product: seriesFilters.product, process: seriesFilters.commercialProcess }, "commercial stocks"),
    queryValue({ product: seriesFilters.product, process: seriesFilters.sprProcess }, "SPR stocks")
  ]);
  return { commercial, spr };
}
