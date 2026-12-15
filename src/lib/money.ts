export interface ExpenseInput {
  amountCents: number;
  paidBy: string;
  sharedBy: string[];
}
export interface PaymentInput {
  fromId: string;
  toId: string;
  amountCents: number;
}

/**
 * Net balance per member in cents: positive = the group owes them, negative = they owe.
 * Each expense is split evenly across sharedBy; leftover cents go to the first sharers.
 */
export function computeBalances(memberIds: string[], expenses: ExpenseInput[], payments: PaymentInput[]): Record<string, number> {
  const bal: Record<string, number> = Object.fromEntries(memberIds.map((id) => [id, 0]));
  const add = (id: string, c: number) => (bal[id] = (bal[id] ?? 0) + c);
  for (const e of expenses) {
    const sharers = e.sharedBy.length ? e.sharedBy : memberIds;
    if (!sharers.length) continue;
    add(e.paidBy, e.amountCents);
    const base = Math.floor(e.amountCents / sharers.length);
    let rem = e.amountCents - base * sharers.length;
    for (const s of sharers) {
      add(s, -(base + (rem > 0 ? 1 : 0)));
      if (rem > 0) rem--;
    }
  }
  for (const p of payments) {
    add(p.fromId, p.amountCents);
    add(p.toId, -p.amountCents);
  }
  return bal;
}

export interface Transfer {
  fromId: string;
  toId: string;
  amountCents: number;
}

/** Fewest-ish transfers to settle up: repeatedly match the biggest debtor with the biggest creditor. */
export function settleUp(balances: Record<string, number>): Transfer[] {
  const debtors = Object.entries(balances).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const creditors = Object.entries(balances).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v);
    creditors.sort((a, b) => b.v - a.v);
    const d = debtors[0];
    const c = creditors[0];
    const amt = Math.min(d.v, c.v);
    if (amt > 0) out.push({ fromId: d.id, toId: c.id, amountCents: amt });
    d.v -= amt;
    c.v -= amt;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return out;
}

export function formatMoney(cents: number | null | undefined): string {
  if (cents == null) return "";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${(abs / 100).toLocaleString("en-US", { minimumFractionDigits: abs % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Parse "$1,234.50" / "1234.5" into cents. Returns null for blank or invalid. */
export function parseMoney(input: string | null | undefined): number | null {
  if (input == null) return null;
  const s = String(input).replace(/[$,\s]/g, "");
  if (!s) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}
