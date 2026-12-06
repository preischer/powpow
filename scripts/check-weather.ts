/**
 * Hit every live weather source for a few resorts and print what comes back.
 *   npm run check:weather              # default sample
 *   npm run check:weather -- vail alta # specific resorts
 */
import { getResort, RESORTS } from "../src/lib/resorts";
import { getConditions, getRadar } from "../src/lib/weather";

async function main() {
  const ids = process.argv.slice(2);
  const sample = ids.length ? ids.map((i) => getResort(i)).filter((r) => !!r) : ["mt-bachelor", "arapahoe-basin", "alta", "chamonix", "niseko"].map((i) => getResort(i)!);
  const radar = await getRadar(RESORTS);
  console.log(radar.error ? `Radar (Open-Meteo batch) FAILED: ${radar.error}` : `Radar OK: ${radar.rows.filter((r) => r.summary).length}/${RESORTS.length} resorts`);
  for (const r of radar.rows.filter((x) => x.summary).sort((a, b) => b.summary!.next7dIn - a.summary!.next7dIn).slice(0, 5)) {
    console.log(`  ${r.resort.name.padEnd(32)} next 7d ${r.summary!.next7dIn}"`);
  }
  for (const r of sample) {
    const c = await getConditions(r);
    console.log(`\n${r.name}`);
    console.log(`  Open-Meteo: ${c.model.ok ? `OK, ${c.model.data.days.length} days, next 7d ${c.summary?.next7dIn}" at ${c.model.data.elevationFt} ft` : c.model.error}`);
    if (c.nws) console.log(`  NWS:        ${c.nws.ok ? `OK, ${c.nws.data.office}, "${c.nws.data.periods[0]?.shortForecast}", snow days ${c.nws.data.snowByDate.length}` : c.nws.error}`);
    if (c.snotel) console.log(`  SNOTEL:     ${c.snotel.ok ? (c.snotel.data ? `OK, ${c.snotel.data.station.name} (${c.snotel.data.distanceKm} km) depth ${c.snotel.data.depthIn}" as of ${c.snotel.data.asOf}` : "no station nearby") : c.snotel.error}`);
  }
}
main();
