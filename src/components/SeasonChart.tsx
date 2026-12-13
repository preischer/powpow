import type { DayReading, SeasonHistory } from "@/lib/status/history";

const W = 640, H = 180, L = 34, R = 10, T = 10, B = 24;
const THIS = "#9a3412", LAST = "#a8998a";

const day = (iso: string) => Date.parse(iso + "T00:00:00Z") / 86_400_000;
const addMonths = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const monthLabel = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });

/** % of terrain open through the season, this season vs. last (when we have last season's readings). */
export function SeasonChart({ h }: { h: SeasonHistory }) {
  // Show the ski season: 3 to 10 months after the season-year start (Nov–May north, May–Nov south).
  const from = addMonths(h.start, 3), to = addMonths(h.start, 10);
  const x = (iso: string) => L + ((day(iso) - day(from)) / (day(to) - day(from))) * (W - L - R);
  const y = (pct: number) => T + (1 - pct / 100) * (H - T - B);
  const pts = (rs: DayReading[]) => rs.filter((r) => r.pct != null && r.date >= from && r.date <= to);
  const line = (rs: DayReading[]) => pts(rs).map((r, i) => `${i ? "L" : "M"}${x(r.date).toFixed(1)} ${y(r.pct!).toFixed(1)}`).join("");
  const cur = pts(h.thisSeason), last = pts(h.lastSeason);
  const months = Array.from({ length: 7 }, (_, i) => addMonths(from, i));
  const fmt = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <figure className="space-y-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Percent of terrain open through the season">
        {[0, 50, 100].map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="currentColor" strokeOpacity={0.12} />
            <text x={L - 6} y={y(p) + 3} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity={0.55}>{p}%</text>
          </g>
        ))}
        {months.map((m) => (
          <text key={m} x={x(m)} y={H - 6} fontSize="10" fill="currentColor" fillOpacity={0.55}>{monthLabel(m)}</text>
        ))}
        {h.today >= from && h.today <= to && <line x1={x(h.today)} x2={x(h.today)} y1={T} y2={H - B} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" />}
        {last.length > 1 && <path d={line(last)} fill="none" stroke={LAST} strokeWidth={1.5} />}
        {cur.length > 1 && <path d={line(cur)} fill="none" stroke={THIS} strokeWidth={2} strokeLinejoin="round" />}
        {cur.map((r) => (
          <g key={r.date}>
            <circle cx={x(r.date)} cy={y(r.pct!)} r={10} fill="transparent"><title>{`${fmt(r.date)}: ${r.pct}% open${r.liftsTotal ? `, ${r.liftsOpen}/${r.liftsTotal} lifts` : ""}`}</title></circle>
            {(cur.length === 1 || r === cur[cur.length - 1]) && <circle cx={x(r.date)} cy={y(r.pct!)} r={4} fill={THIS} stroke="#fbf7ef" strokeWidth={2} pointerEvents="none" />}
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 text-xs text-slate-500">
        {last.length > 1 ? (
          <>
            <span className="inline-flex items-center gap-1"><svg width="18" height="4" aria-hidden><line x1="0" y1="2" x2="18" y2="2" stroke={THIS} strokeWidth="2" /></svg>This season</span>
            <span className="inline-flex items-center gap-1"><svg width="18" height="4" aria-hidden><line x1="0" y1="2" x2="18" y2="2" stroke={LAST} strokeWidth="1.5" /></svg>Last season</span>
          </>
        ) : (
          <span>
            {cur.length ? `Tracking since ${fmt(cur[0].date)}; a reading is saved each day.` : "No readings saved yet; one is saved each day."} Last season&apos;s line appears once we have a year of readings.
          </span>
        )}
      </figcaption>
    </figure>
  );
}
