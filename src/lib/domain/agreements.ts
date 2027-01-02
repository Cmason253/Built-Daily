/**
 * Client-facing agreement texts shown during onboarding. Each acceptance is stored in
 * consent_records with the document version, so a later wording change can be re-accepted.
 *
 * DRAFT WORDING — have these reviewed by a qualified attorney before production launch
 * (see SECURITY.md → "Before launch"). Do not claim legal or regulatory compliance.
 */
export type ConsentType =
  | "coaching_agreement"
  | "privacy_policy"
  | "coaching_scope"
  | "communication_boundaries"
  | "ai_processing"
  | "progress_photos"
  | "body_measurements"
  | "marketing_email"
  | "sms";

export interface ConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  documentVersion: string;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
  source: "app" | "onboarding" | "admin" | "import";
}

export interface AgreementDoc {
  type: ConsentType;
  version: string;
  title: string;
  sections: { heading: string; body: string }[];
  acceptLabel: string;
}

export const COACHING_AGREEMENT: AgreementDoc = {
  type: "coaching_agreement",
  version: "2026-12-v1",
  title: "Coaching agreement",
  acceptLabel: "I have read and accept the coaching agreement.",
  sections: [
    { heading: "The program", body: "BUILT DAILY Private Mentorship is an eight-week, one-to-one coaching program covering mindset, physical fitness and professional development. It includes a weekly 45-minute video call, daily accountability in the app, and messaging with your mentor during working hours." },
    { heading: "What you commit to", body: "Show up to scheduled calls, log your commitments honestly, complete the evening check-in when you can, and tell your mentor when something isn't working. Progress comes from consistency, not perfection. Missed days are information, not failure." },
    { heading: "What your mentor commits to", body: "Prepare for every session, review your progress regularly, reply to messages within working hours, keep your information private, and adjust your plan as your life changes." },
    { heading: "Scheduling and cancellations", body: "Sessions are booked weekly at a consistent time. Please give at least 24 hours' notice to reschedule. Sessions missed without notice may not be rescheduled." },
    { heading: "Payments", body: "Fees, payment schedules and any refund terms are as shown at checkout. Installment plans end automatically after the agreed number of payments." },
    { heading: "Your results", body: "Coaching supports your own effort. Specific outcomes — fitness, financial, professional or personal — are not guaranteed." },
    { heading: "Ending early", body: "Either of us may end the mentorship with written notice. You can request an export or deletion of your data at any time." },
  ],
};

export const PRIVACY_NOTICE: AgreementDoc = {
  type: "privacy_policy",
  version: "2027-01-v2",
  title: "Privacy",
  acceptLabel: "I have read the privacy notice.",
  sections: [
    { heading: "What we collect", body: "Your profile and contact details, questionnaire answers, goals, commitments and check-ins, optional fitness, nutrition and body measurements, messages with your mentor, and payment records (card details are handled by our payment processor and never stored by BUILT DAILY)." },
    { heading: "Why", body: "Only to deliver your mentorship: tracking progress, preparing sessions, scheduling, billing and reminders. We do not sell your data or use it for advertising." },
    { heading: "Who can see it", body: "You and your assigned mentor. The founder, as administrator, can access records to run the business. Private mentor notes are visible only to coaches." },
    { heading: "Optional features", body: "Body weight, measurements, progress photos and nutrition tracking are optional, each with its own switch. You can turn them off at any time." },
    { heading: "AI tools", body: "Your mentor uses AI tools to help draft your plans. See \u201cAI-assisted planning\u201d below." },
    { heading: "Your controls", body: "You can request a copy of your data or deletion of your account. Some payment records must be kept for tax and accounting purposes." },
  ],
};

export const COACHING_SCOPE: AgreementDoc = {
  type: "coaching_scope",
  version: "2026-12-v1",
  title: "Coaching scope",
  acceptLabel: "I understand BUILT DAILY is non-clinical coaching.",
  sections: [
    { heading: "What coaching is", body: "BUILT DAILY provides non-clinical coaching and personal development: structure, accountability, encouragement and practical guidance on habits, training consistency and professional goals." },
    { heading: "What coaching is not", body: "It is not psychotherapy, counseling, medical care, physical therapy, dietetics or medical nutrition therapy, financial or legal advice, or an emergency service. Your mentor does not diagnose or treat any condition." },
    { heading: "Your health", body: "Check with a qualified health professional before starting or changing an exercise or nutrition program, especially if you have an injury, a medical condition, or are pregnant. Stop and seek care if something hurts or feels wrong." },
    { heading: "If you are in crisis", body: "Call or text 988 (Suicide & Crisis Lifeline, US) or call 911 in an emergency. Do not use in-app messaging for urgent help." },
  ],
};

export const COMMUNICATION_BOUNDARIES: AgreementDoc = {
  type: "communication_boundaries",
  version: "2026-12-v1",
  title: "Communication",
  acceptLabel: "I understand how and when my mentor responds.",
  sections: [
    { heading: "Messaging", body: "Messages are read during your mentor's working hours, typically Monday to Friday. They are not monitored continuously. Outside those hours you'll see an away message." },
    { heading: "Days off", body: "Your mentor is unavailable on Saturdays (Shabbat) and may set other unavailable days. There is no expectation of responses outside working hours." },
    { heading: "Video calls", body: "Weekly sessions take place over Zoom or Google Meet. Sessions are never recorded." },
    { heading: "Respect", body: "Keep communication respectful and about your mentorship. Either of us may pause messaging that becomes inappropriate." },
  ],
};

export const AI_PROCESSING: AgreementDoc = {
  type: "ai_processing",
  version: "2027-01-v2",
  title: "AI-assisted planning",
  acceptLabel: "I understand my mentor uses AI tools to help draft my plans.",
  sections: [
    { heading: "What it does", body: "Your mentor uses an AI tool to help draft your weekly routine, plans and progress summaries, using only the information needed, such as your onboarding answers and goals. It's part of how the program works." },
    { heading: "Your mentor decides", body: "Every AI draft is a starting point. Your mentor reviews and edits it, and nothing reaches you until they approve it." },
    { heading: "What it never does", body: "It never diagnoses, scores risk, or makes medical or psychological judgments. Under its commercial terms, the AI provider doesn't use your information to train its models." },
    { heading: "Questions", body: "If you'd rather your information not be used this way, tell your mentor and we'll stop. Your mentor will build your plans by hand." },
  ],
};

/** The agreements a client must accept during onboarding, by step. */
export const REQUIRED_BY_STEP = {
  agreement: [COACHING_AGREEMENT],
  privacy: [PRIVACY_NOTICE, AI_PROCESSING],
  scope: [COACHING_SCOPE, COMMUNICATION_BOUNDARIES],
} as const;

export const ALL_AGREEMENTS: Record<string, AgreementDoc> = Object.fromEntries(
  [COACHING_AGREEMENT, PRIVACY_NOTICE, COACHING_SCOPE, COMMUNICATION_BOUNDARIES, AI_PROCESSING].map((d) => [d.type, d]),
);

/** Latest granted, unrevoked consent of this type (and version, if given). */
export function hasConsent(records: ConsentRecord[], type: ConsentType, version?: string): boolean {
  const latest = records
    .filter((r) => r.consentType === type)
    .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0];
  return !!latest && latest.granted && !latest.revokedAt && (!version || latest.documentVersion === version);
}
