// Shared scoring logic — the single source of truth for how a reserve ratio
// becomes a risk band, and how country bands roll up into a composite score
// and a crisis classification. Both build-data.js (server-side, real data)
// and the frontend's own light re-render (client-side, for interactive
// filtering) must produce identical numbers, so this file is written with
// no Node-only or browser-only APIs and is imported by both.

export const BANDS = [
  { n: 1, label: "Low", floor: 85, key: "band-1" },
  { n: 2, label: "Guarded", floor: 65, key: "band-2" },
  { n: 3, label: "Elevated", floor: 35, key: "band-3" },
  { n: 4, label: "High", floor: 20, key: "band-4" },
  { n: 5, label: "Severe", floor: 0, key: "band-5" }
];

export function bandFor(pct) {
  for (const b of BANDS) if (pct >= b.floor) return b;
  return BANDS[BANDS.length - 1];
}

// composite = weighted mean of each country's band number, weighted by its
// share of global oil demand (see countries.js).
export function compositeScore(countries) {
  const totalWeight = countries.reduce((s, c) => s + c.weight, 0);
  const sum = countries.reduce((s, c) => s + bandFor(c.current).n * c.weight, 0);
  return sum / totalWeight;
}

export function classify(composite, majorsAtFour, majorsAtFive) {
  if (majorsAtFive >= 1 || composite >= 4.25) {
    return {
      level: "5",
      label: "Active Crisis Conditions",
      desc: "A systemically-important economy is at Severe, or the weighted global average itself has crossed into crisis territory."
    };
  }
  if (composite >= 3.5 || majorsAtFour >= 2) {
    return {
      level: "4",
      label: "Crisis Territory",
      desc: "Multiple major economies — or the global average — are running at High reserve stress. Historically, this is the zone associated with systemic financial strain."
    };
  }
  if (composite >= 2.75 || majorsAtFour >= 1) {
    return {
      level: "3",
      label: "Elevated Risk",
      desc: "At least one systemically-important economy is running High on its own reserve stress, even though the global picture is mixed."
    };
  }
  if (composite >= 2.0) {
    return {
      level: "2",
      label: "Watch",
      desc: "Reserve levels are below norm in several economies, but nowhere near the thresholds this model treats as systemic."
    };
  }
  return { level: "1", label: "Stable", desc: "Reserve levels are broadly at or above their 20-year norms across major economies." };
}

// Turns an absolute stock-level series (any consistent unit) into a
// ratio-to-own-norm series, where the "norm" is the trailing mean of the
// whole series. This is what makes countries with wildly different reserve
// scales (millions of barrels vs. days of cover) comparable on one board.
export function toNormRatioSeries(values) {
  const valid = values.filter((v) => v != null && Number.isFinite(v));
  if (valid.length === 0) return null;
  const norm = valid.reduce((s, v) => s + v, 0) / valid.length;
  if (norm <= 0) return null;
  return values.map((v) => (v == null || !Number.isFinite(v) ? null : Math.round((v / norm) * 1000) / 10));
}
