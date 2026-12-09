import type { StatusEntry } from "@/lib/status";
import type { ResortStatus } from "@/lib/status/types";
import type { Outlook } from "@/lib/status/outlook";
import { fmtDate } from "@/lib/format";

const pctOf = (s: ResortStatus) => s.terrainPct ?? (s.lifts ? Math.round((s.lifts.open / s.lifts.total) * 100) : null);

/** One-line "how much is open" for tables and cards. */
export function OpenBadge({ entry, website }: { entry: StatusEntry | undefined; website: string }) {
  const s = entry?.status;
  if (!s) {
    return entry?.needsGemini || entry?.error ? (
      <a className="text-xs text-slate-500 underline" href={website} target="_blank" rel="noreferrer">resort report</a>
    ) : (
      <span className="text-xs text-slate-400">–</span>
    );
  }
  if (s.state === "not_yet_open") return <span className="text-xs">{s.openingDate ? `Opens ${fmtDate(s.openingDate)}` : "Not open yet"}</span>;
  if (s.state === "season_over") return <span className="text-xs text-slate-500">Season over</span>;
  const pct = pctOf(s);
  return (
    <span className="text-xs">
      {pct != null ? <b className="tabular-nums">{pct}%</b> : s.state === "open" ? "Open" : s.state === "closed" ? "Closed today" : "?"}
      {s.lifts && <span className="text-slate-500"> · {s.lifts.open}/{s.lifts.total} lifts</span>}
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
          This resort doesn&apos;t publish data we can read directly. Once a Gemini key is set up, powpow will summarize its report here. Meanwhile, see the{" "}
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
