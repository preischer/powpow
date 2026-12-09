import { SourceError, USER_AGENT } from "../weather/http";
import type { ResortStatus } from "./types";

interface VailFeed {
  Date?: string;
  GroomingAreas?: { Name: string; Trails?: { IsOpen?: boolean }[]; Lifts?: { Name?: string; Type?: string; Status?: number | string }[] }[];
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

export function summarizeVailFeed(resortId: string, url: string, feed: VailFeed): ResortStatus {
  const lifts = { open: 0, total: 0 };
  const trails = { open: 0, total: 0 };
  for (const area of feed.GroomingAreas ?? []) {
    if (/summer/i.test(area.Name)) continue;
    for (const l of area.Lifts ?? []) {
      // Beginner conveyor belts aren't terrain; counting them would make a resort look more open than it is.
      if (/carpet/i.test(`${l.Type ?? ""} ${l.Name ?? ""}`)) continue;
      lifts.total++; if (liftOperating(l.Status)) lifts.open++; }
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
    reportedAt,
    checkedAt: new Date().toISOString(),
    method: "feed",
    sources: [{ title: "Resort terrain & lift status", url }],
  };
}

export async function fetchVailStatus(resortId: string, url: string): Promise<ResortStatus> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
  } catch (e) {
    throw new SourceError("Resort status", `request failed (${(e as Error).message})`);
  }
  if (!res.ok) throw new SourceError("Resort status", `HTTP ${res.status}`);
  return summarizeVailFeed(resortId, url, parseVailFeed(await res.text()));
}
