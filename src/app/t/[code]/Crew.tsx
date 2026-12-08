import { PASS_TYPES, SKI_PLANS, Member, TripBundle, PassType } from "@/lib/trips";
import { getResort, Pass } from "@/lib/resorts";
import { addMemberAction, removeMemberAction, updateMemberAction } from "./actions";
import { Hidden, Section } from "./ui";

const passLabel = (p: PassType) => PASS_TYPES.find((x) => x.value === p)?.label ?? p;

export function Crew({ code, bundle, me }: { code: string; bundle: TripBundle; me: Member }) {
  const { members, trip } = bundle;
  const resorts = trip.resortIds.map(getResort).filter((r) => !!r);
  const renting = members.filter((m) => m.skis === "renting");
  const bringing = members.filter((m) => m.skis === "bringing");
  return (
    <div className="space-y-5">
      <Section title="Crew">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1 font-medium">Name</th>
                <th className="py-1 font-medium">From</th>
                <th className="py-1 font-medium">Pass</th>
                <th className="py-1 font-medium">Skis</th>
                <th className="py-1 font-medium">Gear notes</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td colSpan={6} className="py-2">
                    <form action={updateMemberAction} className="grid grid-cols-[1fr_1fr_1fr_1fr_2fr_auto] items-center gap-2">
                      <Hidden code={code} memberId={m.id} />
                      <input className="input" name="name" defaultValue={m.name} aria-label="Name" />
                      <input className="input" name="homeCity" defaultValue={m.homeCity} aria-label="Coming from" />
                      <select className="input" name="pass" defaultValue={m.pass} aria-label="Pass">
                        {PASS_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </select>
                      <select className="input" name="skis" defaultValue={m.skis} aria-label="Skis">
                        {SKI_PLANS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </select>
                      <input className="input" name="gearNotes" defaultValue={m.gearNotes} placeholder="Needs boots; has avy kit" aria-label="Gear notes" />
                      <button className="btn-secondary">Save</button>
                    </form>
                    {m.id !== me.id && (
                      <form action={removeMemberAction} className="mt-1 text-right">
                        <Hidden code={code} memberId={m.id} />
                        <button className="btn-ghost" title="People on the money ledger can't be removed">Remove {m.name}</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form action={addMemberAction} className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Hidden code={code} />
          <input className="input max-w-48" name="name" placeholder="Add someone by name" required />
          <input className="input max-w-48" name="homeCity" placeholder="Coming from" />
          <button className="btn">Add</button>
          <span className="muted self-center">Or just send them the invite link.</span>
        </form>
      </Section>

      <div className="grid gap-5 md:grid-cols-2">
        <Section title="Pass coverage">
          {resorts.length === 0 ? (
            <p className="muted">Pick candidate resorts on the Plan tab to see who&apos;s covered.</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {resorts.map((r) => {
                  const covered = members.filter((m) => m.pass !== "none" && m.pass !== "indy" && r.passes.includes(m.pass as Pass));
                  const need = members.filter((m) => !covered.includes(m));
                  return (
                    <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5 font-medium">{r.name}</td>
                      <td className="py-1.5 text-right tabular-nums">{covered.length}/{members.length} covered</td>
                      <td className="py-1.5 pl-3 text-xs text-slate-500">{need.length ? `needs tickets: ${need.map((m) => m.name).join(", ")}` : "everyone's on a pass"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-slate-500">Mountain Collective = 2 days per resort; Ikon/Epic coverage varies by pass tier and blackout dates. Check before you buy. Passes in the group: {members.map((m) => `${m.name} (${passLabel(m.pass)})`).join(", ")}.</p>
        </Section>
        <Section title="Gear">
          <p className="text-sm">
            <b>{bringing.length}</b> bringing skis{bringing.length > 0 && ` (${bringing.map((m) => m.name).join(", ")})`}, <b>{renting.length}</b> renting{renting.length > 0 && ` (${renting.map((m) => m.name).join(", ")})`}, {members.length - bringing.length - renting.length} undecided.
          </p>
          <p className="mt-2 text-xs text-slate-500">Budget airlines often charge $75–100 each way for a ski bag; renting for a 3-day trip can come out cheaper. Note boots, helmets and avy gear in each person&apos;s gear notes.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {members.filter((m) => m.gearNotes).map((m) => (
              <li key={m.id}><b>{m.name}:</b> {m.gearNotes}</li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
