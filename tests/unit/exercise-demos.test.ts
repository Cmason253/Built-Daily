import { describe, expect, it } from "vitest";
import {
  BONES, EXERCISE_DEMOS, demoFor, demoShapes, demoViewBox, phase, resolveTarget, skeletonAt, twoBone,
} from "@/lib/domain/exercise-demos";
import { STARTER_EXERCISES } from "@/lib/workouts/store";

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TIMES = [0, 0.25, 0.5, 0.75, 1];

describe("exercise demos", () => {
  it("every starter exercise has an animated demo with form cues", () => {
    for (const [name] of STARTER_EXERCISES) {
      const d = demoFor(name);
      expect(d, name).not.toBeNull();
      expect(d!.cues.length, name).toBeGreaterThanOrEqual(2);
    }
  });

  it("finds demos under the other names people use", () => {
    for (const [alias, name] of [["Leg extension", "quad extension"], ["Hamstring curls", "hamstring curl"], ["Pec deck", "chest fly machine"], ["Hammer curls", "dumbbell hammer curl"], ["Overhead skull crushers", "overhead triceps extension"], ["Lateral raise", "dumbbell lateral raise"], ["Reverse pec deck", "rear delt machine"], ["Cable chest flys", "cable chest fly"]]) {
      expect(demoFor(alias), alias).toBe(demoFor(name));
      expect(demoFor(alias), alias).not.toBeNull();
    }
  });

  it("finds demos regardless of case and spacing", () => {
    expect(demoFor("  Back   SQUAT ")).toBe(EXERCISE_DEMOS["back squat"]);
    expect(demoFor("World’s greatest stretch")).not.toBeNull();
    expect(demoFor("Made-up move")).toBeNull();
  });

  it("keeps every bone at its length through the whole movement", () => {
    for (const [name, d] of Object.entries(EXERCISE_DEMOS)) {
      for (const t of TIMES) {
        const s = skeletonAt(d, t);
        for (const b of BONES) expect(dist(s[b.from], s[b.to]), `${name} ${b.angle} @${t}`).toBeCloseTo(b.length, 0);
      }
    }
  });

  it("never pushes the body through the floor", () => {
    for (const [name, d] of Object.entries(EXERCISE_DEMOS)) {
      if (d.floor === false) continue;
      for (const t of TIMES) {
        const s = skeletonAt(d, t);
        for (const [j, p] of Object.entries(s)) expect(p[1], `${name} ${j} @${t}`).toBeGreaterThan(-4);
      }
    }
  });

  it("keeps hands on the bar and feet planted where the demo says so", () => {
    for (const [name, d] of Object.entries(EXERCISE_DEMOS)) {
      for (const [t, pose] of [[0, d.start], [1, d.end]] as const) {
        const s = skeletonAt(d, t);
        const check = (reach: typeof pose.arm, end: "wrist" | "wrist2" | "ankle" | "ankle2") => {
          if (!reach) return;
          const goal = resolveTarget(reach.to, s);
          const root = end.startsWith("wrist") ? s.shoulder : s.hip;
          const max = end.startsWith("wrist") ? 58 : 90;
          // Reachable targets are hit exactly; out-of-reach ones get a straight limb pointing at them.
          if (dist(root, goal) <= max - 0.5) expect(dist(s[end], goal), `${name} ${end} @${t}`).toBeLessThan(1);
          else expect(dist(root, s[end]), `${name} ${end} straight @${t}`).toBeCloseTo(max, 0);
        };
        check(pose.arm, "wrist"); check(pose.arm2, "wrist2"); check(pose.leg, "ankle"); check(pose.leg2, "ankle2");
      }
    }
  });

  it("keeps the bar over the middle of the foot at the bottom of a squat", () => {
    for (const name of ["back squat", "front squat"]) {
      const s = skeletonAt(EXERCISE_DEMOS[name], 1);
      expect(Math.abs(s.shoulder[0] - (s.ankle[0] + 7)), name).toBeLessThan(14);
      expect(s.hip[1], `${name} depth`).toBeLessThan(56);
    }
  });

  it("deadlift starts with the bar on the floor and finishes standing tall", () => {
    const d = EXERCISE_DEMOS.deadlift;
    expect(Math.abs(skeletonAt(d, 0).wrist[1] - 22)).toBeLessThan(3);
    const top = skeletonAt(d, 1);
    expect(top.shoulder[1] - top.hip[1]).toBeCloseTo(54, 0);
  });

  it("holds at both ends of a lift and loops smoothly for cardio", () => {
    const lift = EXERCISE_DEMOS["bench press"];
    expect(phase(lift, 0.05)).toBe(0);
    expect(phase(lift, 0.55)).toBe(1);
    expect(phase(lift, 0.999)).toBeCloseTo(0, 2);
    const run = EXERCISE_DEMOS["easy run"];
    expect(phase(run, 0)).toBeCloseTo(0);
    expect(phase(run, 0.5)).toBeCloseTo(1);
    expect(phase(EXERCISE_DEMOS.plank, 0.4)).toBe(0);
  });

  it("solves a two-bone limb that can't reach by straightening it", () => {
    const { mid, end } = twoBone([0, 0], [200, 0], 30, 28, 1);
    expect(dist([0, 0], end)).toBeCloseTo(58, 3);
    expect(Math.abs(mid[1])).toBeLessThan(0.1);
  });

  it("draws every demo with an arrow where one is defined, inside its view box", () => {
    for (const [name, d] of Object.entries(EXERCISE_DEMOS)) {
      const [x, y, w, h] = demoViewBox(d).split(" ").map(Number);
      expect(w, name).toBeGreaterThan(0);
      const shapes = demoShapes(d, 0.5);
      if (d.arrow) expect(shapes.some((s) => s.type === "path" && s.tone === "accent"), name).toBe(true);
      for (const s of shapes) if (s.type === "circle" && s.tone === "body") {
        expect(s.cx, name).toBeGreaterThan(x); expect(s.cx, name).toBeLessThan(x + w);
        expect(s.cy, name).toBeGreaterThan(y); expect(s.cy, name).toBeLessThan(y + h);
      }
    }
  });
});

describe("at-home workouts", () => {
  it("every home template uses only exercises that have a demo", async () => {
    const { HOME_TEMPLATES } = await import("@/lib/workouts/store");
    expect(HOME_TEMPLATES).toHaveLength(13);
    for (const [, , items] of HOME_TEMPLATES) for (const [name] of items) {
      expect(STARTER_EXERCISES.some(([n]) => n === name), name).toBe(true);
      expect(demoFor(name), name).not.toBeNull();
    }
  });

  it("finds home demos under common names", () => {
    for (const [alias, name] of [["Air squats", "bodyweight squat"], ["Mountain climber", "mountain climbers"], ["Tricep dips", "chair dip"], ["Glute bridges", "glute bridge"]]) {
      expect(demoFor(alias), alias).toBe(demoFor(name));
    }
  });
});
