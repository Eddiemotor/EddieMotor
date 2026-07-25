// Small generic statistics helpers — not oil-risk-specific, unlike
// risk-model.js. Used to put differently-scaled series (a 1-5 risk score vs.
// a credit spread in percentage points) onto one comparable axis, and to
// quantify how closely two series move together.

function validValues(arr) {
  return arr.filter((v) => v != null && Number.isFinite(v));
}

export function mean(arr) {
  const v = validValues(arr);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}

export function stddev(arr) {
  const v = validValues(arr);
  if (!v.length) return null;
  const m = mean(v);
  const variance = v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length;
  return Math.sqrt(variance);
}

// Converts a series to "standard deviations from its own mean" so series on
// unrelated scales can share one chart axis without a dual-axis chart.
export function zScoreSeries(arr) {
  const m = mean(arr);
  const sd = stddev(arr);
  if (m == null) return arr.map(() => null);
  if (!sd) return arr.map((v) => (v == null ? null : 0));
  return arr.map((v) => (v == null || !Number.isFinite(v) ? null : Math.round(((v - m) / sd) * 100) / 100));
}

// Pearson correlation over index-aligned pairs where both series have a
// value. Returns null (not 0) if there aren't at least 3 usable pairs —
// a coefficient from 1-2 points is not a real signal.
export function pearsonCorrelation(a, b) {
  const pairs = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] != null && b[i] != null && Number.isFinite(a[i]) && Number.isFinite(b[i])) {
      pairs.push([a[i], b[i]]);
    }
  }
  if (pairs.length < 3) return null;

  const ax = pairs.map((p) => p[0]);
  const bx = pairs.map((p) => p[1]);
  const ma = mean(ax), mb = mean(bx);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < pairs.length; i++) {
    num += (ax[i] - ma) * (bx[i] - mb);
    da += (ax[i] - ma) ** 2;
    db += (bx[i] - mb) ** 2;
  }
  if (da === 0 || db === 0) return null;
  return Math.round((num / Math.sqrt(da * db)) * 1000) / 1000;
}
