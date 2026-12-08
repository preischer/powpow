import { Resort, midElevationM } from "../resorts";
import { fetchJson } from "./http";

/**
 * Open-Meteo (https://open-meteo.com): free, no key, global. Blends national weather models
 * (NOAA GFS/HRRR, ECMWF, DWD ICON, Météo-France, JMA, GEM...) and downscales to the requested elevation.
 */
export const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
/**
 * The free API allows 10,000 calls/day per IP. Shared cloud IPs can hit that, so an optional
 * commercial key (OPEN_METEO_API_KEY) switches to the customer endpoint.
 */
export const OPEN_METEO_CUSTOMER_URL = "https://customer-api.open-meteo.com/v1/forecast";

const DAILY = [
  "weather_code",
  "snowfall_sum",
  "precipitation_sum",
  "temperature_2m_max",
  "temperature_2m_min",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
] as const;

interface OpenMeteoRaw {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  daily: { time: string[] } & Partial<Record<(typeof DAILY)[number], (number | null)[]>>;
  hourly?: { time: string[]; freezing_level_height?: (number | null)[] };
  hourly_units?: { freezing_level_height?: string };
}

export interface ForecastDay {
  date: string; // YYYY-MM-DD, resort local
  past: boolean;
  snowIn: number;
  precipIn: number;
  highF: number | null;
  lowF: number | null;
  windMph: number | null;
  gustMph: number | null;
  weatherCode: number | null;
  /** Highest freezing level of the day, feet. Above the summit means rain risk all the way up. */
  freezingLevelFt: number | null;
}

export interface ModelForecast {
  timezone: string;
  elevationFt: number;
  days: ForecastDay[];
}

export interface SnowSummary {
  past72hIn: number;
  next72hIn: number;
  next7dIn: number;
  next16dIn: number;
  /** Biggest single forecast day in the next 7 days. */
  bestDay: { date: string; snowIn: number } | null;
}

export function buildUrl(resorts: Resort[], opts: { pastDays: number; forecastDays: number; hourlyFreezing: boolean }): string {
  const p = new URLSearchParams({
    latitude: resorts.map((r) => r.lat).join(","),
    longitude: resorts.map((r) => r.lon).join(","),
    elevation: resorts.map((r) => midElevationM(r)).join(","),
    daily: DAILY.join(","),
    past_days: String(opts.pastDays),
    forecast_days: String(opts.forecastDays),
    timezone: "auto",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
  });
  if (opts.hourlyFreezing) p.set("hourly", "freezing_level_height");
  const key = process.env.OPEN_METEO_API_KEY;
  if (key) {
    p.set("apikey", key);
    return `${OPEN_METEO_CUSTOMER_URL}?${p.toString()}`;
  }
  return `${OPEN_METEO_URL}?${p.toString()}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function parseOpenMeteo(raw: OpenMeteoRaw, pastDays: number): ModelForecast {
  const d = raw.daily;
  // With imperial units Open-Meteo already returns heights in feet; otherwise meters.
  const fzToFt = raw.hourly_units?.freezing_level_height === "ft" ? 1 : 3.28084;
  const freezeByDate = new Map<string, number>();
  if (raw.hourly?.freezing_level_height) {
    raw.hourly.time.forEach((t, i) => {
      const v = raw.hourly!.freezing_level_height![i];
      if (v == null) return;
      const date = t.slice(0, 10);
      freezeByDate.set(date, Math.max(freezeByDate.get(date) ?? -Infinity, v));
    });
  }
  const at = (k: (typeof DAILY)[number], i: number) => {
    const v = d[k]?.[i];
    return v == null ? null : v;
  };
  const days: ForecastDay[] = d.time.map((date, i) => {
    const fz = freezeByDate.get(date);
    return {
      date,
      past: i < pastDays,
      snowIn: round1(at("snowfall_sum", i) ?? 0),
      precipIn: round1(at("precipitation_sum", i) ?? 0),
      highF: at("temperature_2m_max", i),
      lowF: at("temperature_2m_min", i),
      windMph: at("wind_speed_10m_max", i),
      gustMph: at("wind_gusts_10m_max", i),
      weatherCode: at("weather_code", i),
      freezingLevelFt: fz == null ? null : Math.round(fz * fzToFt),
    };
  });
  return { timezone: raw.timezone, elevationFt: Math.round(raw.elevation * 3.28084), days };
}

export function summarize(f: ModelForecast): SnowSummary {
  const past = f.days.filter((d) => d.past);
  const future = f.days.filter((d) => !d.past);
  const sum = (ds: ForecastDay[]) => round1(ds.reduce((a, d) => a + d.snowIn, 0));
  const next7 = future.slice(0, 7);
  const best = next7.reduce<ForecastDay | null>((b, d) => (!b || d.snowIn > b.snowIn ? d : b), null);
  return {
    past72hIn: sum(past.slice(-3)),
    next72hIn: sum(future.slice(0, 3)),
    next7dIn: sum(next7),
    next16dIn: sum(future),
    bestDay: best && best.snowIn > 0 ? { date: best.date, snowIn: best.snowIn } : null,
  };
}

export async function getModelForecast(resort: Resort): Promise<ModelForecast> {
  const pastDays = 7;
  const raw = await fetchJson<OpenMeteoRaw>("Open-Meteo", buildUrl([resort], { pastDays, forecastDays: 16, hourlyFreezing: true }), 1800);
  return parseOpenMeteo(raw, pastDays);
}

/** One batched request for many resorts (Open-Meteo accepts comma-separated coordinates). */
export async function getModelForecasts(resorts: Resort[]): Promise<Record<string, ModelForecast>> {
  const pastDays = 3;
  const out: Record<string, ModelForecast> = {};
  // Keep URLs reasonably short.
  for (let i = 0; i < resorts.length; i += 20) {
    const chunk = resorts.slice(i, i + 20);
    const raw = await fetchJson<OpenMeteoRaw | OpenMeteoRaw[]>("Open-Meteo", buildUrl(chunk, { pastDays, forecastDays: 16, hourlyFreezing: false }), 1800);
    const arr = Array.isArray(raw) ? raw : [raw];
    chunk.forEach((r, j) => {
      if (arr[j]) out[r.id] = parseOpenMeteo(arr[j], pastDays);
    });
  }
  return out;
}

const WMO: Record<number, string> = {
  0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Rain showers", 81: "Rain showers", 82: "Heavy rain showers", 85: "Snow showers", 86: "Heavy snow showers",
  95: "Thunderstorm", 96: "Thunderstorm, hail", 99: "Thunderstorm, hail",
};
export function describeWeatherCode(code: number | null): string {
  if (code == null) return "";
  return WMO[code] ?? "";
}
