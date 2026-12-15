import { getDb } from "../db";
import type { Resort } from "../resorts";
import type { ResortStatus } from "./types";

/** One saved reading per resort per local day: resortStatusHistory/{resortId}/days/{YYYY-MM-DD}. */
export interface DayReading {
  date: string;
  pct: number | null;
  liftsOpen: number | null;
  liftsTotal: number | null;
  state: ResortStatus["state"];
}

/** Resort-local date, close enough for day buckets: offset from longitude (15° per hour). */
export function localDate(resort: Resort, at = new Date()) {
  return new Date(at.getTime() + Math.round(resort.lon / 15) * 3_600_000).toISOString().slice(0, 10);
}

/** Hour of day (0-23) at the resort, from its longitude. Good enough for "before the lifts spin". */
export function localHour(resort: Resort, at = new Date()) {
  return new Date(at.getTime() + Math.round(resort.lon / 15) * 3_600_000).getUTCHours();
}

/**
 * Some resorts (Alta, for one) mark every lift closed overnight and flip them open as they
 * start spinning. A reading before 10 AM local that says nothing is open, when the last
 * reading from the past day had terrain open, is that overnight reset, not a closure. Same after
 * 4 PM, when lifts stop for the night.
 */
export function isOvernightReset(resort: Resort, next: ResortStatus, prev: ResortStatus | null | undefined, now = new Date()) {
  const hour = localHour(resort, now);
  if (!prev || (hour >= 10 && hour < 16)) return false;
  if (now.getTime() - Date.parse(prev.checkedAt) > 30 * 3_600_000) return false;
  const nextPct = pctOf(next);
  const prevPct = pctOf(prev);
  const nextNone = (next.lifts?.open ?? 0) === 0 && (nextPct ?? 0) === 0;
  const prevOpen = (prevPct ?? 0) > 0 || prev.state === "open";
  return nextNone && prevOpen && next.state !== "season_over";
}

export function pctOf(s: ResortStatus): number | null {
  if (s.terrainPct != null) return s.terrainPct;
  if (s.lifts) return Math.round((s.lifts.open / s.lifts.total) * 100);
  if (s.state === "not_yet_open" || s.state === "season_over") return 0;
  return null;
}

export async function recordDay(resort: Resort, s: ResortStatus) {
  const date = localDate(resort);
  const reading: DayReading = { date, pct: pctOf(s), liftsOpen: s.lifts?.open ?? null, liftsTotal: s.lifts?.total ?? null, state: s.state };
  if (reading.pct == null && reading.state === "unknown") return;
  await getDb().collection("resortStatusHistory").doc(resort.id).collection("days").doc(date).set(reading);
}

/** Season starts Aug 1 in the north, Feb 1 in the south. Returns ISO dates. */
export function seasonStart(resort: Resort, today: string) {
  const [y, m] = today.split("-").map(Number);
  if (resort.lat < 0) return `${m >= 2 ? y : y - 1}-02-01`;
  return `${m >= 8 ? y : y - 1}-08-01`;
}

const shiftYear = (iso: string, by: number) => `${Number(iso.slice(0, 4)) + by}${iso.slice(4)}`;

export interface SeasonHistory {
  start: string;
  today: string;
  thisSeason: DayReading[];
  /** Last season's readings, dates shifted forward a year so they line up. */
  lastSeason: DayReading[];
}

export async function getSeasonHistory(resort: Resort): Promise<SeasonHistory> {
  const today = localDate(resort);
  const start = seasonStart(resort, today);
  const snap = await getDb().collection("resortStatusHistory").doc(resort.id).collection("days").where("date", ">=", shiftYear(start, -1)).orderBy("date").get();
  const all = snap.docs.map((d) => d.data() as DayReading);
  return {
    start,
    today,
    thisSeason: all.filter((d) => d.date >= start),
    lastSeason: all.filter((d) => d.date < start).map((d) => ({ ...d, date: shiftYear(d.date, 1) })),
  };
}
