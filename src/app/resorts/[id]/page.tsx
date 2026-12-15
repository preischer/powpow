import Link from "next/link";
import { notFound } from "next/navigation";
import { getResort, PASS_LABEL } from "@/lib/resorts";
import { getConditions, describeWeatherCode } from "@/lib/weather";
import { SnowBars } from "@/components/SnowBars";
import { SourceError } from "@/components/SourceNote";
import { fmtDate, fmtDateTime, inches } from "@/lib/format";
import { getStatuses } from "@/lib/status";
import { OpenBadge, StatusPanel } from "@/components/ResortStatus";
import { freshReportedSnow } from "@/lib/status/outlook";
import { StatusRefresher } from "@/components/StatusRefresher";
import { Breakdown, RunMap } from "@/components/TerrainViz";
import { SeasonChart } from "@/components/SeasonChart";
import { buildRunMap, loadTerrain } from "@/lib/status/terrain";
import { getSeasonHistory } from "@/lib/status/history";

export const dynamic = "force-dynamic";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export default async function ResortPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const resort = getResort(id);
  if (!resort) notFound();
  const [c, statuses] = await Promise.all([getConditions(resort), getStatuses([resort.id])]);
  const statusEntry = statuses.byResort[resort.id];
  const [terrain, history] = await Promise.all([loadTerrain(resort.id), getSeasonHistory(resort).catch(() => null)]);
  const runMap = terrain ? buildRunMap(terrain, statusEntry.status) : null;
  const hasBreakdown = !!(statusEntry.status?.areas?.length || statusEntry.status?.runs?.length);
  const model = c.model.ok ? c.model.data : null;
  const nws = c.nws?.ok ? c.nws.data : null;
  const sno = c.snotel?.ok ? c.snotel.data : null;
  const reported = freshReportedSnow(statusEntry.status);
  const nwsSnow = new Map(nws?.snowByDate.map((d) => [d.date, d.snowIn]) ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/" className="text-xs text-slate-500 hover:underline">← Powder radar</Link>
          <h1 className="text-3xl font-black tracking-tight">{resort.name}</h1>
          <p className="muted">
            {resort.region} · {resort.baseFt.toLocaleString()}–{resort.summitFt.toLocaleString()} ft
            {resort.passes.length > 0 && ` · ${resort.passes.map((p) => PASS_LABEL[p]).join(", ")}`} ·{" "}
            <a className="underline" href={resort.website} target="_blank" rel="noreferrer">resort site</a>
          </p>
          <div className="mt-2"><OpenBadge entry={statusEntry} website={resort.website} size="lg" /></div>
        </div>
        <Link href={`/new?resorts=${resort.id}`} className="btn">Start a trip here</Link>
      </div>

      {!c.model.ok && <SourceError source="Open-Meteo forecast" error={c.model.error} />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {reported ? (
          <Stat label="New snow, resort report" value={inches(reported.h24In)} sub={[reported.h48In != null && `48h ${inches(reported.h48In)}`, reported.d7In != null && `7 days ${inches(reported.d7In)}`, `model said ${inches(c.summary?.past72hIn)} in 72h`].filter(Boolean).join(" · ")} />
        ) : (
          <Stat label="Model snow, last 72 h" value={inches(c.summary?.past72hIn)} />
        )}
        <Stat label="Model snow, next 72 h" value={inches(c.summary?.next72hIn)} />
        <Stat label="Model snow, next 7 days" value={inches(c.summary?.next7dIn)} sub={c.summary?.bestDay ? `Biggest: ${fmtDate(c.summary.bestDay.date)} (${inches(c.summary.bestDay.snowIn)})` : undefined} />
        {sno ? (
          <Stat label={`Measured snow depth (SNOTEL)`} value={inches(sno.depthIn)} sub={`${sno.station.name}, ${sno.station.elevationFt.toLocaleString()} ft · ${sno.depthChange72hIn != null ? `${sno.depthChange72hIn >= 0 ? "+" : ""}${sno.depthChange72hIn}″ in 72h` : ""}`} />
        ) : (
          <Stat label="Model snow, 16 days" value={inches(c.summary?.next16dIn)} />
        )}
      </div>

      <StatusPanel entry={statusEntry} website={resort.website} />
      <StatusRefresher ids={statuses.stale} />

      {(hasBreakdown || runMap) && statusEntry.status && (
        <section className="card space-y-5">
          <h2 className="h2">Where it&apos;s open</h2>
          {hasBreakdown && <Breakdown status={statusEntry.status} />}
          {runMap && terrain && <RunMap map={runMap} attribution={terrain.attribution} builtAt={terrain.builtAt} />}
        </section>
      )}

      {history && (history.thisSeason.length > 0 || history.lastSeason.length > 0) && (
        <section className="card">
          <h2 className="h2">Season so far</h2>
          <SeasonChart h={history} />
        </section>
      )}

      {model && (
        <section className="card">
          <div className="flex items-baseline justify-between">
            <h2 className="h2">Daily snowfall</h2>
            <span className="text-xs text-slate-500">Lighter bars = past 7 days · at {model.elevationFt.toLocaleString()} ft · {model.timezone}</span>
          </div>
          <div className="mt-4">
            <SnowBars days={model.days} height={120} showAxis />
          </div>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 font-medium">Day</th>
                  <th className="py-1 text-right font-medium">Snow (model)</th>
                  {c.nws && <th className="py-1 text-right font-medium">Snow (NWS)</th>}
                  <th className="py-1 text-right font-medium">High / low</th>
                  <th className="py-1 text-right font-medium">Wind / gust</th>
                  <th className="py-1 text-right font-medium">Freezing level</th>
                  <th className="py-1 pl-4 font-medium">Sky</th>
                </tr>
              </thead>
              <tbody>
                {model.days.filter((d) => !d.past).map((d) => {
                  const rainRisk = d.freezingLevelFt != null && d.freezingLevelFt > resort.baseFt && d.precipIn > 0.05 && d.snowIn < d.precipIn * 5;
                  return (
                    <tr key={d.date} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5">{fmtDate(d.date)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{inches(d.snowIn)}</td>
                      {c.nws && <td className="py-1.5 text-right tabular-nums">{nwsSnow.has(d.date) ? inches(nwsSnow.get(d.date)) : "–"}</td>}
                      <td className="py-1.5 text-right tabular-nums">{d.highF != null ? `${Math.round(d.highF)}° / ${Math.round(d.lowF ?? 0)}°F` : "–"}</td>
                      <td className="py-1.5 text-right tabular-nums">{d.windMph != null ? `${Math.round(d.windMph)} / ${Math.round(d.gustMph ?? 0)} mph` : "–"}</td>
                      <td className={`py-1.5 text-right tabular-nums ${rainRisk ? "font-semibold text-amber-700 dark:text-amber-400" : ""}`}>
                        {d.freezingLevelFt != null ? `${d.freezingLevelFt.toLocaleString()} ft${rainRisk ? " ⚠ rain risk" : ""}` : "–"}
                      </td>
                      <td className="py-1.5 pl-4 text-slate-600 dark:text-slate-300">{describeWeatherCode(d.weatherCode)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Source: <a className="underline" href="https://open-meteo.com/en/docs">Open-Meteo forecast API</a> (best-match blend of national weather models), fetched {fmtDateTime(c.fetchedAt)}.
          </p>
        </section>
      )}

      {!model && nws && nws.snowByDate.length > 0 && (
        <section className="card">
          <h2 className="h2">Daily snowfall (NWS)</h2>
          <div className="mt-4">
            <SnowBars days={nws.snowByDate} height={100} showAxis />
          </div>
          <p className="mt-3 text-xs text-slate-500">Official NWS gridpoint snowfall for the next week, shown while the model forecast is unavailable.</p>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {c.nws && (
          <section className="card">
            <h2 className="h2">National Weather Service</h2>
            {!c.nws.ok ? (
              <div className="mt-2"><SourceError source="the NWS forecast" error={c.nws.error} /></div>
            ) : (
              nws && (
                <>
                  <p className="muted mb-3">Official point forecast from the {nws.office} office{nws.updated ? `, updated ${fmtDateTime(nws.updated)}` : ""}.</p>
                  <ul className="space-y-3 text-sm">
                    {nws.periods.slice(0, 8).map((p) => (
                      <li key={p.startTime}>
                        <div className="font-medium">
                          {p.name} · {p.temperatureF}°F · {p.wind}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{p.detailedForecast}</div>
                      </li>
                    ))}
                  </ul>
                  <a className="mt-3 inline-block text-xs underline" href={nws.pageUrl} target="_blank" rel="noreferrer">Full forecast on weather.gov</a>
                </>
              )
            )}
          </section>
        )}

        {c.snotel && (
          <section className="card">
            <h2 className="h2">Measured snowpack (SNOTEL)</h2>
            {!c.snotel.ok ? (
              <div className="mt-2"><SourceError source="SNOTEL" error={c.snotel.error} /></div>
            ) : !sno ? (
              <p className="muted mt-2">No active SNOTEL station within 40 km of the resort.</p>
            ) : (
              <>
                <p className="muted mb-3">
                  <a className="underline" href={sno.stationUrl} target="_blank" rel="noreferrer">{sno.station.name}</a> ({sno.station.triplet}), {sno.station.elevationFt.toLocaleString()} ft, {sno.distanceKm} km away. Latest reading {fmtDate(sno.asOf)}.
                </p>
                {sno.station.elevationFt < (resort.baseFt + resort.summitFt) / 2 - 1500 && (
                  <p className="mb-3 text-xs text-amber-700 dark:text-amber-400">
                    This station sits {Math.round((resort.baseFt + resort.summitFt) / 2 - sno.station.elevationFt).toLocaleString()} ft below mid-mountain, so the upper mountain usually holds more snow than it shows.
                  </p>
                )}
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-slate-500">Snow depth</dt><dd className="text-xl font-semibold">{inches(sno.depthIn)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Snow water equivalent</dt><dd className="text-xl font-semibold">{inches(sno.sweIn)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Depth change 24h / 72h / 7d</dt><dd className="font-semibold tabular-nums">{[sno.depthChange24hIn, sno.depthChange72hIn, sno.depthChange7dIn].map((v) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${v}″`)).join(" / ")}</dd></div>
                  <div><dt className="text-xs text-slate-500">Air temp at obs.</dt><dd className="font-semibold">{sno.airTempF != null ? `${Math.round(sno.airTempF)}°F` : "–"}</dd></div>
                </dl>
                <div className="mt-4">
                  <div className="mb-1 text-xs text-slate-500">Snow depth, last 14 days</div>
                  <DepthLine series={sno.series} />
                </div>
              </>
            )}
          </section>
        )}
        {!c.nws && (
          <section className="card">
            <h2 className="h2">Local sources</h2>
            <p className="muted mt-2">
              NWS and SNOTEL only cover the US, so this resort uses the global Open-Meteo model blend. Check the resort&apos;s own snow report for measured base depth.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

function DepthLine({ series }: { series: { date: string; depthIn: number | null }[] }) {
  const pts = series.filter((p) => p.depthIn != null) as { date: string; depthIn: number }[];
  if (pts.length < 2) return <div className="text-xs text-slate-400">Not enough readings</div>;
  const w = 320, h = 70, pad = 4;
  const vals = pts.map((p) => p.depthIn);
  const lo = Math.min(...vals), hi = Math.max(...vals, lo + 6);
  const x = (i: number) => pad + (i / (pts.length - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - ((v - lo) / (hi - lo)) * (h - pad * 2);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={pts.map((p) => `${p.date}: ${p.depthIn} in`).join(", ")}>
      <polyline fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" points={pts.map((p, i) => `${x(i)},${y(p.depthIn)}`).join(" ")} />
      {pts.map((p, i) => (
        <circle key={p.date} cx={x(i)} cy={y(p.depthIn)} r={6} fill="transparent">
          <title>{`${fmtDate(p.date)}: ${p.depthIn}″`}</title>
        </circle>
      ))}
      <text x={w - pad} y={y(pts[pts.length - 1].depthIn) - 6} textAnchor="end" className="fill-slate-700 text-[10px] dark:fill-slate-200">{pts[pts.length - 1].depthIn}″</text>
    </svg>
  );
}
