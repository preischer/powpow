import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStatuses, refreshGeminiStatuses, refreshStatuses } from "@/lib/status";

// Runs against the Firestore emulator (npm test starts it). Gemini and resort pages are stubbed: no real calls.
const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT || "demo-powpow";
const realFetch = globalThis.fetch;
let geminiCalls = 0;
let pageCalls: string[] = [];

beforeEach(async () => {
  if (!host) throw new Error("FIRESTORE_EMULATOR_HOST is not set: run tests with `npm test`");
  await realFetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  geminiCalls = 0;
  pageCalls = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes(host!)) return realFetch(input, init);
    if (url.includes("generativelanguage.googleapis.com")) {
      geminiCalls++;
      const json = { state: "open", liftsOpen: 4, liftsTotal: 5, trailsOpen: 60, trailsTotal: 118 };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
    }
    pageCalls.push(url);
    return new Response(`<html><body>${"Lift and terrain report. ".repeat(100)}</body></html>`, { status: 200 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("resort status refresh spending", () => {
  it("never calls Gemini from visitor or daily-job refreshes", async () => {
    const before = await getStatuses(["alta", "vail"]);
    expect(before.stale).toEqual(["vail"]);
    expect(before.byResort.alta.needsGemini).toBe(true);
    await refreshStatuses(["alta"]);
    expect(geminiCalls).toBe(0);
    expect((await getStatuses(["alta"])).byResort.alta.status).toBeNull();
  });

  it("reads Gemini resorts only on the admin refresh, at most once per 15 minutes", async () => {
    await refreshGeminiStatuses(["alta", "vail"]);
    expect(geminiCalls).toBe(1);
    expect(pageCalls.some((u) => u.includes("vail"))).toBe(false);
    const after = await getStatuses(["alta"]);
    expect(after.byResort.alta.status?.lifts).toEqual({ open: 4, total: 5 });
    expect(after.byResort.alta.needsGemini).toBe(false);
    expect(after.stale).toEqual([]);
    await refreshGeminiStatuses(["alta"]);
    expect(geminiCalls).toBe(1);
  });
});
