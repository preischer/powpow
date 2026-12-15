/**
 * Read live lift/terrain status for resorts (no cache) and print it.
 *   npm run check:status                # every resort
 *   npm run check:status -- vail alta   # specific resorts
 * Resorts without a structured feed need GEMINI_API_KEY.
 */
import { getResort, RESORTS } from "../src/lib/resorts";
import { canReadStatus, readStatus } from "../src/lib/status";

async function main() {
  const ids = process.argv.slice(2);
  const resorts = ids.length ? ids.map((i) => getResort(i)).filter((r) => !!r) : RESORTS;
  for (const r of resorts) {
    if (!canReadStatus(r.id)) { console.log(`${r.name.padEnd(28)} skipped (needs GEMINI_API_KEY)`); continue; }
    const t = Date.now();
    try {
      const s = await readStatus(r);
      const bits = [
        s.state,
        s.lifts && `lifts ${s.lifts.open}/${s.lifts.total}`,
        s.trails && `trails ${s.trails.open}/${s.trails.total}`,
        s.terrainPct != null && `${s.terrainPct}% terrain`,
        s.baseDepthIn != null && `base ${s.baseDepthIn}"`,
        s.snow && `new ${s.snow.h24In ?? "–"}"/24h ${s.snow.d7In ?? "–"}"/7d`,
        s.openingDate && `opens ${s.openingDate}`,
        s.closingDate && `closes ${s.closingDate}`,
      ].filter(Boolean);
      console.log(`${r.name.padEnd(28)} ${s.method.padEnd(13)} ${bits.join(" · ")}  (${Date.now() - t} ms)\n${"".padEnd(29)}${s.summary ?? ""}\n${"".padEnd(29)}${s.sources.map((x) => x.url).join(" ")}`);
    } catch (e) {
      console.log(`${r.name.padEnd(28)} FAILED: ${(e as Error).message}`);
    }
  }
}
main();
