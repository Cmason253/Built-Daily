import { describe, expect, it } from "vitest";
import { DEFAULT_PROGRAM_WEEKS, weekDiffers } from "@/lib/domain/program";

describe("default program", () => {
  it("has eight weeks with content and unique, stable item ids", () => {
    expect(DEFAULT_PROGRAM_WEEKS.map((w) => w.weekNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const ids = DEFAULT_PROGRAM_WEEKS.flatMap((w) => (w.content ?? []).map((i) => i.id));
    expect(ids.length).toBeGreaterThanOrEqual(16);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    for (const w of DEFAULT_PROGRAM_WEEKS) expect((w.content ?? []).some((i) => i.kind === "assignment" || i.kind === "action_item")).toBe(true);
  });
});

describe("weekDiffers", () => {
  const base = structuredClone(DEFAULT_PROGRAM_WEEKS[0]);
  it("is false for an identical copy, even with mentor notes", () => {
    expect(weekDiffers(base, { ...structuredClone(base), mentorNotes: "private" })).toBe(false);
  });
  it("detects title, focus area and content changes", () => {
    expect(weekDiffers(base, { ...structuredClone(base), title: "Other" })).toBe(true);
    expect(weekDiffers(base, { ...structuredClone(base), focusAreas: [...base.focusAreas, "Extra"] })).toBe(true);
    const c = structuredClone(base);
    c.content = [...(c.content ?? []), { id: "x1", kind: "action_item", title: "Call mentor", description: null, url: null }];
    expect(weekDiffers(base, c)).toBe(true);
  });
});
