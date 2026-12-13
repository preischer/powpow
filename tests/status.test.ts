import { describe, expect, it } from "vitest";
import { difficultyOf, parseVailFeed, summarizeVailFeed, liftOperating } from "@/lib/status/vail";
import { pageToContent, parseJsonLoose, toStatus } from "@/lib/status/gemini";
import { tripOutlook } from "@/lib/status/outlook";
import type { ResortStatus } from "@/lib/status/types";
import { isOvernightReset } from "@/lib/status/history";
import { getResort } from "@/lib/resorts";

// Fixtures only exercise parsing. The app always reads the resorts' live pages.

const feed = (date: string) => ({
  Date: date,
  GroomingAreas: [
    { Name: "All Summer Terrain", Trails: [{ IsOpen: true }], Lifts: [{ Status: "Open" }] },
    { Name: "Front Side", Trails: [{ IsOpen: true, Name: "a {brace}" }, { IsOpen: false }, { IsOpen: true }, { IsOpen: false }], Lifts: [{ Status: "Scheduled" }, { Status: "Closed" }, { Name: "Kids Carpet", Status: "Open" }] },
  ],
});

describe("Vail Resorts terrain feed", () => {
  it("reads the last FR.TerrainStatusFeed assignment and counts operating lifts", () => {
    const html = `<script>FR.TerrainStatusFeed = ${JSON.stringify(feed("/Date(1)/"))};</script><script>FR.TerrainStatusFeed = ${JSON.stringify(feed("2026-12-08T20:14:46-07:00"))};\nfoo()</script>`;
    const s = summarizeVailFeed("vail", "https://example.com", parseVailFeed(html));
    expect(s.lifts).toEqual({ open: 1, total: 2 }); // summer area and carpets ignored, Scheduled counts
    expect(s.trails).toEqual({ open: 2, total: 4 });
    expect(s.terrainPct).toBe(50);
    expect(s.state).toBe("open");
    expect(s.reportedAt).toBe("2026-12-08T20:14:46-07:00");
    expect(s.method).toBe("feed");
  });
  it("treats Closed lifts as not operating", () => {
    expect(liftOperating("Closed")).toBe(false);
    expect(liftOperating("OnHold")).toBe(true);
    expect(liftOperating(0)).toBe(false);
  });
  it("maps feed difficulties, including Extreme as double black", () => {
    expect(["Green", "Blue", "Black", "DoubleBlack", "Extreme", "TerrainPark", "Unknown", 2].map(difficultyOf)).toEqual(["green", "blue", "black", "double", "double", "park", "other", "blue"]);
  });
  it("throws when the page has no feed", () => {
    expect(() => parseVailFeed("<html></html>")).toThrow();
  });
});

describe("Gemini extraction helpers", () => {
  it("keeps visible text and embedded lift data, drops code", () => {
    const html = `<html><style>.x{}</style><body><h1>Lift status</h1><p>Chair 1&nbsp;open</p>
      <script>window.Data = {"lifts":[{"name":"Chair 1","status":"open"}],"pad":"${"x".repeat(300)}"}</script>
      <script>function track(){ console.log('lift') }</script></body></html>`;
    const c = pageToContent(html);
    expect(c).toContain("Lift status");
    expect(c).toContain("Chair 1 open");
    expect(c).toContain('"status":"open"');
    expect(c).not.toContain("console.log");
  });
  it("parses fenced or bare JSON", () => {
    expect(parseJsonLoose('Here:\n```json\n{"state":"open"}\n```').state).toBe("open");
    expect(parseJsonLoose('blah {"state":"closed"} blah').state).toBe("closed");
  });
  it("drops impossible numbers instead of trusting them", () => {
    const s = toStatus("alta", { state: "weird", liftsOpen: 9, liftsTotal: 5, trailsOpen: 10, trailsTotal: 40, terrainPct: 140, openingDate: "Dec 12", baseDepthIn: -3 }, "gemini", []);
    expect(s.state).toBe("unknown");
    expect(s.lifts).toBeNull();
    expect(s.trails).toEqual({ open: 10, total: 40 });
    expect(s.terrainPct).toBe(25); // 140% rejected, computed from trails
    expect(s.openingDate).toBeNull();
    expect(s.baseDepthIn).toBeNull();
  });
});

describe("trip outlook", () => {
  const base: ResortStatus = { resortId: "x", state: "open", checkedAt: "2026-12-08T00:00:00Z", method: "feed", sources: [] };
  const now = new Date("2026-12-08T12:00:00Z");
  it("says not open yet when the trip starts before opening day", () => {
    const o = tripOutlook({ ...base, state: "not_yet_open", openingDate: "2026-12-12" }, "2026-12-10", "2026-12-13", { now });
    expect(o.level).toBe("closed");
    expect(o.detail).toContain("Dec 12");
  });
  it("uses today's terrain for trips within 10 days", () => {
    const o = tripOutlook({ ...base, terrainPct: 45 }, "2026-12-15", "2026-12-18", { now });
    expect(o.label).toBe("Partly open");
  });
  it("doesn't invent a number for trips far out", () => {
    const o = tripOutlook({ ...base, terrainPct: 12 }, "2027-02-26", "2027-03-01", { now });
    expect(o.level).toBe("unknown");
    expect(o.label).toBe("12% open now");
  });
  it("flags trips after closing day", () => {
    const o = tripOutlook({ ...base, terrainPct: 100, closingDate: "2027-04-19" }, "2027-04-22", "2027-04-25", { now });
    expect(o.label).toBe("Season over");
  });
});

describe("isOvernightReset", () => {
  const alta = getResort("alta")!;
  // Alta is at lon -111.6, so local time is UTC-7.
  const morning = new Date("2026-12-13T15:00:00Z"); // 8 AM local
  const noon = new Date("2026-12-13T19:00:00Z"); // noon local
  const base = { resortId: "alta", method: "gemini" as const, sources: [] };
  const prev: ResortStatus = { ...base, state: "open", lifts: { open: 4, total: 5 }, terrainPct: 70, checkedAt: new Date(morning.getTime() - 20 * 3_600_000).toISOString() };
  const allClosed: ResortStatus = { ...base, state: "closed", lifts: { open: 0, total: 5 }, terrainPct: 0, checkedAt: morning.toISOString() };

  it("keeps yesterday's reading when everything shows closed before the lifts open", () => {
    expect(isOvernightReset(alta, allClosed, prev, morning)).toBe(true);
  });
  it("believes a closure later in the day, or with no recent open reading", () => {
    expect(isOvernightReset(alta, allClosed, prev, noon)).toBe(false);
    expect(isOvernightReset(alta, allClosed, { ...prev, checkedAt: new Date(morning.getTime() - 40 * 3_600_000).toISOString() }, morning)).toBe(false);
    expect(isOvernightReset(alta, allClosed, null, morning)).toBe(false);
  });
  it("accepts a morning reading that has terrain open", () => {
    expect(isOvernightReset(alta, { ...allClosed, state: "open", lifts: { open: 2, total: 5 }, terrainPct: 30 }, prev, morning)).toBe(false);
  });
});
