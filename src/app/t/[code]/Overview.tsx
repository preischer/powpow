import Link from "next/link";
import { RESORTS, PASS_LABEL } from "@/lib/resorts";
import type { RadarRow } from "@/lib/weather";
import type { Member, TripBundle } from "@/lib/trips";
import { computeBalances, formatMoney } from "@/lib/money";
import { daysUntil, fmtDate, inches } from "@/lib/format";
import { SnowBars } from "@/components/SnowBars";
import { SourceError } from "@/components/SourceNote";
import type { Statuses } from "@/lib/status";
import { tripOutlook } from "@/lib/status/outlook";
import { OpenBadge, OutlookChip } from "@/components/ResortStatus";
import { StatusRefresher } from "@/components/StatusRefresher";
import { goNoGoAction, setResortsAction, updateTripAction } from "./actions";
import { Deadline, Hidden, Section, nameOf } from "./ui";

export function Overview({ code, bundle, me, radar, statuses }: { code: string; bundle: TripBundle; me: Member; radar: { rows: RadarRow[]; error: string | null }; statuses: Statuses }) {
  const { trip, members, polls, bookings, expenses, payments } = bundle;
  const rows = radar.rows.filter((r) => trip.resortIds.includes(r.resort.id));
  const best = rows.reduce<RadarRow | null>((b, r) => ((r.summary?.next7dIn ?? 0) > (b?.summary?.next7dIn ?? 0) ? r : b), null);

  // What needs someone's attention
  const todo: { key: string; text: React.ReactNode; href: string }[] = [];
  for (const b of bookings) {
    if (b.status === "hold" && b.refundable && b.cancelBy && daysUntil(b.cancelBy) <= 7 && daysUntil(b.cancelBy) >= 0) {
      todo.push({ key: `b${b.id}`, href: "?tab=bookings", text: <>Decide on <b>{b.title}</b> (held by {nameOf(members, b.bookedBy)}): <Deadline date={b.cancelBy} /></> });
    }
  }
  for (const p of polls.filter((p) => !p.closed)) {
    if (!p.options.some((o) => o.voterIds.includes(me.id))) todo.push({ key: `p${p.id}`, href: "?tab=polls", text: <>You haven&apos;t voted on <b>{p.question}</b></> });
  }
  const bal = computeBalances(members.map((m) => m.id), expenses, payments);
  if ((bal[me.id] ?? 0) < -100) todo.push({ key: "owe", href: "?tab=money", text: <>You owe the group <b>{formatMoney(-bal[me.id])}</b></> });
  const noArrival = members.filter((m) => !m.arriveAt);
  if (noArrival.length) todo.push({ key: "arr", href: "?tab=travel", text: <>Arrival time missing for {noArrival.map((m) => m.name).join(", ")}</> });

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Section title="Snow outlook for your resorts" action={<Link className="btn-ghost" href="/">All resorts →</Link>}>
          {radar.error && <SourceError source="Open-Meteo forecasts" error={radar.error} />}
          {rows.length === 0 && <p className="muted">No candidate resorts yet. Add some below.</p>}
          <StatusRefresher ids={statuses.stale} />
          <div className="grid gap-3 sm:grid-cols-2">
            {rows.map(({ resort, forecast, summary }) => (
              <div key={resort.id} className={`rounded-lg border p-3 ${best?.resort.id === resort.id && (summary?.next7dIn ?? 0) > 0 ? "border-sky-400 ring-1 ring-sky-300" : "border-slate-200 dark:border-slate-800"}`}>
                <div className="flex items-baseline justify-between">
                  <Link href={`/resorts/${resort.id}`} className="font-semibold hover:underline">{resort.name}</Link>
                  {best?.resort.id === resort.id && (summary?.next7dIn ?? 0) > 0 && <span className="chip !bg-sky-100 !text-sky-800">most snow</span>}
                </div>
                <div className="mt-1 flex gap-4 text-sm">
                  <span><span className="text-slate-500">72h</span> <b className="tabular-nums">{inches(summary?.next72hIn)}</b></span>
                  <span><span className="text-slate-500">7d</span> <b className="tabular-nums">{inches(summary?.next7dIn)}</b></span>
                  <span><span className="text-slate-500">fell 72h</span> <b className="tabular-nums">{inches(summary?.past72hIn)}</b></span>
                </div>
                <div className="mt-2">{forecast && <SnowBars days={forecast.days} height={36} minScaleIn={8} />}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {statuses.byResort[resort.id]?.status && (
                    <OutlookChip outlook={tripOutlook(statuses.byResort[resort.id].status, trip.startDate, trip.endDate, { southern: resort.lat < 0 })} />
                  )}
                  <OpenBadge entry={statuses.byResort[resort.id]} website={resort.website} />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>{summary?.bestDay ? `Peak ${fmtDate(summary.bestDay.date)}: ${inches(summary.bestDay.snowIn)}` : "No big days in sight"}</span>
                  <form action={goNoGoAction}>
                    <Hidden code={code} resortId={resort.id} />
                    <button className="btn-ghost">Go / no-go poll</button>
                  </form>
                </div>
              </div>
            ))}
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-sky-700 dark:text-sky-400">Change candidate resorts</summary>
            <form action={setResortsAction} className="mt-3 space-y-3">
              <Hidden code={code} />
              <div className="grid grid-cols-2 gap-1 text-sm md:grid-cols-3">
                {RESORTS.map((r) => (
                  <label key={r.id} className="flex items-center gap-2">
                    <input type="checkbox" name="resorts" value={r.id} defaultChecked={trip.resortIds.includes(r.id)} />
                    <span>{r.name} <span className="text-xs text-slate-400">{r.passes.map((p) => PASS_LABEL[p][0]).join("")}</span></span>
                  </label>
                ))}
              </div>
              <button className="btn">Save resorts</button>
            </form>
          </details>
        </Section>
      </div>

      <div className="space-y-5">
        <Section title="Needs attention">
          {todo.length === 0 ? (
            <p className="muted">All caught up.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {todo.map((t) => (
                <li key={t.key}>
                  <Link href={t.href} className="block rounded-md px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">{t.text}</Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Trip details">
          <form action={updateTripAction} className="space-y-3">
            <Hidden code={code} />
            <div>
              <label className="label">Name</label>
              <input className="input" name="name" defaultValue={trip.name} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">From</label>
                <input className="input" type="date" name="startDate" defaultValue={trip.startDate ?? ""} />
              </div>
              <div>
                <label className="label">To</label>
                <input className="input" type="date" name="endDate" defaultValue={trip.endDate ?? ""} />
              </div>
            </div>
            <div>
              <label className="label">Shared notes (itinerary, links, door codes…)</label>
              <textarea className="input min-h-28" name="notes" defaultValue={trip.notes} />
            </div>
            <button className="btn">Save</button>
          </form>
        </Section>
      </div>
    </div>
  );
}
