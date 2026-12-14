/**
 * Where each resort publishes lift/terrain status.
 * - vail: Vail Resorts terrain pages embed `FR.TerrainStatusFeed` JSON (exact lift + trail status).
 * - powdr: POWDR resorts' "agent-friendly" Markdown tables (lifts, trails, snow report).
 * - page: the resort's own status page or text report, read by Gemini.
 * Resorts not listed (or whose page is blocked / rendered only in the browser) fall back to Gemini with Google Search.
 */
export type StatusSource = { kind: "vail"; url: string } | { kind: "powdr"; api: string } | { kind: "page"; url: string };

export const STATUS_SOURCES: Record<string, StatusSource> = {
  vail: { kind: "vail", url: "https://www.vail.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx" },
  breckenridge: { kind: "vail", url: "https://www.breckenridge.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx" },
  // POWDR publishes Markdown meant for programs ("agent-friendly").
  "mt-bachelor": { kind: "powdr", api: "https://api.mtbachelor.com" },
  snowbird: { kind: "powdr", api: "https://api.snowbird.com" },
  loveland: { kind: "page", url: "https://skiloveland.com/trail-lift-report/" },
  alta: { kind: "page", url: "https://www.alta.com/lift-terrain-status" },
  snowbasin: { kind: "page", url: "https://www.snowbasin.com/the-mountain/mountain-report/" },
  "sugar-bowl": { kind: "page", url: "https://www.sugarbowl.com/conditions" },
  "sun-valley": { kind: "page", url: "https://www.sunvalley.com/the-mountain/mountain-report" },
  "grand-targhee": { kind: "page", url: "https://www.grandtarghee.com/mountain/reports-hours/lifts-trails-report" },
  "lake-louise": { kind: "page", url: "https://www.skilouise.com/explore-winter/winter-ski-ride/lift-runs-parks-status/" },
  "banff-sunshine": { kind: "page", url: "https://www.skibanff.com/the-mountain/mountain-report/lifts-trails-report" },
  panorama: { kind: "page", url: "https://www.panoramaresort.com/panorama-today/daily-snow-report" },
  revelstoke: { kind: "page", url: "https://www.revelstokemountainresort.com/mountain/conditions/lifts-grooming/" },
  "sun-peaks": { kind: "page", url: "https://www.sunpeaksresort.com/ski-ride/weather-conditions-cams/lifts-trail-status" },
  bromont: { kind: "page", url: "https://www.bromontmontagne.com/conditions-detaillees/" },
  "le-massif": { kind: "page", url: "https://www.lemassif.com/fr/montagne/hiver/remontees-pistes-et-damage" },
  chamonix: { kind: "page", url: "https://www.chamonix.com/informations-remontees-mecaniques-en-temps-reel" },
  niseko: { kind: "page", url: "https://www.niseko.ne.jp/en/niseko-lift-status/" },
};
