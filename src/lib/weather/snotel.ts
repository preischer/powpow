import { Resort, distanceKm, midElevationM } from "../resorts";
import { fetchJson } from "./http";

/**
 * NRCS SNOTEL via the Air & Water Database REST API (https://wcc.sc.egov.usda.gov/awdbRestApi/).
 * Real measured snowpack from automated stations in the western US. No key needed.
 */
const AWDB = "https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1";

export interface SnotelStation {
  triplet: string;
  name: string;
  lat: number;
  lon: number;
  elevationFt: number;
}

interface StationRaw {
  stationTriplet: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation: number;
}

interface DataRaw {
  stationTriplet: string;
  data?: { stationElement?: { elementCode?: string }; values?: { date: string; value: number | null }[] }[];
}

export interface SnotelReading {
  station: SnotelStation;
  distanceKm: number;
  stationUrl: string;
  /** Most recent daily observation date. */
  asOf: string | null;
  depthIn: number | null;
  sweIn: number | null;
  depthChange24hIn: number | null;
  depthChange72hIn: number | null;
  depthChange7dIn: number | null;
  sweChange72hIn: number | null;
  airTempF: number | null;
  /** Daily snow depth series for a sparkline. */
  series: { date: string; depthIn: number | null }[];
}

export async function getStations(state: string): Promise<SnotelStation[]> {
  const url = `${AWDB}/stations?stationTriplets=${encodeURIComponent(`*:${state}:SNTL`)}&activeOnly=true&returnStationElements=false`;
  const raw = await fetchJson<StationRaw[]>("SNOTEL", url, 86400);
  return raw
    .filter((s) => s.latitude != null && s.longitude != null)
    .map((s) => ({ triplet: s.stationTriplet, name: s.name, lat: s.latitude, lon: s.longitude, elevationFt: s.elevation }));
}

/** Nearest station, nudged toward one at a similar elevation (300 ft of elevation counts like 1 km). */
export function pickStation(resort: Resort, stations: SnotelStation[], maxKm = 40): { station: SnotelStation; km: number } | null {
  const targetFt = midElevationM(resort) / 0.3048;
  let best: { station: SnotelStation; km: number; score: number } | null = null;
  for (const s of stations) {
    const km = distanceKm(resort.lat, resort.lon, s.lat, s.lon);
    if (km > maxKm) continue;
    const score = km + Math.abs((s.elevationFt ?? targetFt) - targetFt) / 300;
    if (!best || score < best.score) best = { station: s, km, score };
  }
  return best ? { station: best.station, km: Math.round(best.km * 10) / 10 } : null;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function parseReadings(raw: DataRaw[]): Omit<SnotelReading, "station" | "distanceKm" | "stationUrl"> {
  const byEl: Record<string, Map<string, number | null>> = {};
  for (const st of raw) {
    for (const el of st.data ?? []) {
      const code = el.stationElement?.elementCode;
      if (!code) continue;
      const m = (byEl[code] ??= new Map());
      for (const v of el.values ?? []) m.set(v.date.slice(0, 10), v.value);
    }
  }
  const dates = [...new Set(Object.values(byEl).flatMap((m) => [...m.keys()]))].sort();
  const depth = byEl.SNWD ?? new Map();
  const swe = byEl.WTEQ ?? new Map();
  const temp = byEl.TOBS ?? new Map();
  // Latest date that actually has a depth or SWE value
  const latest = [...dates].reverse().find((d) => depth.get(d) != null || swe.get(d) != null) ?? null;
  const shift = (date: string, days: number) => {
    const t = new Date(date + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() - days);
    return isoDate(t);
  };
  const delta = (m: Map<string, number | null>, days: number) => {
    if (!latest) return null;
    const a = m.get(latest);
    const b = m.get(shift(latest, days));
    return a == null || b == null ? null : Math.round((a - b) * 10) / 10;
  };
  return {
    asOf: latest,
    depthIn: latest ? depth.get(latest) ?? null : null,
    sweIn: latest ? swe.get(latest) ?? null : null,
    depthChange24hIn: delta(depth, 1),
    depthChange72hIn: delta(depth, 3),
    depthChange7dIn: delta(depth, 7),
    sweChange72hIn: delta(swe, 3),
    airTempF: latest ? temp.get(latest) ?? null : null,
    series: dates.map((d) => ({ date: d, depthIn: depth.get(d) ?? null })),
  };
}

export async function getSnotel(resort: Resort): Promise<SnotelReading | null> {
  if (resort.country !== "US" || !resort.state) return null;
  const stations = await getStations(resort.state);
  const pick = pickStation(resort, stations);
  if (!pick) return null;
  const end = new Date();
  const begin = new Date(end.getTime() - 14 * 86400_000);
  const url =
    `${AWDB}/data?stationTriplets=${encodeURIComponent(pick.station.triplet)}` +
    `&elements=SNWD,WTEQ,TOBS&duration=DAILY&beginDate=${isoDate(begin)}&endDate=${isoDate(end)}`;
  const raw = await fetchJson<DataRaw[]>("SNOTEL", url, 3600);
  const [id, st] = pick.station.triplet.split(":");
  return {
    station: pick.station,
    distanceKm: pick.km,
    stationUrl: `https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=${id}&state=${st?.toLowerCase()}`,
    ...parseReadings(raw),
  };
}
