(function () {
  "use strict";

  // Mirrors scripts/lib/risk-model.js BANDS — kept here only for legend/
  // methodology display text. All actual scoring happens server-side in
  // build-data.js; this file only renders what's already in reserve-data.json.
  var BANDS = [
    { n: 1, label: "Low", floor: 85, key: "band-1" },
    { n: 2, label: "Guarded", floor: 65, key: "band-2" },
    { n: 3, label: "Elevated", floor: 35, key: "band-3" },
    { n: 4, label: "High", floor: 20, key: "band-4" },
    { n: 5, label: "Severe", floor: 0, key: "band-5" }
  ];

  var STATE = null; // populated by loadData()

  var SVGNS = "http://www.w3.org/2000/svg";
  function el(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function polar(cx, cy, r, deg) {
    var rad = deg * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
  }
  function arcPath(cx, cy, r, startDeg, endDeg) {
    var s = polar(cx, cy, r, startDeg), e = polar(cx, cy, r, endDeg);
    var large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return "M " + s.x.toFixed(2) + " " + s.y.toFixed(2) + " A " + r + " " + r + " 0 " + large + " 1 " + e.x.toFixed(2) + " " + e.y.toFixed(2);
  }
  function degForValue(v) { return 180 - (v - 0.5) / 5 * 180; }

  /* ---------------------------------------------------------------
   * Gauge
   * ------------------------------------------------------------- */

  function renderGauge() {
    var svg = document.getElementById("gaugeSvg");
    svg.innerHTML = "";
    var cx = 160, cy = 165, r = 118, sw = 24;
    var style = getComputedStyle(document.querySelector(".viz-root"));

    BANDS.forEach(function (b) {
      var d0 = degForValue(b.n - 0.5), d1 = degForValue(b.n + 0.5);
      var path = el("path", {
        d: arcPath(cx, cy, r, d0, d1),
        stroke: style.getPropertyValue("--" + b.key).trim(),
        "stroke-width": sw, fill: "none", "stroke-linecap": "butt"
      });
      svg.appendChild(path);
      var lp = polar(cx, cy, r + sw / 2 + 14, degForValue(b.n));
      var t = el("text", { x: lp.x, y: lp.y + 4, "text-anchor": "middle", "font-size": "11", fill: style.getPropertyValue("--muted").trim(), "font-family": "ui-monospace, monospace" });
      t.textContent = b.n;
      svg.appendChild(t);
    });

    var composite = STATE.composite;
    if (composite != null) {
      var needleDeg = degForValue(Math.max(1, Math.min(5, composite)));
      var tip = polar(cx, cy, r - sw / 2 - 6, needleDeg);
      var needle = el("line", { x1: cx, y1: cy, x2: tip.x, y2: tip.y, stroke: style.getPropertyValue("--ink").trim(), "stroke-width": 3, "stroke-linecap": "round" });
      svg.appendChild(needle);
    }
    svg.appendChild(el("circle", { cx: cx, cy: cy, r: 7, fill: style.getPropertyValue("--ink").trim() }));

    document.getElementById("compositeValue").textContent = composite != null ? composite.toFixed(1) : "–";
    var labelEl = document.getElementById("compositeLabel");
    if (STATE.classification) {
      labelEl.textContent = STATE.classification.label;
      labelEl.style.color = style.getPropertyValue("--band-" + STATE.classification.level).trim();
    } else {
      labelEl.textContent = "No data";
      labelEl.style.color = style.getPropertyValue("--muted").trim();
    }
    document.getElementById("gaugeSub").textContent = "composite risk, weighted across " +
      STATE.countries.filter(function (c) { return c.current != null; }).length + " of " + STATE.countries.length + " tracked economies";
  }

  /* ---------------------------------------------------------------
   * Hero stats
   * ------------------------------------------------------------- */

  function renderHero() {
    var style = getComputedStyle(document.querySelector(".viz-root"));
    var dot = document.getElementById("alertDot");
    var classification = STATE.classification;

    if (classification) {
      dot.style.background = style.getPropertyValue("--band-" + classification.level).trim();
      document.getElementById("alertTitle").textContent = classification.label + " — composite " + STATE.composite.toFixed(1) + "/5";
      document.getElementById("alertDesc").textContent = classification.desc;
    } else {
      dot.style.background = style.getPropertyValue("--muted").trim();
      document.getElementById("alertTitle").textContent = "No composite score available";
      document.getElementById("alertDesc").textContent = "Not enough countries have data yet to compute a global read.";
    }

    document.getElementById("statStressed").textContent = STATE.stressedCount != null
      ? STATE.stressedCount + " / " + STATE.countries.length : "–";
    document.getElementById("statCover").textContent = STATE.weightedCover != null ? Math.round(STATE.weightedCover) + "%" : "–";

    var worst = STATE.countries.find(function (c) { return c.code === STATE.worstMajorCode; });
    document.getElementById("statWorst").textContent = worst ? worst.name + " (" + worst.band.n + "/5)" : "–";

    var narrativeEl = document.getElementById("narrativeText");
    if (worst) {
      narrativeEl.innerHTML =
        "<strong>" + worst.name + "</strong> is the most reserve-stressed systemically-important economy on the board, holding an estimated <strong>" +
        Math.round(worst.current) + "%</strong> of its trailing norm — " + worst.band.label + " (" + worst.band.n + "/5). " + worst.profile;
    } else {
      narrativeEl.textContent = "No systemically-important economy has usable data yet.";
    }

    document.getElementById("dataQualityNote").textContent = STATE.dataQuality && STATE.dataQuality.missingCountries.length
      ? STATE.dataQuality.note : "";
  }

  /* ---------------------------------------------------------------
   * Band legend (shared)
   * ------------------------------------------------------------- */

  function renderBandLegend() {
    var wrap = document.getElementById("bandLegend");
    wrap.innerHTML = "";
    BANDS.forEach(function (b) {
      var item = document.createElement("div");
      item.className = "legend-item";
      var d = document.createElement("span");
      d.className = "legend-dot";
      d.style.background = "var(--" + b.key + ")";
      item.appendChild(d);
      item.appendChild(document.createTextNode(b.n + " · " + b.label + " (≥" + b.floor + "%)"));
      wrap.appendChild(item);
    });

    var list = document.getElementById("bandTable");
    list.innerHTML = "";
    BANDS.forEach(function (b) {
      var li = document.createElement("li");
      li.textContent = b.n + " (" + b.label + ") — reserve ratio ≥ " + b.floor + "%";
      list.appendChild(li);
    });
  }

  /* ---------------------------------------------------------------
   * Country grid
   * ------------------------------------------------------------- */

  function sparkline(series) {
    var w = 240, h = 44, min = 0, max = 150;
    var segments = [];
    var current = [];
    series.forEach(function (v, i) {
      if (v == null) {
        if (current.length) segments.push(current);
        current = [];
        return;
      }
      var x = (i / (series.length - 1)) * w;
      var yv = h - ((Math.min(v, max) - min) / (max - min)) * h;
      current.push([x, yv]);
    });
    if (current.length) segments.push(current);

    var baseline = h - ((100 - min) / (max - min)) * h;
    var paths = segments.map(function (pts) {
      return pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    }).join(" ");

    var lastSeg = segments[segments.length - 1];
    var last = lastSeg ? lastSeg[lastSeg.length - 1] : null;

    return (
      '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
        '<line x1="0" y1="' + baseline.toFixed(1) + '" x2="' + w + '" y2="' + baseline.toFixed(1) + '" stroke="var(--baseline)" stroke-width="1" stroke-dasharray="2,3"/>' +
        '<path d="' + paths + '" fill="none" stroke="var(--accent-2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
        (last ? '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3" fill="var(--accent-2)"/>' : "") +
      "</svg>"
    );
  }

  function renderCountryGrid() {
    var grid = document.getElementById("countryGrid");
    var search = document.getElementById("searchInput").value.trim().toLowerCase();
    var sort = document.getElementById("sortSelect").value;

    var rows = STATE.countries.filter(function (c) {
      if (!search) return true;
      return c.name.toLowerCase().indexOf(search) !== -1 || c.code.toLowerCase().indexOf(search) !== -1;
    });

    var rank = function (c) { return c.band ? c.band.n : -1; };
    if (sort === "risk") rows.sort(function (a, b) { return rank(b) - rank(a) || (b.current || 0) - (a.current || 0); });
    if (sort === "riskAsc") rows.sort(function (a, b) { return rank(a) - rank(b) || (a.current || 0) - (b.current || 0); });
    if (sort === "name") rows.sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (sort === "weight") rows.sort(function (a, b) { return b.weight - a.weight; });

    grid.innerHTML = "";
    rows.forEach(function (c) {
      var card = document.createElement("div");
      card.className = "country-card" + (c.current == null ? " no-data" : "");
      card.tabIndex = 0;

      var chip = c.band
        ? '<span class="band-chip"><span class="dot" style="background:var(--' + c.band.key + ')"></span>' + c.band.n + " · " + c.band.label + "</span>"
        : '<span class="band-chip no-data-chip"><span class="dot"></span>No data</span>';

      var sparkHtml = c.series ? sparkline(c.series) : '<div class="spark-empty">No real data available for this country yet.</div>';

      card.innerHTML =
        '<div class="country-card-top">' +
          '<div><span class="country-name">' + c.name + "</span> " +
          '<span class="country-code mono">' + c.code + "</span></div>" +
          chip +
        "</div>" +
        '<div class="country-profile">' + c.profile + "</div>" +
        '<div class="spark-wrap">' + sparkHtml + "</div>" +
        '<div class="country-metrics">' +
          "<span>current <b>" + (c.current != null ? Math.round(c.current) + "%" : "–") + "</b></span>" +
          "<span>norm <b>100%</b></span>" +
          "<span>demand wt. <b>" + c.weight + "%</b></span>" +
        "</div>" +
        (c.source ? '<div class="country-source">Source: ' + c.source + "</div>" : "");
      grid.appendChild(card);
    });
  }

  /* ---------------------------------------------------------------
   * Heatmap + data table
   * ------------------------------------------------------------- */

  function renderHeatmap() {
    var wrap = document.getElementById("heatmapGrid");
    wrap.innerHTML = "";

    var yearsHeader = document.createElement("div");
    yearsHeader.className = "hm-years";
    STATE.years.forEach(function (y) {
      var lab = document.createElement("div");
      lab.className = "hm-year-label";
      lab.textContent = (y % 2 === 0) ? y : "";
      yearsHeader.appendChild(lab);
    });
    wrap.appendChild(yearsHeader);

    var sorted = STATE.countries.slice().sort(function (a, b) { return b.weight - a.weight; });
    sorted.forEach(function (c) {
      var row = document.createElement("div");
      row.className = "hm-row";
      var label = document.createElement("div");
      label.className = "hm-label";
      label.innerHTML = '<span class="country-code mono">' + c.code + "</span><span>" + c.name + "</span>";
      row.appendChild(label);
      STATE.years.forEach(function (year, i) {
        var v = c.series ? c.series[i] : null;
        var cell = document.createElement("div");
        cell.className = "hm-cell";
        if (v != null) {
          var b = BANDS.find(function (bb) { return v >= bb.floor; }) || BANDS[BANDS.length - 1];
          cell.style.background = "var(--" + b.key + ")";
          cell.title = c.name + " · " + year + " · " + Math.round(v) + "% of norm · " + b.label + " (" + b.n + "/5)";
        } else {
          cell.title = c.name + " · " + year + " · no data";
        }
        row.appendChild(cell);
      });
      wrap.appendChild(row);
    });
  }

  function renderDataTable() {
    var wrap = document.getElementById("dataTableWrap");
    var table = document.createElement("table");
    table.className = "data-table";
    var thead = "<thead><tr><th>Country</th>" + STATE.years.map(function (y) { return "<th>" + y + "</th>"; }).join("") + "</tr></thead>";
    var tbody = "<tbody>" + STATE.countries.map(function (c) {
      var cells = STATE.years.map(function (_, i) {
        var v = c.series ? c.series[i] : null;
        return "<td>" + (v != null ? Math.round(v) + "%" : "–") + "</td>";
      }).join("");
      return "<tr><td>" + c.name + " (" + c.code + ")</td>" + cells + "</tr>";
    }).join("") + "</tbody>";
    table.innerHTML = thead + tbody;
    wrap.innerHTML = "";
    wrap.appendChild(table);
  }

  /* ---------------------------------------------------------------
   * Timeline
   * ------------------------------------------------------------- */

  function renderTimeline() {
    var svg = document.getElementById("timelineSvg");
    svg.innerHTML = "";
    var style = getComputedStyle(document.querySelector(".viz-root"));
    var W = 1080, H = 360;
    var padL = 44, padR = 20, padT = 26, padB = 40;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var yMin = 0.5, yMax = 5.5;
    var years = STATE.years;
    var series = STATE.compositeSeries;

    function xFor(i) { return padL + (i / (years.length - 1)) * plotW; }
    function yFor(v) { return padT + (1 - (v - yMin) / (yMax - yMin)) * plotH; }

    for (var gv = 1; gv <= 5; gv++) {
      var gy = yFor(gv);
      svg.appendChild(el("line", { x1: padL, y1: gy, x2: W - padR, y2: gy, stroke: style.getPropertyValue("--grid").trim(), "stroke-width": 1 }));
      var t = el("text", { x: padL - 10, y: gy + 4, "text-anchor": "end", "font-size": "11", fill: style.getPropertyValue("--muted").trim(), "font-family": "ui-monospace, monospace" });
      t.textContent = gv;
      svg.appendChild(t);
    }

    var thresholds = [
      { v: 2.0, label: "Watch" },
      { v: 2.75, label: "Elevated" },
      { v: 3.5, label: "Crisis territory" },
      { v: 4.25, label: "Active crisis" }
    ];
    thresholds.forEach(function (th) {
      var ty = yFor(th.v);
      svg.appendChild(el("line", { x1: padL, y1: ty, x2: W - padR, y2: ty, stroke: style.getPropertyValue("--accent-2").trim(), "stroke-width": 1, "stroke-dasharray": "3,4", opacity: "0.55" }));
    });

    years.forEach(function (yv, i) {
      if (yv % 2 !== 0) return;
      var gx = xFor(i);
      var t = el("text", { x: gx, y: H - padB + 18, "text-anchor": "middle", "font-size": "11", fill: style.getPropertyValue("--muted").trim(), "font-family": "ui-monospace, monospace" });
      t.textContent = yv;
      svg.appendChild(t);
    });

    var segments = [];
    var current = [];
    series.forEach(function (v, i) {
      if (v == null) { if (current.length) segments.push(current); current = []; return; }
      current.push([xFor(i), yFor(v)]);
    });
    if (current.length) segments.push(current);

    segments.forEach(function (pts) {
      var d = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
      svg.appendChild(el("path", { d: d, fill: "none", stroke: style.getPropertyValue("--accent-2").trim(), "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    });
    var lastSeg = segments[segments.length - 1];
    if (lastSeg) {
      var last = lastSeg[lastSeg.length - 1];
      svg.appendChild(el("circle", { cx: last[0], cy: last[1], r: 4, fill: style.getPropertyValue("--accent-2").trim() }));
    }

    var tooltip = document.getElementById("timelineTooltip");
    var hitLayer = el("rect", { x: padL, y: padT, width: plotW, height: plotH, fill: "transparent", "pointer-events": "all" });
    var crosshair = el("line", { y1: padT, y2: H - padB, stroke: style.getPropertyValue("--muted").trim(), "stroke-width": 1, opacity: "0" });
    svg.appendChild(crosshair);
    svg.appendChild(hitLayer);

    hitLayer.addEventListener("mousemove", function (e) {
      var rect = svg.getBoundingClientRect();
      var scaleX = W / rect.width;
      var mx = (e.clientX - rect.left) * scaleX;
      var idxFloat = ((mx - padL) / plotW) * (years.length - 1);
      var idx = Math.max(0, Math.min(years.length - 1, Math.round(idxFloat)));
      var px = xFor(idx);
      crosshair.setAttribute("x1", px); crosshair.setAttribute("x2", px); crosshair.setAttribute("opacity", "0.6");
      var scaleFactorX = rect.width / W, scaleFactorY = rect.height / H;
      var v = series[idx];
      tooltip.style.left = (px * scaleFactorX) + "px";
      tooltip.style.top = (yFor(v != null ? v : 3) * scaleFactorY) + "px";
      tooltip.textContent = years[idx] + " — composite " + (v != null ? v.toFixed(1) + "/5" : "no data");
      tooltip.classList.add("show");
    });
    hitLayer.addEventListener("mouseleave", function () {
      crosshair.setAttribute("opacity", "0");
      tooltip.classList.remove("show");
    });

    var legend = document.getElementById("thresholdLegend");
    legend.innerHTML = "";
    var composeLine = document.createElement("div");
    composeLine.className = "swatch";
    composeLine.innerHTML = '<span class="line" style="background:var(--accent-2)"></span> Composite risk score';
    legend.appendChild(composeLine);
    thresholds.forEach(function (th) {
      var item = document.createElement("div");
      item.className = "swatch";
      item.innerHTML = '<span class="line" style="background:var(--accent-2);opacity:0.55;border-top:1px dashed var(--accent-2)"></span> ' + th.label + " (" + th.v + ")";
      legend.appendChild(item);
    });
  }

  /* ---------------------------------------------------------------
   * Credit-market comparison
   * ------------------------------------------------------------- */

  function renderCreditSection() {
    var section = document.getElementById("creditSection");
    var credit = STATE.credit;
    if (!credit || (!credit.energyHighYield && !credit.financialStress)) {
      section.hidden = true;
      return;
    }
    section.hidden = false;

    var style = getComputedStyle(document.querySelector(".viz-root"));
    var fmtR = function (r) { return r == null ? "not enough data" : (r >= 0 ? "+" : "") + r.toFixed(2); };

    // Stat tiles
    var stats = [];
    if (credit.energyHighYield) {
      stats.push({
        num: credit.energyHighYield.latest.value + (credit.energyHighYield.units === "Percent" ? "%" : ""),
        label: "energy credit spread (" + credit.energyHighYield.latest.period + ")"
      });
    }
    stats.push({ num: fmtR(credit.correlations.financialStress), label: "correlation: risk vs. financial stress index" });
    stats.push({ num: fmtR(credit.correlations.energyHighYield), label: "correlation: risk vs. energy credit spread" });

    var statsRow = document.getElementById("creditStatsRow");
    statsRow.innerHTML = stats.map(function (s) {
      return '<div class="stat-tile"><div class="stat-num tabular">' + s.num + '</div><div class="stat-label">' + s.label + "</div></div>";
    }).join("");

    // Chart: composite z-score vs. financial-stress z-score (energy HY shown via stat tile only, to keep the chart to 2 series)
    var svg = document.getElementById("creditSvg");
    svg.innerHTML = "";
    var W = 1080, H = 300;
    var padL = 44, padR = 20, padT = 20, padB = 40;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var years = STATE.years;
    var compositeZ = credit.compositeZScore;
    var stressZ = credit.financialStress ? credit.financialStress.zScore : null;

    var allVals = compositeZ.concat(stressZ || []).filter(function (v) { return v != null; });
    var rawMin = Math.min.apply(null, allVals.concat([-1]));
    var rawMax = Math.max.apply(null, allVals.concat([1]));
    var pad = (rawMax - rawMin) * 0.15 || 1;
    var yMin = rawMin - pad, yMax = rawMax + pad;

    function xFor(i) { return padL + (i / (years.length - 1)) * plotW; }
    function yFor(v) { return padT + (1 - (v - yMin) / (yMax - yMin)) * plotH; }

    var zeroY = yFor(0);
    svg.appendChild(el("line", { x1: padL, y1: zeroY, x2: W - padR, y2: zeroY, stroke: style.getPropertyValue("--baseline").trim(), "stroke-width": 1, "stroke-dasharray": "2,3" }));
    var zeroLabel = el("text", { x: padL - 10, y: zeroY + 4, "text-anchor": "end", "font-size": "11", fill: style.getPropertyValue("--muted").trim(), "font-family": "ui-monospace, monospace" });
    zeroLabel.textContent = "avg";
    svg.appendChild(zeroLabel);

    years.forEach(function (yv, i) {
      if (yv % 2 !== 0) return;
      var gx = xFor(i);
      var t = el("text", { x: gx, y: H - padB + 18, "text-anchor": "middle", "font-size": "11", fill: style.getPropertyValue("--muted").trim(), "font-family": "ui-monospace, monospace" });
      t.textContent = yv;
      svg.appendChild(t);
    });

    function drawSeries(series, color) {
      if (!series) return null;
      var segments = [];
      var current = [];
      series.forEach(function (v, i) {
        if (v == null) { if (current.length) segments.push(current); current = []; return; }
        current.push([xFor(i), yFor(v)]);
      });
      if (current.length) segments.push(current);
      segments.forEach(function (pts) {
        var d = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
        svg.appendChild(el("path", { d: d, fill: "none", stroke: color, "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      });
      var lastSeg = segments[segments.length - 1];
      if (lastSeg) {
        var last = lastSeg[lastSeg.length - 1];
        svg.appendChild(el("circle", { cx: last[0], cy: last[1], r: 4, fill: color }));
      }
      return segments;
    }

    drawSeries(compositeZ, style.getPropertyValue("--accent-2").trim());
    if (stressZ) drawSeries(stressZ, style.getPropertyValue("--series-credit").trim());

    var tooltip = document.getElementById("creditTooltip");
    var hitLayer = el("rect", { x: padL, y: padT, width: plotW, height: plotH, fill: "transparent", "pointer-events": "all" });
    var crosshair = el("line", { y1: padT, y2: H - padB, stroke: style.getPropertyValue("--muted").trim(), "stroke-width": 1, opacity: "0" });
    svg.appendChild(crosshair);
    svg.appendChild(hitLayer);

    hitLayer.addEventListener("mousemove", function (e) {
      var rect = svg.getBoundingClientRect();
      var scaleX = W / rect.width;
      var mx = (e.clientX - rect.left) * scaleX;
      var idxFloat = ((mx - padL) / plotW) * (years.length - 1);
      var idx = Math.max(0, Math.min(years.length - 1, Math.round(idxFloat)));
      var px = xFor(idx);
      crosshair.setAttribute("x1", px); crosshair.setAttribute("x2", px); crosshair.setAttribute("opacity", "0.6");
      var scaleFactorX = rect.width / W, scaleFactorY = rect.height / H;
      var cv = compositeZ[idx], sv = stressZ ? stressZ[idx] : null;
      tooltip.style.left = (px * scaleFactorX) + "px";
      tooltip.style.top = (yFor(cv != null ? cv : 0) * scaleFactorY) + "px";
      tooltip.textContent = years[idx] + " — risk " + (cv != null ? (cv >= 0 ? "+" : "") + cv.toFixed(1) + "σ" : "n/a") +
        (sv != null ? ", stress " + (sv >= 0 ? "+" : "") + sv.toFixed(1) + "σ" : "");
      tooltip.classList.add("show");
    });
    hitLayer.addEventListener("mouseleave", function () {
      crosshair.setAttribute("opacity", "0");
      tooltip.classList.remove("show");
    });

    var legend = document.getElementById("creditLegend");
    legend.innerHTML = "";
    var l1 = document.createElement("div");
    l1.className = "swatch";
    l1.innerHTML = '<span class="line" style="background:var(--accent-2)"></span> Composite oil-reserve risk (z-score)';
    legend.appendChild(l1);
    if (stressZ) {
      var l2 = document.createElement("div");
      l2.className = "swatch";
      l2.innerHTML = '<span class="line" style="background:var(--series-credit)"></span> ' + (credit.financialStress.title || "Financial stress index") + " (z-score)";
      legend.appendChild(l2);
    }
  }

  /* ---------------------------------------------------------------
   * Footer + header status
   * ------------------------------------------------------------- */

  function renderStatus() {
    var pill = document.getElementById("sourcePill");
    var generated = new Date(STATE.generatedAt);
    var ageDays = (Date.now() - generated.getTime()) / 86400000;
    pill.textContent = "Live: real data · updated " + generated.toISOString().slice(0, 10);
    pill.classList.toggle("is-stale", ageDays > 10);

    document.getElementById("generatedNote").textContent =
      "Data generated " + generated.toISOString().replace("T", " ").slice(0, 16) + " UTC. Window: " + STATE.yearStart + "–" + STATE.yearEnd + ".";

    var sources = STATE.sources || {};
    var fmtFetched = function (s) { return s ? new Date(s.fetchedAt).toISOString().slice(0, 10) : "never"; };
    document.getElementById("footerSourceStatus").textContent =
      "EIA last fetched " + fmtFetched(sources.eia) + ". Eurostat last fetched " + fmtFetched(sources.eurostat) +
      ". JODI last fetched " + fmtFetched(sources.jodi) + ". FRED (credit overlay) last fetched " + fmtFetched(sources.credit) + ".";

    var missing = (STATE.dataQuality && STATE.dataQuality.missingCountries) || [];
    document.getElementById("footerMissing").textContent = missing.length
      ? "No usable data this run for: " + missing.join(", ") + " — shown as \"No data\" rather than estimated."
      : "All 20 tracked economies have data for this run.";
  }

  /* ---------------------------------------------------------------
   * Wire up
   * ------------------------------------------------------------- */

  function renderAll() {
    renderStatus();
    renderGauge();
    renderHero();
    renderBandLegend();
    renderCountryGrid();
    renderHeatmap();
    renderDataTable();
    renderTimeline();
    renderCreditSection();
  }

  async function loadData() {
    var pill = document.getElementById("sourcePill");
    try {
      var res = await fetch("data/reserve-data.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      STATE = await res.json();
      if (!STATE || !Array.isArray(STATE.countries)) throw new Error("Malformed reserve-data.json");

      document.getElementById("app").hidden = false;
      document.getElementById("emptyState").hidden = true;
      renderAll();

      document.getElementById("searchInput").addEventListener("input", renderCountryGrid);
      document.getElementById("sortSelect").addEventListener("change", renderCountryGrid);

      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (mq.addEventListener) mq.addEventListener("change", renderAll);
    } catch (err) {
      console.error("Failed to load reserve-data.json:", err);
      pill.textContent = "No data yet";
      document.getElementById("app").hidden = true;
      document.getElementById("emptyState").hidden = false;
    }
  }

  loadData();
})();
