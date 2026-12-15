import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode } from "@/lib/config/env";
import { DEMO_IDS } from "@/lib/demo/seed";
import { demoDb } from "@/lib/repo/demo";
import type { ContactMessage } from "@/lib/domain/contact";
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
