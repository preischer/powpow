import type { Member, TripBundle } from "@/lib/trips";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { createRideAction, deleteRideAction, toggleRiderAction, updateMemberAction } from "./actions";
import { Hidden, MemberSelect, Section, nameOf } from "./ui";

export function Travel({ code, bundle, me }: { code: string; bundle: TripBundle; me: Member }) {
  const { members, rides } = bundle;
  const sorted = [...members].sort((a, b) => (a.arriveAt ?? "9999").localeCompare(b.arriveAt ?? "9999"));
  const byDay = new Map<string, Member[]>();
  for (const m of sorted) {
    const k = m.arriveAt ? m.arriveAt.slice(0, 10) : "";
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  }
  const inARide = new Set(rides.flatMap((r) => [...r.riderIds, r.driverId ?? ""]));
  const needRide = members.filter((m) => m.arrivalAirport && !inARide.has(m.id));

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Section title="Who arrives when">
          <div className="space-y-4">
            {[...byDay.entries()].map(([day, ms]) => (
              <div key={day || "none"}>
                <div className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{day ? fmtDate(day) : "Not set yet"}</div>
                <ul className="space-y-2">
                  {ms.map((m) => (
                    <li key={m.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <span className="font-medium">{m.name}</span>
                          {m.homeCity && <span className="text-sm text-slate-500"> from {m.homeCity}</span>}
                        </div>
                        <div className="text-sm text-slate-600 dark:text-slate-300">
                          {m.arriveAt ? `lands ${fmtDateTime(m.arriveAt)}` : "arrival ?"}
                          {m.arrivalAirport && ` at ${m.arrivalAirport}`}
                          {m.departAt && ` · leaves ${fmtDateTime(m.departAt)}`}
                        </div>
                      </div>
                      {m.travelNotes && <div className="text-xs text-slate-500">{m.travelNotes}</div>}
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-sky-700 dark:text-sky-400">{m.id === me.id ? "Edit my travel" : "Edit"}</summary>
                        <form action={updateMemberAction} className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
                          <Hidden code={code} memberId={m.id} />
                          <div>
                            <label className="label">Arrive</label>
                            <input className="input" type="datetime-local" name="arriveAt" defaultValue={m.arriveAt ?? ""} />
                          </div>
                          <div>
                            <label className="label">Leave</label>
                            <input className="input" type="datetime-local" name="departAt" defaultValue={m.departAt ?? ""} />
                          </div>
                          <div>
                            <label className="label">Airport / hub</label>
                            <input className="input" name="arrivalAirport" defaultValue={m.arrivalAirport} placeholder="DEN" />
                          </div>
                          <div>
                            <label className="label">Coming from</label>
                            <input className="input" name="homeCity" defaultValue={m.homeCity} />
                          </div>
                          <div className="col-span-2 md:col-span-3">
                            <label className="label">Flight / notes</label>
                            <input className="input" name="travelNotes" defaultValue={m.travelNotes} placeholder="Frontier F9 1234, checking a ski bag" />
                          </div>
                          <button className="btn self-end">Save</button>
                        </form>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="space-y-5">
        <Section title="Carpools">
          {needRide.length > 0 && <p className="mb-3 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">Needs a ride: {needRide.map((m) => `${m.name} (${m.arrivalAirport})`).join(", ")}</p>}
          {rides.length === 0 && <p className="muted">No rides yet.</p>}
          <ul className="space-y-3">
            {rides.map((r) => {
              const full = r.riderIds.length >= r.seats;
              const mine = r.riderIds.includes(me.id);
              return (
                <li key={r.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                  <div className="font-medium">
                    {r.fromPlace}{r.toPlace && ` → ${r.toPlace}`}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.driverId ? `${nameOf(members, r.driverId)} driving` : "Driver TBD"}
                    {r.departAt && ` · ${fmtDateTime(r.departAt)}`} · {r.riderIds.length}/{r.seats} seats taken
                  </div>
                  {r.notes && <div className="text-xs text-slate-500">{r.notes}</div>}
                  {r.riderIds.length > 0 && <div className="mt-1 text-sm">Riders: {r.riderIds.map((id) => nameOf(members, id)).join(", ")}</div>}
                  <div className="mt-1 flex gap-1">
                    {r.driverId !== me.id && (mine || !full) && (
                      <form action={toggleRiderAction}>
                        <Hidden code={code} rideId={r.id} memberId={me.id} />
                        <button className="btn-ghost">{mine ? "Leave ride" : "Grab a seat"}</button>
                      </form>
                    )}
                    <form action={deleteRideAction}>
                      <Hidden code={code} rideId={r.id} />
                      <button className="btn-ghost">Delete</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-sky-700 dark:text-sky-400">Offer or plan a ride</summary>
            <form action={createRideAction} className="mt-2 space-y-2">
              <Hidden code={code} />
              <input className="input" name="fromPlace" placeholder="From: DEN airport" required />
              <input className="input" name="toPlace" placeholder="To: the condo" />
              <input className="input" type="datetime-local" name="departAt" />
              <div className="grid grid-cols-2 gap-2">
                <MemberSelect members={members} name="driverId" defaultValue={me.id} allowEmpty="Driver TBD" />
                <input className="input" type="number" min={0} max={12} name="seats" defaultValue={3} aria-label="Open seats" />
              </div>
              <input className="input" name="notes" placeholder="Rental SUV, room for 4 ski bags" />
              <button className="btn w-full">Add ride</button>
            </form>
          </details>
        </Section>
      </div>
    </div>
  );
}
