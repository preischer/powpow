import { fmtDate, inches, weekdayLetter } from "@/lib/format";

export interface Bar {
  date: string;
  snowIn: number;
  past?: boolean;
}

/**
 * Single-series daily snowfall bars. One hue (forecast) with a lighter step for observed-model past days,
 * a "today" divider, hover tooltips, and a direct label only on the biggest day.
 */
export function SnowBars({ days, height = 40, showAxis = false, minScaleIn = 6 }: { days: Bar[]; height?: number; showAxis?: boolean; minScaleIn?: number }) {
  if (!days.length) return <div className="text-xs text-slate-400">No data</div>;
  const max = Math.max(minScaleIn, ...days.map((d) => d.snowIn));
  const peak = days.reduce((b, d) => (!d.past && d.snowIn > b.snowIn ? d : b), { date: "", snowIn: 0 } as Bar);
  const firstFuture = days.findIndex((d) => !d.past);
  return (
    <div className="viz-root">
      <div className="flex items-end gap-[2px]" style={{ height }} role="img" aria-label={`Daily snowfall: ${days.map((d) => `${fmtDate(d.date)} ${inches(d.snowIn)}`).join(", ")}`}>
        {days.map((d, i) => {
          const h = d.snowIn > 0 ? Math.max(3, (d.snowIn / max) * (height - (showAxis ? 14 : 0))) : 1;
          return (
            <div key={d.date} className={`group relative flex h-full flex-1 flex-col justify-end ${i === firstFuture && i > 0 ? "border-l border-dashed border-slate-300 pl-[2px] dark:border-slate-600" : ""}`}>
              {showAxis && d.date === peak.date && d.snowIn > 0 && <span className="mb-0.5 text-center text-[10px] font-semibold text-slate-700 dark:text-slate-200">{inches(d.snowIn)}</span>}
              <div
                className="w-full rounded-t-[4px]"
                style={{ height: h, background: d.snowIn > 0 ? (d.past ? "var(--series-1-past)" : "var(--series-1)") : "var(--baseline)" }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-[11px] text-white shadow group-hover:block">
                {fmtDate(d.date)}: {inches(d.snowIn)} {d.past ? "(past)" : ""}
              </div>
            </div>
          );
        })}
      </div>
      {showAxis && (
        <div className="mt-1 flex gap-[2px] text-center text-[10px] text-slate-500">
          {days.map((d, i) => (
            <div key={d.date} className={`flex-1 ${i === firstFuture && i > 0 ? "pl-[3px]" : ""}`}>
              {weekdayLetter(d.date)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
