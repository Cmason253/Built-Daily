import { describe, expect, it } from "vitest";
import { ageOn, beforeAndCurrent, formatHeight, parseBodyStats, weightSummary, type ProgressPhoto } from "@/lib/domain/body";

const photo = (id: string, takenOn: string, isBefore = false): ProgressPhoto =>
  ({ id, storagePath: `c/${id}.jpg`, takenOn, isBefore, sharedWithMentor: true, createdAt: `${takenOn}T12:00:00Z` });

describe("body stats", () => {
  it("computes age in whole years, turning over on the birthday", () => {
    expect(ageOn("1990-06-15", "2026-06-14")).toBe(35);
    expect(ageOn("1990-06-15", "2026-06-15")).toBe(36);
    expect(ageOn("2000-02-29", "2026-02-28")).toBe(25);
  });

  it("formats height in feet and inches", () => {
    expect(formatHeight(70)).toBe("5′ 10″");
    expect(formatHeight(72)).toBe("6′ 0″");
    expect(formatHeight(65.5)).toBe("5′ 5.5″");
  });

  it("parses the form: blanks are left out, height becomes inches, ages outside 16–100 are rejected", () => {
    expect(parseBodyStats({ birthDate: "1990-01-01", heightFt: "5", heightIn: "11", weightLb: "212" }, "2026-12-15"))
      .toEqual({ birthDate: "1990-01-01", heightIn: 71, weightLb: 212 });
    expect(parseBodyStats({ birthDate: "", heightFt: "", heightIn: "", weightLb: "" }, "2026-12-15"))
      .toEqual({ birthDate: null, heightIn: null, weightLb: null });
    expect(() => parseBodyStats({ birthDate: "2015-01-01" }, "2026-12-15")).toThrow();
    expect(() => parseBodyStats({ heightFt: "9" }, "2026-12-15")).toThrow();
    expect(() => parseBodyStats({ weightLb: "20" }, "2026-12-15")).toThrow();
  });

  it("summarises starting and current weight", () => {
    expect(weightSummary([])).toBeNull();
    const s = weightSummary([
      { id: "b", measuredOn: "2026-12-01", weightLb: 205.5 },
      { id: "a", measuredOn: "2026-11-01", weightLb: 212 },
    ])!;
    expect(s.start.weightLb).toBe(212);
    expect(s.current.weightLb).toBe(205.5);
    expect(s.changeLb).toBe(-6.5);
  });

  it("picks the marked before photo, else the earliest; current is the latest other photo", () => {
    expect(beforeAndCurrent([])).toEqual({ before: null, current: null });
    expect(beforeAndCurrent([photo("only", "2026-10-01")])).toMatchObject({ before: { id: "only" }, current: null });
    const set = [photo("a", "2026-10-01"), photo("b", "2026-11-01", true), photo("c", "2026-12-01")];
    expect(beforeAndCurrent(set)).toMatchObject({ before: { id: "b" }, current: { id: "c" } });
    expect(beforeAndCurrent([photo("a", "2026-10-01"), photo("c", "2026-12-01")])).toMatchObject({ before: { id: "a" }, current: { id: "c" } });
  });
});
