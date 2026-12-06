import { Resort } from "../resorts";
import { fetchJson } from "./http";

/** National Weather Service API (https://api.weather.gov): official US forecasts, no key, needs a User-Agent. */
const NWS = "https://api.weather.gov";
const GEO = { Accept: "application/geo+json" };

interface PointsRaw {
  properties: {
    forecast: string;
    forecastGridData: string;
    timeZone: string;
    gridId: string;
    gridX: number;
    gridY: number;
    relativeLocation?: { properties?: { city?: string; state?: string } };
  };
}
interface ForecastRaw {
  properties: {
    updated?: string;
    generatedAt?: string;
    periods: {
      number: number;
      name: string;
      startTime: string;
      isDaytime: boolean;
      temperature: number;
      temperatureUnit: string;
      windSpeed: string;
      windDirection: string;
      shortForecast: string;
      detailedForecast: string;
      icon?: string;
    }[];
  };
}
interface GridRaw {
  properties: {
    updateTime?: string;
    snowfallAmount?: { uom?: string; values: { validTime: string; value: number | null }[] };
  };
}

export interface NwsPeriod {
  name: string;
  startTime: string;
  isDaytime: boolean;
  temperatureF: number;
  wind: string;
  shortForecast: string;
  detailedForecast: string;
}
export interface NwsForecast {
  office: string;
  forecastUrl: string;
  pageUrl: string;
  updated: string | null;
  periods: NwsPeriod[];
  /** Official NWS snowfall by local date, inches. */
  snowByDate: { date: string; snowIn: number }[];
}

/** Parse an ISO-8601 duration like PT6H, P1D, P1DT12H into hours. */
export function durationHours(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(iso);
  if (!m) return 0;
  return Number(m[1] || 0) * 24 + Number(m[2] || 0) + Number(m[3] || 0) / 60;
}

function localDate(ms: number, tz: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

/**
 * NWS gridpoint snowfall comes as variable-length intervals ("2026-12-06T12:00:00+00:00/PT6H") in mm.
 * Split each interval across local calendar days in proportion to its hours.
 */
export function snowfallByLocalDate(values: { validTime: string; value: number | null }[], tz: string, uom = "wmoUnit:mm"): { date: string; snowIn: number }[] {
  const unit = uom.split(":").pop();
  const toIn = unit === "cm" ? 1 / 2.54 : unit === "m" ? 39.3701 : 1 / 25.4;
  const totals = new Map<string, number>();
  for (const v of values) {
    if (v.value == null) continue;
    const [start, dur] = v.validTime.split("/");
    const hours = durationHours(dur);
    const t0 = Date.parse(start);
    if (!hours || Number.isNaN(t0)) continue;
    const perHour = v.value / hours;
    for (let h = 0; h < hours; h++) {
      const date = localDate(t0 + h * 3600_000, tz);
      totals.set(date, (totals.get(date) ?? 0) + perHour);
    }
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, mm]) => ({ date, snowIn: Math.round(mm * toIn * 10) / 10 }));
}

export async function getNwsForecast(resort: Resort): Promise<NwsForecast> {
  const pt = await fetchJson<PointsRaw>("NWS", `${NWS}/points/${resort.lat.toFixed(4)},${resort.lon.toFixed(4)}`, 86400, { headers: GEO });
  const p = pt.properties;
  const [fc, grid] = await Promise.all([
    fetchJson<ForecastRaw>("NWS", p.forecast, 1800, { headers: GEO }),
    fetchJson<GridRaw>("NWS", p.forecastGridData, 1800, { headers: GEO }),
  ]);
  const snow = grid.properties.snowfallAmount;
  return {
    office: p.gridId,
    forecastUrl: p.forecast,
    pageUrl: `https://forecast.weather.gov/MapClick.php?lat=${resort.lat}&lon=${resort.lon}`,
    updated: fc.properties.updated ?? fc.properties.generatedAt ?? null,
    periods: fc.properties.periods.map((x) => ({
      name: x.name,
      startTime: x.startTime,
      isDaytime: x.isDaytime,
      temperatureF: x.temperatureUnit === "C" ? Math.round((x.temperature * 9) / 5 + 32) : x.temperature,
      wind: `${x.windDirection} ${x.windSpeed}`.trim(),
      shortForecast: x.shortForecast,
      detailedForecast: x.detailedForecast,
    })),
    snowByDate: snow ? snowfallByLocalDate(snow.values, p.timeZone, snow.uom) : [],
  };
}
