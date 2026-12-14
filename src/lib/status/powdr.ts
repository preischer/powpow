import { SourceError, USER_AGENT } from "../weather/http";
import type { AreaCount, Difficulty, LiftInfo, ReportedSnow, ResortStatus, Run } from "./types";

/**
 * POWDR resorts (Mt. Bachelor, Snowbird, Copper...) publish "agent-friendly" Markdown for programs at
 * https://api.<resort>.com/api/v1/dor/agent-friendly/{lifts,trails,snow-reports}. Lifts and trails are
 * tables with one row each; the snow report lists the resort's measured new snow.
 */

/** Rows of the first Markdown table in the text, keyed by lower-cased header. */
export function parseMarkdownTable(md: string): Record<string, string>[] {
  const lines = md.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
  if (lines.length < 2) return [];
  const cells = (l: string) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  return lines
    .slice(1)
    .filter((l) => !/^\|[\s|:-]+\|$/.test(l))
    .map((l) => Object.fromEntries(cells(l).map((c, i) => [head[i] ?? String(i), c])));
}

const OPERATING = new Set(["open", "hold", "on_hold", "scheduled", "expected", "delayed"]);
const isOpen = (status: string | undefined) => OPERATING.has((status ?? "").toLowerCase().replace(/\s+/g, "_"));

export function powdrDifficulty(d: string | undefined): Difficulty {
  const v = (d ?? "").toLowerCase();
  if (v.includes("park") || v.includes("freestyle")) return "park";
  if (v.includes("expert") || v.includes("double") || v.includes("extreme")) return "double";
  if (v.startsWith("most_difficult") || v === "difficult" || v.includes("black")) return "black";
  if (v.startsWith("more_difficult") || v.includes("intermediate") || v.includes("blue")) return "blue";
  if (v.startsWith("easiest") || v.includes("beginner") || v.includes("green")) return "green";
  return "other";
}

/** Nordic tracks, uphill routes and tubing aren't lift-served ski terrain. */
const NOT_ALPINE = /uphill|nordic|snowshoe|cross.?country|tubing|summer|bike|hiking/i;

const title = (s: string) => s.toLowerCase().replace(/(^|[\s_-])\w/g, (m) => m.toUpperCase()).replace(/_/g, " ");

export function parsePowdrSnow(md: string): { snow: ReportedSnow | null; baseDepthIn: number | null; reportedAt: string | null } {
  const val = (label: string) => {
    const m = md.match(new RegExp(`^${label}:\\s*([\\d.]+)`, "mi"));
    return m ? Number(m[1]) : null;
  };
  const snow = { h24In: val("24 Hour Total"), h48In: val("48 Hour Total"), d7In: val("7 Day Total"), seasonIn: val("Season Total") };
  const published = md.match(/^Published Date:\s*(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2})/m)?.[1] ?? null;
  return {
    snow: Object.values(snow).some((v) => v != null) ? snow : null,
    baseDepthIn: val("Base Depth"),
    reportedAt: published ? published.replace(" ", "T") : null,
  };
}

export function summarizePowdr(resortId: string, api: string, liftsMd: string, trailsMd: string, snowMd: string | null): ResortStatus {
  const liftRows = parseMarkdownTable(liftsMd).filter((r) => r.name && !/carpet|conveyor/i.test(r.type ?? "") && !NOT_ALPINE.test(r.sector ?? ""));
  const trailRows = parseMarkdownTable(trailsMd).filter((r) => r.name && !NOT_ALPINE.test(r.sector ?? ""));
  if (!liftRows.length && !trailRows.length) throw new SourceError("Resort status", "no lift or trail table in the report");
  const liftList: LiftInfo[] = liftRows.map((r) => ({ name: r.name, area: title(r.sector ?? ""), open: isOpen(r.status) }));
  const runs: Run[] = trailRows.map((r) => ({
    name: r.name,
    area: title(r.sector ?? ""),
    difficulty: powdrDifficulty(r.difficulty),
    open: isOpen(r.status),
    groomed: /^groomed/i.test(r["groom status"] ?? ""),
  }));
  const areas = new Map<string, AreaCount>();
  for (const r of runs) {
    const a = areas.get(r.area) ?? { name: r.area, open: 0, total: 0 };
    a.total++;
    if (r.open) a.open++;
    areas.set(r.area, a);
  }
  const liftsOpen = liftList.filter((l) => l.open).length;
  const trailsOpen = runs.filter((r) => r.open).length;
  const snow = snowMd ? parsePowdrSnow(snowMd) : null;
  return {
    resortId,
    state: liftsOpen > 0 || trailsOpen > 0 ? "open" : "closed",
    lifts: liftList.length ? { open: liftsOpen, total: liftList.length } : null,
    trails: runs.length ? { open: trailsOpen, total: runs.length } : null,
    terrainPct: runs.length ? Math.round((trailsOpen / runs.length) * 100) : null,
    baseDepthIn: snow?.baseDepthIn ?? null,
    snow: snow?.snow ?? null,
    runs,
    liftList,
    areas: [...areas.values()],
    reportedAt: snow?.reportedAt ?? null,
    checkedAt: new Date().toISOString(),
    method: "feed",
    sources: [{ title: "Resort lift, trail & snow report", url: `${api}/api/v1/dor/agent-friendly/snow-reports` }],
  };
}

async function getText(url: string, required: boolean): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/plain,text/markdown,*/*" }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
    if (res.ok) return await res.text();
    if (required) throw new SourceError("Resort status", `HTTP ${res.status}`);
  } catch (e) {
    if (required) throw e instanceof SourceError ? e : new SourceError("Resort status", `request failed (${(e as Error).message})`);
  }
  return null;
}

export async function fetchPowdrStatus(resortId: string, api: string): Promise<ResortStatus> {
  const base = `${api}/api/v1/dor/agent-friendly`;
  const [lifts, trails, snow] = await Promise.all([getText(`${base}/lifts`, true), getText(`${base}/trails`, true), getText(`${base}/snow-reports`, false)]);
  return summarizePowdr(resortId, api, lifts!, trails!, snow);
}
