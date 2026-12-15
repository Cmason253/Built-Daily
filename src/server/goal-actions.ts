"use server";

import { z } from "zod";
import { AccessDeniedError } from "@/lib/dal/access";
import { startOfWeek } from "@/lib/domain/dates";
import { GOAL_CATEGORIES, type GoalCategory } from "@/lib/domain/types";
import { failure, refreshClient, UserFacingError, viewGuard, type ActionResult } from "./shared";
import { notifyPlanUpdated } from "./notify-events";

const text = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));
const categories = Object.keys(GOAL_CATEGORIES) as [GoalCategory, ...GoalCategory[]];

const goalSchema = z.object({
  clientId: z.uuid(),
  goalId: z.uuid().nullable(),
  pillar: z.enum(["mind", "body", "purpose"]),
  category: z.enum(categories),
  title: z.string().trim().min(2, "Give the goal a title.").max(160),
  why: text(2000),
  measurableOutcome: text(500),
  targetDate: z.iso.date().nullable(),
  progressPct: z.number().int().min(0).max(100),
  status: z.enum(["active", "achieved", "paused", "dropped"]),
  isPrimary: z.boolean(),
});
export type GoalInput = z.input<typeof goalSchema>;

async function ownedGoal(clientId: string, goalId: string) {
  const ctx = await viewGuard(clientId);
  const goal = await ctx.repo.getGoal(goalId);
  if (!goal || goal.clientId !== clientId) throw new AccessDeniedError();
  return { ...ctx, goal };
}

export async function saveGoal(input: GoalInput): Promise<ActionResult> {
  try {
    const { clientId, goalId, ...fields } = goalSchema.parse(input);
    const { viewer, repo } = await viewGuard(clientId);
    let id = goalId;
    if (goalId) {
      const { goal } = await ownedGoal(clientId, goalId);
      await repo.updateGoal(goal.id, fields);
    } else {
      id = await repo.createGoal({ ...fields, clientId, createdBy: viewer.id });
    }
    await repo.writeAudit({ actorId: viewer.id, action: goalId ? "goal.update" : "goal.create", entityType: "goal", entityId: id, clientId });
    refreshClient(clientId);
    if (viewer.id !== clientId) notifyPlanUpdated(clientId, viewer.profile.fullName, "goals");
    return { ok: true, message: goalId ? "Goal saved" : "Goal added" };
  } catch (e) {
    return failure(e, "goal");
  }
}

export async function addMilestone(input: { clientId: string; goalId: string; title: string; dueDate: string | null }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), goalId: z.uuid(), title: z.string().trim().min(2, "Name the milestone.").max(200), dueDate: z.iso.date().nullable() }).parse(input);
    const { repo, goal, viewer } = await ownedGoal(v.clientId, v.goalId);
    if (goal.milestones.length >= 12) throw new UserFacingError("Keep it to 12 milestones per goal.");
    await repo.addMilestone({ goalId: goal.id, clientId: v.clientId, title: v.title, dueDate: v.dueDate });
    await repo.writeAudit({ actorId: viewer.id, action: "milestone.create", entityType: "goal", entityId: goal.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: "Milestone added" };
  } catch (e) {
    return failure(e, "goal");
  }
}

const milestoneRef = z.object({ clientId: z.uuid(), goalId: z.uuid(), milestoneId: z.uuid() });

export async function toggleMilestone(input: { clientId: string; goalId: string; milestoneId: string; completed: boolean }): Promise<ActionResult> {
  try {
    const v = milestoneRef.extend({ completed: z.boolean() }).parse(input);
    const { repo, goal } = await ownedGoal(v.clientId, v.goalId);
    if (!goal.milestones.some((m) => m.id === v.milestoneId)) throw new AccessDeniedError();
    await repo.setMilestoneCompleted(v.milestoneId, v.completed);
    refreshClient(v.clientId);
    return { ok: true, message: v.completed ? "Milestone complete" : "Milestone reopened" };
  } catch (e) {
    return failure(e, "goal");
  }
}

export async function removeMilestone(input: { clientId: string; goalId: string; milestoneId: string }): Promise<ActionResult> {
  try {
    const v = milestoneRef.parse(input);
    const { repo, goal } = await ownedGoal(v.clientId, v.goalId);
    if (!goal.milestones.some((m) => m.id === v.milestoneId)) throw new AccessDeniedError();
    await repo.deleteMilestone(v.milestoneId);
    refreshClient(v.clientId);
    return { ok: true, message: "Milestone removed" };
  } catch (e) {
    return failure(e, "goal");
  }
}

/** Progress update (client or coach) or mentor feedback (coach only). */
export async function postGoalUpdate(input: { clientId: string; goalId: string; kind: "progress" | "feedback"; body: string; progressPct: number | null }): Promise<ActionResult> {
  try {
    const v = z
      .object({ clientId: z.uuid(), goalId: z.uuid(), kind: z.enum(["progress", "feedback"]), body: z.string().trim().min(1, "Write a short update.").max(2000), progressPct: z.number().int().min(0).max(100).nullable() })
      .parse(input);
    const { repo, goal, viewer, isCoach } = await ownedGoal(v.clientId, v.goalId);
    if (v.kind === "feedback" && !isCoach) throw new AccessDeniedError();
    await repo.addGoalUpdate({ goalId: goal.id, clientId: v.clientId, authorId: viewer.id, kind: v.kind, body: v.body, progressPct: v.kind === "progress" ? v.progressPct : null });
    await repo.writeAudit({ actorId: viewer.id, action: `goal.${v.kind}`, entityType: "goal", entityId: goal.id, clientId: v.clientId });
    refreshClient(v.clientId);
    if (isCoach) notifyPlanUpdated(v.clientId, viewer.profile.fullName, "goals");
    return { ok: true, message: v.kind === "feedback" ? "Feedback shared" : "Progress updated" };
  } catch (e) {
    return failure(e, "goal");
  }
}

/** This week's Big Three (Monday-based week in the client's time zone). */
export async function saveBigThree(input: { clientId: string; items: { text: string; done: boolean }[] }): Promise<ActionResult> {
  try {
    const v = z
      .object({ clientId: z.uuid(), items: z.array(z.object({ text: z.string().trim().max(200), done: z.boolean() })).max(3) })
      .parse(input);
    const { repo, viewer, today } = await viewGuard(v.clientId);
    const items = v.items.filter((i) => i.text.length > 0);
    await repo.saveBigThree({ clientId: v.clientId, weekStart: startOfWeek(today), items });
    await repo.writeAudit({ actorId: viewer.id, action: "big_three.save", entityType: "weekly_checkin", entityId: null, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: "Big Three saved" };
  } catch (e) {
    return failure(e, "goal");
  }
}
