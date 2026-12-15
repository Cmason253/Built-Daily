import "server-only";
import { getAutomationJobStore } from "@/lib/automations/store";
import { getNow } from "@/lib/config/env";
import { toDateKey } from "@/lib/domain/dates";
import { deliver, notifyLater, runLater, timeBucket } from "./notify";

/** The events that notify someone. Every text here is content-free on purpose. */
const first = (name: string) => name.split(/\s+/)[0] || name;

export function notifyMessageToClient(clientId: string, mentorName: string) {
  notifyLater({
    rule: "event_new_message", recipientId: clientId, audience: "client",
    title: `New message from ${first(mentorName)}`, body: "You have a new message from your mentor. Open BUILT DAILY to read it.",
    path: "/client/mentor", dedupeKey: `msg:${timeBucket(getNow(), 30)}`, pushEveryTime: true,
  });
}

export function notifyMessageToMentor(mentorId: string, clientId: string, clientName: string) {
  notifyLater({
    rule: "event_new_message", recipientId: mentorId, audience: "mentor",
    title: `New message from ${clientName}`, body: `${first(clientName)} sent you a message.`,
    path: `/mentor/clients/${clientId}`, dedupeKey: `msg:${clientId}:${timeBucket(getNow(), 30)}`, pushEveryTime: true,
  });
}

export function notifyPlanUpdated(clientId: string, mentorName: string, what: string) {
  notifyLater({
    rule: "event_portal_update", recipientId: clientId, audience: "client",
    title: `${first(mentorName)} updated your ${what}`, body: `There's an update in your BUILT DAILY portal.`,
    path: "/client", dedupeKey: `plan:${timeBucket(getNow(), 120)}`,
  });
}

export function notifyClientActivity(mentorId: string, clientId: string, clientName: string, kind: "checkin_request" | "assessment") {
  const title = kind === "checkin_request" ? `${clientName} asked for a check-in` : `${clientName} finished an assessment`;
  notifyLater({
    rule: "event_client_activity", recipientId: mentorId, audience: "mentor",
    title, body: kind === "checkin_request" ? "They asked you to follow up. It's on your Command Center." : "Results are on their profile.",
    path: `/mentor/clients/${clientId}`, dedupeKey: `${kind}:${clientId}:${toDateKey(getNow(), "America/Los_Angeles")}:${kind === "assessment" ? timeBucket(getNow(), 5) : ""}`,
  });
}

/** Website application or contact message → every administrator. */
export function notifyNewLead(kind: "application" | "contact", name: string) {
  const now = getNow();
  runLater(async () => {
    for (const id of await getAutomationJobStore().adminIds()) {
      await deliver({
        rule: "event_client_activity", recipientId: id, audience: "mentor",
        title: kind === "application" ? `New application: ${name}` : `New website message: ${name}`,
        body: "It's in your pipeline with a follow-up task.", path: "/mentor/pipeline",
        dedupeKey: `${kind}:${name.toLowerCase().slice(0, 60)}:${timeBucket(now, 10)}`,
      });
    }
  });
}
