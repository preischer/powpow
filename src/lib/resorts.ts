export type Pass = "mountain_collective" | "ikon" | "epic";

export interface Resort {
  id: string;
  name: string;
  region: string; // human readable, e.g. "Utah, USA"
  country: "US" | "CA" | "FR" | "JP" | "CL" | "NZ" | "AU";
  /** Two-letter US state code, used for SNOTEL station lookup. */
  state?: string;
  lat: number;
  lon: number;
  /** Elevations in feet. */
  baseFt: number;
  summitFt: number;
  passes: Pass[];
  website: string;
}

export const PASS_LABEL: Record<Pass, string> = {
  mountain_collective: "Mountain Collective",
  ikon: "Ikon",
  epic: "Epic",
};

/**
 * Mountain Collective 2026/27 destinations (27 incl. Coronet Peak + The Remarkables as one),
 * plus Mt. Bachelor (Bend), Vail, Breckenridge, Arapahoe Basin and Loveland.
 * Coordinates point at the main ski area; elevations are lift-served base/summit.
 * Pass membership other than Mountain Collective is a convenience hint, verify before buying.
 */
export const RESORTS: Resort[] = [
  // ---- Colorado / Bend (the group's regulars) ----
  { id: "mt-bachelor", name: "Mt. Bachelor (Bend)", region: "Oregon, USA", country: "US", state: "OR", lat: 43.9792, lon: -121.6886, baseFt: 5700, summitFt: 9065, passes: ["ikon"], website: "https://www.mtbachelor.com" },
  { id: "vail", name: "Vail", region: "Colorado, USA", country: "US", state: "CO", lat: 39.6061, lon: -106.355, baseFt: 8120, summitFt: 11570, passes: ["epic"], website: "https://www.vail.com" },
  { id: "breckenridge", name: "Breckenridge", region: "Colorado, USA", country: "US", state: "CO", lat: 39.4817, lon: -106.0384, baseFt: 9600, summitFt: 12998, passes: ["epic"], website: "https://www.breckenridge.com" },
  { id: "arapahoe-basin", name: "Arapahoe Basin", region: "Colorado, USA", country: "US", state: "CO", lat: 39.6425, lon: -105.8719, baseFt: 10780, summitFt: 13050, passes: ["ikon"], website: "https://www.arapahoebasin.com" },
  { id: "loveland", name: "Loveland", region: "Colorado, USA", country: "US", state: "CO", lat: 39.68, lon: -105.8979, baseFt: 10800, summitFt: 13010, passes: [], website: "https://skiloveland.com" },
  { id: "aspen-snowmass", name: "Aspen Snowmass", region: "Colorado, USA", country: "US", state: "CO", lat: 39.2084, lon: -106.949, baseFt: 8104, summitFt: 12510, passes: ["mountain_collective", "ikon"], website: "https://www.aspensnowmass.com" },
  // ---- Mountain Collective: rest of USA ----
  { id: "alta", name: "Alta", region: "Utah, USA", country: "US", state: "UT", lat: 40.5884, lon: -111.6386, baseFt: 8530, summitFt: 10550, passes: ["mountain_collective", "ikon"], website: "https://www.alta.com" },
  { id: "snowbird", name: "Snowbird", region: "Utah, USA", country: "US", state: "UT", lat: 40.581, lon: -111.6566, baseFt: 7760, summitFt: 11000, passes: ["mountain_collective", "ikon"], website: "https://www.snowbird.com" },
  { id: "snowbasin", name: "Snowbasin", region: "Utah, USA", country: "US", state: "UT", lat: 41.216, lon: -111.8569, baseFt: 6391, summitFt: 9350, passes: ["mountain_collective", "ikon"], website: "https://www.snowbasin.com" },
  { id: "sugar-bowl", name: "Sugar Bowl", region: "California, USA", country: "US", state: "CA", lat: 39.3045, lon: -120.3362, baseFt: 6883, summitFt: 8383, passes: ["mountain_collective", "ikon"], website: "https://www.sugarbowl.com" },
  { id: "sun-valley", name: "Sun Valley", region: "Idaho, USA", country: "US", state: "ID", lat: 43.6711, lon: -114.3653, baseFt: 5750, summitFt: 9150, passes: ["mountain_collective", "ikon"], website: "https://www.sunvalley.com" },
  { id: "big-sky", name: "Big Sky", region: "Montana, USA", country: "US", state: "MT", lat: 45.2857, lon: -111.4012, baseFt: 7500, summitFt: 11166, passes: ["mountain_collective", "ikon"], website: "https://bigskyresort.com" },
  { id: "grand-targhee", name: "Grand Targhee", region: "Wyoming, USA", country: "US", state: "WY", lat: 43.7903, lon: -110.958, baseFt: 7851, summitFt: 9920, passes: ["mountain_collective"], website: "https://www.grandtarghee.com" },
  { id: "jackson-hole", name: "Jackson Hole", region: "Wyoming, USA", country: "US", state: "WY", lat: 43.5875, lon: -110.8279, baseFt: 6311, summitFt: 10450, passes: ["mountain_collective", "ikon"], website: "https://www.jacksonhole.com" },
  { id: "taos", name: "Taos Ski Valley", region: "New Mexico, USA", country: "US", state: "NM", lat: 36.596, lon: -105.4545, baseFt: 9207, summitFt: 12481, passes: ["mountain_collective", "ikon"], website: "https://www.skitaos.com" },
  { id: "sugarloaf", name: "Sugarloaf", region: "Maine, USA", country: "US", state: "ME", lat: 45.0314, lon: -70.3131, baseFt: 1417, summitFt: 4237, passes: ["mountain_collective", "ikon"], website: "https://www.sugarloaf.com" },
  { id: "sunday-river", name: "Sunday River", region: "Maine, USA", country: "US", state: "ME", lat: 44.4734, lon: -70.857, baseFt: 800, summitFt: 3140, passes: ["mountain_collective", "ikon"], website: "https://www.sundayriver.com" },
  { id: "whiteface", name: "Whiteface", region: "New York, USA", country: "US", state: "NY", lat: 44.3659, lon: -73.9026, baseFt: 1220, summitFt: 4650, passes: ["mountain_collective"], website: "https://whiteface.com" },
  // ---- Mountain Collective: Canada ----
  { id: "lake-louise", name: "Lake Louise", region: "Alberta, Canada", country: "CA", lat: 51.4419, lon: -116.1622, baseFt: 5400, summitFt: 8650, passes: ["mountain_collective", "ikon"], website: "https://www.skilouise.com" },
  { id: "banff-sunshine", name: "Banff Sunshine", region: "Alberta, Canada", country: "CA", lat: 51.0785, lon: -115.7731, baseFt: 5440, summitFt: 9200, passes: ["mountain_collective", "ikon"], website: "https://www.skibanff.com" },
  { id: "marmot-basin", name: "Marmot Basin", region: "Alberta, Canada", country: "CA", lat: 52.8, lon: -118.083, baseFt: 5534, summitFt: 8570, passes: ["mountain_collective"], website: "https://www.skimarmot.com" },
  { id: "panorama", name: "Panorama", region: "British Columbia, Canada", country: "CA", lat: 50.46, lon: -116.238, baseFt: 3770, summitFt: 7800, passes: ["mountain_collective"], website: "https://www.panoramaresort.com" },
  { id: "revelstoke", name: "Revelstoke", region: "British Columbia, Canada", country: "CA", lat: 50.958, lon: -118.163, baseFt: 1680, summitFt: 7300, passes: ["mountain_collective", "ikon"], website: "https://www.revelstokemountainresort.com" },
  { id: "sun-peaks", name: "Sun Peaks", region: "British Columbia, Canada", country: "CA", lat: 50.884, lon: -119.882, baseFt: 3930, summitFt: 7060, passes: ["mountain_collective"], website: "https://www.sunpeaksresort.com" },
  { id: "bromont", name: "Bromont", region: "Quebec, Canada", country: "CA", lat: 45.316, lon: -72.651, baseFt: 600, summitFt: 1850, passes: ["mountain_collective"], website: "https://www.bromontmontagne.com" },
  { id: "le-massif", name: "Le Massif de Charlevoix", region: "Quebec, Canada", country: "CA", lat: 47.283, lon: -70.57, baseFt: 118, summitFt: 2526, passes: ["mountain_collective"], website: "https://www.lemassif.com" },
  // ---- Mountain Collective: international ----
  { id: "chamonix", name: "Chamonix Mont-Blanc", region: "Haute-Savoie, France", country: "FR", lat: 45.93, lon: 6.87, baseFt: 3396, summitFt: 10700, passes: ["mountain_collective"], website: "https://www.chamonix.com" },
  { id: "megeve", name: "Megève", region: "Haute-Savoie, France", country: "FR", lat: 45.8567, lon: 6.6175, baseFt: 3650, summitFt: 7700, passes: ["mountain_collective"], website: "https://megeve.com" },
  { id: "niseko", name: "Niseko United", region: "Hokkaido, Japan", country: "JP", lat: 42.8625, lon: 140.6987, baseFt: 1000, summitFt: 3800, passes: ["mountain_collective"], website: "https://www.niseko.ne.jp" },
  { id: "valle-nevado", name: "Valle Nevado", region: "Santiago, Chile", country: "CL", lat: -33.357, lon: -70.249, baseFt: 9350, summitFt: 12040, passes: ["mountain_collective"], website: "https://vallenevado.com" },
  { id: "coronet-remarkables", name: "Coronet Peak & The Remarkables", region: "Queenstown, New Zealand", country: "NZ", lat: -44.926, lon: 168.735, baseFt: 3800, summitFt: 5410, passes: ["mountain_collective"], website: "https://www.nzski.com" },
  { id: "mt-buller", name: "Mt. Buller", region: "Victoria, Australia", country: "AU", lat: -37.145, lon: 146.438, baseFt: 4593, summitFt: 5925, passes: ["mountain_collective"], website: "https://www.mtbuller.com.au" },
];

export const RESORT_BY_ID: Record<string, Resort> = Object.fromEntries(RESORTS.map((r) => [r.id, r]));

export function getResort(id: string): Resort | undefined {
  return RESORT_BY_ID[id];
}

/** Mid-mountain elevation in meters, used to downscale model forecasts. */
export function midElevationM(r: Resort): number {
  return Math.round(((r.baseFt + r.summitFt) / 2) * 0.3048);
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
