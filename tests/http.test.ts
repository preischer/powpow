import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "@/lib/weather/http";

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("surfaces the API's reason on errors", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: true, reason: "Daily API request limit exceeded. Please try again tomorrow." }), { status: 429 }));
    await expect(fetchJson("Open-Meteo", "https://api.open-meteo.com/v1/forecast", 60)).rejects.toThrow("Open-Meteo: HTTP 429 (rate limited): Daily API request limit exceeded");
  });
});
