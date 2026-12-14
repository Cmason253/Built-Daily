import type { PriorityTrigger } from "./priorities";

export type TemplateCategory =
  | "morning_encouragement"
  | "missed_check_in"
  | "weekly_progress"
  | "appointment_reminder"
  | "milestone_recognition"
  | "graduation";

/** Default saved message templates. `{firstName}` is replaced at draft time. Always edited/approved by the mentor before sending. */
export const DEFAULT_TEMPLATES: Record<TemplateCategory, { title: string; body: string }> = {
  morning_encouragement: {
    title: "Morning encouragement",
    body: "Morning, {firstName}. One thing today: win the first hour. Everything else gets easier after that.",
  },
  missed_check_in: {
    title: "Missed check-in",
    body: "Hey {firstName} — haven't seen your evening check-in the last couple of days. No judgment, just checking in. What's been getting in the way? We can adjust the plan if it needs it.",
  },
  weekly_progress: {
    title: "Weekly progress",
    body: "{firstName}, solid week. You showed up consistently — that's the whole game. Let's build on it this week.",
  },
  appointment_reminder: {
    title: "Appointment reminder",
    body: "Looking forward to our session, {firstName}. Bring your top three wins and one challenge you want to work through.",
  },
  milestone_recognition: {
    title: "Milestone recognition",
    body: "{firstName}, that's real consistency. You're doing exactly what you said you would. Proud of the work.",
  },
  graduation: {
    title: "Graduation congratulations",
    body: "{firstName}, eight weeks. You built something real. Let's lock in your 90-day plan and talk about what's next.",
  },
};

export function templateForTrigger(trigger: PriorityTrigger): TemplateCategory {
  switch (trigger) {
    case "missed_checkins":
    case "missed_workout":
    case "overdue_assessment":
      return "missed_check_in";
    case "commitments_complete":
      return "milestone_recognition";
    case "upcoming_session":
      return "appointment_reminder";
    case "graduation_approaching":
      return "graduation";
    case "needs_encouragement":
      return "morning_encouragement";
    default:
      return "weekly_progress";
  }
}

export function fillTemplate(body: string, firstName: string) {
  return body.replaceAll("{firstName}", firstName);
}
