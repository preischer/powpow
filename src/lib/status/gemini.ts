import type { Resort } from "../resorts";
import { USER_AGENT } from "../weather/http";
import type { OpenState, ResortStatus } from "./types";

/**
 * Gemini reads a resort's own status page (or, when there is none we can read, searches the web)
 * and pulls out lifts / trails / terrain open. Needs GEMINI_API_KEY (an App Hosting secret, never in the repo).
 * Model is configurable with GEMINI_MODEL.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const ENDPOINT = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const MAX_PAGE_CHARS = 60_000;
/** Extraction needs little reasoning; thinking tokens were most of the bill (~2.7k per call at the default). */
const THINKING = { thinkingLevel: process.env.GEMINI_THINKING_LEVEL || "low" };

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

/** Visible text plus any embedded JSON that mentions lifts or trails (many resort pages render from it). */
export function pageToContent(html: string): string {
  const jsonBlobs: string[] = [];
  for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = m[1].trim();
    if (body.length > 200 && /lift|trail|piste|run/i.test(body) && /[{[]/.test(body.slice(0, 200)) && !/function\s*\(|=>/.test(body.slice(0, 300))) {
      jsonBlobs.push(body.slice(0, 30_000));
    }
  }
  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  let out = `PAGE TEXT:\n${text}`;
  if (jsonBlobs.length) out += `\n\nEMBEDDED DATA:\n${jsonBlobs.join("\n---\n")}`;
  return out.slice(0, MAX_PAGE_CHARS);
}

const FIELDS = {
  state: { type: "string", enum: ["open", "closed", "not_yet_open", "season_over", "unknown"] },
  liftsOpen: { type: ["integer", "null"] },
  liftsTotal: { type: ["integer", "null"] },
  trailsOpen: { type: ["integer", "null"] },
  trailsTotal: { type: ["integer", "null"] },
  terrainPct: { type: ["number", "null"], description: "Percent of terrain open, if stated or computable from acres" },
  baseDepthIn: { type: ["number", "null"], description: "Base depth in inches (convert cm)" },
  snow24hIn: { type: ["number", "null"], description: "New snow in the last 24 hours (or overnight), inches, as the resort reports it" },
  snow48hIn: { type: ["number", "null"], description: "New snow in the last 48 hours, inches, if reported" },
  snow7dIn: { type: ["number", "null"], description: "New snow in the last 7 days, inches, if reported" },
  seasonSnowIn: { type: ["number", "null"], description: "Season-to-date snowfall, inches, if reported" },
  openingDate: { type: ["string", "null"], description: "This season's opening date YYYY-MM-DD, if stated" },
  closingDate: { type: ["string", "null"], description: "This season's planned closing date YYYY-MM-DD, if stated" },
  reportedAt: { type: ["string", "null"], description: "When the report was published, ISO 8601, if stated" },
  summary: { type: ["string", "null"], description: "At most two short sentences on what is open, in English" },
  areas: {
    type: ["array", "null"],
    description: "Open/total runs per named area or mountain sector, only if the page lists them",
    items: { type: "object", properties: { name: { type: "string" }, open: { type: "integer" }, total: { type: "integer" } }, required: ["name", "open", "total"] },
  },
} as const;

const RULES = `Rules:
- Use only facts stated in the source. Use null for anything not stated. Never guess numbers.
- Count lifts that are open, on hold or scheduled to run today as open. Outside operating hours many resorts show every lift and run as closed; if the report shows the resort operating today or this season, count what is scheduled or ran today, and do not call the resort "closed" just because it is night. Ignore summer-only lifts, scenic rides, magic carpets only if the source separates them.
- "not_yet_open" if the season hasn't started; "season_over" if it has ended; "closed" if closed today mid-season.
- Convert centimetres to inches.`;

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string }[] }; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] } }[];
  error?: { message?: string };
}

type Extracted = { [K in keyof typeof FIELDS]?: unknown };

async function callGemini(body: unknown): Promise<GeminiReply> {
  const res = await fetch(ENDPOINT(GEMINI_MODEL), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as GeminiReply;
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}${json.error?.message ? `: ${json.error.message}` : ""}`);
  return json;
}

export function parseJsonLoose(text: string): Extracted {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw) as Extracted;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const count = (open: unknown, total: unknown) => {
  const o = num(open), t = num(total);
  return o != null && t != null && t > 0 && o <= t ? { open: Math.round(o), total: Math.round(t) } : null;
};

function reportedSnow(x: Extracted) {
  const cap = (v: unknown, max: number) => { const n = num(v); return n != null && n <= max ? Math.round(n * 10) / 10 : null; };
  const snow = { h24In: cap(x.snow24hIn, 80), h48In: cap(x.snow48hIn, 120), d7In: cap(x.snow7dIn, 250), seasonIn: cap(x.seasonSnowIn, 1500) };
  return Object.values(snow).some((v) => v != null) ? snow : null;
}

/** Turn Gemini's JSON into a ResortStatus, dropping anything malformed or impossible. */
export function toStatus(resortId: string, x: Extracted, method: ResortStatus["method"], sources: ResortStatus["sources"]): ResortStatus {
  const states: OpenState[] = ["open", "closed", "not_yet_open", "season_over", "unknown"];
  const trails = count(x.trailsOpen, x.trailsTotal);
  let terrainPct = num(x.terrainPct);
  if (terrainPct != null && terrainPct > 100) terrainPct = null;
  if (terrainPct == null && trails) terrainPct = Math.round((trails.open / trails.total) * 100);
  return {
    resortId,
    state: states.includes(x.state as OpenState) ? (x.state as OpenState) : "unknown",
    lifts: count(x.liftsOpen, x.liftsTotal),
    trails,
    terrainPct: terrainPct != null ? Math.round(terrainPct) : null,
    baseDepthIn: num(x.baseDepthIn),
    snow: reportedSnow(x),
    openingDate: isoDate(x.openingDate),
    closingDate: isoDate(x.closingDate),
    reportedAt: typeof x.reportedAt === "string" ? x.reportedAt : null,
    summary: typeof x.summary === "string" ? x.summary.slice(0, 300) : null,
    areas: Array.isArray(x.areas)
      ? (x.areas as { name?: unknown; open?: unknown; total?: unknown }[])
          .map((a) => ({ name: typeof a?.name === "string" ? a.name.slice(0, 60) : "", ...count(a?.open, a?.total) }))
          .filter((a): a is { name: string; open: number; total: number } => !!a.name && typeof (a as { total?: number }).total === "number")
          .slice(0, 30)
      : null,
    checkedAt: new Date().toISOString(),
    method,
    sources,
  };
}

async function fetchPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain" }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Read the resort's own page. Returns null when the page has too little to go on (blocked or rendered in the browser). */
export async function readPageWithGemini(resort: Resort, url: string): Promise<ResortStatus | null> {
  const html = await fetchPage(url);
  if (!html) return null;
  const content = /<html|<body|<div/i.test(html) ? pageToContent(html) : html.slice(0, MAX_PAGE_CHARS);
  if (content.length < 1200) return null;
  const reply = await callGemini({
    contents: [{ role: "user", parts: [{ text: `Today is ${today()} (UTC). Below is ${resort.name}'s (${resort.region}) official lift/terrain status page from ${url}. Extract how much of the resort is open.\n${RULES}\n\n${content}` }] }],
    generationConfig: { temperature: 0, thinkingConfig: THINKING, responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: FIELDS, required: ["state"] } },
  });
  const text = reply.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const status = toStatus(resort.id, parseJsonLoose(text), "gemini", [{ title: `${resort.name} status page`, url }]);
  // A page that yields nothing useful is treated like no page, so search can try.
  const useful = status.lifts || status.trails || status.terrainPct != null || status.snow || status.openingDate || status.state !== "unknown";
  return useful ? status : null;
}

/** No readable page: let Gemini search the web (Google Search grounding) for today's official report. */
export async function searchWithGemini(resort: Resort): Promise<ResortStatus> {
  const reply = await callGemini({
    contents: [{ role: "user", parts: [{ text: `Today is ${today()} (UTC). Find the most recent official lift and terrain status for ${resort.name} ski resort (${resort.region}, ${resort.website}). Prefer the resort's own snow/mountain report published in the last 2 days. Reply with only a JSON object with these keys: ${Object.keys(FIELDS).join(", ")}.\n${RULES}\n- If you can't find a report from the last 3 days, set state to "unknown" and the counts to null.` }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0, thinkingConfig: THINKING },
  });
  const cand = reply.candidates?.[0];
  const text = cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
    .map((c) => ({ title: c.web?.title || "source", url: c.web?.uri || "" }))
    .filter((s) => s.url)
    .slice(0, 4);
  return toStatus(resort.id, parseJsonLoose(text), "gemini-search", sources.length ? sources : [{ title: `${resort.name} website`, url: resort.website }]);
}
