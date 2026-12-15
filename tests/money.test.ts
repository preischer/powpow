import { describe, expect, it } from "vitest";
import { computeBalances, parseMoney, settleUp, formatMoney } from "@/lib/money";

describe("money", () => {
  it("splits evenly and settles up a townhome one person paid for", () => {
    const ids = ["alex", "sam", "jordan", "casey"];
    const bal = computeBalances(ids, [{ amountCents: 360000, paidBy: "alex", sharedBy: ids }], []);
    expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0);
    expect(bal.alex).toBe(360000 - 90000);
    const t = settleUp(bal);
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.toId === "alex" && x.amountCents === 90000)).toBe(true);
  });

  it("assigns leftover cents and nets out payments", () => {
    const ids = ["a", "b", "c"];
    const bal = computeBalances(ids, [{ amountCents: 1000, paidBy: "a", sharedBy: ids }], [{ fromId: "b", toId: "a", amountCents: 333 }]);
    expect(bal).toEqual({ a: 1000 - 334 - 333, b: 0, c: -333 });
    expect(settleUp(bal)).toEqual([{ fromId: "c", toId: "a", amountCents: 333 }]);
  });

  it("handles several payers", () => {
    const ids = ["alex", "sam", "jordan"];
    const bal = computeBalances(ids, [
      { amountCents: 200000, paidBy: "sam", sharedBy: ["alex", "sam"] },
      { amountCents: 30000, paidBy: "alex", sharedBy: ids },
    ], []);
    const t = settleUp(bal);
    const after = { ...bal };
    for (const x of t) { after[x.fromId] += x.amountCents; after[x.toId] -= x.amountCents; }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });

  it("parses and formats money", () => {
    expect(parseMoney("$3,500")).toBe(350000);
    expect(parseMoney("12.5")).toBe(1250);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
    expect(formatMoney(350000)).toBe("$3,500");
    expect(formatMoney(-1250)).toBe("-$12.50");
  });
});
