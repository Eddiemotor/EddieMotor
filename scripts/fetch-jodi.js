#!/usr/bin/env node
// Fetches real crude oil closing-stock data for the 19 non-US countries on
// the board from the JODI-Oil World Database and writes it to
// data/raw/jodi-world.json for build-data.js to consume. See
// scripts/lib/jodi-client.js for the caveat about the download URL being
// unverified against the live site.
//
// This includes the 5 countries whose *primary* source is Eurostat
// (Germany, France, Italy, Spain, Netherlands) — JODI doubles as their
// fallback if the Eurostat fetch fails or misses a country, so we still
// want fresh JODI data for them, not just the 14 JODI-primary countries.

import { mkdir, writeFile } from "node:fs/promises";
import { fetchJodiCrudeClosingStocks } from "./lib/jodi-client.js";
import { COUNTRIES } from "./lib/countries.js";

const TARGETS = COUNTRIES.filter((c) => c.source !== "EIA");

function normalizeName(s) {
  return String(s || "").trim().toLowerCase();
}

async function main() {
  console.log(`Fetching JODI crude oil closing stocks from ${process.env.JODI_CSV_URL || "(default URL)"}...`);

  const rows = await fetchJodiCrudeClosingStocks(process.env.JODI_CSV_URL);
  console.log(`Parsed ${rows.length} crude-oil closing-stock rows from JODI.`);

  const nameToCountry = new Map();
  for (const c of TARGETS) {
    for (const n of c.jodiNames) nameToCountry.set(normalizeName(n), c.code);
    nameToCountry.set(normalizeName(c.iso2), c.code);
  }

  const byCountry = {};
  const unmatchedNames = new Set();

  for (const r of rows) {
    const code = nameToCountry.get(normalizeName(r.country));
    if (!code) {
      unmatchedNames.add(r.country);
      continue;
    }
    if (!byCountry[code]) byCountry[code] = [];
    byCountry[code].push({ period: r.period, value: r.value });
  }

  const found = TARGETS.filter((c) => byCountry[c.code]?.length).map((c) => c.code);
  const missing = TARGETS.filter((c) => !byCountry[c.code]?.length).map((c) => c.code);

  console.log(`Matched data for ${found.length}/${TARGETS.length} target countries: ${found.join(", ")}`);
  if (missing.length) {
    console.warn(`No JODI data matched for: ${missing.join(", ")} — these will be flagged as unavailable in the dashboard, not faked.`);
  }
  if (unmatchedNames.size) {
    console.log(`(${unmatchedNames.size} distinct JODI country names in the file didn't match our registry — expected, since JODI covers ~90 countries and we only track 19 here.)`);
  }

  await mkdir("data/raw", { recursive: true });
  await writeFile(
    "data/raw/jodi-world.json",
    JSON.stringify({ fetchedAt: new Date().toISOString(), units: "thousand barrels (as reported)", countries: byCountry, missing }, null, 2)
  );

  console.log("Wrote data/raw/jodi-world.json");
}

main().catch((err) => {
  console.error("fetch-jodi.js failed:", err.message);
  process.exitCode = 1;
});
