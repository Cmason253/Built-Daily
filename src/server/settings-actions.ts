"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/viewer";
import { hhmmToMinutes } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repo";
import { failure, UserFacingError, type ActionResult } from "./shared";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid time.");
const day = z.number().int().min(0).max(6);

const schema = z.object({
  timezone: z.string().min(3).max(64).refine((tz) => {
    try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
  }, "Unknown time zone."),
  workingDays: z.array(day).min(1, "Pick at least one working day.").max(7),
  unavailableDays: z.array(day).max(7),
  workdayStart: hhmm,
  workdayEnd: hhmm,
  morningReviewTime: hhmm,
  afternoonReviewTime: hhmm,
  weeklyPrepDay: day,
  sessionDurationMinutes: z.number().int().min(15).max(180),
  bufferMinutes: z.number().int().min(0).max(120),
  awayMessage: z.string().trim().max(1000).nullable().transform((v) => (v ? v : null)),
});
export type SettingsInput = z.input<typeof schema>;

export async function saveMySettings(input: SettingsInput): Promise<ActionResult> {
  try {
    const v = schema.parse(input);
    if (hhmmToMinutes(v.workdayEnd) <= hhmmToMinutes(v.workdayStart)) throw new UserFacingError("The workday must end after it starts.");
    if (hhmmToMinutes(v.afternoonReviewTime) <= hhmmToMinutes(v.morningReviewTime)) throw new UserFacingError("The afternoon review must come after the morning review.");
    const workingDays = [...new Set(v.workingDays)].sort();
    const unavailableDays = [...new Set(v.unavailableDays)].filter((d) => !workingDays.includes(d)).sort();
    const viewer = await requireStaff();
    const repo = await getRepository();
    await repo.saveMentorSettings({ mentorId: viewer.id, ...v, workingDays, unavailableDays });
    await repo.writeAudit({ actorId: viewer.id, action: "mentor_settings.update", entityType: "mentor_settings", entityId: viewer.id, clientId: null });
    revalidatePath("/mentor", "layout");
    return { ok: true, message: "Schedule saved" };
  } catch (e) {
    return failure(e, "settings");
  }
}
