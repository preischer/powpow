import type { RadarRow } from "@/lib/weather";
import type { Member, Poll, TripBundle } from "@/lib/trips";
import { RESORTS, getResort } from "@/lib/resorts";
import { formatMoney } from "@/lib/money";
import { inches } from "@/lib/format";
import { addOptionAction, closePollAction, createPollAction, deletePollAction, optionToHoldAction, removeOptionAction, voteAction } from "./actions";
import { AirbnbSearch, ListingPreview } from "@/components/AirbnbSearch";
import type { Resort } from "@/lib/resorts";
import { Hidden, Section, nameOf } from "./ui";

const KIND_LABEL = { dates: "Dates", destination: "Destination", lodging: "Lodging", go: "Go / no-go", other: "Poll" } as const;

export function Polls({ code, bundle, me, radar }: { code: string; bundle: TripBundle; me: Member; radar: { rows: RadarRow[] } }) {
  const snow = new Map(radar.rows.map((r) => [r.resort.id, r.summary]));
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        {bundle.polls.length === 0 && <div className="card muted">No polls yet. Start one on the right: dates, destination, lodging, or a quick go/no-go.</div>}
        {bundle.polls.map((p) => (
          <PollCard key={p.id} code={code} poll={p} members={bundle.members} me={me} snow={snow} resorts={bundle.trip.resortIds.map(getResort).filter((r) => !!r)} dates={[bundle.trip.startDate, bundle.trip.endDate]} />
        ))}
      </div>
      <div>
        <NewPoll code={code} candidateIds={bundle.trip.resortIds} />
      </div>
    </div>
  );
}

function PollCard({ code, poll, members, me, snow, resorts, dates }: { code: string; poll: Poll; members: Member[]; me: Member; snow: Map<string, RadarRow["summary"]>; resorts: Resort[]; dates: [string | null, string | null] }) {
  const max = Math.max(1, ...poll.options.map((o) => o.voterIds.length));
  const top = Math.max(0, ...poll.options.map((o) => o.voterIds.length));
  const voted = new Set(poll.options.flatMap((o) => o.voterIds));
  const waiting = members.filter((m) => !voted.has(m.id));
  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="chip">{KIND_LABEL[poll.kind]}</span>
          {poll.closed && <span className="chip ml-1 !bg-slate-700 !text-white">closed</span>}
          <h3 className="mt-1 text-lg font-semibold">{poll.question}</h3>
          <p className="text-xs text-slate-500">Started by {nameOf(members, poll.createdBy)} · pick as many as work for you</p>
        </div>
        <div className="flex gap-1">
          <form action={closePollAction}>
            <Hidden code={code} pollId={poll.id} closed={poll.closed ? "0" : "1"} />
            <button className="btn-ghost">{poll.closed ? "Reopen" : "Close"}</button>
          </form>
          <form action={deletePollAction}>
            <Hidden code={code} pollId={poll.id} />
            <button className="btn-ghost">Delete</button>
          </form>
        </div>
      </div>
      {poll.kind === "lodging" && !poll.closed && (
        <div className="mt-2">
          <AirbnbSearch resorts={resorts} checkin={dates[0]} checkout={dates[1]} adults={members.length} />
        </div>
      )}
      <ul className="mt-3 space-y-2">
        {poll.options.map((o) => {
          const mine = o.voterIds.includes(me.id);
          const leading = top > 0 && o.voterIds.length === top;
          const s = o.resortId ? snow.get(o.resortId) : null;
          const perPerson = o.priceCents != null && members.length ? Math.round(o.priceCents / members.length) : null;
          return (
            <li key={o.id} className={`rounded-lg border p-2 ${leading ? "border-sky-300 dark:border-sky-700" : "border-slate-200 dark:border-slate-800"}`}>
              <div className="flex items-center gap-3">
                <form action={voteAction}>
                  <Hidden code={code} optionId={o.id} />
                  <button disabled={poll.closed} className={`h-7 w-7 rounded-md border text-sm ${mine ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 hover:border-sky-500 dark:border-slate-600"}`} aria-label={mine ? "Remove my vote" : "Vote"}>
                    {mine ? "✓" : ""}
                  </button>
                </form>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{o.url ? <a className="underline" href={o.url} target="_blank" rel="noreferrer">{o.label}</a> : o.label}</span>
                    {s && <span className="text-xs text-slate-500">❄ {inches(s.next7dIn)} next 7d · {inches(s.next72hIn)} next 72h</span>}
                    {o.priceCents != null && <span className="text-xs text-slate-600 dark:text-slate-300">{formatMoney(o.priceCents)} total{perPerson != null && ` · ≈${formatMoney(perPerson)}/person for ${members.length}`}</span>}
                    {o.beds && <span className="text-xs text-slate-500">🛏 {o.beds}</span>}
                  </div>
                  {o.notes && <div className="text-xs text-slate-500">{o.notes}</div>}
                  {(o.imageUrl || o.linkSummary) && (
                    <div className="mt-1">
                      <ListingPreview imageUrl={o.imageUrl} summary={o.linkSummary} url={o.url} />
                    </div>
                  )}
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-1.5 rounded-full" style={{ width: `${(o.voterIds.length / max) * 100}%`, background: "var(--series-1)" }} />
                    </div>
                    <span className="w-40 truncate text-right text-xs text-slate-500" title={o.voterIds.map((id) => nameOf(members, id)).join(", ")}>
                      {o.voterIds.length ? o.voterIds.map((id) => nameOf(members, id)).join(", ") : "no votes"}
                    </span>
                  </div>
                </div>
                {poll.kind === "lodging" && (
                  <form action={optionToHoldAction}>
                    <Hidden code={code} optionId={o.id} />
                    <button className="btn-ghost" title="Log this as a refundable hold on the Bookings tab">Hold it</button>
                  </form>
                )}
                {!poll.closed && (
                  <form action={removeOptionAction}>
                    <Hidden code={code} optionId={o.id} />
                    <button className="btn-ghost" aria-label="Remove option">✕</button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {waiting.length > 0 && !poll.closed && <p className="mt-2 text-xs text-slate-500">Waiting on: {waiting.map((m) => m.name).join(", ")}</p>}
      {!poll.closed && poll.kind !== "go" && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-sky-700 dark:text-sky-400">Add an option</summary>
          <form action={addOptionAction} className="mt-2 grid gap-2 sm:grid-cols-2">
            <Hidden code={code} pollId={poll.id} />
            {poll.kind === "destination" ? (
              <select className="input sm:col-span-2" name="resortId" defaultValue="">
                <option value="">Pick a resort…</option>
                {RESORTS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            ) : poll.kind === "dates" ? (
              <>
                <input className="input" type="date" name="startDate" required />
                <input className="input" type="date" name="endDate" />
              </>
            ) : poll.kind === "lodging" ? (
              <>
                <input className="input sm:col-span-2" name="url" placeholder="Paste an Airbnb or VRBO link: we'll grab the name, photo and beds" />
                <input className="input sm:col-span-2" name="label" placeholder="Name (optional with a link)" />
              </>
            ) : (
              <input className="input sm:col-span-2" name="label" placeholder="Option" required />
            )}
            {poll.kind === "lodging" && (
              <>
                <input className="input" name="price" placeholder="Total price incl. fees, e.g. 3500" inputMode="decimal" />
                <input className="input" name="beds" placeholder="Beds (auto from Airbnb)" />
                <input className="input sm:col-span-2" name="notes" placeholder="Free cancellation until Feb 10? Hot tub? Drive to A-Basin 33 min…" />
              </>
            )}
            <button className="btn sm:col-span-2">Add option</button>
          </form>
        </details>
      )}
    </section>
  );
}

function NewPoll({ code, candidateIds }: { code: string; candidateIds: string[] }) {
  const candidates = candidateIds.map(getResort).filter((r) => !!r);
  return (
    <Section title="New poll">
      <div className="space-y-4">
        <form action={createPollAction} className="space-y-2">
          <Hidden code={code} kind="dates" />
          <div className="label">📅 Dates</div>
          <input className="input" name="question" placeholder="Which dates work?" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-2 gap-2">
              <input className="input" type="date" name={`start${i}`} aria-label={`Option ${i + 1} start`} />
              <input className="input" type="date" name={`end${i}`} aria-label={`Option ${i + 1} end`} />
            </div>
          ))}
          <button className="btn w-full">Create dates poll</button>
        </form>
        <form action={createPollAction} className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Hidden code={code} kind="destination" />
          <div className="label">🏔 Destination (shows live snow forecast per option)</div>
          <input className="input" name="question" placeholder="Where should we go?" />
          <div className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {(candidates.length ? candidates : RESORTS).map((r) => (
              <label key={r.id} className="flex items-center gap-2">
                <input type="checkbox" name="resorts" value={r.id} defaultChecked={candidates.length > 0} /> {r.name}
              </label>
            ))}
          </div>
          <button className="btn w-full">Create destination poll</button>
        </form>
        <form action={createPollAction} className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Hidden code={code} kind="lodging" />
          <div className="label">🏠 Lodging (add listings with price & beds after creating)</div>
          <input className="input" name="question" placeholder="Which place should we book?" />
          <button className="btn w-full">Create lodging poll</button>
        </form>
        <form action={createPollAction} className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Hidden code={code} kind="other" />
          <div className="label">💬 Anything else</div>
          <input className="input" name="question" placeholder="Rent an SUV or two sedans?" required />
          <textarea className="input" name="options" placeholder={"One option per line"} rows={3} />
          <button className="btn w-full">Create poll</button>
        </form>
      </div>
    </Section>
  );
}
