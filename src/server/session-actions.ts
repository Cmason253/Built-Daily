"use server";

import { z } from "zod";
import { getNow } from "@/lib/config/env";
import { AccessDeniedError } from "@/lib/dal/access";
import { toDateKey } from "@/lib/domain/dates";
import { draftSessionSummary } from "@/lib/domain/session";
import { summarizeClient } from "@/lib/domain/summary";
import { coachGuard, failure, refreshClient, UserFacingError, type ActionResult } from "./shared";
import { notifyPlanUpdated } from "./notify-events";

const ref = z.object({ clientId: z.uuid(), sessionId: z.uuid() });

async function loadSession(clientId: string, sessionId: string) {
  const ctx = await coachGuard(clientId);
  const session = await ctx.repo.getSession(sessionId);
  if (!session || session.clientId !== clientId) throw new AccessDeniedError();
  return { ...ctx, session };
}

/** Start (or resume) the session for an appointment. Nothing is recorded — notes only. */
export async function startSession(input: { clientId: string; appointmentId: string | null }): Promise<ActionResult> {
  try {
    const v = z.object({ clientId: z.uuid(), appointmentId: z.uuid().nullable() }).parse(input);
    const { viewer, repo } = await coachGuard(v.clientId);
    const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: true, includePayments: false });
    if (!data) throw new AccessDeniedError();
    if (v.appointmentId && !data.appointments.some((a) => a.id === v.appointmentId)) throw new AccessDeniedError();
    const summary = summarizeClient(data, getNow());
    const session = await repo.ensureSession({ clientId: v.clientId, mentorId: viewer.id, appointmentId: v.appointmentId, weekNumber: summary.position?.week ?? null });
    if (session.status === "completed") throw new UserFacingError("This session is already complete.");
    if (!session.startedAt) await repo.updateSession(session.id, { status: "in_progress", startedAt: getNow().toISOString() });
    await repo.writeAudit({ actorId: viewer.id, action: "session.start", entityType: "coaching_session", entityId: session.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: "Session started" };
  } catch (e) {
    return failure(e, "session");
  }
}

export async function addSessionNote(input: { clientId: string; sessionId: string; visibility: "private" | "summary"; body: string }): Promise<ActionResult> {
  try {
    const v = ref.extend({ visibility: z.enum(["private", "summary"]), body: z.string().trim().min(1, "Write a note first.").max(20000) }).parse(input);
    const { viewer, repo, session } = await loadSession(v.clientId, v.sessionId);
    await repo.insertNote({ clientId: v.clientId, authorId: viewer.id, visibility: v.visibility, body: v.body, sessionId: session.id });
    await repo.writeAudit({ actorId: viewer.id, action: "note.create", entityType: "session_note", entityId: session.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: v.visibility === "private" ? "Private note saved" : "Saved for the summary" };
  } catch (e) {
    return failure(e, "session");
  }
}

/** End the call: log time, mark the appointment complete and prepare an editable summary draft. */
export async function completeSession(input: { clientId: string; sessionId: string; loggedMinutes: number }): Promise<ActionResult> {
  try {
    const v = ref.extend({ loggedMinutes: z.number().int().min(1).max(600) }).parse(input);
    const { viewer, repo, session } = await loadSession(v.clientId, v.sessionId);
    if (session.status === "completed") throw new UserFacingError("Already completed.");
    const now = getNow();
    const [data] = await repo.loadClients([v.clientId], { includePrivateNotes: true, includePayments: false });
    if (!data) throw new AccessDeniedError();
    const s = summarizeClient(data, now);
    const sessionDay = toDateKey(session.startedAt ?? now, data.profile.timezone);
    const next = data.appointments
      .filter((a) => a.status === "scheduled" && a.id !== session.appointmentId && new Date(a.startsAt) > now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    const draft = draftSessionSummary({
      firstName: s.firstName,
      weekNumber: session.weekNumber,
      weekTitle: s.weekTitle,
      completion7d: s.completion7d,
      pillars: [{ label: "Mind", pct: s.mind7d }, { label: "Body", pct: s.body7d }, { label: "Purpose", pct: s.purpose7d }],
      clientNotes: data.notes.filter((n) => n.sessionId === session.id && n.visibility === "summary"),
      newCommitments: data.habits.filter((h) => h.isActive && h.startDate >= sessionDay && (!h.endDate || h.endDate >= sessionDay)),
      goals: data.goals,
      nextSessionLabel: next
        ? new Intl.DateTimeFormat("en-US", { timeZone: data.profile.timezone, weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(next.startsAt))
        : null,
      mentorFirstName: viewer.profile.preferredName ?? viewer.profile.fullName.split(" ")[0],
    });
    await repo.updateSession(session.id, { status: "completed", completedAt: now.toISOString(), loggedMinutes: v.loggedMinutes, summaryDraft: draft });
    if (session.appointmentId) await repo.setAppointmentStatus(session.appointmentId, "completed");
    await repo.writeAudit({ actorId: viewer.id, action: "session.complete", entityType: "coaching_session", entityId: session.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: "Session complete · review the summary" };
  } catch (e) {
    return failure(e, "session");
  }
}

export async function saveSummaryDraft(input: { clientId: string; sessionId: string; draft: string }): Promise<ActionResult> {
  try {
    const v = ref.extend({ draft: z.string().max(20000) }).parse(input);
    const { viewer, repo, session } = await loadSession(v.clientId, v.sessionId);
    if (session.summaryApprovedAt) throw new UserFacingError("This summary was already shared.");
    await repo.updateSession(session.id, { summaryDraft: v.draft });
    await repo.writeAudit({ actorId: viewer.id, action: "session.summary_draft", entityType: "coaching_session", entityId: session.id, clientId: v.clientId });
    refreshClient(v.clientId);
    return { ok: true, message: "Draft saved" };
  } catch (e) {
    return failure(e, "session");
  }
}

/** Mentor approval is required before the client sees anything. Shared in-app as a client-visible note. */
export async function approveSummary(input: { clientId: string; sessionId: string; draft: string }): Promise<ActionResult> {
  try {
    const v = ref.extend({ draft: z.string().trim().min(10, "The summary is empty.").max(20000) }).parse(input);
    const { viewer, repo, session } = await loadSession(v.clientId, v.sessionId);
    if (session.status !== "completed") throw new UserFacingError("Complete the session first.");
    if (session.summaryApprovedAt) throw new UserFacingError("This summary was already shared.");
    const now = getNow().toISOString();
    const heading = `Session summary${session.weekNumber ? ` · Week ${session.weekNumber}` : ""}`;
    await repo.insertNote({ clientId: v.clientId, authorId: viewer.id, visibility: "client", body: `${heading}\n\n${v.draft}`, sessionId: session.id });
    await repo.updateSession(session.id, { summaryDraft: v.draft, summaryApprovedAt: now, summarySentAt: now });
    await repo.writeAudit({ actorId: viewer.id, action: "session.summary_approve", entityType: "coaching_session", entityId: session.id, clientId: v.clientId });
    notifyPlanUpdated(v.clientId, viewer.profile.fullName, "session summary");
    refreshClient(v.clientId);
    return { ok: true, message: "Summary shared with client" };
  } catch (e) {
    return failure(e, "session");
  }
}
