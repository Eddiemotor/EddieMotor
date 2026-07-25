#!/usr/bin/env node
// Fetches real U.S. weekly crude oil stock data (commercial + SPR) from the
// EIA API v2 and writes the raw series to data/raw/eia-us.json for
// build-data.js to consume. See scripts/lib/eia-client.js for the important
// caveat about this being unverified against the live API.

import { mkdir, writeFile } from "node:fs/promises";
import { fetchUSCrudeStocks } from "./lib/eia-client.js";

const YEARS_OF_HISTORY = 21; // 2006-01-01 through today, to match the dashboard's 2006-2026 window

async function main() {
  const apiKey = process.env.EIA_API_KEY;
  if (!apiKey) {
    console.error("EIA_API_KEY is not set. Get a free key at https://www.eia.gov/opendata/register.php and put it in .env (see .env.example).");
    process.exitCode = 1;
    return;
  }

  const end = new Date();
  const start = new Date(end);
  start.setFullYear(start.getFullYear() - YEARS_OF_HISTORY);

  const fmt = (d) => d.toISOString().slice(0, 10);

  console.log(`Fetching EIA weekly U.S. crude stocks from ${fmt(start)} to ${fmt(end)}...`);

  const { commercial, spr } = await fetchUSCrudeStocks(apiKey, { start: fmt(start), end: fmt(end) });

  console.log(`Got ${commercial.length} commercial-stock points and ${spr.length} SPR points.`);

  await mkdir("data/raw", { recursive: true });
  await writeFile(
    "data/raw/eia-us.json",
    JSON.stringify({ fetchedAt: new Date().toISOString(), units: "thousand barrels", commercial, spr }, null, 2)
  );

  console.log("Wrote data/raw/eia-us.json");
}

main().catch((err) => {
  console.error("fetch-eia.js failed:", err.message);
  process.exitCode = 1;
});
