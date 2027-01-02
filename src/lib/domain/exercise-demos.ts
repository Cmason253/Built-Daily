/**
 * Animated exercise demos. Pure: no I/O, no DOM.
 *
 * Each demo is a side-view stick figure posed by hand at the start and the end of the movement. The
 * figure is a small skeleton (lengths in cm, ~178 cm tall) built from joint angles, anchored at one
 * joint (a planted foot, a hand on the bar, the hips on a bench). Arms and legs can instead reach for a
 * target point (two-bone IK), so hands stay on the bar and feet stay on the floor while the body moves.
 * The UI interpolates between the two poses and draws an arrow along the path of the working point.
 *
 * Coordinates: x to the right (the figure faces right), y up, the floor at y = 0. Angles are in degrees
 * and give a bone's direction from its body-end to its far end: 0 = forward, 90 = up, -90 = down.
 */

export type Vec = [number, number];

export type Joint =
  | "hip" | "shoulder" | "head"
  | "knee" | "ankle" | "toe" | "knee2" | "ankle2" | "toe2"
  | "elbow" | "wrist" | "elbow2" | "wrist2";

/** Bone directions. `*2` are the far-side limbs; they copy the near side unless set. */
export type AngleKey =
  | "torso" | "neck"
  | "thigh" | "shin" | "foot" | "thigh2" | "shin2" | "foot2"
  | "upperArm" | "forearm" | "upperArm2" | "forearm2";

export const BONES: { from: Joint; to: Joint; angle: AngleKey; length: number }[] = [
  { from: "hip", to: "shoulder", angle: "torso", length: 54 },
  { from: "shoulder", to: "head", angle: "neck", length: 21 },
  { from: "hip", to: "knee", angle: "thigh", length: 46 },
  { from: "knee", to: "ankle", angle: "shin", length: 44 },
  { from: "ankle", to: "toe", angle: "foot", length: 16 },
  { from: "hip", to: "knee2", angle: "thigh2", length: 46 },
  { from: "knee2", to: "ankle2", angle: "shin2", length: 44 },
  { from: "ankle2", to: "toe2", angle: "foot2", length: 16 },
  { from: "shoulder", to: "elbow", angle: "upperArm", length: 30 },
  { from: "elbow", to: "wrist", angle: "forearm", length: 28 },
  { from: "shoulder", to: "elbow2", angle: "upperArm2", length: 30 },
  { from: "elbow2", to: "wrist2", angle: "forearm2", length: 28 },
];
export const HEAD_RADIUS = 11;

/** A point given absolutely, or relative to a joint. */
export type Target = Vec | { rel: Joint; d: Vec };

/** A limb that reaches for a point. `bend` picks which way the knee/elbow points (1 or -1). */
export interface Reach { to: Target; bend?: 1 | -1 }

export interface Pose {
  /** The joint pinned in place, and where. */
  anchor: Joint;
  at: Vec;
  a: Partial<Record<AngleKey, number>>;
  arm?: Reach; arm2?: Reach; leg?: Reach; leg2?: Reach;
}

export type Prop =
  | { kind: "plate"; on: Target; r?: number }          // barbell seen end-on
  | { kind: "dumbbell"; on: Target }
  | { kind: "kettlebell"; on: Target }
  | { kind: "cable"; on: Target; from: Vec }           // cable from a pulley to the hands
  | { kind: "band"; on: Target; from: Target }         // resistance band from its anchor (door or under the feet) to the hands
  | { kind: "door"; x: number }                        // a door edge, for door-anchored band moves
  | { kind: "bar"; at: Vec }                           // pull-up bar, seen end-on
  | { kind: "box"; x: number; y: number; w: number; h: number }
  | { kind: "line"; from: Vec; to: Vec }
  | { kind: "wheel"; at: Vec; r: number };

export interface ExerciseDemo {
  start: Pose;
  end: Pose;
  props?: Prop[];
  /** Arrow along the path of a point, pointing the way the work happens. */
  arrow?: { on: Target; toward: "start" | "end"; offset?: Vec };
  /** "hold": pauses at each end (lifts). "cycle": smooth back-and-forth (running, rowing a cadence). "static": no motion. */
  motion?: "hold" | "cycle" | "static";
  /** Draw the floor line (off for hanging moves). */
  floor?: boolean;
  cues: string[];
}

/* -------------------------------- geometry -------------------------------- */

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (deg: number): Vec => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k];
const len = (a: Vec) => Math.hypot(a[0], a[1]);
const deg = (v: Vec) => (Math.atan2(v[1], v[0]) * 180) / Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
/** Interpolate angles the short way round. */
const lerpAngle = (a: number, b: number, t: number) => {
  let d = ((b - a) % 360 + 540) % 360 - 180;
  if (d === -180) d = 180;
  return a + d * t;
};

const defaults = (a: Pose["a"]): Record<AngleKey, number> => {
  const torso = a.torso ?? 90;
  const thigh = a.thigh ?? -90, shin = a.shin ?? -90, foot = a.foot ?? -12;
  const upperArm = a.upperArm ?? -90, forearm = a.forearm ?? -90;
  return {
    torso, neck: a.neck ?? torso,
    thigh, shin, foot, thigh2: a.thigh2 ?? thigh, shin2: a.shin2 ?? shin, foot2: a.foot2 ?? foot,
    upperArm, forearm, upperArm2: a.upperArm2 ?? upperArm, forearm2: a.forearm2 ?? forearm,
  };
};

export type Skeleton = Record<Joint, Vec>;

/** Joint positions for a set of angles, pinned at `anchor`. */
function solveAngles(anchor: Joint, at: Vec, angles: Record<AngleKey, number>): Skeleton {
  const pos: Partial<Skeleton> = { [anchor]: at };
  // Walk the bone tree outward from the anchor in both directions until every joint is placed.
  for (let guard = 0; guard < 20 && Object.keys(pos).length < 13; guard++) {
    for (const b of BONES) {
      const v = scale(dir(angles[b.angle]), b.length);
      if (pos[b.from] && !pos[b.to]) pos[b.to] = add(pos[b.from]!, v);
      else if (pos[b.to] && !pos[b.from]) pos[b.from] = sub(pos[b.to]!, v);
    }
  }
  return pos as Skeleton;
}

export function resolveTarget(t: Target, s: Skeleton): Vec {
  return Array.isArray(t) ? t : add(s[t.rel], t.d);
}

/** Two-bone IK: the middle joint for a limb from `root` reaching `goal`. Out of reach = straight limb. */
export function twoBone(root: Vec, goal: Vec, l1: number, l2: number, bend: 1 | -1): { mid: Vec; end: Vec } {
  const v = sub(goal, root);
  const d = Math.min(Math.max(len(v), Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const base = deg(v);
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const mid = add(root, scale(dir(base + bend * off), l1));
  const end = add(root, scale(dir(base), d));
  return { mid, end };
}

const LIMBS = {
  arm: { root: "shoulder", mid: "elbow", end: "wrist", l1: 30, l2: 28, bend: -1 },
  arm2: { root: "shoulder", mid: "elbow2", end: "wrist2", l1: 30, l2: 28, bend: -1 },
  leg: { root: "hip", mid: "knee", end: "ankle", l1: 46, l2: 44, bend: 1 },
  leg2: { root: "hip", mid: "knee2", end: "ankle2", l1: 46, l2: 44, bend: 1 },
} as const;
type LimbKey = keyof typeof LIMBS;
const LIMB_KEYS = Object.keys(LIMBS) as LimbKey[];

/** Interpolated pose → skeleton. IK targets are resolved from the angle-only skeleton, then applied. */
export function skeletonAt(demo: ExerciseDemo, t: number): Skeleton {
  const { start: a, end: b } = demo;
  const A = defaults(a.a), B = defaults(b.a);
  const angles = Object.fromEntries((Object.keys(A) as AngleKey[]).map((k) => [k, lerpAngle(A[k], B[k], t)])) as Record<AngleKey, number>;
  const at = lerpVec(a.at, b.at, t);
  const s = solveAngles(a.anchor, at, angles);
  for (const k of LIMB_KEYS) {
    const ra = a[k], rb = b[k];
    if (!ra && !rb) continue;
    const limb = LIMBS[k];
    // A reach on one side only: take the other side's hand/foot from its angles.
    const sa = solveAngles(a.anchor, a.at, A), sb = solveAngles(b.anchor, b.at, B);
    const ga = ra ? resolveTarget(ra.to, sa) : sa[limb.end];
    const gb = rb ? resolveTarget(rb.to, sb) : sb[limb.end];
    // Targets relative to a joint follow that joint as it moves.
    const goal = ra && rb && !Array.isArray(ra.to) && !Array.isArray(rb.to) && ra.to.rel === rb.to.rel
      ? add(s[ra.to.rel], lerpVec(ra.to.d, rb.to.d, t))
      : lerpVec(ga, gb, t);
    const bend = (ra?.bend ?? rb?.bend ?? limb.bend) as 1 | -1;
    const { mid, end } = twoBone(s[limb.root], goal, limb.l1, limb.l2, bend);
    const shift = sub(end, s[limb.end]);
    s[limb.mid] = mid;
    s[limb.end] = end;
    // Feet ride along with the ankle.
    if (k === "leg") s.toe = add(s.toe, shift);
    if (k === "leg2") s.toe2 = add(s.toe2, shift);
  }
  return s;
}

/** Motion curve: 0 → 1 → 0 over one loop. "hold" pauses at both ends. */
export function phase(demo: ExerciseDemo, loopT: number): number {
  const u = ((loopT % 1) + 1) % 1;
  if (demo.motion === "static") return 0;
  if (demo.motion === "cycle") return (1 - Math.cos(u * 2 * Math.PI)) / 2;
  const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
  // 15% hold, 35% move, 15% hold, 35% return.
  if (u < 0.15) return 0;
  if (u < 0.5) return ease((u - 0.15) / 0.35);
  if (u < 0.65) return 1;
  return 1 - ease((u - 0.65) / 0.35);
}

export const LOOP_SECONDS = { hold: 3.6, cycle: 1.6, static: 1 } as const;

/* ---------------------------------- demos --------------------------------- */

const STAND: Pose["a"] = { torso: 90, thigh: -90, shin: -90 };
/** Seated on a machine: hips on the seat, thighs forward, feet flat. */
const SEAT: Pose["a"] = { torso: 94, thigh: 2, shin: -90 };
const SEAT_PROPS: Prop[] = [{ kind: "box", x: 66, y: 0, w: 40, h: 40 }, { kind: "line", from: [78, 40], to: [72, 132] }];
/** Facing the viewer (for side-to-side moves like lateral raises): near limbs go left, far limbs right. */
const FRONT: Pose["a"] = { torso: 90, neck: 90, thigh: -97, shin: -91, foot: 190, thigh2: -83, shin2: -89, foot2: -10 };
const FRAME: Prop[] = [{ kind: "line", from: [40, 0], to: [40, 192] }, { kind: "line", from: [160, 0], to: [160, 192] }, { kind: "line", from: [40, 192], to: [160, 192] }];
const rel = (j: Joint, d: Vec): Target => ({ rel: j, d });
const on = (j: Joint, d: Vec = [0, 0]): Target => rel(j, d);

export const EXERCISE_DEMOS: Record<string, ExerciseDemo> = {
  "back squat": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, torso: 88 }, arm: { to: rel("shoulder", [-5, 3]) }, arm2: { to: rel("shoulder", [-5, 3]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 55, thigh: -8, shin: -118 }, arm: { to: rel("shoulder", [-5, 3]) }, arm2: { to: rel("shoulder", [-5, 3]) } },
    props: [{ kind: "plate", on: on("shoulder", [-3, 4]) }],
    arrow: { on: on("shoulder", [-3, 4]), toward: "start", offset: [-34, 0] },
    cues: ["Brace your core before you go down", "Knees track over your toes", "Push the floor away to stand"],
  },
  "front squat": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [10, 2]), bend: 1 }, arm2: { to: rel("shoulder", [10, 2]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 70, thigh: -8, shin: -122 }, arm: { to: rel("shoulder", [10, 2]), bend: 1 }, arm2: { to: rel("shoulder", [10, 2]), bend: 1 } },
    props: [{ kind: "plate", on: on("shoulder", [10, 4]) }],
    arrow: { on: on("shoulder", [10, 4]), toward: "start", offset: [34, 0] },
    cues: ["Elbows high, bar resting on your shoulders", "Sit straight down between your heels", "Chest up as you stand"],
  },
  "goblet squat": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [14, -14]), bend: 1 }, arm2: { to: rel("shoulder", [14, -14]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 70, thigh: -6, shin: -122 }, arm: { to: rel("shoulder", [14, -14]), bend: 1 }, arm2: { to: rel("shoulder", [14, -14]), bend: 1 } },
    props: [{ kind: "dumbbell", on: on("wrist", [2, 0]) }],
    arrow: { on: on("shoulder", [14, -14]), toward: "start", offset: [30, 0] },
    cues: ["Hold the weight at your chest", "Sit between your knees, heels down", "Drive up through your whole foot"],
  },
  deadlift: {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 24, thigh: -15, shin: -110 }, arm: { to: [108, 22] }, arm2: { to: [108, 22] } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [3, -56]) }, arm2: { to: rel("shoulder", [3, -56]) } },
    props: [{ kind: "plate", on: on("wrist") , r: 22 }],
    arrow: { on: on("wrist"), toward: "end", offset: [32, 0] },
    cues: ["Bar over the middle of your foot, shins close", "Flat back, chest proud", "Push the floor away; hips and shoulders rise together"],
  },
  "romanian deadlift": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, shin: -93 }, arm: { to: rel("shoulder", [3, -56]) }, arm2: { to: rel("shoulder", [3, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 15, thigh: -52, shin: -95 }, arm: { to: [114, 44] }, arm2: { to: [114, 44] } },
    props: [{ kind: "plate", on: on("wrist") }],
    arrow: { on: on("hip"), toward: "start", offset: [-8, -26] },
    cues: ["Soft knees, push your hips back", "Bar slides down your thighs", "Squeeze your glutes to stand"],
  },
  "trap bar deadlift": {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 40, thigh: -10, shin: -115 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    props: [{ kind: "plate", on: on("wrist"), r: 20 }],
    arrow: { on: on("wrist"), toward: "end", offset: [30, 0] },
    cues: ["Stand in the middle of the bar", "Chest up, arms long", "Drive through the floor to stand tall"],
  },
  "walking lunge": {
    start: { anchor: "ankle", at: [130, 5], a: { ...STAND }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    end: { anchor: "ankle", at: [130, 5], a: { torso: 88, thigh: 0, shin: -90, foot2: 20 }, leg2: { to: rel("hip", [-46, -42]) }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("hip"), toward: "start", offset: [-30, 0] },
    cues: ["Take a long step", "Back knee drops straight toward the floor", "Push through the front heel to step through"],
  },
  "bulgarian split squat": {
    start: { anchor: "ankle", at: [130, 5], a: { torso: 88, thigh: -66, shin: -95, foot2: 180 }, leg2: { to: [44, 45], bend: 1 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    end: { anchor: "ankle", at: [130, 5], a: { torso: 84, thigh: -5, shin: -95, foot2: 180 }, leg2: { to: [44, 45], bend: 1 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    props: [{ kind: "box", x: 10, y: 0, w: 46, h: 40 }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("hip"), toward: "start", offset: [-26, 0] },
    cues: ["Rear foot laces-down on the bench", "Drop straight down, front heel planted", "Drive up through the front leg"],
  },
  "leg press": {
    start: { anchor: "hip", at: [70, 40], a: { torso: 132, foot: 45 }, leg: { to: rel("hip", [38, 38]) }, leg2: { to: rel("hip", [38, 38]) }, arm: { to: [76, 30] }, arm2: { to: [76, 30] } },
    end: { anchor: "hip", at: [70, 40], a: { torso: 132, foot: 45 }, leg: { to: rel("hip", [60, 60]) }, leg2: { to: rel("hip", [60, 60]) }, arm: { to: [76, 30] }, arm2: { to: [76, 30] } },
    props: [{ kind: "line", from: [20, 92], to: [74, 34] }, { kind: "line", from: [60, 34], to: [96, 34] }, { kind: "line", from: [96, 34], to: [96, 0] }],
    arrow: { on: on("ankle"), toward: "end", offset: [18, -18] },
    cues: ["Lower back stays on the pad", "Knees in line with your toes", "Press through your heels; don't lock your knees"],
  },
  "hip thrust": {
    start: { anchor: "shoulder", at: [58, 44], a: { torso: 150, neck: 150 }, leg: { to: [140, 5], bend: 1 }, leg2: { to: [140, 5], bend: 1 }, arm: { to: rel("hip", [6, 12]) }, arm2: { to: rel("hip", [6, 12]) } },
    end: { anchor: "shoulder", at: [58, 44], a: { torso: 182, neck: 175 }, leg: { to: [140, 5], bend: 1 }, leg2: { to: [140, 5], bend: 1 }, arm: { to: rel("hip", [6, 12]) }, arm2: { to: rel("hip", [6, 12]) } },
    props: [{ kind: "box", x: 10, y: 0, w: 46, h: 38 }, { kind: "plate", on: on("hip", [6, 14]), r: 18 }],
    arrow: { on: on("hip", [6, 14]), toward: "end", offset: [0, 26] },
    cues: ["Upper back on the bench, chin tucked", "Drive through your heels", "Squeeze your glutes at the top; ribs down"],
  },
  "bench press": {
    start: { anchor: "hip", at: [100, 45], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [10, 12]), bend: 1 }, arm2: { to: rel("shoulder", [10, 12]), bend: 1 } },
    end: { anchor: "hip", at: [100, 45], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [4, 56]), bend: 1 }, arm2: { to: rel("shoulder", [4, 56]), bend: 1 } },
    props: [{ kind: "box", x: 14, y: 30, w: 100, h: 8 }, { kind: "line", from: [64, 30], to: [64, 0] }, { kind: "plate", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [34, 0] },
    cues: ["Feet planted, shoulder blades pinched", "Lower to your lower chest", "Press up and slightly back"],
  },
  "incline dumbbell press": {
    start: { anchor: "hip", at: [110, 45], a: { torso: 145, neck: 145, thigh: 0 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [8, 10]), bend: 1 }, arm2: { to: rel("shoulder", [8, 10]), bend: 1 } },
    end: { anchor: "hip", at: [110, 45], a: { torso: 145, neck: 145, thigh: 0 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [30, 47]), bend: 1 }, arm2: { to: rel("shoulder", [30, 47]), bend: 1 } },
    props: [{ kind: "line", from: [120, 38], to: [44, 92] }, { kind: "line", from: [96, 38], to: [134, 38] }, { kind: "line", from: [110, 38], to: [110, 0] }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [30, -6] },
    cues: ["Bench at about 30 degrees", "Lower the weights to the sides of your chest", "Press up until your arms are straight"],
  },
  "push-up": {
    start: { anchor: "toe", at: [26, 0], a: { foot: -74, shin: 198, thigh: 198, torso: 18, neck: 23 }, arm: { to: [166, 2], bend: 1 }, arm2: { to: [166, 2], bend: 1 } },
    end: { anchor: "toe", at: [26, 0], a: { foot: -74, shin: 187, thigh: 187, torso: 7, neck: 12 }, arm: { to: [166, 2], bend: 1 }, arm2: { to: [166, 2], bend: 1 } },
    arrow: { on: on("shoulder"), toward: "start", offset: [20, 10] },
    cues: ["Body in one straight line, head to heels", "Lower your chest to the floor", "Elbows angled back, not flared out"],
  },
  "overhead press": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [10, 4]), bend: 1 }, arm2: { to: rel("shoulder", [10, 4]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [1, 57]), bend: 1 }, arm2: { to: rel("shoulder", [1, 57]), bend: 1 } },
    props: [{ kind: "plate", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [30, 0] },
    cues: ["Squeeze glutes, brace your core", "Press straight up, head moves back then through", "Finish with the bar over your mid-foot"],
  },
  "seated dumbbell shoulder press": {
    start: { anchor: "hip", at: [90, 47], a: { torso: 92, thigh: 2, shin: -90 }, arm: { to: rel("shoulder", [8, 6]), bend: 1 }, arm2: { to: rel("shoulder", [8, 6]), bend: 1 } },
    end: { anchor: "hip", at: [90, 47], a: { torso: 92, thigh: 2, shin: -90 }, arm: { to: rel("shoulder", [2, 57]), bend: 1 }, arm2: { to: rel("shoulder", [2, 57]), bend: 1 } },
    props: [{ kind: "box", x: 66, y: 0, w: 40, h: 40 }, { kind: "line", from: [78, 40], to: [74, 130] }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [28, 0] },
    cues: ["Back against the pad, core tight", "Start with the weights at shoulder height", "Press up without arching your back"],
  },
  "pull-up": {
    start: { anchor: "wrist", at: [110, 170], a: { forearm: 90, upperArm: 90, torso: 92, neck: 66, thigh: -92, shin: -110 } },
    end: { anchor: "wrist", at: [110, 170], a: { forearm: 98, upperArm: -68, torso: 96, neck: 80, thigh: -100, shin: -125 } },
    props: [{ kind: "bar", at: [110, 172] }],
    arrow: { on: on("shoulder"), toward: "end", offset: [-30, 0] },
    floor: false,
    cues: ["Start from a dead hang", "Pull your elbows down to your ribs", "Chin over the bar, then lower with control"],
  },
  "lat pulldown": {
    start: { anchor: "hip", at: [80, 47], a: { torso: 100, thigh: 2, shin: -90 }, arm: { to: rel("shoulder", [10, 56]), bend: 1 }, arm2: { to: rel("shoulder", [10, 56]), bend: 1 } },
    end: { anchor: "hip", at: [80, 47], a: { torso: 104, thigh: 2, shin: -90 }, arm: { to: rel("shoulder", [16, 6]) }, arm2: { to: rel("shoulder", [16, 6]) } },
    props: [{ kind: "box", x: 56, y: 0, w: 46, h: 42 }, { kind: "cable", on: on("wrist"), from: [82, 210] }],
    arrow: { on: on("wrist"), toward: "end", offset: [26, 0] },
    cues: ["Lean back slightly, chest up", "Pull the bar to your upper chest", "Elbows drive down and back"],
  },
  "barbell row": {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 22, thigh: -58, shin: -98 }, arm: { to: rel("shoulder", [-2, -56]) }, arm2: { to: rel("shoulder", [-2, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 22, thigh: -58, shin: -98 }, arm: { to: rel("shoulder", [-16, -16]) }, arm2: { to: rel("shoulder", [-16, -16]) } },
    props: [{ kind: "plate", on: on("wrist"), r: 20 }],
    arrow: { on: on("wrist"), toward: "end", offset: [26, 0] },
    cues: ["Hinge forward, flat back", "Pull the bar to your belly button", "Squeeze your shoulder blades together"],
  },
  "one-arm dumbbell row": {
    start: { anchor: "hip", at: [92, 88], a: { torso: 8, neck: 10, thigh2: -95, shin2: 180, foot2: 180 }, leg: { to: [70, 5], bend: 1 }, arm: { to: rel("shoulder", [0, -54]) }, arm2: { to: [150, 46], bend: 1 } },
    end: { anchor: "hip", at: [92, 88], a: { torso: 8, neck: 10, thigh2: -95, shin2: 180, foot2: 180 }, leg: { to: [70, 5], bend: 1 }, arm: { to: rel("shoulder", [-30, -14]) }, arm2: { to: [150, 46], bend: 1 } },
    props: [{ kind: "box", x: 30, y: 0, w: 134, h: 37 }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 24] },
    cues: ["Flat back, supported on the bench", "Pull the weight toward your hip", "Lower all the way down for a stretch"],
  },
  "seated cable row": {
    start: { anchor: "hip", at: [70, 26], a: { torso: 78, foot: 70 }, leg: { to: [150, 26], bend: 1 }, leg2: { to: [150, 26], bend: 1 }, arm: { to: rel("shoulder", [56, -2]) }, arm2: { to: rel("shoulder", [56, -2]) } },
    end: { anchor: "hip", at: [70, 26], a: { torso: 94, foot: 70 }, leg: { to: [150, 26], bend: 1 }, leg2: { to: [150, 26], bend: 1 }, arm: { to: rel("shoulder", [12, -20]) }, arm2: { to: rel("shoulder", [12, -20]) } },
    props: [{ kind: "box", x: 46, y: 0, w: 40, h: 20 }, { kind: "line", from: [160, 10], to: [160, 50] }, { kind: "cable", on: on("wrist"), from: [196, 36] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 22] },
    cues: ["Sit tall, slight bend in the knees", "Pull the handle to your belly", "Shoulders down, squeeze your back"],
  },
  "face pull": {
    start: { anchor: "ankle", at: [80, 5], a: { ...STAND }, arm: { to: rel("shoulder", [54, 12]) }, arm2: { to: rel("shoulder", [54, 12]) } },
    end: { anchor: "ankle", at: [80, 5], a: { ...STAND }, arm: { to: rel("shoulder", [12, 22]), bend: 1 }, arm2: { to: rel("shoulder", [12, 22]), bend: 1 } },
    props: [{ kind: "cable", on: on("wrist"), from: [210, 170] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 20] },
    cues: ["Rope at face height", "Pull toward your eyes, elbows high", "Finish with your hands beside your ears"],
  },
  "dumbbell curl": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -94, forearm: -84 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -96, forearm: 72 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["Elbows pinned at your sides", "Curl up without swinging", "Lower slowly all the way down"],
  },
  "triceps pushdown": {
    start: { anchor: "ankle", at: [90, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: 40 } },
    end: { anchor: "ankle", at: [90, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: -88 } },
    props: [{ kind: "cable", on: on("wrist"), from: [124, 205] }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["Elbows locked at your sides", "Push down until your arms are straight", "Control the way back up"],
  },
  "farmer carry": {
    start: { anchor: "hip", at: [100, 92], a: { torso: 90, thigh: -70, shin: -100, thigh2: -108, shin2: -112 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    end: { anchor: "hip", at: [100, 92], a: { torso: 90, thigh: -108, shin: -112, thigh2: -70, shin2: -100 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    motion: "cycle",
    cues: ["Heavy weights, tall posture", "Short, quick steps", "Shoulders down, core braced"],
  },
  plank: {
    start: { anchor: "toe", at: [30, 0], a: { foot: -70, shin: 189, thigh: 189, torso: 9, neck: 12, upperArm: -90, forearm: 0 } },
    end: { anchor: "toe", at: [30, 0], a: { foot: -70, shin: 189, thigh: 189, torso: 9, neck: 12, upperArm: -90, forearm: 0 } },
    motion: "static",
    cues: ["Elbows under your shoulders", "Squeeze glutes, ribs down", "Straight line from head to heels; breathe"],
  },
  "dead bug": {
    start: { anchor: "hip", at: [110, 12], a: { torso: 180, neck: 180, thigh: 90, shin: 0, upperArm: 90, forearm: 90 } },
    end: { anchor: "hip", at: [110, 12], a: { torso: 180, neck: 180, thigh: 90, shin: 0, thigh2: 4, shin2: 2, upperArm: 168, forearm: 172, upperArm2: 90, forearm2: 90 } },
    arrow: { on: on("ankle2"), toward: "end", offset: [0, 18] },
    cues: ["Lower back pressed into the floor", "Reach opposite arm and leg away", "Move slowly; breathe out as you reach"],
  },
  "pallof press": {
    start: { anchor: "ankle", at: [90, 5], a: { ...STAND, thigh: -94, shin: -86 }, arm: { to: rel("shoulder", [8, -14]), bend: 1 }, arm2: { to: rel("shoulder", [8, -14]), bend: 1 } },
    end: { anchor: "ankle", at: [90, 5], a: { ...STAND, thigh: -94, shin: -86 }, arm: { to: rel("shoulder", [56, -10]) }, arm2: { to: rel("shoulder", [56, -10]) } },
    arrow: { on: on("wrist"), toward: "end", offset: [0, -18] },
    cues: ["Stand side-on to the cable", "Press straight out from your chest", "Don't let the cable twist you"],
  },
  "hanging knee raise": {
    start: { anchor: "wrist", at: [110, 170], a: { forearm: 90, upperArm: 90, torso: 90, neck: 66, thigh: -92, shin: -94 } },
    end: { anchor: "wrist", at: [110, 170], a: { forearm: 90, upperArm: 90, torso: 88, neck: 66, thigh: 8, shin: -88 } },
    props: [{ kind: "bar", at: [110, 172] }],
    arrow: { on: on("knee"), toward: "end", offset: [24, 0] },
    floor: false,
    cues: ["Hang with your shoulders engaged", "Bring your knees up to hip height", "Lower slowly; no swinging"],
  },
  "kettlebell swing": {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 22, thigh: -55, shin: -96 }, arm: { to: [94, 36] }, arm2: { to: [94, 36] } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [56, -2]) }, arm2: { to: rel("shoulder", [56, -2]) } },
    props: [{ kind: "kettlebell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [10, 16] },
    cues: ["Hinge at the hips, not a squat", "Snap your hips forward to float the bell", "Arms just guide it; the hips do the work"],
  },
  "rower intervals": {
    start: { anchor: "hip", at: [112, 26], a: { torso: 68, foot: 75 }, leg: { to: [168, 28], bend: 1 }, leg2: { to: [168, 28], bend: 1 }, arm: { to: rel("shoulder", [56, 0]) }, arm2: { to: rel("shoulder", [56, 0]) } },
    end: { anchor: "hip", at: [80, 26], a: { torso: 108, foot: 75 }, leg: { to: [168, 28], bend: 1 }, leg2: { to: [168, 28], bend: 1 }, arm: { to: rel("shoulder", [12, -18]) }, arm2: { to: rel("shoulder", [12, -18]) } },
    props: [{ kind: "line", from: [20, 14], to: [200, 14] }, { kind: "box", x: 60, y: 14, w: 66, h: 6 }, { kind: "wheel", at: [206, 34], r: 16 }, { kind: "cable", on: on("wrist"), from: [196, 40] }],
    motion: "cycle",
    arrow: { on: on("hip"), toward: "end", offset: [0, -16] },
    cues: ["Legs, then body, then arms", "Push with your legs first", "Return in reverse: arms, body, legs"],
  },
  "assault bike intervals": {
    start: { anchor: "hip", at: [78, 96], a: { torso: 72 }, leg: { to: [128, 36] }, leg2: { to: [100, 36] }, arm: { to: [146, 118] }, arm2: { to: [132, 112] } },
    end: { anchor: "hip", at: [78, 96], a: { torso: 72 }, leg: { to: [100, 36] }, leg2: { to: [128, 36] }, arm: { to: [132, 112] }, arm2: { to: [146, 118] } },
    props: [{ kind: "wheel", at: [170, 44], r: 36 }, { kind: "wheel", at: [114, 36], r: 8 }, { kind: "line", from: [78, 90], to: [114, 36] }, { kind: "line", from: [114, 36], to: [170, 44] }, { kind: "line", from: [60, 0], to: [190, 0] }],
    motion: "cycle",
    cues: ["Push and pull with arms and legs together", "Stay seated and tall", "Hard efforts, then easy recovery"],
  },
  "incline walk": {
    start: { anchor: "hip", at: [110, 100], a: { torso: 86, thigh: -68, shin: -84, thigh2: -110, shin2: -118, upperArm: -112, forearm: -60, upperArm2: -70, forearm2: -40 } },
    end: { anchor: "hip", at: [110, 100], a: { torso: 86, thigh: -110, shin: -118, thigh2: -68, shin2: -84, upperArm: -70, forearm: -40, upperArm2: -112, forearm2: -60 } },
    props: [{ kind: "line", from: [20, 4], to: [220, 22] }],
    motion: "cycle",
    floor: false,
    cues: ["Set an incline you can hold steady", "Don't hold the rails", "Tall posture, steady breathing"],
  },
  "outdoor walk": {
    start: { anchor: "hip", at: [110, 100], a: { torso: 88, thigh: -70, shin: -86, thigh2: -108, shin2: -116, upperArm: -112, forearm: -60, upperArm2: -70, forearm2: -40 } },
    end: { anchor: "hip", at: [110, 100], a: { torso: 88, thigh: -108, shin: -116, thigh2: -70, shin2: -86, upperArm: -70, forearm: -40, upperArm2: -112, forearm2: -60 } },
    motion: "cycle",
    cues: ["Brisk pace: you can talk, but you're breathing harder", "Stand tall and swing your arms", "Quick, easy steps"],
  },
  "easy run": {
    start: { anchor: "hip", at: [110, 92], a: { torso: 82, thigh: -45, shin: -95, thigh2: -115, shin2: -160, upperArm: -120, forearm: -20, upperArm2: -55, forearm2: 30 } },
    end: { anchor: "hip", at: [110, 92], a: { torso: 82, thigh: -115, shin: -160, thigh2: -45, shin2: -95, upperArm: -55, forearm: 30, upperArm2: -120, forearm2: -20 } },
    motion: "cycle",
    floor: false,
    cues: ["Conversational pace: you can talk", "Short, light steps", "Relaxed shoulders and hands"],
  },
  "zone 2 bike": {
    start: { anchor: "hip", at: [78, 96], a: { torso: 60 }, leg: { to: [128, 36] }, leg2: { to: [100, 36] }, arm: { to: [144, 104] }, arm2: { to: [144, 104] } },
    end: { anchor: "hip", at: [78, 96], a: { torso: 60 }, leg: { to: [100, 36] }, leg2: { to: [128, 36] }, arm: { to: [144, 104] }, arm2: { to: [144, 104] } },
    props: [{ kind: "wheel", at: [40, 34], r: 34 }, { kind: "wheel", at: [180, 34], r: 34 }, { kind: "line", from: [78, 90], to: [114, 36] }, { kind: "line", from: [114, 36], to: [150, 100] }, { kind: "line", from: [40, 34], to: [114, 36] }, { kind: "line", from: [150, 100], to: [180, 34] }],
    motion: "cycle",
    floor: false,
    cues: ["Easy effort: you can hold a conversation", "Steady cadence", "Relaxed upper body"],
  },
  "hip flexor stretch": {
    start: { anchor: "knee2", at: [86, 4], a: { torso: 90, thigh2: -90, shin2: 180, foot2: 180 }, leg: { to: [150, 5], bend: 1 } },
    end: { anchor: "knee2", at: [86, 4], a: { torso: 92, thigh2: -112, shin2: 180, foot2: 180, upperArm: 98, forearm: 96 }, leg: { to: [150, 5], bend: 1 } },
    arrow: { on: on("hip"), toward: "end", offset: [0, -16] },
    cues: ["Back knee down, front foot flat", "Squeeze the back glute", "Shift your hips forward gently and reach up"],
  },
  "world's greatest stretch": {
    start: { anchor: "ankle", at: [150, 5], a: { torso: 30, thigh: -2, shin: -96, upperArm: -88, forearm: -90 }, leg2: { to: [30, 6], bend: 1 }, arm2: { to: [140, 2] } },
    end: { anchor: "ankle", at: [150, 5], a: { torso: 30, thigh: -2, shin: -96, upperArm: 92, forearm: 90, neck: 60 }, leg2: { to: [30, 6], bend: 1 }, arm2: { to: [140, 2] } },
    arrow: { on: on("wrist"), toward: "end", offset: [20, 0] },
    cues: ["Long lunge, hand inside your front foot", "Rotate and reach your other arm to the sky", "Follow your hand with your eyes"],
  },
  "thoracic rotation": {
    start: { anchor: "hip", at: [80, 50], a: { torso: 8, thigh: -90, shin: 180, foot: 180, upperArm: -70, forearm: 150, upperArm2: -90, forearm2: -90 } },
    end: { anchor: "hip", at: [80, 50], a: { torso: 8, thigh: -90, shin: 180, foot: 180, upperArm: 76, forearm: 196, upperArm2: -90, forearm2: -90, neck: 40 } },
    arrow: { on: on("elbow"), toward: "end", offset: [18, 0] },
    cues: ["On hands and knees, hand behind your head", "Rotate your elbow up toward the ceiling", "Move from your upper back, hips stay still"],
  },

  /* ---- machines, cables and accessories ---- */
  "quad extension": {
    start: { anchor: "hip", at: [90, 47], a: { torso: 100, thigh: 2, shin: -100, foot: -10 }, arm: { to: rel("hip", [10, 2]) }, arm2: { to: rel("hip", [10, 2]) } },
    end: { anchor: "hip", at: [90, 47], a: { torso: 100, thigh: 6, shin: 0, foot: 70 }, arm: { to: rel("hip", [10, 2]) }, arm2: { to: rel("hip", [10, 2]) } },
    props: [{ kind: "box", x: 56, y: 0, w: 52, h: 40 }, { kind: "line", from: [80, 40], to: [66, 128] }, { kind: "plate", on: on("ankle", [3, 5]), r: 6 }],
    arrow: { on: on("ankle"), toward: "end", offset: [12, -14] },
    cues: ["Back against the pad, knees at the edge of the seat", "Straighten your legs and squeeze your quads", "Lower slowly; don't let the stack slam"],
  },
  "hamstring curl": {
    start: { anchor: "hip", at: [90, 47], a: { torso: 100, thigh: 2, shin: -2, foot: 70 }, arm: { to: rel("hip", [10, 2]) }, arm2: { to: rel("hip", [10, 2]) } },
    end: { anchor: "hip", at: [90, 47], a: { torso: 100, thigh: 2, shin: -110, foot: -20 }, arm: { to: rel("hip", [10, 2]) }, arm2: { to: rel("hip", [10, 2]) } },
    props: [{ kind: "box", x: 56, y: 0, w: 52, h: 40 }, { kind: "line", from: [80, 40], to: [66, 128] }, { kind: "line", from: [102, 61], to: [134, 61] }, { kind: "plate", on: on("ankle", [0, -6]), r: 6 }],
    arrow: { on: on("ankle"), toward: "end", offset: [6, -14] },
    cues: ["Pad just above your heels, thigh pad snug", "Curl your heels down and back under the seat", "Control it back up; keep your hips down"],
  },
  "step-up": {
    start: { anchor: "ankle", at: [140, 45], a: { torso: 82, thigh: -12, shin: -100, foot: -8 }, leg2: { to: [104, 7] } },
    end: { anchor: "ankle", at: [140, 45], a: { torso: 90, thigh: -90, shin: -90, foot: -8, thigh2: -96, shin2: -112 } },
    props: [{ kind: "box", x: 118, y: 0, w: 56, h: 40 }],
    arrow: { on: on("hip"), toward: "end", offset: [-28, 0] },
    cues: ["Whole foot on the box", "Drive through the top heel to stand tall", "Step down slowly with control"],
  },
  "chest press machine": {
    start: { anchor: "hip", at: [90, 47], a: { ...SEAT }, arm: { to: rel("shoulder", [12, -10]) }, arm2: { to: rel("shoulder", [12, -10]) } },
    end: { anchor: "hip", at: [90, 47], a: { ...SEAT }, arm: { to: rel("shoulder", [56, -6]) }, arm2: { to: rel("shoulder", [56, -6]) } },
    props: [...SEAT_PROPS, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 18] },
    cues: ["Handles at mid-chest height", "Press straight out until your arms are almost straight", "Back flat on the pad; return slowly"],
  },
  "incline chest press machine": {
    start: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 112 }, arm: { to: rel("shoulder", [12, -6]) }, arm2: { to: rel("shoulder", [12, -6]) } },
    end: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 112 }, arm: { to: rel("shoulder", [46, 32]) }, arm2: { to: rel("shoulder", [46, 32]) } },
    props: [{ kind: "box", x: 66, y: 0, w: 40, h: 40 }, { kind: "line", from: [86, 40], to: [56, 126] }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [14, -12] },
    cues: ["Set the seat so the handles line up with your upper chest", "Press up and out along the incline", "Shoulders down and back the whole time"],
  },
  "chest fly machine": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: 178, forearm: 95, upperArm2: 2, forearm2: 85 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: -118, forearm: 80, upperArm2: -62, forearm2: 100 } },
    props: [...FRAME],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 12] },
    cues: ["Elbows soft and at chest height", "Squeeze the handles together in front of your chest", "Open slowly until you feel a stretch"],
  },
  "cable chest fly": {
    start: { anchor: "ankle", at: [110, 5], a: { torso: 80, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [-44, 10]), bend: 1 }, arm2: { to: rel("shoulder", [-44, 10]), bend: 1 } },
    end: { anchor: "ankle", at: [110, 5], a: { torso: 80, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [42, -26]) }, arm2: { to: rel("shoulder", [42, -26]) } },
    props: [{ kind: "cable", on: on("wrist"), from: [20, 196] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, -16] },
    cues: ["Staggered stance, slight lean forward", "Bring your hands together in a wide hugging arc", "Soft elbows; let the cables stretch your chest on the way back"],
  },
  "biceps curl machine": {
    start: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 80, upperArm: -40, forearm: -52 } },
    end: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 80, upperArm: -40, forearm: 96 } },
    props: [{ kind: "box", x: 66, y: 0, w: 40, h: 40 }, { kind: "line", from: [102, 93], to: [128, 71] }, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [18, 4] },
    cues: ["Armpits snug against the top of the pad", "Curl up without lifting your elbows", "Lower until your arms are nearly straight"],
  },
  dips: {
    start: { anchor: "wrist", at: [100, 110], a: { forearm: -90, upperArm: -90, torso: 74, neck: 72, thigh: -105, shin: -150, foot: -120 } },
    end: { anchor: "wrist", at: [100, 110], a: { forearm: -75, upperArm: 160, torso: 70, neck: 68, thigh: -112, shin: -158, foot: -125 } },
    props: [{ kind: "line", from: [64, 108], to: [138, 108] }, { kind: "line", from: [136, 108], to: [136, 0] }],
    arrow: { on: on("shoulder"), toward: "end", offset: [26, 0] },
    cues: ["Arms straight, shoulders down away from your ears", "Lean slightly forward and lower until your elbows reach about 90 degrees", "Press back up to straight arms"],
  },
  "dumbbell hammer curl": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -94, forearm: -84 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -96, forearm: 72 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["Palms facing each other, thumbs up", "Elbows pinned at your sides", "Curl up, then lower slowly"],
  },
  "cable biceps curl": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, torso: 92, upperArm: -92, forearm: -70 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, torso: 92, upperArm: -94, forearm: 74 } },
    props: [{ kind: "cable", on: on("wrist"), from: [156, 8] }],
    arrow: { on: on("wrist"), toward: "end", offset: [-20, 0] },
    cues: ["Stand tall facing the low pulley", "Curl the handle up, elbows at your sides", "Lower slowly against the cable"],
  },
  "overhead triceps extension": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, neck: 84, upperArm: 104, forearm: -112 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, neck: 84, upperArm: 100, forearm: 94 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [-20, 0] },
    cues: ["Elbows point up and stay close to your head", "Lower the weight behind your head", "Straighten your arms overhead; don't arch your back"],
  },
  "single-arm cable triceps extension": {
    start: { anchor: "ankle", at: [90, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: 40, upperArm2: -92, forearm2: -88 } },
    end: { anchor: "ankle", at: [90, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: -88, upperArm2: -92, forearm2: -88 } },
    props: [{ kind: "cable", on: on("wrist"), from: [124, 205] }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["One hand on the handle, elbow at your side", "Push down until your arm is straight", "Control it back up; switch arms"],
  },
  "shoulder press machine": {
    start: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 92 }, arm: { to: rel("shoulder", [14, 8]) }, arm2: { to: rel("shoulder", [14, 8]) } },
    end: { anchor: "hip", at: [90, 47], a: { ...SEAT, torso: 92 }, arm: { to: rel("shoulder", [6, 57]) }, arm2: { to: rel("shoulder", [6, 57]) } },
    props: [...SEAT_PROPS, { kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [26, 0] },
    cues: ["Handles at shoulder height, back on the pad", "Press straight up without shrugging", "Lower with control to shoulder height"],
  },
  "dumbbell lateral raise": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: -100, forearm: -96, upperArm2: -80, forearm2: -84 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: 178, forearm: 182, upperArm2: 2, forearm2: -2 } },
    props: [{ kind: "dumbbell", on: on("wrist") }, { kind: "dumbbell", on: on("wrist2") }],
    arrow: { on: on("wrist"), toward: "end", offset: [-8, 10] },
    cues: ["Slight bend in your elbows", "Raise out to your sides to shoulder height", "Lead with your elbows; lower slowly"],
  },
  "dumbbell front raise": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -86, forearm: -84 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: 2, forearm: 4 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [16, -10] },
    cues: ["Stand tall, core braced", "Raise the weights in front to shoulder height", "No swinging; lower slowly"],
  },
  "rear delt machine": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT }, arm: { to: rel("shoulder", [-6, -16]) }, arm2: { to: rel("shoulder", [6, -16]), bend: 1 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: 180, forearm: 180, upperArm2: 0, forearm2: 0 } },
    props: [...FRAME],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 12] },
    cues: ["Chest against the pad, handles at shoulder height", "Sweep your arms out and back in a wide arc", "Squeeze between your shoulder blades; return slowly"],
  },
  /* ----------------------------- at home, no equipment ----------------------------- */
  "bodyweight squat": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [54, -8]) }, arm2: { to: rel("shoulder", [54, -8]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 66, thigh: -6, shin: -122 }, arm: { to: rel("shoulder", [56, 2]) }, arm2: { to: rel("shoulder", [56, 2]) } },
    arrow: { on: on("hip"), toward: "start", offset: [-30, 0] },
    cues: ["Feet shoulder-width, arms out in front", "Sit back and down like there's a chair behind you", "Heels stay down; stand all the way up"],
  },
  "reverse lunge": {
    start: { anchor: "ankle", at: [130, 5], a: { ...STAND }, arm: { to: rel("hip", [8, 4]), bend: 1 }, arm2: { to: rel("hip", [8, 4]), bend: 1 } },
    end: { anchor: "ankle", at: [130, 5], a: { torso: 88, thigh: 0, shin: -90, foot2: 20 }, leg2: { to: rel("hip", [-46, -42]) }, arm: { to: rel("hip", [8, 4]), bend: 1 }, arm2: { to: rel("hip", [8, 4]), bend: 1 } },
    arrow: { on: on("knee2"), toward: "end", offset: [-18, 0] },
    cues: ["Step one foot back, not forward", "Drop your back knee toward the floor", "Push through the front heel to come back up"],
  },
  "glute bridge": {
    start: { anchor: "shoulder", at: [50, 12], a: { torso: 180, neck: 180 }, leg: { to: [140, 4], bend: 1 }, leg2: { to: [140, 4], bend: 1 }, arm: { to: [107, 4] }, arm2: { to: [107, 4] } },
    end: { anchor: "shoulder", at: [50, 12], a: { torso: 203, neck: 186 }, leg: { to: [140, 4], bend: 1 }, leg2: { to: [140, 4], bend: 1 }, arm: { to: [107, 4] }, arm2: { to: [107, 4] } },
    arrow: { on: on("hip"), toward: "end", offset: [0, 24] },
    cues: ["Lie on your back, knees bent, feet flat", "Drive through your heels to lift your hips", "Squeeze your glutes at the top; lower slowly"],
  },
  "jumping jacks": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: -100, forearm: -98, upperArm2: -80, forearm2: -82 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, thigh: -112, shin: -108, foot: 200, thigh2: -68, shin2: -72, foot2: -20, upperArm: 118, forearm: 100, upperArm2: 62, forearm2: 80 } },
    motion: "cycle",
    arrow: { on: on("wrist"), toward: "end", offset: [-14, 0] },
    cues: ["Jump your feet out wide as your arms go overhead", "Jump back together, arms down", "Land softly on the balls of your feet"],
  },
  "mountain climbers": {
    start: { anchor: "hip", at: [107, 45], a: { torso: 18, neck: 23, foot: -60, foot2: -60 }, leg: { to: [24, 14], bend: 1 }, leg2: { to: [100, 14], bend: 1 }, arm: { to: [166, 2] }, arm2: { to: [166, 2] } },
    end: { anchor: "hip", at: [107, 45], a: { torso: 18, neck: 23, foot: -60, foot2: -60 }, leg: { to: [100, 14], bend: 1 }, leg2: { to: [24, 14], bend: 1 }, arm: { to: [166, 2] }, arm2: { to: [166, 2] } },
    motion: "cycle",
    arrow: { on: on("knee"), toward: "end", offset: [0, -16] },
    cues: ["Start in a high plank, hands under shoulders", "Drive one knee toward your chest, then switch", "Keep your hips low and move fast"],
  },
  superman: {
    start: { anchor: "hip", at: [96, 8], a: { torso: 0, neck: 0, thigh: 180, shin: 180, foot: 180, upperArm: 0, forearm: 0 } },
    end: { anchor: "hip", at: [96, 8], a: { torso: 12, neck: 16, thigh: 170, shin: 168, foot: 170, upperArm: 20, forearm: 20 } },
    arrow: { on: on("wrist"), toward: "end", offset: [0, 14] },
    cues: ["Lie face down, arms reaching forward", "Lift your arms, chest and legs off the floor", "Hold for a second, then lower slowly"],
  },
  "pike push-up": {
    start: { anchor: "toe", at: [40, 0], a: { foot: -30, shin: -120, thigh: -120, torso: -55, neck: -60 }, arm: { to: [118, 2], bend: 1 }, arm2: { to: [118, 2], bend: 1 } },
    end: { anchor: "toe", at: [40, 0], a: { foot: -30, shin: -124, thigh: -124, torso: -62, neck: -70 }, arm: { to: [118, 2], bend: 1 }, arm2: { to: [118, 2], bend: 1 } },
    arrow: { on: on("head"), toward: "end", offset: [20, 0] },
    cues: ["Hips high, body in an upside-down V", "Bend your elbows to bring your head toward the floor", "Press back up; it works your shoulders"],
  },
  "wall sit": {
    start: { anchor: "ankle", at: [106, 5], a: { torso: 90, thigh: 0, shin: -90 }, arm: { to: rel("hip", [32, 8]) }, arm2: { to: rel("hip", [32, 8]) } },
    end: { anchor: "ankle", at: [106, 5], a: { torso: 90, thigh: 0, shin: -90 }, arm: { to: rel("hip", [32, 8]) }, arm2: { to: rel("hip", [32, 8]) } },
    props: [{ kind: "line", from: [52, 0], to: [52, 170] }],
    motion: "static",
    cues: ["Back flat against the wall", "Slide down until your knees are at 90 degrees", "Knees over ankles; hold and breathe"],
  },
  "bird dog": {
    start: { anchor: "knee", at: [60, 4], a: { thigh: -90, shin: 180, foot: 180, torso: 0, neck: 10 }, arm: { to: [114, 3] }, arm2: { to: [114, 3] } },
    end: { anchor: "knee", at: [60, 4], a: { thigh: -90, shin: 180, foot: 180, thigh2: 180, shin2: 180, foot2: 180, torso: 0, neck: 10, upperArm: 4, forearm: 4 }, arm2: { to: [114, 3] } },
    arrow: { on: on("wrist"), toward: "end", offset: [0, 16] },
    cues: ["Hands under shoulders, knees under hips", "Reach one arm forward and the opposite leg back", "Keep your back flat; switch sides each rep"],
  },
  "calf raise": {
    start: { anchor: "toe", at: [112, 0], a: { ...STAND, foot: -12 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    end: { anchor: "toe", at: [112, 0], a: { ...STAND, foot: -62 }, arm: { to: rel("shoulder", [0, -56]) }, arm2: { to: rel("shoulder", [0, -56]) } },
    arrow: { on: on("head"), toward: "end", offset: [-24, 0] },
    cues: ["Stand tall, feet hip-width", "Rise up onto the balls of your feet", "Pause at the top, lower slowly"],
  },
  "chair dip": {
    start: { anchor: "wrist", at: [60, 42], a: { upperArm: -90, forearm: -90, torso: 102, neck: 96 }, leg: { to: [146, 5], bend: 1 }, leg2: { to: [146, 5], bend: 1 } },
    end: { anchor: "wrist", at: [60, 42], a: { upperArm: -140, forearm: -40, torso: 102, neck: 96 }, leg: { to: [146, 5], bend: 1 }, leg2: { to: [146, 5], bend: 1 } },
    props: [{ kind: "box", x: 14, y: 0, w: 46, h: 40 }],
    arrow: { on: on("shoulder"), toward: "end", offset: [-26, 0] },
    cues: ["Hands on the edge of a sturdy chair, fingers forward", "Bend your elbows straight back to lower", "Press up until your arms are straight"],
  },
  "knee push-up": {
    start: { anchor: "knee", at: [60, 4], a: { thigh: 200, torso: 20, neck: 24, shin: 160, foot: 160 }, arm: { to: [160, 2], bend: 1 }, arm2: { to: [160, 2], bend: 1 } },
    end: { anchor: "knee", at: [60, 4], a: { thigh: 190, torso: 10, neck: 14, shin: 160, foot: 160 }, arm: { to: [160, 2], bend: 1 }, arm2: { to: [160, 2], bend: 1 } },
    arrow: { on: on("shoulder"), toward: "end", offset: [20, 10] },
    cues: ["Knees down, body straight from knees to head", "Lower your chest toward the floor", "Push back up; move to full push-ups when it gets easy"],
  },
  "high knees": {
    start: { anchor: "hip", at: [100, 92], a: { torso: 90, thigh: -90, shin: -92, thigh2: 0, shin2: -95 }, arm: { to: rel("shoulder", [18, -30]), bend: 1 }, arm2: { to: rel("shoulder", [-12, -40]), bend: -1 } },
    end: { anchor: "hip", at: [100, 92], a: { torso: 90, thigh: 0, shin: -95, thigh2: -90, shin2: -92 }, arm: { to: rel("shoulder", [-12, -40]), bend: -1 }, arm2: { to: rel("shoulder", [18, -30]), bend: 1 } },
    motion: "cycle",
    arrow: { on: on("knee2"), toward: "start", offset: [0, 16] },
    cues: ["Run in place, driving your knees to hip height", "Pump your arms", "Stay light on the balls of your feet"],
  },

  /* ------------------------ resistance bands (door anchor) ------------------------ */
  "door-anchored band row": {
    start: { anchor: "ankle", at: [86, 5], a: { ...STAND, thigh: -96, shin: -84 }, arm: { to: rel("shoulder", [55, -14]) }, arm2: { to: rel("shoulder", [55, -14]) } },
    end: { anchor: "ankle", at: [86, 5], a: { ...STAND, thigh: -96, shin: -84 }, arm: { to: rel("shoulder", [4, -30]) }, arm2: { to: rel("shoulder", [4, -30]) } },
    props: [{ kind: "door", x: 186 }, { kind: "band", on: on("wrist"), from: [186, 126] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, -18] },
    cues: ["Anchor the band in the door at chest height; step back until it's tight", "Pull your hands to your ribs, elbows close to your body", "Squeeze your shoulder blades together; return slowly"],
  },
  "door-anchored band chest press": {
    start: { anchor: "ankle", at: [110, 5], a: { torso: 84, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [14, -18]) }, arm2: { to: rel("shoulder", [14, -18]) } },
    end: { anchor: "ankle", at: [110, 5], a: { torso: 84, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [56, -8]) }, arm2: { to: rel("shoulder", [56, -8]) } },
    props: [{ kind: "door", x: 20 }, { kind: "band", on: on("wrist"), from: [20, 128] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, -18] },
    cues: ["Anchor at chest height and face away from the door", "Staggered stance; press your hands straight out in front", "Control the band back until your hands reach your chest"],
  },
  "door-anchored band chest fly": {
    start: { anchor: "ankle", at: [110, 5], a: { torso: 80, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [-40, 4]), bend: 1 }, arm2: { to: rel("shoulder", [-40, 4]), bend: 1 } },
    end: { anchor: "ankle", at: [110, 5], a: { torso: 80, thigh: -80, shin: -94, thigh2: -104, shin2: -98 }, arm: { to: rel("shoulder", [44, -20]) }, arm2: { to: rel("shoulder", [44, -20]) } },
    props: [{ kind: "door", x: 16 }, { kind: "band", on: on("wrist"), from: [16, 150] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, -16] },
    cues: ["Anchor at shoulder height and face away from the door", "Soft elbows; bring your hands together in a wide hugging arc", "Open slowly until you feel a stretch across your chest"],
  },
  "door-anchored band triceps pushdown": {
    start: { anchor: "ankle", at: [92, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: 40 } },
    end: { anchor: "ankle", at: [92, 5], a: { ...STAND, torso: 84, upperArm: -96, forearm: -88 } },
    props: [{ kind: "door", x: 150 }, { kind: "band", on: on("wrist"), from: [150, 190] }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["Anchor at the top of the door and face it", "Elbows pinned at your sides", "Push down until your arms are straight; control it back up"],
  },
  "door-anchored band lat pulldown": {
    start: { anchor: "knee", at: [84, 4], a: { thigh: -90, shin: 180, foot: 180, torso: 98, neck: 92 }, arm: { to: rel("shoulder", [16, 56]) }, arm2: { to: rel("shoulder", [16, 56]) } },
    end: { anchor: "knee", at: [84, 4], a: { thigh: -90, shin: 180, foot: 180, torso: 102, neck: 96 }, arm: { to: rel("shoulder", [14, 4]) }, arm2: { to: rel("shoulder", [14, 4]) } },
    props: [{ kind: "door", x: 150 }, { kind: "band", on: on("wrist"), from: [150, 190] }],
    arrow: { on: on("wrist"), toward: "end", offset: [24, 0] },
    cues: ["Anchor at the top of the door; kneel facing it", "Pull your hands down to your upper chest", "Elbows drive down toward your ribs; return slowly"],
  },
  "door-anchored band face pull": {
    start: { anchor: "ankle", at: [80, 5], a: { ...STAND }, arm: { to: rel("shoulder", [54, 12]) }, arm2: { to: rel("shoulder", [54, 12]) } },
    end: { anchor: "ankle", at: [80, 5], a: { ...STAND }, arm: { to: rel("shoulder", [12, 22]), bend: 1 }, arm2: { to: rel("shoulder", [12, 22]), bend: 1 } },
    props: [{ kind: "door", x: 184 }, { kind: "band", on: on("wrist"), from: [184, 168] }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 20] },
    cues: ["Anchor the band at face height", "Pull toward your eyes, elbows high and wide", "Finish with your hands beside your ears; return slowly"],
  },
  /* ------------------------ resistance bands (stand on it) ------------------------ */
  "band biceps curl": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -94, forearm: -84 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND, upperArm: -96, forearm: 72 } },
    props: [{ kind: "band", on: on("wrist"), from: [104, 2] }],
    arrow: { on: on("wrist"), toward: "end", offset: [22, 0] },
    cues: ["Stand on the middle of the band", "Elbows pinned at your sides, curl up", "Lower slowly against the band"],
  },
  "band overhead press": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [10, 4]), bend: 1 }, arm2: { to: rel("shoulder", [10, 4]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [1, 57]), bend: 1 }, arm2: { to: rel("shoulder", [1, 57]), bend: 1 } },
    props: [{ kind: "band", on: on("wrist"), from: [104, 2] }],
    arrow: { on: on("wrist"), toward: "end", offset: [30, 0] },
    cues: ["Stand on the band, handles at your shoulders", "Press straight up overhead", "Ribs down; lower back to your shoulders with control"],
  },
  "band squat": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [10, 2]), bend: 1 }, arm2: { to: rel("shoulder", [10, 2]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 70, thigh: -8, shin: -122 }, arm: { to: rel("shoulder", [10, 2]), bend: 1 }, arm2: { to: rel("shoulder", [10, 2]), bend: 1 } },
    props: [{ kind: "band", on: on("wrist"), from: [104, 2] }],
    arrow: { on: on("shoulder"), toward: "start", offset: [34, 0] },
    cues: ["Stand on the band, handles at your shoulders", "Sit back and down, chest up", "Drive up through your heels against the band"],
  },
  "band romanian deadlift": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, shin: -93 }, arm: { to: rel("shoulder", [3, -56]) }, arm2: { to: rel("shoulder", [3, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 15, thigh: -52, shin: -95 }, arm: { to: [114, 44] }, arm2: { to: [114, 44] } },
    props: [{ kind: "band", on: on("wrist"), from: [104, 2] }],
    arrow: { on: on("hip"), toward: "start", offset: [-8, -26] },
    cues: ["Stand on the band, hands in front of your thighs", "Soft knees, push your hips back with a flat back", "Squeeze your glutes to stand tall"],
  },
  "band pull-apart": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT }, arm: { to: rel("shoulder", [-7, -12]) }, arm2: { to: rel("shoulder", [7, -12]), bend: 1 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: 180, forearm: 180, upperArm2: 0, forearm2: 0 } },
    props: [{ kind: "band", on: on("wrist"), from: on("wrist2") }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 12] },
    cues: ["Hold the band in front of you at shoulder height", "Pull it apart until it touches your chest, arms straight", "Squeeze between your shoulder blades; return slowly"],
  },
  "band lateral raise": {
    start: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: -100, forearm: -96, upperArm2: -80, forearm2: -84 } },
    end: { anchor: "hip", at: [100, 93], a: { ...FRONT, upperArm: 178, forearm: 182, upperArm2: 2, forearm2: -2 } },
    props: [{ kind: "band", on: on("wrist"), from: on("ankle") }, { kind: "band", on: on("wrist2"), from: on("ankle2") }],
    arrow: { on: on("wrist"), toward: "end", offset: [-8, 10] },
    cues: ["Stand on the band, one handle in each hand", "Raise your arms out to the sides to shoulder height", "Slight bend in the elbows; lower slowly"],
  },
  /* ----------------------------------- dumbbells ----------------------------------- */
  "dumbbell floor press": {
    start: { anchor: "hip", at: [100, 12], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [8, 22]) }, arm2: { to: rel("shoulder", [8, 22]) } },
    end: { anchor: "hip", at: [100, 12], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [4, 56]) }, arm2: { to: rel("shoulder", [4, 56]) } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [30, 0] },
    cues: ["Lie on the floor, knees bent, weights over your chest", "Lower until your upper arms touch the floor", "Press straight up until your arms are straight"],
  },
  "dumbbell romanian deadlift": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND, shin: -93 }, arm: { to: rel("shoulder", [3, -56]) }, arm2: { to: rel("shoulder", [3, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 15, thigh: -52, shin: -95 }, arm: { to: [114, 44] }, arm2: { to: [114, 44] } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("hip"), toward: "start", offset: [-8, -26] },
    cues: ["Weights in front of your thighs, soft knees", "Push your hips back; weights slide down your legs", "Flat back the whole time; squeeze your glutes to stand"],
  },
  "dumbbell bent-over row": {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 22, thigh: -58, shin: -98 }, arm: { to: rel("shoulder", [-2, -56]) }, arm2: { to: rel("shoulder", [-2, -56]) } },
    end: { anchor: "ankle", at: [100, 5], a: { torso: 22, thigh: -58, shin: -98 }, arm: { to: rel("shoulder", [-18, -16]) }, arm2: { to: rel("shoulder", [-18, -16]) } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [26, 0] },
    cues: ["Hinge forward with a flat back, weights hanging", "Pull the weights toward your hips", "Squeeze your shoulder blades; lower with control"],
  },
  "standing dumbbell shoulder press": {
    start: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [8, 6]), bend: 1 }, arm2: { to: rel("shoulder", [8, 6]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [2, 57]), bend: 1 }, arm2: { to: rel("shoulder", [2, 57]), bend: 1 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [28, 0] },
    cues: ["Stand tall, weights at shoulder height", "Press straight up overhead", "Brace your core; don't lean back"],
  },
  "dumbbell thruster": {
    start: { anchor: "ankle", at: [100, 5], a: { torso: 70, thigh: -8, shin: -122 }, arm: { to: rel("shoulder", [10, 4]), bend: 1 }, arm2: { to: rel("shoulder", [10, 4]), bend: 1 } },
    end: { anchor: "ankle", at: [100, 5], a: { ...STAND }, arm: { to: rel("shoulder", [2, 57]), bend: 1 }, arm2: { to: rel("shoulder", [2, 57]), bend: 1 } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [32, 0] },
    cues: ["Squat with the weights at your shoulders", "Drive up hard and use that to press overhead", "Lower the weights to your shoulders as you squat again"],
  },
  "dumbbell skull crusher": {
    start: { anchor: "hip", at: [100, 12], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [4, 57]) }, arm2: { to: rel("shoulder", [4, 57]) } },
    end: { anchor: "hip", at: [100, 12], a: { torso: 180, neck: 180 }, leg: { to: [150, 5], bend: 1 }, leg2: { to: [150, 5], bend: 1 }, arm: { to: rel("shoulder", [-20, 26]) }, arm2: { to: rel("shoulder", [-20, 26]) } },
    props: [{ kind: "dumbbell", on: on("wrist") }],
    arrow: { on: on("wrist"), toward: "end", offset: [-10, 14] },
    cues: ["Lie down, arms straight up over your chest", "Bend only at the elbows to lower the weights beside your head", "Straighten your arms back up; elbows stay pointing up"],
  },
  "dumbbell renegade row": {
    start: { anchor: "toe", at: [26, 0], a: { foot: -74, shin: 198, thigh: 198, torso: 18, neck: 23 }, arm: { to: [166, 2] }, arm2: { to: [166, 2] } },
    end: { anchor: "toe", at: [26, 0], a: { foot: -74, shin: 198, thigh: 198, torso: 18, neck: 23 }, arm: { to: rel("shoulder", [-20, -14]) }, arm2: { to: [166, 2] } },
    props: [{ kind: "dumbbell", on: on("wrist") }, { kind: "dumbbell", on: on("wrist2") }],
    arrow: { on: on("wrist"), toward: "end", offset: [0, 18] },
    cues: ["High plank with your hands on the dumbbells, feet wide", "Row one weight to your hip without twisting", "Set it down and switch sides"],
  },
  /* -------------------------------------- abs -------------------------------------- */
  crunch: {
    start: { anchor: "hip", at: [100, 10], a: { torso: 180, neck: 180, upperArm: 8, forearm: 8 }, leg: { to: [146, 5], bend: 1 }, leg2: { to: [146, 5], bend: 1 } },
    end: { anchor: "hip", at: [100, 10], a: { torso: 148, neck: 140, upperArm: 2, forearm: 2 }, leg: { to: [146, 5], bend: 1 }, leg2: { to: [146, 5], bend: 1 } },
    arrow: { on: on("shoulder"), toward: "end", offset: [0, 22] },
    cues: ["Lie on your back, knees bent, arms reaching toward your knees", "Curl your shoulders off the floor, lower back stays down", "Breathe out on the way up; lower slowly"],
  },
  "bicycle crunch": {
    start: { anchor: "hip", at: [100, 10], a: { torso: 156, neck: 150, thigh: 62, shin: -30, thigh2: 14, shin2: 10 }, arm: { to: rel("head", [6, 6]), bend: 1 }, arm2: { to: rel("head", [6, 6]), bend: 1 } },
    end: { anchor: "hip", at: [100, 10], a: { torso: 156, neck: 150, thigh: 14, shin: 10, thigh2: 62, shin2: -30 }, arm: { to: rel("head", [6, 6]), bend: 1 }, arm2: { to: rel("head", [6, 6]), bend: 1 } },
    motion: "cycle",
    arrow: { on: on("knee"), toward: "start", offset: [0, 16] },
    cues: ["Shoulders off the floor, hands lightly behind your head", "Bring one knee in as you turn the opposite elbow toward it", "Switch sides in a slow pedalling motion"],
  },
  "russian twist": {
    start: { anchor: "hip", at: [100, 10], a: { torso: 122, neck: 110, thigh: 40, shin: -30 }, arm: { to: rel("shoulder", [34, -12]) }, arm2: { to: rel("shoulder", [34, -12]) } },
    end: { anchor: "hip", at: [100, 10], a: { torso: 122, neck: 110, thigh: 40, shin: -30 }, arm: { to: rel("shoulder", [16, -36]) }, arm2: { to: rel("shoulder", [16, -36]) } },
    motion: "cycle",
    arrow: { on: on("wrist"), toward: "end", offset: [18, 0] },
    cues: ["Sit leaning back, knees bent, feet up or on the floor", "Rotate your chest to bring your hands beside one hip, then the other", "Move from your ribs, not just your arms"],
  },
  "lying leg raise": {
    start: { anchor: "hip", at: [100, 10], a: { torso: 180, neck: 180, thigh: 6, shin: 6, foot: 60, upperArm: 0, forearm: 0 } },
    end: { anchor: "hip", at: [100, 10], a: { torso: 180, neck: 180, thigh: 86, shin: 86, foot: 150, upperArm: 0, forearm: 0 } },
    arrow: { on: on("ankle"), toward: "end", offset: [22, 0] },
    cues: ["Lie flat, hands by your sides or under your hips", "Keep your legs straight and lift them to vertical", "Lower slowly without arching your lower back"],
  },
  "side plank": {
    start: { anchor: "ankle", at: [30, 6], a: { shin: 194, thigh: 194, torso: 14, neck: 16, foot: 104, upperArm2: -90, forearm2: 0, upperArm: 90, forearm: 90 } },
    end: { anchor: "ankle", at: [30, 6], a: { shin: 194, thigh: 194, torso: 14, neck: 16, foot: 104, upperArm2: -90, forearm2: 0, upperArm: 90, forearm: 90 } },
    motion: "static",
    cues: ["Elbow under your shoulder, feet stacked", "Lift your hips into a straight line from head to feet", "Hold and breathe; switch sides"],
  },
  "flutter kicks": {
    start: { anchor: "hip", at: [100, 10], a: { torso: 176, neck: 172, thigh: 18, shin: 18, foot: 70, thigh2: 4, shin2: 4, foot2: 60, upperArm: 0, forearm: 0 } },
    end: { anchor: "hip", at: [100, 10], a: { torso: 176, neck: 172, thigh: 4, shin: 4, foot: 60, thigh2: 18, shin2: 18, foot2: 70, upperArm: 0, forearm: 0 } },
    motion: "cycle",
    arrow: { on: on("ankle"), toward: "start", offset: [16, 0] },
    cues: ["Lie on your back, legs straight and just off the floor", "Kick your legs up and down in small, quick movements", "Lower back stays pressed into the floor"],
  },
  "reverse crunch": {
    start: { anchor: "shoulder", at: [46, 12], a: { torso: 180, neck: 180, thigh: 90, shin: 0, foot: 90, upperArm: 0, forearm: 0 } },
    end: { anchor: "shoulder", at: [46, 12], a: { torso: 196, neck: 180, thigh: 122, shin: 26, foot: 110, upperArm: 0, forearm: 0 } },
    arrow: { on: on("knee"), toward: "end", offset: [0, 16] },
    cues: ["Lie on your back, knees bent at 90 degrees", "Curl your knees toward your chest, lifting your hips", "Lower slowly; no swinging"],
  },
  "hollow hold": {
    start: { anchor: "hip", at: [100, 8], a: { torso: 166, neck: 160, thigh: 12, shin: 12, foot: 70, upperArm: 166, forearm: 166 } },
    end: { anchor: "hip", at: [100, 8], a: { torso: 166, neck: 160, thigh: 12, shin: 12, foot: 70, upperArm: 166, forearm: 166 } },
    motion: "static",
    cues: ["Lower back pressed into the floor", "Lift your shoulders and legs a few inches, arms reaching overhead", "Hold the banana shape and breathe"],
  },
};

/** Other names people use for the same exercise. */
const DEMO_ALIASES: Record<string, string> = {
  walk: "outdoor walk", "walk outside": "outdoor walk", hike: "outdoor walk", "outdoor run": "easy run", run: "easy run", "bike ride": "zone 2 bike",
  "leg extension": "quad extension", "leg extensions": "quad extension", "quad extensions": "quad extension",
  "hamstring curls": "hamstring curl", "leg curl": "hamstring curl", "leg curls": "hamstring curl", "seated leg curl": "hamstring curl",
  "step up": "step-up", "step ups": "step-up", "step-ups": "step-up",
  "chest press": "chest press machine", "machine chest press": "chest press machine",
  "incline machine": "incline chest press machine", "incline press machine": "incline chest press machine", "incline chest press": "incline chest press machine",
  "pec deck": "chest fly machine", "chest fly": "chest fly machine", "machine fly": "chest fly machine",
  "cable fly": "cable chest fly", "cable flys": "cable chest fly", "cable flyes": "cable chest fly", "cable chest flys": "cable chest fly",
  "bicep curl machine": "biceps curl machine", "machine curl": "biceps curl machine",
  dip: "dips", "parallel bar dips": "dips",
  "hammer curl": "dumbbell hammer curl", "hammer curls": "dumbbell hammer curl",
  "cable curl": "cable biceps curl", "bicep cable curls": "cable biceps curl", "cable bicep curl": "cable biceps curl",
  "overhead skull crusher": "overhead triceps extension", "overhead skull crushers": "overhead triceps extension", "overhead tricep extension": "overhead triceps extension",
  "single arm cable tricep extension": "single-arm cable triceps extension", "single-arm cable tricep extension": "single-arm cable triceps extension",
  "overhead shoulder press machine": "shoulder press machine", "machine shoulder press": "shoulder press machine",
  "lateral raise": "dumbbell lateral raise", "lateral raises": "dumbbell lateral raise", "side raise": "dumbbell lateral raise",
  "front raise": "dumbbell front raise", "front raises": "dumbbell front raise",
  "air squat": "bodyweight squat", "air squats": "bodyweight squat", "bodyweight squats": "bodyweight squat", squats: "bodyweight squat",
  "reverse lunges": "reverse lunge", lunges: "reverse lunge", lunge: "reverse lunge",
  "glute bridges": "glute bridge", "hip bridge": "glute bridge", bridge: "glute bridge",
  "jumping jack": "jumping jacks", "mountain climber": "mountain climbers", supermans: "superman",
  "pike push up": "pike push-up", "pike pushup": "pike push-up", "wall sits": "wall sit",
  "bird dogs": "bird dog", "calf raises": "calf raise", "bench dip": "chair dip", "chair dips": "chair dip", "tricep dips": "chair dip",
  "knee push up": "knee push-up", "knee pushups": "knee push-up", "modified push-up": "knee push-up", "high knee": "high knees",
  "band row": "door-anchored band row", "resistance band row": "door-anchored band row", "band seated row": "door-anchored band row",
  "band chest press": "door-anchored band chest press", "band press": "door-anchored band chest press",
  "band chest fly": "door-anchored band chest fly", "band fly": "door-anchored band chest fly", "band chest flys": "door-anchored band chest fly", "band flys": "door-anchored band chest fly",
  "band triceps pushdown": "door-anchored band triceps pushdown", "band tricep pushdown": "door-anchored band triceps pushdown", "band pushdown": "door-anchored band triceps pushdown", "band tricep extension": "door-anchored band triceps pushdown",
  "band lat pulldown": "door-anchored band lat pulldown", "band pulldown": "door-anchored band lat pulldown",
  "band face pull": "door-anchored band face pull", "band face pulls": "door-anchored band face pull",
  "band curl": "band biceps curl", "band bicep curl": "band biceps curl", "band curls": "band biceps curl",
  "band shoulder press": "band overhead press", "band rdl": "band romanian deadlift", "band squats": "band squat", "band pull apart": "band pull-apart", "band pull aparts": "band pull-apart",
  "floor press": "dumbbell floor press", "dumbbell rdl": "dumbbell romanian deadlift", "db rdl": "dumbbell romanian deadlift",
  "bent over row": "dumbbell bent-over row", "dumbbell bent over row": "dumbbell bent-over row", "dumbbell row": "dumbbell bent-over row",
  "dumbbell shoulder press": "standing dumbbell shoulder press", thruster: "dumbbell thruster", thrusters: "dumbbell thruster",
  "skull crusher": "dumbbell skull crusher", "skull crushers": "dumbbell skull crusher", "renegade row": "dumbbell renegade row", "renegade rows": "dumbbell renegade row",
  crunches: "crunch", "bicycle crunches": "bicycle crunch", bicycles: "bicycle crunch", "russian twists": "russian twist",
  "leg raise": "lying leg raise", "leg raises": "lying leg raise", "side planks": "side plank", "flutter kick": "flutter kicks",
  "reverse crunches": "reverse crunch", "hollow body hold": "hollow hold",
  "reverse pec deck": "rear delt machine", "rear delt fly": "rear delt machine", "reverse fly machine": "rear delt machine",
};

export const normalizeExerciseName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ").replace(/[’]/g, "'");

export function demoFor(name: string): ExerciseDemo | null {
  const n = normalizeExerciseName(name);
  return EXERCISE_DEMOS[n] ?? EXERCISE_DEMOS[DEMO_ALIASES[n]] ?? null;
}

/** The point an arrow or a prop follows, at a given moment. */
export function pointAt(demo: ExerciseDemo, t: Target, at: number): Vec {
  return resolveTarget(t, skeletonAt(demo, at));
}

/** A square-ish box that fits the whole motion, with padding. */
export function demoBounds(demo: ExerciseDemo): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = ([x, y]: Vec, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (let i = 0; i <= 10; i++) {
    const s = skeletonAt(demo, i / 10);
    for (const [j, p] of Object.entries(s)) grow(p, j === "head" ? HEAD_RADIUS + 2 : 6);
  }
  for (const p of demo.props ?? []) {
    if (p.kind === "box") { grow([p.x, p.y]); grow([p.x + p.w, p.y + p.h]); }
    if (p.kind === "line") { grow(p.from); grow(p.to); }
    if (p.kind === "wheel") grow(p.at, p.r);
    if (p.kind === "bar") grow(p.at, 4);
    if (p.kind === "door") { grow([p.x, 0]); grow([p.x, 150]); }
    if (p.kind === "band" && Array.isArray(p.from)) grow(p.from, 4);
  }
  if (demo.floor !== false) { y0 = Math.min(y0, 0); }
  const pad = 12;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  // Square it up so every demo sits the same in a square tile.
  const w = x1 - x0, h = y1 - y0, side = Math.max(w, h);
  return { x: x0 - (side - w) / 2, y: y0 - (side - h) / 2, w: side, h: side };
}

/* --------------------------------- drawing -------------------------------- */

/** Draw list for one frame, back to front, in SVG space (y flipped). The UI just maps these to elements. */
export type Shape =
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; tone: Tone; width: number }
  | { type: "circle"; cx: number; cy: number; r: number; tone: Tone; fill: boolean; width?: number }
  | { type: "rect"; x: number; y: number; w: number; h: number; tone: Tone }
  | { type: "path"; d: string; tone: Tone; width: number; fill?: boolean };
/** Colours are picked by the UI: body (near side), bodyFar, gear, floor, accent (arrows), band (resistance bands). */
export type Tone = "body" | "bodyFar" | "gear" | "floor" | "accent" | "bg" | "band";

/** Flip y for SVG, rounded to 0.01 so server and browser render identical numbers (no hydration mismatch). */
const r2 = (n: number) => Math.round(n * 100) / 100;
const fy = (p: Vec): Vec => [r2(p[0]), r2(-p[1])];

export function demoShapes(demo: ExerciseDemo, t: number, opts: { arrow?: boolean } = {}): Shape[] {
  const s = skeletonAt(demo, t);
  const out: Shape[] = [];
  const line = (a: Vec, b: Vec, tone: Tone, width: number) => { const [x1, y1] = fy(a), [x2, y2] = fy(b); out.push({ type: "line", x1, y1, x2, y2, tone, width }); };
  const b = demoBounds(demo);
  if (demo.floor !== false) line([b.x + 4, -1], [b.x + b.w - 4, -1], "floor", 2);

  const handProps = (demo.props ?? []).filter((p) => p.kind === "plate" || p.kind === "dumbbell" || p.kind === "kettlebell");
  for (const p of demo.props ?? []) {
    if (p.kind === "box") out.push({ type: "rect", x: p.x, y: -(p.y + p.h), w: p.w, h: p.h, tone: "gear" });
    if (p.kind === "line") line(p.from, p.to, "gear", 4);
    if (p.kind === "wheel") { const [cx, cy] = fy(p.at); out.push({ type: "circle", cx, cy, r: p.r, tone: "gear", fill: false, width: 4 }); }
    if (p.kind === "bar") { const [cx, cy] = fy(p.at); out.push({ type: "circle", cx, cy, r: 4, tone: "gear", fill: true }); }
    if (p.kind === "cable") { const to = resolveTarget(p.on, s); line(p.from, to, "gear", 1.5); const [cx, cy] = fy(p.from); out.push({ type: "circle", cx, cy, r: 4, tone: "gear", fill: true }); }
    if (p.kind === "door") { line([p.x, 0], [p.x, 196], "gear", 5); line([p.x - 6, 196], [p.x + 6, 196], "gear", 3); }
  }
  // Bands go over the gear but under the body, anchored with a small knot.
  for (const p of demo.props ?? []) {
    if (p.kind !== "band") continue;
    const from = resolveTarget(p.from, s), to = resolveTarget(p.on, s);
    line(from, to, "band", 3);
    if (Array.isArray(p.from)) { const [cx, cy] = fy(from); out.push({ type: "rect", x: cx - 4, y: cy - 4, w: 8, h: 8, tone: "gear" }); }
  }

  // Far side first (darker), then torso and head, then the near side on top.
  line(s.hip, s.knee2, "bodyFar", 11); line(s.knee2, s.ankle2, "bodyFar", 10); line(s.ankle2, s.toe2, "bodyFar", 7);
  line(s.shoulder, s.elbow2, "bodyFar", 8); line(s.elbow2, s.wrist2, "bodyFar", 7);
  line(s.hip, s.shoulder, "body", 17);
  const [hx, hy] = fy(s.head);
  out.push({ type: "circle", cx: hx, cy: hy, r: HEAD_RADIUS, tone: "body", fill: true });
  line(s.hip, s.knee, "body", 12); line(s.knee, s.ankle, "body", 10); line(s.ankle, s.toe, "body", 7);
  for (const p of handProps) {
    const [cx, cy] = fy(resolveTarget(p.on, s));
    if (p.kind === "plate") { out.push({ type: "circle", cx, cy, r: p.r ?? 18, tone: "gear", fill: true }); out.push({ type: "circle", cx, cy, r: 3, tone: "bg", fill: true }); }
    if (p.kind === "dumbbell") { out.push({ type: "rect", x: cx - 7, y: cy - 6, w: 14, h: 12, tone: "gear" }); }
    if (p.kind === "kettlebell") { out.push({ type: "circle", cx, cy: cy + 10, r: 9, tone: "gear", fill: true }); out.push({ type: "circle", cx, cy: cy + 2, r: 5, tone: "gear", fill: false, width: 2.5 }); }
  }
  line(s.shoulder, s.elbow, "body", 9); line(s.elbow, s.wrist, "body", 8);

  if (opts.arrow !== false && demo.arrow) {
    const from = pointAt(demo, demo.arrow.on, demo.arrow.toward === "end" ? 0 : 1);
    const to = pointAt(demo, demo.arrow.on, demo.arrow.toward === "end" ? 1 : 0);
    const off = demo.arrow.offset ?? [0, 0];
    const a = fy(add(from, off)), c = fy(add(to, off));
    const v = sub(c, a), L = len(v);
    if (L > 8) {
      const u = scale(v, 1 / L), n: Vec = [-u[1], u[0]];
      const tip = sub(c, scale(u, 2));
      const ctrl = add(lerpVec(a, tip, 0.5), scale(n, L * 0.12));
      out.push({ type: "path", d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${ctrl[0].toFixed(1)} ${ctrl[1].toFixed(1)} ${tip[0].toFixed(1)} ${tip[1].toFixed(1)}`, tone: "accent", width: 3.5 });
      // Arrowhead along the curve's end tangent.
      const tan = sub(tip, ctrl), tl = len(tan) || 1, tu = scale(tan, 1 / tl), tn: Vec = [-tu[1], tu[0]];
      const head = add(tip, scale(tu, 6)), l = add(sub(tip, scale(tu, 4)), scale(tn, 6)), r = sub(sub(tip, scale(tu, 4)), scale(tn, 6));
      out.push({ type: "path", d: `M${head[0].toFixed(1)} ${head[1].toFixed(1)} L${l[0].toFixed(1)} ${l[1].toFixed(1)} L${r[0].toFixed(1)} ${r[1].toFixed(1)} Z`, tone: "accent", width: 1, fill: true });
    }
  }
  return out;
}

/** The SVG viewBox for a demo (y flipped to match `demoShapes`). */
export function demoViewBox(demo: ExerciseDemo): string {
  const b = demoBounds(demo);
  return `${b.x.toFixed(1)} ${(-(b.y + b.h)).toFixed(1)} ${b.w.toFixed(1)} ${b.h.toFixed(1)}`;
}
