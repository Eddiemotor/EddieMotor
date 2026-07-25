#!/usr/bin/env node
// Fetches real monthly oil stock data for the EU member states on the board
// (Germany, France, Italy, Spain, Netherlands) from Eurostat — official,
// government-reported figures, no API key required. Writes
// data/raw/eurostat-eu.json for build-data.js. If this fails or a country
// isn't covered, build-data.js falls back to that country's JODI figures
// rather than leaving it blank — Eurostat is a quality upgrade, not a
// single point of failure.

import { mkdir, writeFile } from "node:fs/promises";
import { fetchEurostatOilStocks } from "./lib/eurostat-client.js";
import { COUNTRIES } from "./lib/countries.js";

const TARGETS = COUNTRIES.filter((c) => c.source === "EUROSTAT");
const YEARS_OF_HISTORY = 21;

async function main() {
  const geoCodes = TARGETS.map((c) => c.iso2);
  const startYear = new Date().getUTCFullYear() - YEARS_OF_HISTORY;

  console.log(`Fetching Eurostat oil stocks for [${geoCodes.join(", ")}] from ${startYear}...`);

  const { productCode, productLabel, unitCode, unitLabel, countries } = await fetchEurostatOilStocks(geoCodes, { startYear });

  console.log(`Using product "${productLabel}" (${productCode}), unit "${unitLabel}" (${unitCode}).`);

  const found = TARGETS.filter((c) => countries[c.iso2]?.length).map((c) => c.code);
  const missing = TARGETS.filter((c) => !countries[c.iso2]?.length).map((c) => c.code);
  console.log(`Matched data for ${found.length}/${TARGETS.length} target countries: ${found.join(", ")}`);
  if (missing.length) console.warn(`No Eurostat data for: ${missing.join(", ")} — build-data.js will fall back to JODI for these.`);

  // Re-key by our own country code (not the Eurostat geo code, though for
  // these 5 countries they're identical) so build-data.js doesn't need to
  // know about Eurostat's geo scheme.
  const byOurCode = {};
  for (const c of TARGETS) {
    if (countries[c.iso2]) byOurCode[c.code] = countries[c.iso2];
  }

  await mkdir("data/raw", { recursive: true });
  await writeFile(
    "data/raw/eurostat-eu.json",
    JSON.stringify({ fetchedAt: new Date().toISOString(), productLabel, unitLabel, countries: byOurCode, missing }, null, 2)
  );

  console.log("Wrote data/raw/eurostat-eu.json");
}

main().catch((err) => {
  console.error("fetch-eurostat.js failed:", err.message);
  process.exitCode = 1;
});
