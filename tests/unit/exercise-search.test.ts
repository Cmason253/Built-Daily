import { describe, expect, it } from "vitest";
import { muscleTags, searchExercises } from "@/lib/domain/exercise-search";
import { STARTER_EXERCISES } from "@/lib/workouts/store";

const LIB = STARTER_EXERCISES.map(([name, category, equipment]) => ({ name, category, equipment }));
const names = (q: string) => searchExercises(LIB, q).map((e) => e.name);

describe("exercise search", () => {
  it("finds chest exercises by muscle, not by name only", () => {
    const r = names("chest");
    for (const n of ["Bench press", "Push-up", "Dumbbell floor press", "Door-anchored band chest fly", "Chest fly machine", "Dips"]) expect(r, n).toContain(n);
    expect(r).not.toContain("Back squat");
    expect(r).not.toContain("Dumbbell curl");
  });

  it("'back' means back muscles, not Back squat", () => {
    const r = names("back");
    for (const n of ["Pull-up", "Barbell row", "Door-anchored band row", "Door-anchored band lat pulldown", "Dumbbell bent-over row"]) expect(r, n).toContain(n);
    expect(r).not.toContain("Back squat");
  });

  it("finds legs, abs and arms", () => {
    expect(names("legs")).toEqual(expect.arrayContaining(["Back squat", "Goblet squat", "Hamstring curl", "Band squat", "Dumbbell Romanian deadlift", "Calf raise", "Glute bridge"]));
    expect(names("legs")).not.toContain("Lying leg raise");
    expect(names("abs")).toEqual(expect.arrayContaining(["Crunch", "Bicycle crunch", "Russian twist", "Plank", "Side plank", "Hollow hold", "Dead bug", "Hanging knee raise"]));
    expect(names("arms")).toEqual(expect.arrayContaining(["Dumbbell curl", "Band biceps curl", "Door-anchored band triceps pushdown", "Dumbbell skull crusher"]));
    expect(names("arms")).not.toContain("Hamstring curl");
  });

  it("finds by equipment: dumbbells, bands, door anchor, bodyweight, home", () => {
    const db = names("dumbbells");
    expect(db).toEqual(expect.arrayContaining(["Goblet squat", "Dumbbell floor press", "Dumbbell thruster", "Walking lunge"]));
    expect(db).not.toContain("Bench press");
    const bands = names("bands");
    expect(bands).toHaveLength(12);
    expect(names("resistance band")).toHaveLength(12);
    expect(names("door")).toHaveLength(6);
    expect(names("bodyweight")).toEqual(expect.arrayContaining(["Push-up", "Crunch", "Bodyweight squat"]));
    const home = names("home");
    expect(home).toEqual(expect.arrayContaining(["Crunch", "Band squat", "Dumbbell floor press", "Chair dip"]));
    expect(home).not.toContain("Leg press");
    expect(home).not.toContain("Lat pulldown");
  });

  it("combines words and tolerates plurals and short forms", () => {
    expect(names("chest dumbbell")).toEqual(expect.arrayContaining(["Dumbbell floor press", "Incline dumbbell press"]));
    expect(names("chest dumbbell")).not.toContain("Bench press");
    expect(names("chest band")).toEqual(["Door-anchored band chest fly", "Door-anchored band chest press"].sort((a, b) => a.localeCompare(b)));
    expect(names("ab")).toEqual(names("abs"));
    expect(names("db")).toEqual(names("dumbbells"));
    expect(names("curls")).toEqual(expect.arrayContaining(["Dumbbell curl", "Hamstring curl"]));
  });

  it("ranks name matches first and returns everything for an empty search", () => {
    expect(names("row")[0]).toMatch(/row/i);
    expect(searchExercises(LIB, "  ")).toHaveLength(LIB.length);
    expect(names("zzz")).toEqual([]);
  });

  it("tags custom exercises from their name", () => {
    expect(muscleTags("Cable crossover chest fly")).toContain("chest");
    expect(muscleTags("Seated leg curl")).toContain("legs");
    expect(muscleTags("Seated leg curl")).not.toContain("biceps");
    expect(muscleTags("Preacher curl")).toContain("biceps");
    expect(muscleTags("Weighted sit-up")).toContain("abs");
  });
});
