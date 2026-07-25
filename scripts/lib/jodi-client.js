// Minimal client/parser for the JODI-Oil World Database bulk CSV —
// https://www.jodidata.org/oil/database/data-downloads.aspx
//
// IMPORTANT — read before "fixing" a failure here:
// This project's dev sandbox has no network access to jodidata.org (blocked
// by the session's egress policy), so the exact current bulk-download URL
// and CSV column layout could not be confirmed live. This client:
//   1. Takes the URL from JODI_CSV_URL (see .env.example) with a best-guess
//      default fallback, so a wrong guess is a one-line config fix, not a
//      code change.
//   2. Parses the CSV by matching column *names* (case-insensitively, from
//      a list of known aliases) rather than fixed column positions, so
//      minor schema drift doesn't silently misread the data.
//   3. Fails loudly — with the actual header row and a sample of country
//      values it saw — if it can't find what it's looking for, instead of
//      writing plausible-looking wrong numbers.

const DEFAULT_CSV_URL =
  "https://www.jodidata.org/_resources/files/downloads/oil-data/jodi_oil_world_primary.csv";

const COLUMN_ALIASES = {
  country: ["ref_area", "country", "country_iso", "area"],
  product: ["energy_product", "product"],
  flow: ["flow_breakdown", "flow"],
  period: ["time_period", "period", "date"],
  value: ["obs_value", "value"],
  unit: ["unit_measure", "unit"]
};

function normalize(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCsv(text) {
  // Handles quoted fields containing commas/newlines; assumes comma delimiter.
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function findColumnIndex(header, aliasKey) {
  const normalizedHeader = header.map(normalize);
  for (const alias of COLUMN_ALIASES[aliasKey]) {
    const idx = normalizedHeader.indexOf(normalize(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Downloads and parses the JODI bulk CSV, returning rows filtered to crude
 * oil closing stocks:
 *   [{ country: "<raw REF_AREA/COUNTRY value>", period: "YYYY-MM", value: Number }]
 */
export async function fetchJodiCrudeClosingStocks(csvUrl) {
  const url = csvUrl || DEFAULT_CSV_URL;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `JODI CSV download failed (status ${res.status}) from ${url}. ` +
      "Find the current bulk CSV link at https://www.jodidata.org/oil/database/data-downloads.aspx and set JODI_CSV_URL."
    );
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    throw new Error(
      `JODI_CSV_URL (${url}) served a zip archive, not a plain CSV. This client doesn't unzip — ` +
      "pick the plain-CSV download option on https://www.jodidata.org/oil/database/data-downloads.aspx instead."
    );
  }
  const text = new TextDecoder("utf-8").decode(buf);
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error(`JODI CSV from ${url} had no data rows.`);

  const header = rows[0];
  const idx = {
    country: findColumnIndex(header, "country"),
    product: findColumnIndex(header, "product"),
    flow: findColumnIndex(header, "flow"),
    period: findColumnIndex(header, "period"),
    value: findColumnIndex(header, "value")
  };
  const missing = Object.entries(idx).filter(([, v]) => v === -1).map(([k]) => k);
  if (missing.length) {
    throw new Error(
      `JODI CSV from ${url}: couldn't find column(s) [${missing.join(", ")}]. Header row was: ${JSON.stringify(header)}`
    );
  }

  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length < header.length) continue;
    const product = normalize(r[idx.product]);
    const flow = normalize(r[idx.flow]);
    if (!product.includes("crudeoil")) continue;
    if (!(flow.includes("closingstock") || flow.includes("closstock") || flow === "stockscl")) continue;
    const value = Number(r[idx.value]);
    if (!Number.isFinite(value)) continue;
    out.push({ country: r[idx.country], period: r[idx.period], value });
  }

  if (out.length === 0) {
    const sampleFlows = [...new Set(rows.slice(1, 2000).map((r) => r[idx.flow]))].slice(0, 20);
    const sampleProducts = [...new Set(rows.slice(1, 2000).map((r) => r[idx.product]))].slice(0, 20);
    throw new Error(
      `JODI CSV from ${url}: matched 0 rows for crude-oil closing stocks. ` +
      `Sample product values seen: ${JSON.stringify(sampleProducts)}. Sample flow values seen: ${JSON.stringify(sampleFlows)}. ` +
      "Update the matching keywords in jodi-client.js to whatever labels the real file uses."
    );
  }

  return out;
}

export { DEFAULT_CSV_URL };
