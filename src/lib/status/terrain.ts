import type { Difficulty, ResortStatus } from "./types";
import { nameMatcher } from "./match";

type Pt = [number, number];
export interface TerrainData {
  resortId: string;
  attribution: string;
  builtAt: string;
  runs: { name: string; difficulty: string; coords: Pt[] }[];
  lifts: { name: string; kind: string; coords: Pt[] }[];
}

/** Run/lift geometry built by scripts/fetch-terrain.ts. Add a resort here after running it. */
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  vail: () => import("@/data/terrain/vail.json"),
  breckenridge: () => import("@/data/terrain/breckenridge.json"),
};

export function hasTerrain(resortId: string) {
  return resortId in LOADERS;
}

export async function loadTerrain(resortId: string): Promise<TerrainData | null> {
  const load = LOADERS[resortId];
  return load ? ((await load()).default as TerrainData) : null;
}

export type MapState = "open" | "closed" | "unknown";

export interface MapLine {
  d: string;
  name: string;
  difficulty: Difficulty;
  state: MapState;
}

export interface RunMap {
  width: number;
  height: number;
  runs: MapLine[];
  lifts: MapLine[];
  matched: { runs: number; totalRuns: number; lifts: number; totalLifts: number };
  /** Feed runs we couldn't place on the map. */
  unplaced: { name: string; open: boolean }[];
}

const asDifficulty = (d: string): Difficulty => (["green", "blue", "black", "double", "park"].includes(d) ? (d as Difficulty) : "other");

/**
 * Project OSM lines into an SVG box (north up) and color them from the resort's own status.
 * A map line is "open" if any status entry with a matching name is open.
 */
export function buildRunMap(t: TerrainData, s: ResortStatus | null, width = 1000): RunMap {
  const all = [...t.runs, ...t.lifts].flatMap((x) => x.coords);
  const lons = all.map((p) => p[0]), lats = all.map((p) => p[1]);
  const [minLon, maxLon, minLat, maxLat] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const pad = 12;
  const scale = (width - 2 * pad) / ((maxLon - minLon) * k || 1);
  const height = Math.round((maxLat - minLat) * scale + 2 * pad);
  const path = (c: Pt[]) => c.map((p, i) => `${i ? "L" : "M"}${(pad + (p[0] - minLon) * k * scale).toFixed(1)} ${(pad + (maxLat - p[1]) * scale).toFixed(1)}`).join("");

  const runState: MapState[] = t.runs.map(() => "unknown");
  // The resort's rating wins over OpenStreetMap's when they disagree.
  const runDiff: Difficulty[] = t.runs.map((r) => asDifficulty(r.difficulty));
  const liftState: MapState[] = t.lifts.map(() => "unknown");
  const unplaced: RunMap["unplaced"] = [];
  let mr = 0, ml = 0;
  if (s?.runs) {
    const match = nameMatcher(t.runs.map((r) => r.name));
    for (const r of s.runs) {
      const hits = match(r.name);
      if (!hits.length) { unplaced.push({ name: r.name, open: r.open }); continue; }
      mr++;
      for (const i of hits) {
        if (r.open || runState[i] !== "open") runDiff[i] = r.difficulty;
        runState[i] = r.open || runState[i] === "open" ? "open" : "closed";
      }
    }
  }
  if (s?.liftList) {
    const match = nameMatcher(t.lifts.map((l) => l.name));
    for (const l of s.liftList) {
      const hits = match(l.name);
      if (hits.length) ml++;
      for (const i of hits) liftState[i] = l.open || liftState[i] === "open" ? "open" : "closed";
    }
  }
  return {
    width,
    height,
    runs: t.runs.map((r, i) => ({ d: path(r.coords), name: r.name, difficulty: runDiff[i], state: runState[i] })),
    lifts: t.lifts.map((l, i) => ({ d: path(l.coords), name: l.name, difficulty: "other" as Difficulty, state: liftState[i] })),
    matched: { runs: mr, totalRuns: s?.runs?.length ?? 0, lifts: ml, totalLifts: s?.liftList?.length ?? 0 },
    unplaced,
  };
}

/** Open / total runs per difficulty, in green → double order. */
export function difficultyCounts(s: ResortStatus) {
  const out = new Map<Difficulty, { open: number; total: number }>();
  for (const r of s.runs ?? []) {
    const c = out.get(r.difficulty) ?? { open: 0, total: 0 };
    c.total++;
    if (r.open) c.open++;
    out.set(r.difficulty, c);
  }
  return (["green", "blue", "black", "double", "park", "other"] as Difficulty[]).filter((d) => out.get(d)).map((d) => ({ difficulty: d, ...out.get(d)! }));
}

