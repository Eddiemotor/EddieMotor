#!/usr/bin/env node
// Merges data/raw/eia-us.json + data/raw/jodi-world.json (produced by
// fetch-eia.js / fetch-jodi.js) into public/data/reserve-data.json — the one
// file the frontend actually reads. All risk-model computation happens here
// so the frontend is a pure renderer with no business logic to keep in sync.

import { readFile, mkdir, writeFile } from "node:fs/promises";
import { COUNTRIES, MAJOR_CODES } from "./lib/countries.js";
import { bandFor, compositeScore, classify, toNormRatioSeries } from "./lib/risk-model.js";
import { zScoreSeries, pearsonCorrelation } from "./lib/stats.js";

const YEAR_END = new Date().getUTCFullYear();
const YEAR_START = YEAR_END - 20;
const YEARS = Array.from({ length: YEAR_END - YEAR_START + 1 }, (_, i) => YEAR_START + i);

async function readJsonIfExists(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

// Reduces an irregular {period, value} series down to one value per calendar
// year — the latest reported point in that year (closest to December for
// monthly/weekly data), or null if the year has no data at all.
function annualSnapshot(series, years) {
  const byYear = new Map();
  for (const { period, value } of series || []) {
    const year = parseInt(String(period).slice(0, 4), 10);
    if (!Number.isFinite(year)) continue;
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push({ period, value });
  }
  return years.map((y) => {
    const entries = byYear.get(y);
    if (!entries || !entries.length) return null;
    entries.sort((a, b) => String(a.period).localeCompare(String(b.period)));
    return entries[entries.length - 1].value;
  });
}

function sumAnnual(a, b) {
  return a.map((v, i) => {
    const bv = b[i];
    if (v == null && bv == null) return null;
    return (v || 0) + (bv || 0);
  });
}

async function main() {
  const eia = await readJsonIfExists("data/raw/eia-us.json");
  const jodi = await readJsonIfExists("data/raw/jodi-world.json");
  const eurostat = await readJsonIfExists("data/raw/eurostat-eu.json");
  const credit = await readJsonIfExists("data/raw/fred-credit.json");

  if (!eia) console.warn("No data/raw/eia-us.json — run `npm run fetch:eia` first. US will be marked as missing data.");
  if (!jodi) console.warn("No data/raw/jodi-world.json — run `npm run fetch:jodi` first. Non-US countries will have no fallback source.");
  if (!eurostat) console.warn("No data/raw/eurostat-eu.json — run `npm run fetch:eurostat` first. EU countries will fall back to JODI only.");
  if (!credit) console.warn("No data/raw/fred-credit.json — run `npm run fetch:credit` first. Credit-stress overlay will be omitted.");

  const countries = [];

  for (const c of COUNTRIES) {
    let annualTotal = null;
    let usedSource = null;

    if (c.source === "EIA" && eia) {
      const commercialAnnual = annualSnapshot(eia.commercial, YEARS);
      const sprAnnual = annualSnapshot(eia.spr, YEARS);
      annualTotal = sumAnnual(commercialAnnual, sprAnnual);
      if (annualTotal.some((v) => v != null)) usedSource = "EIA";
    } else if (c.source === "EUROSTAT") {
      const eurostatSeries = eurostat?.countries?.[c.code];
      if (eurostatSeries?.length) {
        annualTotal = annualSnapshot(eurostatSeries, YEARS);
        usedSource = "EUROSTAT";
      } else {
        // Eurostat fetch missed this country (or failed outright) — fall
        // back to JODI rather than showing "no data" for a country JODI
        // does actually cover.
        const jodiSeries = jodi?.countries?.[c.code];
        if (jodiSeries?.length) {
          annualTotal = annualSnapshot(jodiSeries, YEARS);
          usedSource = "JODI (Eurostat fallback)";
        }
      }
    } else if (c.source === "JODI" && jodi) {
      const rawSeries = jodi.countries?.[c.code];
      if (rawSeries?.length) {
        annualTotal = annualSnapshot(rawSeries, YEARS);
        usedSource = "JODI";
      }
    }

    const hasAnyData = annualTotal && annualTotal.some((v) => v != null);
    const ratioSeries = hasAnyData ? toNormRatioSeries(annualTotal) : null;
    const current = ratioSeries ? [...ratioSeries].reverse().find((v) => v != null) ?? null : null;

    countries.push({
      code: c.code,
      name: c.name,
      profile: c.profile,
      weight: c.weight,
      isMajor: c.isMajor,
      source: usedSource,
      series: ratioSeries,
      current,
      band: current != null ? bandFor(current) : null,
      dataQuality: current != null ? "ok" : "unavailable"
    });
  }

  const withData = countries.filter((c) => c.current != null);
  const missingCountries = countries.filter((c) => c.current == null).map((c) => c.code);

  const composite = withData.length ? compositeScore(withData) : null;

  const compositeSeries = YEARS.map((_, i) => {
    const rows = countries
      .filter((c) => c.series && c.series[i] != null)
      .map((c) => ({ current: c.series[i], weight: c.weight }));
    if (!rows.length) return null;
    return compositeScore(rows);
  });

  const majorRows = countries.filter((c) => c.isMajor && c.current != null);
  const majorsAtFour = majorRows.filter((c) => c.band.n >= 4).length;
  const majorsAtFive = majorRows.filter((c) => c.band.n >= 5).length;
  const worstMajor = majorRows.length
    ? majorRows.reduce((a, b) => (b.band.n > a.band.n || (b.band.n === a.band.n && b.current < a.current) ? b : a))
    : null;
  const stressedCount = withData.filter((c) => c.band.n >= 4).length;
  const weightedCover = withData.length
    ? withData.reduce((s, c) => s + c.current * c.weight, 0) / withData.reduce((s, c) => s + c.weight, 0)
    : null;

  const classification = composite != null ? classify(composite, majorsAtFour, majorsAtFive) : null;

  // Credit-market overlay: a real-data comparison alongside the composite
  // score, not an input to it. Both credit series and the composite score
  // are z-scored (standard deviations from each series' own 20-year mean)
  // so they can share one chart axis despite being on unrelated scales —
  // never a dual-axis chart. Correlation is computed on the raw (non
  // z-scored) values, since Pearson's r is scale-invariant anyway.
  let creditBlock = null;
  if (credit) {
    const buildSeries = (raw) => {
      if (!raw?.observations?.length) return null;
      const annual = annualSnapshot(raw.observations, YEARS);
      const latest = [...raw.observations].sort((a, b) => String(a.period).localeCompare(String(b.period))).pop();
      return {
        seriesId: raw.id,
        title: raw.title,
        units: raw.units,
        annual,
        zScore: zScoreSeries(annual),
        latest: { period: latest.period, value: latest.value }
      };
    };

    const energyHighYield = buildSeries(credit.energyHighYield);
    const financialStress = buildSeries(credit.financialStress);

    creditBlock = {
      fetchedAt: credit.fetchedAt,
      compositeZScore: zScoreSeries(compositeSeries),
      energyHighYield,
      financialStress,
      correlations: {
        energyHighYield: energyHighYield ? pearsonCorrelation(compositeSeries, energyHighYield.annual) : null,
        financialStress: financialStress ? pearsonCorrelation(compositeSeries, financialStress.annual) : null
      }
    };
  }

  if (!withData.length) {
    console.error("No countries had usable data — refusing to overwrite public/data/reserve-data.json with an empty dataset.");
    process.exitCode = 1;
    return;
  }

  const output = {
    generatedAt: new Date().toISOString(),
    yearStart: YEAR_START,
    yearEnd: YEAR_END,
    years: YEARS,
    sources: {
      eia: eia ? { fetchedAt: eia.fetchedAt, units: eia.units } : null,
      jodi: jodi ? { fetchedAt: jodi.fetchedAt, units: jodi.units } : null,
      eurostat: eurostat ? { fetchedAt: eurostat.fetchedAt, product: eurostat.productLabel, unit: eurostat.unitLabel } : null,
      credit: credit ? { fetchedAt: credit.fetchedAt } : null
    },
    dataQuality: {
      missingCountries,
      note: missingCountries.length
        ? `${missingCountries.length} of ${COUNTRIES.length} countries have no usable data for this run and are excluded from the composite score, not estimated.`
        : "All tracked countries have data for this run."
    },
    countries,
    composite,
    compositeSeries,
    classification,
    majorsAtFour,
    majorsAtFive,
    stressedCount,
    weightedCover,
    worstMajorCode: worstMajor?.code ?? null,
    credit: creditBlock
  };

  await mkdir("public/data", { recursive: true });
  await writeFile("public/data/reserve-data.json", JSON.stringify(output, null, 2));

  console.log(`Wrote public/data/reserve-data.json — composite ${composite?.toFixed(2) ?? "n/a"}, ${missingCountries.length} countries missing data.`);
}

main().catch((err) => {
  console.error("build-data.js failed:", err.message);
  process.exitCode = 1;
});
