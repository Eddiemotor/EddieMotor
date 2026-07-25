// Registry of the 20 economies tracked on the board.
//
// `weight` is each country's approximate share of global oil demand, used to
// build the demand-weighted composite score (20 economies ≈ 96% of world
// consumption; weights are illustrative approximations, not a cited figure).
//
// `jodiNames` lists the strings JODI's COUNTRY reference column has used for
// this economy (JODI's naming has drifted over the years, e.g. "Korea,
// Rep. of" vs "South Korea") — build-data.js matches on any of these,
// case-insensitively. `iso2` is used for the EIA lookup (US only) and as a
// fallback match key.

export const COUNTRIES = [
  { code: "US", iso2: "US", name: "United States", isMajor: true, weight: 20, source: "EIA",
    jodiNames: ["United States", "USA"],
    profile: "Strategic swing reserve — home to the largest single SPR release in history (2022)." },
  { code: "CN", iso2: "CN", name: "China", isMajor: true, weight: 17, source: "JODI",
    jodiNames: ["China", "China (Mainland)", "People's Republic of China"],
    profile: "Aggressive reserve accumulator — but Beijing doesn't publish real SPR levels; this figure is a market estimate, not an official disclosure." },
  { code: "IN", iso2: "IN", name: "India", isMajor: false, weight: 8, source: "JODI",
    jodiNames: ["India"],
    profile: "Strategic reserve program still young; demand growth is outrunning stock-building." },
  { code: "SA", iso2: "SA", name: "Saudi Arabia", isMajor: false, weight: 6, source: "JODI",
    jodiNames: ["Saudi Arabia"],
    profile: "Spare production capacity as buffer — OPEC+ cuts eat directly into this margin." },
  { code: "RU", iso2: "RU", name: "Russia", isMajor: false, weight: 6, source: "JODI",
    jodiNames: ["Russia", "Russian Federation"],
    profile: "Export and storage infrastructure under sustained sanctions pressure since 2022." },
  { code: "JP", iso2: "JP", name: "Japan", isMajor: true, weight: 4, source: "JODI",
    jodiNames: ["Japan"],
    profile: "Among the deepest reserve holders — but leans on stock draws after supply shocks." },
  { code: "DE", iso2: "DE", name: "Germany", isMajor: true, weight: 4, source: "EUROSTAT",
    jodiNames: ["Germany"],
    profile: "2022 exposed a deep reliance on piped Russian supply; still rebuilding buffers." },
  { code: "BR", iso2: "BR", name: "Brazil", isMajor: false, weight: 4, source: "JODI",
    jodiNames: ["Brazil"],
    profile: "Pre-salt output growth has been steadily widening its own buffer." },
  { code: "CA", iso2: "CA", name: "Canada", isMajor: true, weight: 3, source: "JODI",
    jodiNames: ["Canada"],
    profile: "Oil-sands reserves keep this one of the least stressed profiles on the board." },
  { code: "KR", iso2: "KR", name: "South Korea", isMajor: false, weight: 3, source: "JODI",
    jodiNames: ["South Korea", "Korea, Rep. of", "Republic of Korea"],
    profile: "Almost entirely import-dependent; supply shocks land hard and fast." },
  { code: "FR", iso2: "FR", name: "France", isMajor: true, weight: 3, source: "EUROSTAT",
    jodiNames: ["France"],
    profile: "Nuclear-heavy grid softens but doesn't remove oil exposure." },
  { code: "GB", iso2: "GB", name: "United Kingdom", isMajor: false, weight: 3, source: "JODI",
    jodiNames: ["United Kingdom", "UK"],
    profile: "Two decades of North Sea decline have steadily eroded self-sufficiency." },
  { code: "MX", iso2: "MX", name: "Mexico", isMajor: false, weight: 3, source: "JODI",
    jodiNames: ["Mexico"],
    profile: "Pemex's long output decline keeps structurally thinning this margin." },
  { code: "ID", iso2: "ID", name: "Indonesia", isMajor: false, weight: 3, source: "JODI",
    jodiNames: ["Indonesia"],
    profile: "Flipped from exporter to net importer in the 2000s; still adjusting." },
  { code: "AE", iso2: "AE", name: "United Arab Emirates", isMajor: false, weight: 3, source: "JODI",
    jodiNames: ["United Arab Emirates", "UAE"],
    profile: "Large spare capacity keeps this one comfortably in the low-risk band." },
  { code: "IT", iso2: "IT", name: "Italy", isMajor: false, weight: 2, source: "EUROSTAT",
    jodiNames: ["Italy"],
    profile: "Among the hardest-hit in Europe's 2022 scramble away from Russian barrels." },
  { code: "NL", iso2: "NL", name: "Netherlands", isMajor: false, weight: 2, source: "EUROSTAT",
    jodiNames: ["Netherlands"],
    profile: "Rotterdam/ARA trading-hub storage keeps this one of Europe's deepest buffers." },
  { code: "NG", iso2: "NG", name: "Nigeria", isMajor: false, weight: 2, source: "JODI",
    jodiNames: ["Nigeria"],
    profile: "Chronic underinvestment in refining and storage despite exporter status." },
  { code: "AU", iso2: "AU", name: "Australia", isMajor: false, weight: 2, source: "JODI",
    jodiNames: ["Australia"],
    profile: "Has run below the IEA's 90-day benchmark for most of the last decade." },
  { code: "ES", iso2: "ES", name: "Spain", isMajor: false, weight: 2, source: "EUROSTAT",
    jodiNames: ["Spain"],
    profile: "Heavy import dependence left it exposed in the 2022 price spike." }
];

export const MAJOR_CODES = COUNTRIES.filter((c) => c.isMajor).map((c) => c.code);
export const TOTAL_WEIGHT = COUNTRIES.reduce((s, c) => s + c.weight, 0);
