import type { StatusEntry } from "@/lib/status";
import type { ResortStatus } from "@/lib/status/types";
import type { Outlook } from "@/lib/status/outlook";
import { fmtDate, inches } from "@/lib/format";
import { freshReportedSnow } from "@/lib/status/outlook";


/**
 * "% of terrain open" annotation for every resort: tables, cards and the resort header.
 * Uses the resort's terrain % (or share of runs open); lifts are shown alongside, never as a stand-in.
 */
export function OpenBadge({ entry, website, size = "sm" }: { entry: StatusEntry | undefined; website: string; size?: "table" | "sm" | "lg" }) {
  const table = size === "table"; // the column header already says "Terrain open"
  const s = entry?.status;
  const big = size === "lg";
  const text = big ? "text-sm" : "text-xs";
  if (!s) {
    return (
      <span className={`${text} text-slate-500`}>
        {table ? "" : "Terrain open: "}{entry?.needsGemini || entry?.error ? <a className="underline" href={website} target="_blank" rel="noreferrer">{table ? "resort report" : "see resort report"}</a> : "checking…"}
      </span>
    );
  }
  const label = table ? "" : " terrain open";
  if (s.state === "not_yet_open") return <span className={text}><b>0%{label}</b> · {s.openingDate ? `opens ${fmtDate(s.openingDate)}` : "not open yet"}</span>;
  if (s.state === "season_over") return <span className={`${text} text-slate-500`}><b>0%{label}</b> · season over</span>;
  const pct = s.terrainPct ?? null;
  const why = s.trails ? `${s.trails.open} of ${s.trails.total} runs open` : "as reported by the resort";
  return (
    <span className={`inline-flex items-center gap-x-1.5 whitespace-nowrap ${text}`} title={pct != null ? `${pct}% of terrain open (${why})` : undefined}>
      {pct != null ? (
        <>
          <span className={`inline-block overflow-hidden rounded-full bg-slate-200 align-middle dark:bg-slate-800 ${big ? "h-2 w-20" : "h-1.5 w-10"}`} aria-hidden>
            <span className="block h-full rounded-full bg-sky-600" style={{ width: `${pct}%`, minWidth: pct ? 3 : 0 }} />
          </span>
          <b className="tabular-nums">{pct}%</b>{label}
        </>
      ) : (
        <span>{s.state === "open" ? "Open, terrain % not reported" : s.state === "closed" ? "Closed today" : "Terrain % not reported"}</span>
      )}
      {s.lifts && <span className="text-slate-500">· {s.lifts.open}/{s.lifts.total} lifts</span>}
    </span>
  );
}

const LEVEL_STYLE: Record<Outlook["level"], string> = {
  good: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100",
  partial: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
  limited: "bg-orange-100 text-orange-900 dark:bg-orange-900 dark:text-orange-100",
  closed: "bg-rose-100 text-rose-900 dark:bg-rose-900 dark:text-rose-100",
  unknown: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};

export function OutlookChip({ outlook }: { outlook: Outlook }) {
  return <span title={outlook.detail} className={`chip ${LEVEL_STYLE[outlook.level]}`}>{outlook.label}</span>;
}

function Meter({ label, open, total }: { label: string; open: number; total: number }) {
  const pct = Math.round((open / total) * 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-500"><span>{label}</span><span className="tabular-nums">{open} of {total}</span></div>
      <div className="mt-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800">
        <div className="h-2 rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 2) return "just now";
  if (min < 90) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 36 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

const METHOD_NOTE: Record<ResortStatus["method"], string> = {
  feed: "Read directly from the resort's lift & trail data.",
  gemini: "Summarized by Gemini from the resort's own report. Check the source before you drive.",
  "gemini-search": "Found by Gemini with Google Search. Check the sources before you drive.",
};

/** Full panel for the resort page. */
export function StatusPanel({ entry, website, outlook }: { entry: StatusEntry; website: string; outlook?: Outlook }) {
  const s = entry.status;
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="h2">What&apos;s open</h2>
        {outlook && <OutlookChip outlook={outlook} />}
      </div>
      {!s && entry.needsGemini && (
        <p className="muted text-sm">
          This resort doesn&apos;t publish data we can read directly. powpow summarizes its report with Gemini when lift reports are next refreshed. Meanwhile, see the{" "}
          <a className="underline" href={website} target="_blank" rel="noreferrer">resort&apos;s site</a>.
        </p>
      )}
      {!s && !entry.needsGemini && <p className="muted text-sm">{entry.error ? `Couldn't read the lift report (${entry.error}).` : "Checking the lift report…"}</p>}
      {s && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {s.lifts && <Meter label="Lifts running" open={s.lifts.open} total={s.lifts.total} />}
            {s.trails && <Meter label="Trails open" open={s.trails.open} total={s.trails.total} />}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {s.terrainPct != null && !s.trails && <span><span className="text-slate-500">Terrain open</span> <b>{s.terrainPct}%</b></span>}
            {s.baseDepthIn != null && <span><span className="text-slate-500">Base (resort)</span> <b>{s.baseDepthIn}″</b></span>}
            {s.openingDate && <span><span className="text-slate-500">Opening day</span> <b>{fmtDate(s.openingDate)}</b></span>}
            {s.closingDate && <span><span className="text-slate-500">Closing day</span> <b>{fmtDate(s.closingDate)}</b></span>}
            {s.state === "closed" && <b>Closed today</b>}
          </div>
          {s.summary && <p className="text-sm">{s.summary}</p>}
          {outlook && <p className="text-xs text-slate-500">{outlook.detail}</p>}
          <p className="text-xs text-slate-500">
            {METHOD_NOTE[s.method]} Checked {ago(s.checkedAt)}.{" "}
            {s.sources.map((src, i) => (
              <a key={i} className="underline" href={src.url} target="_blank" rel="noreferrer">{i ? ` · ${src.title}` : src.title}</a>
            ))}
            {entry.error && ` (Latest check failed: ${entry.error}; showing the previous reading.)`}
          </p>
        </>
      )}
    </section>
  );
}

/**
 * New snow as the resort measured it (24 h, with 7 days beneath), falling back to the weather
 * model's last 72 h, labelled as such. Models usually come in well under what resorts measure.
 */
export function NewSnow({ entry, modelPast72In, layout = "cell" }: { entry: StatusEntry | undefined; modelPast72In: number | null | undefined; layout?: "cell" | "inline" }) {
  const snow = freshReportedSnow(entry?.status);
  const h24 = snow?.h24In;
  const d7 = snow?.d7In;
  if (snow && (h24 != null || d7 != null)) {
    if (layout === "inline") {
      return (
        <span title="Measured by the resort">
          <span className="text-slate-500">new</span> <b className="tabular-nums">{h24 != null ? inches(h24) : "–"}</b>
          {d7 != null && <span className="text-slate-500"> · 7d <b className="tabular-nums text-inherit">{inches(d7)}</b></span>}
        </span>
      );
    }
    return (
      <span className="block text-right" title="Measured by the resort">
        <span className="font-medium tabular-nums">{h24 != null ? inches(h24) : "–"}</span>
        {d7 != null && <span className="block text-[11px] text-slate-500 tabular-nums">7d {inches(d7)}</span>}
      </span>
    );
  }
  if (layout === "inline") {
    return (
      <span title="Weather model estimate, not measured">
        <span className="text-slate-500">model 72h</span> <b className="tabular-nums">{inches(modelPast72In)}</b>
      </span>
    );
  }
  return (
    <span className="block text-right text-slate-500" title="Weather model estimate, not measured">
      <span className="tabular-nums">{inches(modelPast72In)}</span>
      <span className="block text-[11px]">model 72h</span>
    </span>
  );
}
