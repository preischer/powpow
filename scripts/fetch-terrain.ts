/**
 * Build src/data/terrain/<id>.json (ski runs + lifts) for the run map from OpenSkiMap's export of
 * OpenStreetMap data. Map data © OpenStreetMap contributors (ODbL), processed by OpenSkiMap.
 * Runs rarely change: re-run a few times a season.
 *   npm run fetch:terrain -- vail breckenridge
 * Downloads runs.geojson (~850 MB) and lifts.geojson (~120 MB) to $OSM_DIR (default /tmp/osm) if missing.
 */
import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
import { getResort, type Resort } from "../src/lib/resorts";

const DIR = process.env.OSM_DIR || "/tmp/osm";
const BASE = "https://tiles.openskimap.org/geojson/";
const RADIUS_KM = 8;

type Pt = [number, number];
interface Feature {
  geometry: { type: string; coordinates: unknown };
  properties: { name?: string | null; difficulty?: string | null; uses?: string[]; liftType?: string | null; status?: string | null; skiAreas?: { properties: { id: string; name?: string | null } }[] };
}

async function ensure(file: string) {
  const path = `${DIR}/${file}`;
  if (existsSync(path)) return path;
  mkdirSync(DIR, { recursive: true });
  console.log(`downloading ${file}…`);
  const res = await fetch(BASE + file);
  if (!res.ok || !res.body) throw new Error(`${file}: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(path));
  return path;
}

async function* features(path: string): AsyncGenerator<Feature> {
  for await (const line of createInterface({ input: createReadStream(path) })) {
    const t = line.trim().replace(/,$/, "");
    if (t.startsWith('{"type":"Feature"')) yield JSON.parse(t) as Feature;
  }
}

const km = (a: Pt, lat: number, lon: number) => Math.hypot((a[0] - lon) * 111 * Math.cos((lat * Math.PI) / 180), (a[1] - lat) * 111);

/** Lines only (run areas/polygons are drawn by their outline). Drops points closer than ~8 m; rounds to ~1 m. */
function lines(g: Feature["geometry"]): Pt[][] {
  const raw: number[][][] =
    g.type === "LineString" ? [g.coordinates as number[][]] :
    g.type === "MultiLineString" ? (g.coordinates as number[][][]) :
    g.type === "Polygon" ? [(g.coordinates as number[][][])[0]] :
    g.type === "MultiPolygon" ? (g.coordinates as number[][][][]).map((p) => p[0]) : [];
  return raw.map((l) => {
    const out: Pt[] = [];
    for (const p of l) {
      const q: Pt = [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
      const last = out[out.length - 1];
      if (!last || Math.hypot((q[0] - last[0]) * 0.77, q[1] - last[1]) > 0.00007) out.push(q);
    }
    const end = l[l.length - 1];
    const e: Pt = [Math.round(end[0] * 1e5) / 1e5, Math.round(end[1] * 1e5) / 1e5];
    if (out.length < 2 || out[out.length - 1][0] !== e[0] || out[out.length - 1][1] !== e[1]) out.push(e);
    return out;
  }).filter((l) => l.length > 1);
}

const DIFF: Record<string, string> = { novice: "green", easy: "green", intermediate: "blue", advanced: "black", expert: "double", freeride: "double", extreme: "double" };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Pick the OpenSkiMap ski area(s) for this resort: names that share a word with ours, near our coordinates. */
function areaMatcher(r: Resort) {
  const words = r.name.toLowerCase().replace(/\(.*?\)/g, "").split(/[^a-z]+/).filter((w) => w.length > 3 && !["mount", "mountain", "resort", "valley", "basin"].includes(w));
  return (f: Feature) => (f.properties.skiAreas ?? []).some((a) => words.some((w) => norm(a.properties.name ?? "").includes(w)));
}

async function main() {
  const resorts = process.argv.slice(2).map((id) => getResort(id)).filter((r): r is Resort => !!r);
  if (!resorts.length) return console.log("usage: npm run fetch:terrain -- <resort id> …");
  const [runsPath, liftsPath] = [await ensure("runs.geojson"), await ensure("lifts.geojson")];
  const out = new Map(resorts.map((r) => [r.id, { runs: [] as { name: string; difficulty: string; coords: Pt[] }[], lifts: [] as { name: string; kind: string; coords: Pt[] }[] }]));
  const matchers = resorts.map((r) => ({ r, inArea: areaMatcher(r) }));
  const near = (f: Feature, r: Resort) => lines(f.geometry).some((l) => km(l[0], r.lat, r.lon) < RADIUS_KM);

  for await (const f of features(runsPath)) {
    if (!f.properties.uses?.includes("downhill")) continue;
    for (const { r, inArea } of matchers) {
      if (!inArea(f) || !near(f, r)) continue;
      for (const coords of lines(f.geometry)) out.get(r.id)!.runs.push({ name: f.properties.name ?? "", difficulty: DIFF[f.properties.difficulty ?? ""] ?? "other", coords });
    }
  }
  for await (const f of features(liftsPath)) {
    if (f.properties.status && f.properties.status !== "operating") continue;
    if (["magic_carpet", "platter", "rope_tow"].includes(f.properties.liftType ?? "") && !f.properties.name) continue;
    for (const { r, inArea } of matchers) {
      if (!inArea(f) || !near(f, r)) continue;
      for (const coords of lines(f.geometry)) out.get(r.id)!.lifts.push({ name: f.properties.name ?? "", kind: f.properties.liftType ?? "", coords });
    }
  }
  mkdirSync("src/data/terrain", { recursive: true });
  for (const r of resorts) {
    const d = out.get(r.id)!;
    const json = JSON.stringify({ resortId: r.id, attribution: "© OpenStreetMap contributors (ODbL), via OpenSkiMap", builtAt: new Date().toISOString().slice(0, 10), ...d });
    writeFileSync(`src/data/terrain/${r.id}.json`, json);
    console.log(`${r.id}: ${d.runs.length} runs (${d.runs.filter((x) => x.name).length} named), ${d.lifts.length} lifts, ${Math.round(json.length / 1024)} KB`);
  }
}
main();
