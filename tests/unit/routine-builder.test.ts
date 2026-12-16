import { describe, expect, it } from "vitest";
import {
  applyTemplate, copyWeekday, draftItemsFromHabits, itemsOnWeekday, moveOnWeekday, planPublish, splitForWeekday,
  templateItemsFromDraft, timeBetween, validateDraft, type RoutineItem,
} from "@/lib/domain/routine-builder";
import { STARTER_TEMPLATES } from "@/lib/domain/routine-starters";
import type { Habit } from "@/lib/domain/types";

let n = 0;
const key = () => `k${++n}`;
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, clientId: "c", title: id, description: null, pillar: "mind", completionType: "checkbox", targetValue: null, targetUnit: null,
  isWorkout: false, startDate: "2026-12-01", endDate: null, daysOfWeek: [1, 2, 3, 4, 5], oneTimeDate: null, isActive: true, sortOrder: 0,
  scheduledTime: "06:00", dayBlock: null, reminderTime: null, clientCanAdjust: false, ...over,
});
const TODAY = "2026-12-16";
const draftOf = (hs: Habit[]) => draftItemsFromHabits(hs, TODAY, key);

describe("routine builder: drafts", () => {
  it("starts from live commitments only (skips ended and past one-time ones)", () => {
    const items = draftOf([habit("a"), habit("ended", { endDate: "2026-12-10" }), habit("past", { daysOfWeek: [], oneTimeDate: "2026-12-01" }), habit("off", { isActive: false })]);
    expect(items.map((i) => i.title)).toEqual(["a"]);
    expect(items[0].sourceHabitId).toBe("a");
  });

  it("applying a template copies it: editing the draft never changes the template", () => {
    const tpl = structuredClone(STARTER_TEMPLATES[0]);
    const items = applyTemplate([], tpl, "replace", key);
    items[0].title = "Changed";
    items[0].daysOfWeek.push(6);
    expect(tpl.items[0].title).toBe("Morning routine");
    expect(tpl.items[0].daysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(applyTemplate(items, tpl, "add", key)).toHaveLength(items.length * 2);
    expect(templateItemsFromDraft(items)[0]).not.toHaveProperty("sourceHabitId");
  });

  it("edits one weekday by splitting the item off", () => {
    const items = draftOf([habit("a")]);
    const r = splitForWeekday(items, items[0].key, 2, key);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].daysOfWeek).toEqual([1, 3, 4, 5]);
    expect(r.items.find((i) => i.key === r.key)?.daysOfWeek).toEqual([2]);
  });

  it("copies one day's routine onto other days so they match exactly", () => {
    const items: RoutineItem[] = [...draftOf([habit("mon", { daysOfWeek: [1] }), habit("tue", { daysOfWeek: [2] }), habit("tueThu", { daysOfWeek: [2, 4] })])];
    const out = copyWeekday(items, 1, [2, 3]);
    expect(itemsOnWeekday(out, 2).map((i) => i.title)).toEqual(["mon"]);
    expect(itemsOnWeekday(out, 3).map((i) => i.title)).toEqual(["mon"]);
    expect(out.find((i) => i.title === "tue")).toBeUndefined();
    expect(out.find((i) => i.title === "tueThu")?.daysOfWeek).toEqual([4]);
  });

  it("dragging gives the item a time between its new neighbours", () => {
    expect(timeBetween("06:00", "07:00")).toBe("06:30");
    expect(timeBetween("06:00", "06:04")).toBe("06:02");
    expect(timeBetween(null, "05:00")).toBe("04:30");
    expect(timeBetween("23:50", null)).toBe("23:55");
    expect(timeBetween(null, null)).toBeNull();
    const items = draftOf([habit("a", { scheduledTime: "05:00" }), habit("b", { scheduledTime: "06:00" }), habit("c", { scheduledTime: "08:00" })]);
    const moved = moveOnWeekday(items, 1, items[2].key, 1);
    expect(itemsOnWeekday(moved, 1).map((i) => `${i.title}@${i.scheduledTime}`)).toEqual(["a@05:00", "c@05:30", "b@06:00"]);
  });

  it("validates before publishing", () => {
    const items = draftOf([habit("a", { title: "Journal" })]);
    expect(validateDraft(items, TODAY, TODAY, { faithAllowed: false })).toEqual([]);
    expect(validateDraft(items, "2026-12-01", TODAY, { faithAllowed: false })[0]).toMatch(/past/);
    expect(validateDraft([{ ...items[0], pillar: "faith" }], TODAY, TODAY, { faithAllowed: false })[0]).toMatch(/faith/);
    expect(validateDraft([{ ...items[0], daysOfWeek: [] }], TODAY, TODAY, { faithAllowed: false })[0]).toMatch(/isn't on any day/);
  });
});

describe("routine builder: publishing", () => {
  it("leaves unchanged commitments alone", () => {
    const hs = [habit("a")];
    const p = planPublish(hs, draftOf(hs), TODAY, TODAY, new Set());
    expect(p).toMatchObject({ creates: [], updates: [], ends: [], summary: { unchanged: 1 } });
  });

  it("a schedule change from a future date keeps the old days until then", () => {
    const hs = [habit("a")];
    const items = draftOf(hs);
    items[0].daysOfWeek = [1, 3];
    const p = planPublish(hs, items, "2026-12-21", TODAY, new Set(["a"]));
    expect(p.updates).toHaveLength(1);
    expect(p.updates[0].schedules).toEqual([
      { from: "2026-12-01", to: "2026-12-20", daysOfWeek: [1, 2, 3, 4, 5], oneTimeDate: null },
      { from: "2026-12-21", to: null, daysOfWeek: [1, 3], oneTimeDate: null },
    ]);
  });

  it("a future change to time or title ends the old version and starts a new one (history untouched)", () => {
    const hs = [habit("a")];
    const items = draftOf(hs);
    items[0].scheduledTime = "05:30";
    const p = planPublish(hs, items, "2026-12-21", TODAY, new Set(["a"]));
    expect(p.ends).toEqual([{ habitId: "a", endDate: "2026-12-20" }]);
    expect(p.creates[0]).toMatchObject({ title: "a", scheduledTime: "05:30", startDate: "2026-12-21" });
    expect(p.summary.changed).toEqual(["a"]);
  });

  it("a change effective today updates in place", () => {
    const hs = [habit("a")];
    const items = draftOf(hs);
    items[0].title = "Journal";
    items[0].reminder = true;
    const p = planPublish(hs, items, TODAY, TODAY, new Set(["a"]));
    expect(p.updates[0].fields).toMatchObject({ title: "Journal", reminderTime: "06:00" });
    expect(p.creates).toEqual([]);
  });

  it("removed commitments end the day before; unused future ones are removed outright", () => {
    const hs = [habit("old"), habit("future", { startDate: "2026-12-30" })];
    const p = planPublish(hs, [], "2026-12-21", TODAY, new Set(["old"]));
    expect(p.ends).toEqual([{ habitId: "old", endDate: "2026-12-20" }, { habitId: "future", endDate: null }]);
    expect(p.summary.removed).toEqual(["old", "future"]);
  });

  it("new items start on the effective date; one-time items on their own date", () => {
    const items = applyTemplate([], { items: STARTER_TEMPLATES[1].items }, "replace", key);
    items.push({ ...items[0], key: key(), title: "Doctor", daysOfWeek: [], oneTimeDate: "2026-12-28" });
    const p = planPublish([], items, "2026-12-21", TODAY, new Set());
    expect(p.creates).toHaveLength(STARTER_TEMPLATES[1].items.length + 1);
    expect(p.creates.every((c) => c.startDate === "2026-12-21")).toBe(true);
    expect(p.creates.at(-1)).toMatchObject({ oneTimeDate: "2026-12-28", daysOfWeek: [] });
  });
});
