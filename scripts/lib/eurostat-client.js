// Minimal client for the Eurostat dissemination API v1.0 —
// https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access
//
// Dataset: nrg_stk_oilm — "Stock levels for oil products, monthly data",
// reported directly by EU member state governments. Free, no API key.
//
// IMPORTANT — same caveat as eia-client.js and jodi-client.js: this
// sandbox has no network access to ec.europa.eu, so this was written from
// the published JSON-stat 2.0 spec and Eurostat's documented API
// conventions, not exercised against the live service. JSON-stat 2.0 itself
// is a stable open standard (https://json-stat.org/full/) — the decoder
// below implements that spec generically rather than guessing Eurostat-
// specific shortcuts, which is the part most likely to actually be right.
// What's guessed is: which category code in each non-geo/non-time
// dimension means "crude oil" / "closing stocks" / etc. — resolved by
// keyword-matching the human-readable labels Eurostat sends back, and
// failing loudly with the full candidate list if a match isn't confident.

const EUROSTAT_BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";
const DATASET = process.env.EUROSTAT_DATASET || "nrg_stk_oilm";

function buildUrl(params) {
  const url = new URL(`${EUROSTAT_BASE}/${DATASET}`);
  url.searchParams.set("format", "JSON");
  url.searchParams.set("lang", "EN");
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const v of value) url.searchParams.append(key, v);
    } else if (value != null) {
      url.searchParams.set(key, value);
    }
  }
  return url;
}

async function eurostatGet(params) {
  const url = buildUrl(params);
  const res = await fetch(url);
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`Eurostat API returned non-JSON (status ${res.status}) for ${url}: ${text.slice(0, 300)}`);
  }
  if (!res.ok) {
    const msg = body?.error?.label || body?.error || JSON.stringify(body).slice(0, 300);
    throw new Error(`Eurostat API error (status ${res.status}) for ${url}: ${msg}`);
  }
  return body;
}

function textIncludesAny(text, terms) {
  const lower = (text || "").toLowerCase();
  return terms.some((t) => lower.includes(t));
}

// Picks the "best" category code out of a dimension's category list by
// trying each keyword group in priority order; the first group with exactly
// one match wins. Throws with the full candidate list if nothing matches
// confidently — mirrors eia-client.js's pickOne().
function pickCategory(dim, dimId, keywordGroups) {
  const labels = dim?.category?.label || {};
  const codes = Object.keys(labels);
  if (codes.length === 1) return codes[0];

  for (const group of keywordGroups) {
    const matches = codes.filter((c) => textIncludesAny(labels[c], group));
    if (matches.length === 1) return matches[0];
  }

  throw new Error(
    `Eurostat dimension '${dimId}' (${dim?.label || ""}): couldn't confidently pick one category. ` +
    `Candidates: ${JSON.stringify(labels)}. ` +
    "Set an override or adjust scripts/lib/eurostat-client.js's keyword groups once you can see the real category list."
  );
}

function categoryIndexOf(dim, code) {
  const idx = dim?.category?.index;
  if (idx == null) return 0; // single-category dimension: implicit index 0
  if (Array.isArray(idx)) return idx.indexOf(code);
  return idx[code];
}

function orderedCategoryCodes(dim) {
  const idx = dim?.category?.index;
  const labels = dim?.category?.label || {};
  if (idx == null) return Object.keys(labels); // single category
  if (Array.isArray(idx)) return idx;
  return Object.entries(idx).sort((a, b) => a[1] - b[1]).map(([code]) => code);
}

/**
 * Fetches monthly oil stock levels for the given Eurostat geo codes.
 * Returns { productCode, productLabel, unitCode, unitLabel, countries: { DE: [{period, value}], ... } }
 */
export async function fetchEurostatOilStocks(geoCodes, { startYear }) {
  // Discovery pass: one geo, most recent year only, no product/unit filter —
  // small payload, but Eurostat's dimension metadata describes every
  // category regardless of the filter, so this is enough to pick codes.
  const discovery = await eurostatGet({ geo: geoCodes[0], sinceTimePeriod: new Date().getUTCFullYear() });
  const dims = discovery.dimension || {};
  const dimIds = discovery.id || dims.id || Object.keys(dims).filter((k) => k !== "id" && k !== "size");

  const fixedSelections = {}; // dimId -> chosen category code
  for (const dimId of dimIds) {
    if (dimId === "geo" || dimId === "time") continue;
    const dim = dims[dimId];
    if (dimId === "product") {
      fixedSelections[dimId] = pickCategory(dim, dimId, [["crude oil"], ["crude"], ["total"]]);
    } else if (/unit/i.test(dimId)) {
      fixedSelections[dimId] = pickCategory(dim, dimId, [["thousand tonnes"], ["tonne"], ["barrel"]]);
    } else if (/stk|flow|indic/i.test(dimId)) {
      fixedSelections[dimId] = pickCategory(dim, dimId, [["closing stock"], ["close"], ["stock level"], ["stock"]]);
    } else {
      // Unknown ancillary dimension (e.g. freq) — single-category dims
      // resolve on their own; anything else fails loud rather than guess.
      fixedSelections[dimId] = pickCategory(dim, dimId, [["monthly"]]);
    }
  }

  const productLabel = dims.product?.category?.label?.[fixedSelections.product] || fixedSelections.product;
  const unitDimId = dimIds.find((d) => /unit/i.test(d));
  const unitLabel = unitDimId ? dims[unitDimId]?.category?.label?.[fixedSelections[unitDimId]] : null;

  // Real data pass: all target geos, chosen categories pinned, full range.
  const params = { geo: geoCodes, sinceTimePeriod: startYear, ...fixedSelections };
  const body = await eurostatGet(params);

  const rdims = body.dimension || {};
  const id = body.id || rdims.id;
  const size = body.size || rdims.size;
  if (!id || !size) throw new Error(`Eurostat response for ${DATASET} data query had no id/size arrays: ${JSON.stringify(Object.keys(body))}`);

  const strides = new Array(id.length);
  strides[id.length - 1] = 1;
  for (let i = id.length - 2; i >= 0; i--) strides[i] = strides[i + 1] * size[i + 1];

  const geoIdx = id.indexOf("geo");
  const timeIdx = id.indexOf("time");
  if (geoIdx === -1 || timeIdx === -1) throw new Error(`Eurostat response missing geo/time in id array: ${JSON.stringify(id)}`);

  // All non-geo/non-time dims are pinned to a single category in this
  // request, so their index is always 0.
  const baseIndices = id.map((dimId) => (dimId === "geo" || dimId === "time" ? null : 0));

  const timeCodes = orderedCategoryCodes(rdims.time);
  const value = body.value || {};
  const isArray = Array.isArray(value);

  const countries = {};
  for (const geoCode of geoCodes) {
    const gi = categoryIndexOf(rdims.geo, geoCode);
    if (gi == null || gi === -1) continue; // this geo had no data in the response at all
    const series = [];
    timeCodes.forEach((period, ti) => {
      const indices = baseIndices.slice();
      indices[geoIdx] = gi;
      indices[timeIdx] = ti;
      const offset = indices.reduce((sum, idx, i) => sum + idx * strides[i], 0);
      const raw = isArray ? value[offset] : value[String(offset)];
      if (raw != null) series.push({ period, value: Number(raw) });
    });
    if (series.length) countries[geoCode] = series;
  }

  return {
    productCode: fixedSelections.product,
    productLabel,
    unitCode: unitDimId ? fixedSelections[unitDimId] : null,
    unitLabel,
    countries
  };
}
