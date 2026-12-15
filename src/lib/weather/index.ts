import { RESORTS, Resort } from "../resorts";
import { settle, Result } from "./http";
import { getModelForecast, getModelForecasts, summarize, ModelForecast, SnowSummary } from "./openmeteo";
import { getNwsForecast, NwsForecast } from "./nws";
import { getSnotel, SnotelReading } from "./snotel";

export * from "./openmeteo";
export type { NwsForecast } from "./nws";
export type { SnotelReading } from "./snotel";

export interface ResortConditions {
  resort: Resort;
  model: Result<ModelForecast>;
  summary: SnowSummary | null;
  nws: Result<NwsForecast> | null; // null = not covered (outside US)
  snotel: Result<SnotelReading | null> | null;
  fetchedAt: string;
}

export async function getConditions(resort: Resort): Promise<ResortConditions> {
  const us = resort.country === "US";
  const [model, nws, snotel] = await Promise.all([
    settle(getModelForecast(resort)),
    us ? settle(getNwsForecast(resort)) : Promise.resolve(null),
    us ? settle(getSnotel(resort)) : Promise.resolve(null),
  ]);
  return { resort, model, summary: model.ok ? summarize(model.data) : null, nws, snotel, fetchedAt: new Date().toISOString() };
}

export interface RadarRow {
  resort: Resort;
  forecast: ModelForecast | null;
  summary: SnowSummary | null;
}

/** Snow outlook for many resorts in one batched Open-Meteo request. */
export async function getRadar(resorts: Resort[] = RESORTS): Promise<{ rows: RadarRow[]; error: string | null }> {
  const res = await settle(getModelForecasts(resorts));
  const map = res.ok ? res.data : {};
  return {
    rows: resorts.map((r) => ({ resort: r, forecast: map[r.id] ?? null, summary: map[r.id] ? summarize(map[r.id]) : null })),
    error: res.ok ? null : res.error,
  };
}
