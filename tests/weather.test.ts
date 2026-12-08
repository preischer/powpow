import { describe, expect, it } from "vitest";
import { durationHours, snowfallByLocalDate } from "@/lib/weather/nws";
import { buildUrl, parseOpenMeteo, summarize } from "@/lib/weather/openmeteo";
import { parseReadings, pickStation } from "@/lib/weather/snotel";
import { getResort } from "@/lib/resorts";

// These fixtures only exercise parsing. The app itself always calls the live public APIs.

describe("NWS gridpoint snowfall", () => {
  it("parses ISO durations", () => {
    expect(durationHours("PT6H")).toBe(6);
    expect(durationHours("P1D")).toBe(24);
    expect(durationHours("P1DT12H")).toBe(36);
  });
  it("splits intervals across local days and converts mm to inches", () => {
    const out = snowfallByLocalDate(
      [
        { validTime: "2026-12-07T06:00:00+00:00/PT6H", value: 50.8 }, // 10pm-4am Pacific: spans two local days
        { validTime: "2026-12-07T12:00:00+00:00/PT12H", value: 25.4 },
        { validTime: "2026-12-08T00:00:00+00:00/PT6H", value: null },
      ],
      "America/Los_Angeles",
    );
    expect(out).toEqual([
      { date: "2026-12-06", snowIn: 0.7 },
      { date: "2026-12-07", snowIn: 2.3 },
    ]);
  });
});

describe("Open-Meteo", () => {
  const raw = {
    latitude: 43.98, longitude: -121.69, elevation: 2251, timezone: "America/Los_Angeles",
    daily: {
      time: ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"],
      snowfall_sum: [1, 2, 3, 4, 10, 0, null],
      precipitation_sum: [0.1, 0.2, 0.3, 0.4, 1, 0, 0],
      temperature_2m_max: [30, 30, 30, 30, 25, 28, 31],
      temperature_2m_min: [20, 20, 20, 20, 15, 18, 21],
      wind_speed_10m_max: [10, 10, 10, 10, 30, 12, 8],
      wind_gusts_10m_max: [20, 20, 20, 20, 50, 22, 18],
      weather_code: [3, 71, 73, 73, 75, 2, 0],
    },
    hourly: { time: ["2026-12-06T00:00", "2026-12-06T12:00"], freezing_level_height: [1500, 1800] },
  };
  it("parses days and summarizes", () => {
    const f = parseOpenMeteo(raw, 3);
    expect(f.days[2].past).toBe(true);
    expect(f.days[3].past).toBe(false);
    expect(f.days[3].freezingLevelFt).toBe(5906);
    // Live API with imperial units reports feet already (checked Dec 2026)
    expect(parseOpenMeteo({ ...raw, hourly_units: { freezing_level_height: "ft" } }, 3).days[3].freezingLevelFt).toBe(1800);
    expect(f.days[6].snowIn).toBe(0);
    const s = summarize(f);
    expect(s.past72hIn).toBe(6);
    expect(s.next72hIn).toBe(14);
    expect(s.next7dIn).toBe(14);
    expect(s.bestDay).toEqual({ date: "2026-12-07", snowIn: 10 });
  });
  it("builds a batched URL in imperial units at mid-mountain elevation", () => {
    const u = new URL(buildUrl([getResort("mt-bachelor")!, getResort("vail")!], { pastDays: 3, forecastDays: 16, hourlyFreezing: false }));
    expect(u.hostname).toBe("api.open-meteo.com");
    expect(u.searchParams.get("latitude")).toBe("43.9792,39.6061");
    expect(u.searchParams.get("precipitation_unit")).toBe("inch");
    expect(u.searchParams.get("elevation")?.split(",")).toHaveLength(2);
  });
});

describe("Open-Meteo API key", () => {
  it("switches to the customer endpoint when a key is set", () => {
    process.env.OPEN_METEO_API_KEY = "k";
    const u = new URL(buildUrl([getResort("alta")!], { pastDays: 0, forecastDays: 1, hourlyFreezing: false }));
    delete process.env.OPEN_METEO_API_KEY;
    expect(u.hostname).toBe("customer-api.open-meteo.com");
    expect(u.searchParams.get("apikey")).toBe("k");
  });
});

describe("SNOTEL", () => {
  it("picks the closest station at a similar elevation", () => {
    const r = getResort("mt-bachelor")!;
    const pick = pickStation(r, [
      { triplet: "1:OR:SNTL", name: "Far", lat: 45.5, lon: -121.7, elevationFt: 6000 },
      { triplet: "2:OR:SNTL", name: "Near low", lat: 43.99, lon: -121.6, elevationFt: 3000 },
      { triplet: "3:OR:SNTL", name: "Near high", lat: 44.02, lon: -121.75, elevationFt: 6500 },
    ]);
    expect(pick?.station.name).toBe("Near high");
  });
  it("returns null when nothing is close", () => {
    expect(pickStation(getResort("vail")!, [{ triplet: "1:CO:SNTL", name: "x", lat: 37, lon: -105, elevationFt: 9000 }])).toBeNull();
  });
  it("parses AWDB daily data", () => {
    const r = parseReadings([
      {
        stationTriplet: "3:OR:SNTL",
        data: [
          { stationElement: { elementCode: "SNWD" }, values: [{ date: "2026-12-01", value: 20 }, { date: "2026-12-03", value: 22 }, { date: "2026-12-05", value: 30 }, { date: "2026-12-06", value: 34 }] },
          { stationElement: { elementCode: "WTEQ" }, values: [{ date: "2026-12-03", value: 5 }, { date: "2026-12-06", value: 6.2 }] },
          { stationElement: { elementCode: "TOBS" }, values: [{ date: "2026-12-06", value: 24 }] },
        ],
      },
    ]);
    expect(r.asOf).toBe("2026-12-06");
    expect(r.depthIn).toBe(34);
    expect(r.depthChange24hIn).toBe(4);
    expect(r.depthChange72hIn).toBe(12);
    expect(r.sweChange72hIn).toBe(1.2);
    expect(r.depthChange7dIn).toBeNull();
    expect(r.airTempF).toBe(24);
  });
});
