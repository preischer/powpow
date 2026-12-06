import { BOOKING_KINDS, Booking, Member, TripBundle } from "@/lib/trips";
import { formatMoney } from "@/lib/money";
import { fmtDate, fmtRange } from "@/lib/format";
import { bookingStatusAction, bookingToExpenseAction, deleteBookingAction, saveBookingAction } from "./actions";
import { Deadline, Hidden, MemberSelect, Section, nameOf } from "./ui";
import { AirbnbSearch, ListingPreview } from "@/components/AirbnbSearch";
import { getResort } from "@/lib/resorts";

const ICON: Record<string, string> = { lodging: "🏠", flight: "✈️", car: "🚙", tickets: "🎟", guide: "🧭", other: "📌" };

export function Bookings({ code, bundle }: { code: string; bundle: TripBundle }) {
  const { bookings, members, expenses } = bundle;
  const groups: [string, Booking[]][] = [
    ["On hold (refundable placeholders)", bookings.filter((b) => b.status === "hold")],
    ["Confirmed", bookings.filter((b) => b.status === "confirmed")],
    ["Cancelled", bookings.filter((b) => b.status === "cancelled")],
  ];
  const onLedger = new Set(expenses.map((e) => e.bookingId).filter(Boolean));
  const resorts = bundle.trip.resortIds.map(getResort).filter((r) => !!r);
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <div className="card">
          <AirbnbSearch resorts={resorts} checkin={bundle.trip.startDate} checkout={bundle.trip.endDate} adults={members.length} />
        </div>
        {bookings.length === 0 && <div className="card muted">Nothing booked yet. Log refundable holds here with their free-cancellation date so nobody gets charged by surprise.</div>}
        {groups.filter(([, list]) => list.length).map(([title, list]) => (
          <Section key={title} title={title}>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((b) => (
                <li key={b.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`font-medium ${b.status === "cancelled" ? "line-through opacity-60" : ""}`}>
                        {ICON[b.kind]} {b.url ? <a className="underline" href={b.url} target="_blank" rel="noreferrer">{b.title}</a> : b.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                        {b.costCents != null && <span className="font-semibold text-slate-700 dark:text-slate-200">{formatMoney(b.costCents)}</span>}
                        <span>booked by {nameOf(members, b.bookedBy)}</span>
                        {(b.checkIn || b.checkOut) && <span>{fmtRange(b.checkIn, b.checkOut)}</span>}
                        {b.confirmation && <span>conf. {b.confirmation}</span>}
                        {!b.refundable && <span>non-refundable</span>}
                        {b.refundable && b.cancelBy && b.status !== "hold" && <span>free cancel until {fmtDate(b.cancelBy)}</span>}
                      </div>
                      {b.status === "hold" && b.refundable && b.cancelBy && <div className="mt-1"><Deadline date={b.cancelBy} /> <span className="text-xs text-slate-500">({fmtDate(b.cancelBy)})</span></div>}
                      {b.notes && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{b.notes}</p>}
                      {(b.imageUrl || b.linkSummary) && (
                        <div className="mt-2">
                          <ListingPreview imageUrl={b.imageUrl} summary={b.linkSummary} url={b.url} />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {b.status !== "confirmed" && <StatusBtn code={code} id={b.id} status="confirmed" label="Confirm" />}
                      {b.status !== "cancelled" && <StatusBtn code={code} id={b.id} status="cancelled" label="Cancel" />}
                      {b.status === "cancelled" && <StatusBtn code={code} id={b.id} status="hold" label="Restore" />}
                      {b.costCents && b.bookedBy && b.status !== "cancelled" && !onLedger.has(b.id) && (
                        <form action={bookingToExpenseAction}>
                          <Hidden code={code} id={b.id} />
                          <button className="btn-ghost" title="Split this cost across everyone">Split cost</button>
                        </form>
                      )}
                      {onLedger.has(b.id) && <span className="chip">on ledger</span>}
                      <form action={deleteBookingAction}>
                        <Hidden code={code} id={b.id} />
                        <button className="btn-ghost">Delete</button>
                      </form>
                    </div>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-sky-700 dark:text-sky-400">Edit</summary>
                    <BookingForm code={code} members={members} b={b} />
                  </details>
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
      <div>
        <Section title="Add a booking or hold">
          <BookingForm code={code} members={members} />
        </Section>
      </div>
    </div>
  );
}

function StatusBtn({ code, id, status, label }: { code: string; id: string; status: string; label: string }) {
  return (
    <form action={bookingStatusAction}>
      <Hidden code={code} id={id} status={status} />
      <button className="btn-ghost">{label}</button>
    </form>
  );
}

function BookingForm({ code, members, b }: { code: string; members: Member[]; b?: Booking }) {
  return (
    <form action={saveBookingAction} className="mt-2 grid grid-cols-2 gap-2">
      <Hidden code={code} id={b?.id ?? ""} />
      <div>
        <label className="label">Type</label>
        <select className="input" name="kind" defaultValue={b?.kind ?? "lodging"}>
          {BOOKING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Status</label>
        <select className="input" name="status" defaultValue={b?.status ?? "hold"}>
          <option value="hold">On hold</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <div className="col-span-2">
        <label className="label">What</label>
        <input className="input" name="title" defaultValue={b?.title} placeholder="Optional with a listing link" />
      </div>
      <div className="col-span-2">
        <label className="label">Link</label>
        <input className="input" name="url" defaultValue={b?.url} placeholder="Paste an Airbnb link: we'll grab the name and photo" />
      </div>
      <div>
        <label className="label">Total cost</label>
        <input className="input" name="cost" inputMode="decimal" defaultValue={b?.costCents != null ? (b.costCents / 100).toFixed(2) : ""} placeholder="3500" />
      </div>
      <div>
        <label className="label">Paid / held by</label>
        <MemberSelect members={members} name="bookedBy" defaultValue={b?.bookedBy} allowEmpty="—" />
      </div>
      <div>
        <label className="label">Check-in / depart</label>
        <input className="input" type="date" name="checkIn" defaultValue={b?.checkIn ?? ""} />
      </div>
      <div>
        <label className="label">Check-out / return</label>
        <input className="input" type="date" name="checkOut" defaultValue={b?.checkOut ?? ""} />
      </div>
      <div>
        <label className="label">Free cancellation until</label>
        <input className="input" type="date" name="cancelBy" defaultValue={b?.cancelBy ?? ""} />
      </div>
      <label className="flex items-end gap-2 pb-2 text-sm">
        <input type="checkbox" name="refundable" defaultChecked={b ? b.refundable : true} /> Refundable
      </label>
      <div className="col-span-2">
        <label className="label">Confirmation #</label>
        <input className="input" name="confirmation" defaultValue={b?.confirmation} />
      </div>
      <div className="col-span-2">
        <label className="label">Notes</label>
        <textarea className="input" name="notes" rows={2} defaultValue={b?.notes} placeholder="Couple in bunk bed, no hot tub…" />
      </div>
      <button className="btn col-span-2">{b ? "Save changes" : "Add booking"}</button>
    </form>
  );
}
