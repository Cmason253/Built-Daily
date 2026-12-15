import { describe, expect, it } from "vitest";
import { csvCell, presetRange, resolveRange, summarizeFinance, workload } from "@/lib/domain/finance";
import type { Payment } from "@/lib/domain/types";

let n = 0;
const pay = (p: Partial<Payment>): Payment => ({
  id: `p${++n}`, clientId: "c1", description: "Mentorship", amountCents: 80000, status: "succeeded",
  dueDate: null, paidAt: "2026-12-05T18:00:00Z", installmentNumber: null, installmentsTotal: null, productKind: "mentorship", ...p,
});
const TZ = "America/Los_Angeles";

describe("finance", () => {
  it("resolves date ranges", () => {
    expect(presetRange("month", "2026-12-15")).toEqual({ from: "2026-12-01", to: "2026-12-15" });
    expect(presetRange("last_month", "2026-03-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(presetRange("ytd", "2026-12-15")).toEqual({ from: "2026-01-01", to: "2026-12-15" });
    expect(presetRange("90d", "2026-12-15").from).toBe("2026-09-17");
    expect(resolveRange({ from: "2026-11-01", to: "2026-11-30" }, "2026-12-15")).toEqual({ range: { from: "2026-11-01", to: "2026-11-30" }, preset: "custom" });
    expect(resolveRange({ from: "2026-12-10", to: "2026-11-01" }, "2026-12-15").preset).toBe("month");
    expect(resolveRange({ range: "bogus" }, "2026-12-15").preset).toBe("month");
    expect(resolveRange({ from: "2026-12-01", to: "2027-06-01" }, "2026-12-15").range.to).toBe("2026-12-15");
  });

  it("separates collected (net of refunds, by paid date) from contracted and failed", () => {
    const payments = [
      pay({ amountCents: 80000 }),
      pay({ amountCents: 7500, productKind: "discovery_session", clientId: "c2" }),
      pay({ amountCents: 42000, status: "partially_refunded", refundedAmountCents: 10000 }),
      pay({ amountCents: 42000, status: "scheduled", paidAt: null, dueDate: "2027-01-05" }),
      pay({ amountCents: 11000, status: "pending", paidAt: null, dueDate: "2026-12-12", clientId: "c2" }),
      pay({ amountCents: 11000, status: "failed", paidAt: null, dueDate: "2026-12-01", clientId: "c2" }),
      pay({ amountCents: 80000, paidAt: "2026-11-20T18:00:00Z", clientId: "c3" }), // outside the range
      pay({ amountCents: 5000, status: "cancelled", paidAt: null }),
    ];
    const s = summarizeFinance({ payments, clientNames: { c1: "Ann", c2: "Bo" }, range: { from: "2026-12-01", to: "2026-12-31" }, timezone: TZ });
    expect(s.collected.totalCents).toBe(80000 + 7500 + 32000);
    expect(s.collected.grossCents).toBe(80000 + 7500 + 42000);
    expect(s.collected.refundedCents).toBe(10000);
    expect(s.collected.byKind).toMatchObject({ mentorship: 112000, discovery_session: 7500 });
    expect(s.contracted).toEqual({ totalCents: 53000, installments: 2, dueInRangeCents: 11000 });
    expect(s.failed).toEqual({ totalCents: 11000, count: 1 });
    const ann = s.byClient.find((c) => c.clientId === "c1")!;
    expect(ann).toMatchObject({ name: "Ann", collectedCents: 112000, contractedCents: 42000, refundedCents: 10000 });
    expect(s.byClient.find((c) => c.clientId === "c3")!.name).toBe("Former client");
    expect(s.monthly).toHaveLength(12);
    expect(s.monthly.at(-1)).toMatchObject({ month: "2026-12", cents: 119500 });
    expect(s.monthly.at(-2)).toMatchObject({ month: "2026-11", cents: 80000 });
    // c1: 112000 collected + 42000 contracted; c2: 7500 discovery + 11000 pending; c3: 80000. Failed doesn't count.
    expect(s.payingClients).toBe(3);
    expect(s.averageClientValueCents).toBe(Math.round((154000 + 18500 + 80000) / 3));
  });

  it("dates payments in the business time zone", () => {
    // 2026-12-01 03:00 UTC is still November 30 in Seattle.
    const s = summarizeFinance({ payments: [pay({ paidAt: "2026-12-01T03:00:00Z" })], clientNames: {}, range: { from: "2026-12-01", to: "2026-12-31" }, timezone: TZ });
    expect(s.collected.totalCents).toBe(0);
  });

  it("estimates weekly coaching hours from logged sessions", () => {
    const w = workload({
      today: "2026-12-15", activeClients: 3,
      loggedMinutes: [
        { clientId: "a", completedOn: "2026-12-14", minutes: 45 },
        { clientId: "b", completedOn: "2026-12-10", minutes: 60 },
        { clientId: "a", completedOn: "2026-11-01", minutes: 45 }, // older than 4 weeks
      ],
    });
    expect(w.sessions).toBe(2);
    expect(w.hoursPerWeek).toBeCloseTo(105 / 60 / 4);
    expect(w.perClientHoursPerWeek).toBeCloseTo(105 / 60 / 4 / 2);
    expect(workload({ today: "2026-12-15", activeClients: 0, loggedMinutes: [] }).perClientHoursPerWeek).toBeNull();
  });

  it("quotes CSV cells and neutralises spreadsheet formulas", () => {
    expect(csvCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell("-5")).toBe(`"'-5"`);
    expect(csvCell(12.5)).toBe('"12.5"');
    expect(csvCell(null)).toBe('""');
  });
});
