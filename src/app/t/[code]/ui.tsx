import type { Member } from "@/lib/trips";

export function Hidden({ code, ...rest }: { code: string } & Record<string, string>) {
  return (
    <>
      <input type="hidden" name="code" value={code} />
      {Object.entries(rest).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
    </>
  );
}

export function nameOf(members: Member[], id: string | null | undefined): string {
  if (!id) return "someone";
  return members.find((m) => m.id === id)?.name ?? "former member";
}

export function MemberSelect({ members, name, defaultValue, allowEmpty }: { members: Member[]; name: string; defaultValue?: string | null; allowEmpty?: string }) {
  return (
    <select className="input" name={name} defaultValue={defaultValue ?? ""}>
      {allowEmpty !== undefined && <option value="">{allowEmpty}</option>}
      {members.map((m) => (
        <option key={m.id} value={m.id}>{m.name}</option>
      ))}
    </select>
  );
}

export function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="h2">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Deadline({ date, now }: { date: string; now?: Date }) {
  // Lazy import avoided: tiny inline copy of daysUntil to keep this a pure component
  const d = new Date(date + "T12:00:00");
  const n = now ?? new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86400000);
  const cls = days < 0 ? "bg-slate-200 text-slate-600" : days <= 3 ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" : days <= 7 ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
  const label = days < 0 ? "free cancellation passed" : days === 0 ? "cancel by today" : `${days} day${days === 1 ? "" : "s"} to cancel free`;
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{days <= 3 && days >= 0 ? "⏰ " : ""}{label}</span>;
}
