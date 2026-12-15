import { Resort } from "./resorts";

/** Where people actually stay for some resorts (Airbnb search works better on a town). */
const STAY_NEAR: Record<string, string> = {
  "mt-bachelor": "Bend, Oregon",
  "arapahoe-basin": "Dillon, Colorado",
  loveland: "Georgetown, Colorado",
  "aspen-snowmass": "Snowmass Village, Colorado",
  "jackson-hole": "Teton Village, Wyoming",
  "grand-targhee": "Driggs, Idaho",
  "sun-valley": "Ketchum, Idaho",
  "big-sky": "Big Sky, Montana",
  "sugar-bowl": "Truckee, California",
  "taos": "Taos Ski Valley, New Mexico",
  "lake-louise": "Lake Louise, Alberta",
  "banff-sunshine": "Banff, Alberta",
  "marmot-basin": "Jasper, Alberta",
  "panorama": "Panorama, British Columbia",
  "revelstoke": "Revelstoke, British Columbia",
  "sun-peaks": "Sun Peaks, British Columbia",
  "le-massif": "Baie-Saint-Paul, Quebec",
  "chamonix": "Chamonix-Mont-Blanc, France",
  "megeve": "Megève, France",
  "niseko": "Niseko, Hokkaido, Japan",
  "valle-nevado": "Valle Nevado, Chile",
  "coronet-remarkables": "Queenstown, New Zealand",
  "mt-buller": "Mount Buller, Victoria, Australia",
  whiteface: "Lake Placid, New York",
};

export function stayNear(r: Resort): string {
  return STAY_NEAR[r.id] ?? `${r.name.replace(/\s*\(.*\)/, "")}, ${r.region}`;
}

export function airbnbSearchUrl(r: Resort, opts: { checkin?: string | null; checkout?: string | null; adults?: number }): string {
  const place = stayNear(r)
    .split(",")
    .map((p) => p.trim().replace(/\s+/g, "-"))
    .join("--");
  const q = new URLSearchParams();
  if (opts.checkin) q.set("checkin", opts.checkin);
  if (opts.checkout) q.set("checkout", opts.checkout);
  if (opts.adults) q.set("adults", String(opts.adults));
  const qs = q.toString();
  return `https://www.airbnb.com/s/${encodeURIComponent(place).replace(/%2D/g, "-")}/homes${qs ? `?${qs}` : ""}`;
}

export function isAirbnbUrl(url: string): boolean {
  try {
    return /(^|\.)airbnb\.[a-z.]+$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
