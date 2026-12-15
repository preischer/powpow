import { SourceError, USER_AGENT } from "../weather/http";
import type { AreaCount, Difficulty, LiftInfo, ReportedSnow, ResortStatus, Run } from "./types";

interface VailFeed {
  Date?: string;
  GroomingAreas?: { Name: string; Trails?: { Name?: string; Difficulty?: string | number; IsOpen?: boolean; IsGroomed?: boolean }[]; Lifts?: { Name?: string; Type?: string; Status?: number | string }[] }[];
}

/**
 * Vail Resorts lift status: "Open", "Closed", "OnHold", "Scheduled" (older pages use 1/0/2/3).
 * Outside operating hours, lifts that will run today/tomorrow show "Scheduled", so those count as operating.
 */
export function liftOperating(s: number | string | undefined) {
  if (typeof s === "number") return s === 1 || s === 2 || s === 3;
  return typeof s === "string" && ["open", "onhold", "scheduled"].includes(s.toLowerCase());
}

/** The page assigns FR.TerrainStatusFeed more than once; the last one is the labelled, current copy. */
export function parseVailFeed(html: string): VailFeed {
  const marker = "FR.TerrainStatusFeed = ";
  const at = html.lastIndexOf(marker);
  if (at < 0) throw new Error("no TerrainStatusFeed on page");
  const start = at + marker.length;
  // Walk to the matching closing brace (strings may contain braces).
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(html.slice(start, i + 1)) as VailFeed;
  }
  throw new Error("unterminated TerrainStatusFeed");
}

/** Feed difficulty is a name ("Blue", "DoubleBlack") or, on older pages, a number (1 green … 4 double). */
export function difficultyOf(d: string | number | undefined): Difficulty {
  const k = String(d ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (k === "green" || k === "1") return "green";
  if (k === "blue" || k === "2") return "blue";
  if (k === "black" || k === "3") return "black";
  if (k === "doubleblack" || k === "extreme" || k === "4") return "double";
  if (k.includes("park")) return "park";
  return "other";
}

export function summarizeVailFeed(resortId: string, url: string, feed: VailFeed): ResortStatus {
  const lifts = { open: 0, total: 0 };
  const trails = { open: 0, total: 0 };
  const runs: Run[] = [];
  const liftList: LiftInfo[] = [];
  const areas: AreaCount[] = [];
  for (const area of feed.GroomingAreas ?? []) {
    if (/summer/i.test(area.Name)) continue;
    const ac = { name: area.Name, open: 0, total: 0 };
    for (const t of area.Trails ?? []) {
      runs.push({ name: t.Name ?? "", area: area.Name, difficulty: difficultyOf(t.Difficulty), open: !!t.IsOpen, groomed: !!t.IsGroomed });
      ac.total++;
      if (t.IsOpen) ac.open++;
    }
    if (ac.total) areas.push(ac);
    for (const l of area.Lifts ?? []) {
      // Beginner conveyor belts aren't terrain; counting them would make a resort look more open than it is.
      if (/carpet/i.test(`${l.Type ?? ""} ${l.Name ?? ""}`)) continue;
      lifts.total++;
      if (liftOperating(l.Status)) lifts.open++;
      liftList.push({ name: l.Name ?? "", area: area.Name, open: liftOperating(l.Status) });
    }
    for (const t of area.Trails ?? []) { trails.total++; if (t.IsOpen) trails.open++; }
  }
  const terrainPct = trails.total ? Math.round((trails.open / trails.total) * 100) : null;
  const reportedAt = feed.Date && !feed.Date.startsWith("/Date") ? feed.Date : null;
  return {
    resortId,
    state: lifts.open > 0 ? "open" : "closed",
    lifts,
    trails,
    terrainPct,
    runs,
    liftList,
    areas,
    reportedAt,
    checkedAt: new Date().toISOString(),
    method: "feed",
    sources: [{ title: "Resort terrain & lift status", url }],
  };
}

/** Vail Resorts snow report pages embed `FR.snowReportData` with the resort's measured new snow. */
export function parseVailSnowReport(html: string): { snow: ReportedSnow | null; baseDepthIn: number | null } {
  const at = html.indexOf("FR.snowReportData");
  if (at < 0) return { snow: null, baseDepthIn: null };
  const start = html.indexOf("{", at);
  let depth = 0, end = -1;
  for (let i = start; i < html.length; i++) {
    if (html[i] === "{") depth++;
    else if (html[i] === "}" && --depth === 0) { end = i; break; }
  }
  if (start < 0 || end < 0) return { snow: null, baseDepthIn: null };
  let d: Record<string, { Inches?: string } | string>;
  try { d = JSON.parse(html.slice(start, end + 1)); } catch { return { snow: null, baseDepthIn: null }; }
  const inch = (k: string) => {
    const v = d[k];
    const n = typeof v === "object" && v ? Number(v.Inches) : NaN;
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const snow = { h24In: inch("TwentyFourHourSnowfall"), h48In: inch("FortyEightHourSnowfall"), d7In: inch("SevenDaySnowfall"), seasonIn: inch("CurrentSeason") };
  return { snow: Object.values(snow).some((v) => v != null) ? snow : null, baseDepthIn: inch("BaseDepth") };
}

/** The snow report sits next to the terrain page on every Vail Resorts site. */
export function vailSnowReportUrl(terrainUrl: string) {
  return terrainUrl.replace(/terrain-and-lift-status\.aspx$/, "snow-and-weather-report.aspx");
}

async function fetchVailSnow(url: string) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
    return res.ok ? parseVailSnowReport(await res.text()) : null;
  } catch {
    return null;
  }
}

export async function fetchVailStatus(resortId: string, url: string): Promise<ResortStatus> {
  const snowUrl = vailSnowReportUrl(url);
  const snowReport = snowUrl !== url ? fetchVailSnow(snowUrl) : Promise.resolve(null);
  let res: Response;
  try {
    res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
  } catch (e) {
    throw new SourceError("Resort status", `request failed (${(e as Error).message})`);
  }
  if (!res.ok) throw new SourceError("Resort status", `HTTP ${res.status}`);
  const status = summarizeVailFeed(resortId, url, parseVailFeed(await res.text()));
  const snow = await snowReport;
  if (snow?.snow) {
    status.snow = snow.snow;
    status.baseDepthIn ??= snow.baseDepthIn;
    status.sources.push({ title: "Resort snow report", url: snowUrl });
  }
  return status;
}
