#!/usr/bin/env node
// Fetches two real credit-market series from FRED to overlay against the
// oil-reserve composite score: an energy-sector high-yield credit spread
// (a market-priced view of energy-company default risk) and a broad
// financial stress index. Writes data/raw/fred-credit.json for
// build-data.js. This is deliberately kept separate from the risk-model
// scoring — it's a real-data comparison shown alongside the composite
// score, not an input that changes it. See fred-client.js for the
// verification caveat.

import { mkdir, writeFile } from "node:fs/promises";
import { discoverSeries, fetchSeriesObservations } from "./lib/fred-client.js";

const YEARS_OF_HISTORY = 21;

async function resolveSeries(apiKey, envOverride, searchText, keywordGroups, label) {
  if (envOverride) {
    return { id: envOverride, title: envOverride, units: null };
  }
  const found = await discoverSeries(apiKey, searchText, keywordGroups, label);
  return found;
}

async function main() {
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) {
    console.error("FRED_API_KEY is not set. Get a free key at https://fred.stlouisfed.org/docs/api/api_key.html and put it in .env (see .env.example).");
    process.exitCode = 1;
    return;
  }

  const end = new Date();
  const start = new Date(end);
  start.setFullYear(start.getFullYear() - YEARS_OF_HISTORY);
  const fmt = (d) => d.toISOString().slice(0, 10);

  console.log("Discovering FRED series for energy high-yield credit spread...");
  const energyHYMeta = await resolveSeries(
    apiKey,
    process.env.FRED_ENERGY_HY_SERIES_ID,
    "ICE BofA US High Yield Energy Index Option-Adjusted Spread",
    [
      ["ice bofa", "energy", "option-adjusted spread"],
      ["ice bofa", "energy", "oas"],
      ["high yield", "energy", "spread"]
    ],
    "energy high-yield spread"
  );
  console.log(`Using "${energyHYMeta.title}" (${energyHYMeta.id})`);

  console.log("Discovering FRED series for a broad financial stress index...");
  const stressMeta = await resolveSeries(
    apiKey,
    process.env.FRED_STRESS_SERIES_ID,
    "St. Louis Fed Financial Stress Index",
    [
      ["st. louis fed financial stress index"],
      ["financial stress index"],
      ["national financial conditions index"]
    ],
    "financial stress index"
  );
  console.log(`Using "${stressMeta.title}" (${stressMeta.id})`);

  const [energyHY, stress] = await Promise.all([
    fetchSeriesObservations(apiKey, energyHYMeta.id, { start: fmt(start), end: fmt(end) }, energyHYMeta),
    fetchSeriesObservations(apiKey, stressMeta.id, { start: fmt(start), end: fmt(end) }, stressMeta)
  ]);

  console.log(`Got ${energyHY.observations.length} energy-HY-spread points, ${stress.observations.length} financial-stress-index points.`);

  await mkdir("data/raw", { recursive: true });
  await writeFile(
    "data/raw/fred-credit.json",
    JSON.stringify({ fetchedAt: new Date().toISOString(), energyHighYield: energyHY, financialStress: stress }, null, 2)
  );

  console.log("Wrote data/raw/fred-credit.json");
}

main().catch((err) => {
  console.error("fetch-credit.js failed:", err.message);
  process.exitCode = 1;
});
