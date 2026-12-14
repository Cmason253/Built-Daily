import { describe, expect, it } from "vitest";
import { addDays, diffDays, startOfWeek, toDateKey, weekdayOf, zonedTimeToUtc } from "@/lib/domain/dates";

describe("dates", () => {
  it("computes calendar days in the person's time zone", () => {
    const instant = "2026-12-15T05:30:00Z"; // 9:30 PM Dec 14 in Los Angeles
    expect(toDateKey(instant, "America/Los_Angeles")).toBe("2026-12-14");
    expect(toDateKey(instant, "America/New_York")).toBe("2026-12-15");
  });
  it("converts wall-clock time to UTC across DST", () => {
    expect(zonedTimeToUtc("2026-07-01", "07:30", "America/Los_Angeles").toISOString()).toBe("2026-07-01T14:30:00.000Z");
    expect(zonedTimeToUtc("2026-12-14", "07:30", "America/Los_Angeles").toISOString()).toBe("2026-12-14T15:30:00.000Z");
    expect(zonedTimeToUtc("2026-03-08", "12:00", "America/Los_Angeles").toISOString()).toBe("2026-03-08T19:00:00.000Z");
  });
  it("does DateKey arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2026-12-01", "2026-12-14")).toBe(13);
    expect(weekdayOf("2026-12-14")).toBe(1);
    expect(startOfWeek("2026-12-20")).toBe("2026-12-14");
  });
});
