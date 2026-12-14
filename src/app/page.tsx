import Link from "next/link";
import { getRadar } from "@/lib/weather";
import { getStatuses } from "@/lib/status";
import { NewSnow, OpenBadge } from "@/components/ResortStatus";
import { freshReportedSnow } from "@/lib/status/outlook";
import { StatusRefresher } from "@/components/StatusRefresher";
import { PASS_LABEL, Pass, RESORTS } from "@/lib/resorts";
import { SnowBars } from "@/components/SnowBars";
import { SourceError } from "@/components/SourceNote";
import { fmtDate, inches } from "@/lib/format";

export const dynamic = "force-dynamic";

const SORTS = {
  next7: { label: "Next 7 days", key: "next7dIn" },
  next72: { label: "Next 72 h", key: "next72hIn" },
  past72: { label: "New snow", key: "past72hIn" },
  next16: { label: "16 days", key: "next16dIn" },
} as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ pass?: string; sort?: string }> }) {
  const sp = await searchParams;
  const pass = (sp.pass && sp.pass in PASS_LABEL ? sp.pass : "") as Pass | "";
  const sort = (sp.sort && sp.sort in SORTS ? sp.sort : "next7") as keyof typeof SORTS;
  const [{ rows, error }, statuses] = await Promise.all([getRadar(), getStatuses(RESORTS.map((r) => r.id))]);
  // "New snow" sorts by what the resort measured in the last 24 h, else the model's last 72 h.
  const sortValue = (r: (typeof rows)[number]) =>
    sort === "past72" ? freshReportedSnow(statuses.byResort[r.resort.id]?.status)?.h24In ?? r.summary?.past72hIn ?? -1 : r.summary?.[SORTS[sort].key] ?? -1;
  const filtered = rows
    .filter((r) => !pass || r.resort.passes.includes(pass))
    .sort((a, b) => sortValue(b) - sortValue(a));

  const qs = (p: Record<string, string>) => {
    const u = new URLSearchParams({ ...(pass ? { pass } : {}), ...(sort !== "next7" ? { sort } : {}), ...p });
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k);
    const s = u.toString();
    return s ? `/?${s}` : "/";
  };

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-4xl">Where&apos;s it dumping, partner?</h1>
        <p className="muted mt-1 max-w-2xl">
          Live snowfall forecasts for Mountain Collective resorts, Mt. Bachelor and the Colorado regulars, from public weather models. Spot a storm, start a trip, and let the crew vote.
        </p>
      </section>

      {error && <SourceError source="Open-Meteo forecasts" error={error} />}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="muted">Pass:</span>
        {[["", "All"], ...Object.entries(PASS_LABEL)].map(([v, l]) => (
          <Link key={v} href={qs({ pass: v })} className={`chip ${pass === v ? "!bg-sky-600 !text-white" : ""}`}>
            {l}
          </Link>
        ))}
        <span className="muted ml-4">Sort:</span>
        {Object.entries(SORTS).map(([k, v]) => (
          <Link key={k} href={qs({ sort: k === "next7" ? "" : k })} className={`chip ${sort === k ? "!bg-sky-600 !text-white" : ""}`}>
            {v.label}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-2 font-medium">Resort</th>
              <th className="px-2 py-2 text-right font-medium" title="Measured by the resort in the last 24 hours (7 days beneath)">New snow</th>
              <th className="px-2 py-2 text-right font-medium">Next 72h</th>
              <th className="px-2 py-2 text-right font-medium">Next 7d</th>
              <th className="w-56 px-4 py-2 font-medium">Daily snowfall (3 past · 16 ahead)</th>
              <th className="px-2 py-2 font-medium">Biggest day</th>
              <th className="px-2 py-2 font-medium">Terrain open</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map(({ resort, forecast, summary }) => (
              <tr key={resort.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                <td className="px-4 py-2">
                  <Link href={`/resorts/${resort.id}`} className="font-medium hover:underline">
                    {resort.name}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {resort.region}
                    {resort.passes.length > 0 && " · " + resort.passes.map((p) => PASS_LABEL[p]).join(", ")}
                  </div>
                </td>
                <td className="px-2 py-2 text-right"><NewSnow entry={statuses.byResort[resort.id]} modelPast72In={summary?.past72hIn} /></td>
                <td className="px-2 py-2 text-right tabular-nums">{inches(summary?.next72hIn)}</td>
                <td className="px-2 py-2 text-right text-base font-semibold tabular-nums">{inches(summary?.next7dIn)}</td>
                <td className="px-4 py-2">{forecast ? <SnowBars days={forecast.days} height={32} minScaleIn={8} /> : <span className="text-xs text-slate-400">unavailable</span>}</td>
                <td className="px-2 py-2 text-xs text-slate-600 dark:text-slate-300">{summary?.bestDay ? `${fmtDate(summary.bestDay.date)} · ${inches(summary.bestDay.snowIn)}` : "–"}</td>
                <td className="px-2 py-2"><OpenBadge entry={statuses.byResort[resort.id]} website={resort.website} size="table" /></td>
                <td className="px-4 py-2 text-right">
                  <Link href={`/new?resorts=${resort.id}`} className="btn-ghost">
                    Plan trip →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        <StatusRefresher ids={statuses.stale} />{" "}
        &ldquo;New snow&rdquo; is what each resort measured in its latest snow report; where a resort doesn&apos;t publish one we show the model&apos;s last 72 hours instead. Forecasts are the Open-Meteo &ldquo;best match&rdquo; model blend at each resort&apos;s mid-mountain elevation, refreshed every 30 minutes; models tend to come in under what resorts measure in big mountain storms. Open a resort for the official NWS forecast, measured SNOTEL snowpack and its lift report. &ldquo;Terrain open&rdquo; comes from each resort&apos;s own report (read directly, or summarized by Gemini).
      </p>
    </div>
  );
}
