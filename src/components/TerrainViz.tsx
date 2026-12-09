import { difficultyCounts, type RunMap as RunMapData } from "@/lib/status/terrain";
import type { AreaCount, Difficulty, ResortStatus } from "@/lib/status/types";

/** Ski-trail difficulty colors are a convention skiers already read (green / blue / black). */
const DIFF_COLOR: Record<Difficulty, string> = { green: "#2f8a4c", blue: "#2563c9", black: "#1f1a17", double: "#1f1a17", park: "#b45309", other: "#7c6a58" };
const DIFF_LABEL: Record<Difficulty, string> = { green: "Green", blue: "Blue", black: "Black", double: "Double black", park: "Park", other: "Unrated" };
const CLOSED = "#cdbfaa";
const NO_STATUS = "#e6dccd";
const LIFT_OPEN = "#9a3412";

/** Run map: open runs in their difficulty color, closed runs pale, lifts in rust when running. */
export function RunMap({ map, attribution, builtAt }: { map: RunMapData; attribution: string; builtAt: string }) {
  const layers = [
    ...map.runs.filter((r) => r.state === "unknown").map((r) => ({ ...r, color: NO_STATUS, w: 1.5, dash: undefined as string | undefined, tip: `${r.name || "Unnamed run"} (no status from resort)` })),
    ...map.runs.filter((r) => r.state === "closed").map((r) => ({ ...r, color: CLOSED, w: 2, dash: undefined, tip: `${r.name}: closed` })),
    ...map.runs.filter((r) => r.state === "open").map((r) => ({ ...r, color: DIFF_COLOR[r.difficulty], w: 3.5, dash: r.difficulty === "double" ? "7 3" : undefined, tip: `${r.name}: open (${DIFF_LABEL[r.difficulty].toLowerCase()})` })),
  ];
  return (
    <figure className="space-y-2">
      <svg viewBox={`0 0 ${map.width} ${map.height}`} className="mx-auto block h-auto max-h-[75vh] w-full rounded-md bg-[#fbf7ef]" role="img" aria-label="Map of runs and lifts, open ones highlighted">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {layers.map((l, i) => (
            <path key={`r${i}`} d={l.d} stroke={l.color} strokeWidth={l.w} strokeDasharray={l.dash}>
              <title>{l.tip}</title>
            </path>
          ))}
          {map.lifts.map((l, i) => (
            <g key={`l${i}`}>
              {/* wide invisible stroke = bigger hover target */}
              <path d={l.d} stroke="transparent" strokeWidth={10}><title>{`${l.name || "Lift"}: ${l.state === "open" ? "running" : l.state === "closed" ? "closed" : "no status"}`}</title></path>
              <path d={l.d} stroke={l.state === "open" ? LIFT_OPEN : "#a8998a"} strokeWidth={l.state === "open" ? 2.5 : 1.5} strokeDasharray={l.state === "open" ? undefined : "4 4"} pointerEvents="none" />
            </g>
          ))}
        </g>
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        {(["green", "blue", "black", "double"] as Difficulty[]).map((d) => (
          <span key={d} className="inline-flex items-center gap-1">
            <svg width="22" height="6" aria-hidden><line x1="1" y1="3" x2="21" y2="3" stroke={DIFF_COLOR[d]} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={d === "double" ? "7 3" : undefined} /></svg>
            {DIFF_LABEL[d]} open
          </span>
        ))}
        <span className="inline-flex items-center gap-1"><svg width="22" height="6" aria-hidden><line x1="1" y1="3" x2="21" y2="3" stroke={CLOSED} strokeWidth="2" strokeLinecap="round" /></svg>Closed</span>
        <span className="inline-flex items-center gap-1"><svg width="22" height="6" aria-hidden><line x1="1" y1="3" x2="21" y2="3" stroke={LIFT_OPEN} strokeWidth="2.5" /></svg>Lift running</span>
        <span className="inline-flex items-center gap-1"><svg width="22" height="6" aria-hidden><line x1="1" y1="3" x2="21" y2="3" stroke="#a8998a" strokeWidth="1.5" strokeDasharray="4 4" /></svg>Lift closed</span>
      </figcaption>
      <p className="text-xs text-slate-500">
        North is up. Hover a line for its name. Placed {map.matched.runs} of {map.matched.totalRuns} runs and {map.matched.lifts} of {map.matched.totalLifts} lifts by name. Map data {attribution}, built {builtAt}.
        {map.unplaced.length > 0 && (
          <> Not on the map: {map.unplaced.filter((u) => u.open).map((u) => u.name).join(", ") || "none open"}{map.unplaced.some((u) => u.open) ? " (open)" : ""}.</>
        )}
      </p>
    </figure>
  );
}

function Bar({ label, open, total, color }: { label: string; open: number; total: number; color?: string }) {
  const pct = total ? (open / total) * 100 : 0;
  return (
    <div className="grid grid-cols-[minmax(7rem,10rem)_1fr_4rem] items-center gap-2 text-sm" title={`${label}: ${open} of ${total} open`}>
      <span className="truncate">{label}</span>
      <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800">
        <div className="h-2.5 rounded-full" style={{ width: `${pct}%`, background: color ?? "#9a3412", minWidth: open ? 4 : 0 }} />
      </div>
      <span className="text-right text-xs tabular-nums text-slate-500">{open}/{total}</span>
    </div>
  );
}

/** Open runs per area and per difficulty: tells you at a glance whether the good stuff is open. */
export function Breakdown({ status }: { status: ResortStatus }) {
  const areas: AreaCount[] = status.areas ?? [];
  const diffs = difficultyCounts(status);
  if (!areas.length && !diffs.length) return null;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {areas.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">By area</h3>
          {[...areas].sort((a, b) => b.open / b.total - a.open / a.total || b.total - a.total).map((a) => <Bar key={a.name} label={a.name} open={a.open} total={a.total} />)}
        </div>
      )}
      {diffs.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">By difficulty</h3>
          {diffs.map((d) => <Bar key={d.difficulty} label={DIFF_LABEL[d.difficulty]} open={d.open} total={d.total} color={DIFF_COLOR[d.difficulty]} />)}
        </div>
      )}
    </div>
  );
}
