import { z } from "zod";
import type { DateKey } from "./dates";

/**
 * Body stats on a client's file: age (from birth date), height, weigh-ins and before/current photos.
 * Self-reported and optional, for coaching only. Nothing here is interpreted, scored or judged.
 */

export const PROGRESS_PHOTO_CONSENT_VERSION = "2026-12-v1";
export const PROGRESS_PHOTO_CONSENT_TEXT =
  "My progress photos are stored privately. Only I can see them, plus my mentor when I share a photo. I can unshare or delete any photo at any time.";

export interface BodyStats {
  birthDate: DateKey | null;
  heightIn: number | null;
}

export interface WeighIn {
  id: string;
  measuredOn: DateKey;
  weightLb: number;
}

export interface ProgressPhoto {
  id: string;
  storagePath: string;
  takenOn: DateKey;
  isBefore: boolean;
  sharedWithMentor: boolean;
  createdAt: string;
}

/** Whole years between a birth date and `today` (both YYYY-MM-DD). */
export function ageOn(birthDate: DateKey, today: DateKey): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** 70 → 5′ 10″ */
export function formatHeight(inches: number): string {
  const ft = Math.floor(inches / 12);
  const rem = Math.round((inches - ft * 12) * 2) / 2;
  return `${ft}′ ${rem}″`;
}

export function formatWeight(lb: number): string {
  return `${Number.isInteger(lb) ? lb : lb.toFixed(1)} lb`;
}

/** Starting weigh-in (earliest) and latest, plus the change between them. */
export function weightSummary(weighIns: WeighIn[]): { start: WeighIn; current: WeighIn; changeLb: number } | null {
  if (weighIns.length === 0) return null;
  const sorted = [...weighIns].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn) || a.id.localeCompare(b.id));
  const start = sorted[0];
  const current = sorted[sorted.length - 1];
  return { start, current, changeLb: Math.round((current.weightLb - start.weightLb) * 10) / 10 };
}

/** The "before" photo is the one the client marked, else the earliest; "current" is the latest other photo. */
export function beforeAndCurrent(photos: ProgressPhoto[]): { before: ProgressPhoto | null; current: ProgressPhoto | null } {
  if (photos.length === 0) return { before: null, current: null };
  const byDate = [...photos].sort((a, b) => a.takenOn.localeCompare(b.takenOn) || a.createdAt.localeCompare(b.createdAt));
  const before = byDate.find((p) => p.isBefore) ?? byDate[0];
  const others = byDate.filter((p) => p.id !== before.id);
  return { before, current: others.length ? others[others.length - 1] : null };
}

const blank = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);

export const bodyStatsSchema = z.object({
  birthDate: z.preprocess(blank, z.iso.date("Enter your date of birth.").optional()),
  heightFt: z.preprocess(blank, z.coerce.number().int().min(3, "Check your height.").max(7, "Check your height.").optional()),
  heightIn: z.preprocess(blank, z.coerce.number().min(0).max(11.5, "Inches should be 0–11.").optional()),
  weightLb: z.preprocess(blank, z.coerce.number().min(60, "Check your weight.").max(700, "Check your weight.").optional()),
});
export type BodyStatsInput = z.input<typeof bodyStatsSchema>;

/** Validates age 16–100 on `today`; returns total inches or null. */
export function parseBodyStats(input: BodyStatsInput, today: DateKey) {
  const v = bodyStatsSchema.parse(input);
  if (v.birthDate) {
    const age = ageOn(v.birthDate, today);
    if (age < 16 || age > 100) throw new z.ZodError([{ code: "custom", path: ["birthDate"], message: "Check your date of birth.", input: v.birthDate }]);
  }
  const height = v.heightFt === undefined ? null : v.heightFt * 12 + (v.heightIn ?? 0);
  return { birthDate: v.birthDate ?? null, heightIn: height, weightLb: v.weightLb ?? null };
}
