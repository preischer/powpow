import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMarkdownTable, parsePowdrSnow, powdrDifficulty, summarizePowdr } from "@/lib/status/powdr";
import { parseVailSnowReport, vailSnowReportUrl } from "@/lib/status/vail";
import { toStatus } from "@/lib/status/gemini";
import { freshReportedSnow } from "@/lib/status/outlook";

const fx = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");

describe("Vail Resorts snow report", () => {
  it("reads measured new snow and base from FR.snowReportData", () => {
    const r = parseVailSnowReport(`<script>${fx("vail-snow.txt")}</script>`);
    expect(r.snow).toEqual({ h24In: 1, h48In: 8, d7In: 15, seasonIn: 61 });
    expect(r.baseDepthIn).toBe(26);
  });
  it("finds the snow report next to the terrain page", () => {
    expect(vailSnowReportUrl("https://www.vail.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx")).toBe(
      "https://www.vail.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx",
    );
  });
  it("returns nothing for a page without the data", () => {
    expect(parseVailSnowReport("<html></html>").snow).toBeNull();
  });
});

describe("POWDR agent-friendly report", () => {
  it("parses Markdown tables", () => {
    const rows = parseMarkdownTable("| Name | Status |\n|---|---|\n| A | open |\n| B | closed |");
    expect(rows).toEqual([{ name: "A", status: "open" }, { name: "B", status: "closed" }]);
  });
  it("maps difficulties", () => {
    expect(powdrDifficulty("easiest")).toBe("green");
    expect(powdrDifficulty("more_difficult")).toBe("blue");
    expect(powdrDifficulty("most_difficult")).toBe("black");
    expect(powdrDifficulty("experts_only")).toBe("double");
    expect(powdrDifficulty("terrain_park")).toBe("park");
  });
  it("reads the snow totals", () => {
    const s = parsePowdrSnow(fx("powdr-snow.md"));
    expect(s.snow).toEqual({ h24In: 0, h48In: 3, d7In: 15, seasonIn: 15 });
    expect(s.baseDepthIn).toBe(22);
    expect(s.reportedAt).toBe("2026-12-13T08:00");
  });
  it("counts lifts (no carpets) and trails", () => {
    const s = summarizePowdr("mt-bachelor", "https://api.mtbachelor.com", fx("powdr-lifts.md"), fx("powdr-trails.md"), fx("powdr-snow.md"));
    expect(s.method).toBe("feed");
    expect(s.liftList!.some((l) => /carpet/i.test(l.name))).toBe(false);
    expect(s.trails!.total).toBeGreaterThan(100);
    expect(s.runs!.every((r) => r.area.length > 0)).toBe(true);
    expect(s.snow?.d7In).toBe(15);
    // Saved after closing time: everything reads closed.
    expect(s.state).toBe("closed");
  });
  it("counts open rows", () => {
    const lifts = "| Name | Sector | Status | Type |\n|---|---|---|---|\n| Pine | FRONT | open | quad |\n| Red | FRONT | closed | triple |\n| Kid | FRONT | open | carpet |";
    const trails = "| Name | Sector | Status | Difficulty |\n|---|---|---|---|\n| A | FRONT | open | easiest |\n| B | FRONT | closed | most_difficult |\n| C | EAST | open | more_difficult |\n| D | EAST | closed | easiest |";
    const s = summarizePowdr("x", "https://api.x.com", lifts, trails, null);
    expect(s.lifts).toEqual({ open: 1, total: 2 });
    expect(s.trails).toEqual({ open: 2, total: 4 });
    expect(s.terrainPct).toBe(50);
    expect(s.state).toBe("open");
    expect(s.areas).toEqual([{ name: "Front", open: 1, total: 2 }, { name: "East", open: 1, total: 2 }]);
  });
});

describe("reported snow from Gemini", () => {
  it("keeps plausible numbers and drops silly ones", () => {
    const s = toStatus("alta", { state: "open", snow24hIn: 9, snow7dIn: 26, snow48hIn: 500 }, "gemini", []);
    expect(s.snow).toEqual({ h24In: 9, h48In: null, d7In: 26, seasonIn: null });
    expect(toStatus("alta", { state: "open" }, "gemini", []).snow).toBeNull();
  });
  it("only counts as 'new' while the reading is recent", () => {
    const now = Date.parse("2026-12-13T20:00:00Z");
    const base = { resortId: "alta", state: "open" as const, method: "gemini" as const, sources: [], snow: { h24In: 9 } };
    expect(freshReportedSnow({ ...base, checkedAt: "2026-12-13T14:00:00Z" }, now)?.h24In).toBe(9);
    expect(freshReportedSnow({ ...base, checkedAt: "2026-12-11T14:00:00Z" }, now)).toBeNull();
  });
});
