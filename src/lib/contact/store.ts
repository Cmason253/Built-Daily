import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "@/lib/config/env";
import { DEMO_IDS } from "@/lib/demo/seed";
import { demoDb } from "@/lib/repo/demo";
import { PREFERRED_COACHES, type Application } from "@/lib/domain/application";
import type { ContactMessage } from "@/lib/domain/contact";
import { toDateKey } from "@/lib/domain/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** A message the visitor should see (validation or throttling), as opposed to an outage. */
export class ContactUserError extends Error {}

/** Saves a website contact message as a CRM lead plus a task for the administrator. */
export async function saveContactMessage(m: ContactMessage): Promise<void> {
  if (dataMode() === "supabase") {
    const sb = await createSupabaseServerClient();
    const { error } = await sb.rpc("submit_contact_message", {
      p_name: m.name, p_email: m.email, p_phone: m.phone || null, p_topic: m.topic, p_message: m.message,
    });
    if (error) {
      if (error.code === "P0001") throw new ContactUserError(error.message);
      throw new Error(`contact rpc failed: ${error.code}`);
    }
    return;
  }
  const db = demoDb();
  const now = new Date();
  const recent = db.leads.some((l) => l.email === m.email && l.stage === "new_lead" && now.getTime() - new Date(l.createdAt).getTime() < 10 * 60_000);
  if (recent) throw new ContactUserError("We already have your message. We'll reply soon.");
  const leadId = randomUUID();
  db.leads.push({ id: leadId, fullName: m.name, email: m.email, phone: m.phone || null, stage: "new_lead", convertedClientId: null, createdAt: now.toISOString() });
  db.mentorTasks.push({
    id: randomUUID(), mentorId: DEMO_IDS.mentor, clientId: null, title: `Reply to ${m.name} (website, ${m.topic})`.slice(0, 200),
    notes: `${m.email}${m.phone ? ` · ${m.phone}` : ""}\n\n${m.message}`.slice(0, 2000),
    priority: "high", showInPriorities: true, dueDate: now.toISOString().slice(0, 10), completedAt: null, createdAt: now.toISOString(),
  });
  db.auditLogs.push({ actorId: "system", action: "contact.submitted", entityType: "lead", entityId: leadId, clientId: null, createdAt: now.toISOString() });
}

/** Saves an "Apply for mentorship" submission as a CRM lead (follow-up due today) plus a call task. */
export async function saveApplication(a: Application): Promise<void> {
  if (dataMode() === "supabase") {
    const sb = await createSupabaseServerClient();
    const { error } = await sb.rpc("submit_mentorship_application", {
      p_name: a.name, p_email: a.email, p_phone: a.phone, p_occupation: a.occupation || null,
      p_is_business_owner: a.isBusinessOwner === "" ? null : a.isBusinessOwner === "yes",
      p_goal: a.goal, p_obstacle: a.obstacle || null, p_heard_from: a.heardFrom || null, p_best_time: a.bestTime,
      p_preferred_coach: a.preferredCoach || null,
    });
    if (error) {
      if (error.code === "P0001") throw new ContactUserError(error.message);
      throw new Error(`application rpc failed: ${error.code}`);
    }
    return;
  }
  const db = demoDb();
  const now = new Date();
  const source = "Website application";
  if (db.leads.some((l) => l.email === a.email && l.referralSource === source && now.getTime() - new Date(l.createdAt).getTime() < 86_400_000)) {
    throw new ContactUserError("We already have your application. A coach will be in touch soon.");
  }
  const owner = db.profiles.find((p) => p.id === DEMO_IDS.mentor);
  const today = toDateKey(now, owner?.timezone ?? "America/Los_Angeles");
  const leadId = randomUUID();
  db.leads.push({
    id: leadId, ownerId: DEMO_IDS.mentor, fullName: a.name, email: a.email, phone: a.phone, occupation: a.occupation || null,
    isBusinessOwner: a.isBusinessOwner === "" ? null : a.isBusinessOwner === "yes", referralSource: source, primaryGoals: a.goal,
    notes: ["Applied on the website.", `Best time to call: ${a.bestTime}`, a.preferredCoach && `Preferred coach: ${PREFERRED_COACHES[a.preferredCoach]}`, a.obstacle && `Biggest obstacle: ${a.obstacle}`, a.heardFrom && `Heard about BUILT DAILY from: ${a.heardFrom}`].filter(Boolean).join("\n"),
    stage: "new_lead", stagePosition: -1, estimatedValueCents: 80000, nextFollowUpOn: today, discoverySessionAt: null,
    convertedClientId: null, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  });
  db.leadActivities.push({ id: randomUUID(), leadId, actorId: null, kind: "note", summary: "Applied for mentorship on the website", occurredAt: now.toISOString() });
  db.mentorTasks.push({
    id: randomUUID(), mentorId: DEMO_IDS.mentor, clientId: null, title: `Call ${a.name} (mentorship application)`.slice(0, 200),
    notes: [`${a.phone} · ${a.email} · best time: ${a.bestTime}`, a.preferredCoach ? `Preferred coach: ${PREFERRED_COACHES[a.preferredCoach]}` : null, "", `Goal: ${a.goal}`, a.obstacle ? `Obstacle: ${a.obstacle}` : null].filter((x) => x !== null).join("\n").slice(0, 2000),
    priority: "high", showInPriorities: true, dueDate: today, completedAt: null, createdAt: now.toISOString(),
  });
  db.auditLogs.push({ actorId: "system", action: "application.submitted", entityType: "lead", entityId: leadId, clientId: null, createdAt: now.toISOString() });
}
