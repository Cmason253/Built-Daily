import { describe, expect, it } from "vitest";
import { describeDiscount, discountCodeSchema, discountState, expiryTimestamp, type DiscountCode } from "@/lib/domain/discounts";

describe("discount codes", () => {
  it("cleans up the code and blank optional fields", () => {
    expect(discountCodeSchema.parse({ code: " newyear200 ", kind: "amount", value: "200", maxRedemptions: "", expiresOn: "" }))
      .toEqual({ code: "NEWYEAR200", kind: "amount", value: 200, maxRedemptions: null, expiresOn: null });
  });
  it("rejects bad codes and values", () => {
    expect(discountCodeSchema.safeParse({ code: "NEW YEAR", kind: "percent", value: 10 }).success).toBe(false);
    expect(discountCodeSchema.safeParse({ code: "AB", kind: "percent", value: 10 }).success).toBe(false);
    expect(discountCodeSchema.safeParse({ code: "HALF", kind: "percent", value: 101 }).success).toBe(false);
    expect(discountCodeSchema.safeParse({ code: "FREE", kind: "amount", value: 0 }).success).toBe(false);
    expect(discountCodeSchema.safeParse({ code: "SAVE", kind: "percent", value: 12.5 }).success).toBe(false);
  });
  it("describes the discount", () => {
    expect(describeDiscount({ kind: "percent", value: 20 })).toBe("20% off");
    expect(describeDiscount({ kind: "amount", value: 1500 })).toBe("$1,500 off");
  });
  it("ends at 11:59:59 PM Pacific on the chosen day", () => {
    expect(new Date(expiryTimestamp("2027-01-15") * 1000).toISOString()).toBe("2027-01-16T07:59:59.000Z");
    expect(new Date(expiryTimestamp("2027-07-15") * 1000).toISOString()).toBe("2027-07-16T06:59:59.000Z");
  });
  it("knows when a code is off, expired or used up", () => {
    const d: DiscountCode = { id: "promo_1", code: "X", kind: "percent", value: 10, active: true, timesRedeemed: 0, maxRedemptions: 2, expiresOn: "2027-01-15", createdAt: "" };
    const now = new Date("2027-01-10T12:00:00Z");
    expect(discountState(d, now)).toBe("active");
    expect(discountState({ ...d, active: false }, now)).toBe("off");
    expect(discountState(d, new Date("2027-01-16T08:00:00Z"))).toBe("expired");
    expect(discountState({ ...d, timesRedeemed: 2 }, now)).toBe("used_up");
  });
});
