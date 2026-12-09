import { describe, expect, it } from "vitest";
import { nameMatcher, normName } from "@/lib/status/match";
import { buildRunMap, difficultyCounts, type TerrainData } from "@/lib/status/terrain";
import { localDate, pctOf, seasonStart } from "@/lib/status/history";
import { getResort } from "@/lib/resorts";
import type { ResortStatus } from "@/lib/status/types";

describe("run name matching", () => {
  it("normalizes lift numbers, punctuation and accents", () => {
    expect(normName("Earl's Express #38")).toBe("earls express");
    expect(normName("Côte Brune (Upper)")).toBe("cote brune");
  });
  it("matches exact names, then by shared words", () => {
    const m = nameMatcher(["Riva Ridge", "Mountain Top Express Lift", "Sun Up Express Lift", "Chair"]);
    expect(m("Riva Ridge")).toEqual([0]);
    expect(m("Sun Up Express #9")).toEqual([2]);
    expect(m("Poker Flats")).toEqual([]);
  });
});

const terrain: TerrainData = {
  resortId: "x", attribution: "test", builtAt: "2026-12-09",
  runs: [
    { name: "Riva Ridge", difficulty: "black", coords: [[-106.37, 39.6], [-106.36, 39.62]] },
    { name: "Simba", difficulty: "blue", coords: [[-106.39, 39.61], [-106.38, 39.63]] },
    { name: "", difficulty: "green", coords: [[-106.35, 39.6], [-106.34, 39.61]] },
  ],
  lifts: [{ name: "Eagle Bahn Gondola", kind: "gondola", coords: [[-106.39, 39.6], [-106.38, 39.63]] }],
};
const status: ResortStatus = {
  resortId: "x", state: "open", checkedAt: "", method: "feed", sources: [],
  runs: [
    { name: "Riva Ridge", area: "Front", difficulty: "black", open: true },
    { name: "Simba", area: "Lionshead", difficulty: "blue", open: false },
    { name: "Poker Flats", area: "Back Bowls", difficulty: "black", open: true },
  ],
  liftList: [{ name: "Eagle Bahn Gondola #19", area: "Lionshead", open: true }],
};

describe("run map", () => {
  it("colors runs from the resort's status and lists the ones it can't place", () => {
    const m = buildRunMap(terrain, status, 500);
    expect(m.runs.map((r) => r.state)).toEqual(["open", "closed", "unknown"]);
    expect(m.lifts[0].state).toBe("open");
    expect(m.matched).toEqual({ runs: 2, totalRuns: 3, lifts: 1, totalLifts: 1 });
    expect(m.unplaced).toEqual([{ name: "Poker Flats", open: true }]);
    expect(m.width).toBe(500);
    expect(m.height).toBeGreaterThan(0);
    expect(m.runs[0].d).toMatch(/^M[\d.]+ [\d.]+L/);
  });
  it("counts runs by difficulty", () => {
    expect(difficultyCounts(status)).toEqual([
      { difficulty: "blue", open: 0, total: 1 },
      { difficulty: "black", open: 2, total: 2 },
    ]);
  });
});

describe("season history", () => {
  it("buckets by resort-local day and season", () => {
    const vail = getResort("vail")!, buller = getResort("mt-buller")!;
    expect(localDate(vail, new Date("2026-12-09T05:00:00Z"))).toBe("2026-12-08"); // 10 PM in Colorado
    expect(seasonStart(vail, "2026-12-09")).toBe("2026-08-01");
    expect(seasonStart(vail, "2027-03-01")).toBe("2026-08-01");
    expect(seasonStart(buller, "2027-07-01")).toBe("2027-02-01");
  });
  it("uses terrain %, then lifts, and counts not-yet-open as 0", () => {
    const base: ResortStatus = { resortId: "x", state: "open", checkedAt: "", method: "feed", sources: [] };
    expect(pctOf({ ...base, terrainPct: 40 })).toBe(40);
    expect(pctOf({ ...base, lifts: { open: 1, total: 4 } })).toBe(25);
    expect(pctOf({ ...base, state: "not_yet_open" })).toBe(0);
    expect(pctOf(base)).toBeNull();
  });
});
