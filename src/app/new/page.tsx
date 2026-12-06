import { RESORTS } from "@/lib/resorts";
import { PASS_TYPES } from "@/lib/trips";
import { createTripAction } from "./actions";

export default async function NewTrip({ searchParams }: { searchParams: Promise<{ resorts?: string }> }) {
  const pre = new Set(((await searchParams).resorts ?? "").split(",").filter(Boolean));
  const groups = new Map<string, typeof RESORTS>();
  for (const r of RESORTS) {
    const g = r.country === "US" ? "United States" : r.country === "CA" ? "Canada" : "Rest of world";
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const first = RESORTS.find((r) => pre.has(r.id));
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-black tracking-tight">Plan a trip</h1>
      <p className="muted mt-1">Create the trip, then share the invite link with your crew. Nobody needs an account.</p>
      <form action={createTripAction} className="card mt-6 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label" htmlFor="name">Trip name</label>
            <input className="input" id="name" name="name" required defaultValue={first ? `${first.name} storm chase` : ""} placeholder="Presidents' Day pow week" />
          </div>
          <div>
            <label className="label" htmlFor="creatorName">Your name</label>
            <input className="input" id="creatorName" name="creatorName" required placeholder="Your name" />
          </div>
          <div>
            <label className="label" htmlFor="homeCity">Flying / driving from</label>
            <input className="input" id="homeCity" name="homeCity" placeholder="Denver" />
          </div>
          <div>
            <label className="label" htmlFor="pass">Your pass</label>
            <select className="input" id="pass" name="pass" defaultValue="none">
              {PASS_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="startDate">From (optional)</label>
              <input className="input" type="date" id="startDate" name="startDate" />
            </div>
            <div>
              <label className="label" htmlFor="endDate">To</label>
              <input className="input" type="date" id="endDate" name="endDate" />
            </div>
          </div>
        </div>
        <fieldset>
          <legend className="label">Candidate resorts (you can change these later)</legend>
          <div className="space-y-3">
            {[...groups.entries()].map(([g, rs]) => (
              <div key={g}>
                <div className="mb-1 text-xs font-semibold text-slate-500">{g}</div>
                <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
                  {rs.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="resorts" value={r.id} defaultChecked={pre.has(r.id)} />
                      {r.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
        <button className="btn" type="submit">Create trip</button>
      </form>
    </div>
  );
}
