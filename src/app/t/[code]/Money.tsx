import type { Member, TripBundle } from "@/lib/trips";
import { computeBalances, formatMoney, settleUp } from "@/lib/money";
import { fmtDate } from "@/lib/format";
import { addExpenseAction, deleteExpenseAction, deletePaymentAction, recordPaymentAction } from "./actions";
import { Hidden, MemberSelect, Section, nameOf } from "./ui";

export function Money({ code, bundle, me }: { code: string; bundle: TripBundle; me: Member }) {
  const { members, expenses, payments } = bundle;
  const bal = computeBalances(members.map((m) => m.id), expenses, payments);
  const transfers = settleUp(bal);
  const total = expenses.reduce((a, e) => a + e.amountCents, 0);
  const maxAbs = Math.max(1, ...Object.values(bal).map(Math.abs));

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Section title="Balances" action={<span className="muted">Trip total {formatMoney(total)}{members.length ? ` · ≈${formatMoney(Math.round(total / members.length))}/person` : ""}</span>}>
          <ul className="space-y-1.5">
            {members.map((m) => {
              const v = bal[m.id] ?? 0;
              return (
                <li key={m.id} className="grid grid-cols-[8rem_1fr_6rem] items-center gap-2 text-sm">
                  <span className="truncate font-medium">{m.name}{m.id === me.id && " (you)"}</span>
                  <div className="relative h-3">
                    <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300 dark:bg-slate-600" />
                    {v !== 0 && (
                      <div
                        className={`absolute inset-y-0 ${v > 0 ? "left-1/2 rounded-r-[4px] bg-emerald-500" : "right-1/2 rounded-l-[4px] bg-rose-500"}`}
                        style={{ width: `${(Math.abs(v) / maxAbs) * 50}%` }}
                        title={v > 0 ? `${m.name} is owed ${formatMoney(v)}` : `${m.name} owes ${formatMoney(-v)}`}
                      />
                    )}
                  </div>
                  <span className={`text-right tabular-nums ${v > 0 ? "text-emerald-700 dark:text-emerald-400" : v < 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-500"}`}>
                    {v > 0 ? `+${formatMoney(v)}` : v < 0 ? formatMoney(v) : "settled"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Green = the group owes them (they fronted money). Red = they owe the group.</p>
        </Section>

        <Section title="Settle up">
          {transfers.length === 0 ? (
            <p className="muted">Everyone&apos;s square.</p>
          ) : (
            <ul className="space-y-2">
              {transfers.map((t) => (
                <li key={`${t.fromId}-${t.toId}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <b>{nameOf(members, t.fromId)}</b> pays <b>{nameOf(members, t.toId)}</b> <span className="tabular-nums">{formatMoney(t.amountCents)}</span>
                  </span>
                  <form action={recordPaymentAction}>
                    <Hidden code={code} fromId={t.fromId} toId={t.toId} amount={(t.amountCents / 100).toFixed(2)} />
                    <button className="btn-secondary">Mark paid</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Fewest transfers to get everyone even. Pay however you like (Venmo, Zelle, cash) and mark it here.</p>
        </Section>

        <Section title="Expenses">
          {expenses.length === 0 && <p className="muted">No expenses yet. Bookings with a cost can be split from the Bookings tab.</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenses.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                <div>
                  <div className="font-medium">{e.description}</div>
                  <div className="text-xs text-slate-500">
                    {nameOf(members, e.paidBy)} paid · split {e.sharedBy.length === members.length ? "evenly with everyone" : `between ${e.sharedBy.map((id) => nameOf(members, id)).join(", ")}`} · {fmtDate(e.createdAt.slice(0, 10))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold tabular-nums">{formatMoney(e.amountCents)}</span>
                  <form action={deleteExpenseAction}>
                    <Hidden code={code} id={e.id} />
                    <button className="btn-ghost" aria-label="Delete expense">✕</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          {payments.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 text-sm font-semibold">Payments</h3>
              <ul className="space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between">
                    <span>{nameOf(members, p.fromId)} → {nameOf(members, p.toId)} <span className="tabular-nums">{formatMoney(p.amountCents)}</span> <span className="text-xs text-slate-500">{fmtDate(p.createdAt.slice(0, 10))}</span></span>
                    <form action={deletePaymentAction}>
                      <Hidden code={code} id={p.id} />
                      <button className="btn-ghost" aria-label="Delete payment">✕</button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>

      <div className="space-y-5">
        <Section title="Add an expense">
          <form action={addExpenseAction} className="space-y-2">
            <Hidden code={code} />
            <input className="input" name="description" placeholder="Groceries, gas, lift tickets…" required />
            <div className="grid grid-cols-2 gap-2">
              <input className="input" name="amount" placeholder="Amount" inputMode="decimal" required />
              <MemberSelect members={members} name="paidBy" defaultValue={me.id} />
            </div>
            <fieldset>
              <legend className="label">Split between</legend>
              <div className="grid grid-cols-2 gap-1 text-sm">
                {members.map((m) => (
                  <label key={m.id} className="flex items-center gap-2">
                    <input type="checkbox" name="sharedBy" value={m.id} defaultChecked /> {m.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="btn w-full">Add expense</button>
          </form>
        </Section>
        <Section title="Record a payment">
          <form action={recordPaymentAction} className="space-y-2">
            <Hidden code={code} />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">From</label>
                <MemberSelect members={members} name="fromId" defaultValue={me.id} />
              </div>
              <div>
                <label className="label">To</label>
                <MemberSelect members={members} name="toId" defaultValue={members.find((m) => m.id !== me.id)?.id} />
              </div>
            </div>
            <input className="input" name="amount" placeholder="Amount" inputMode="decimal" required />
            <button className="btn-secondary w-full">Record payment</button>
          </form>
        </Section>
      </div>
    </div>
  );
}
