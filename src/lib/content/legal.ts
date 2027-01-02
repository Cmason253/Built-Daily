/**
 * Public legal documents (Terms of Service, Privacy Policy, Consumer Health Data Privacy Policy).
 *
 * DRAFT WORDING — written to describe how this application actually works, but NOT reviewed by an
 * attorney. Have a Washington-licensed attorney review before taking live payments
 * (see SECURITY.md → "Before launch"). Never claim legal or regulatory compliance in this copy.
 *
 * Keep these in step with the product: if a feature starts collecting or sharing new data, update
 * the relevant section and bump LEGAL_EFFECTIVE_DATE.
 */

export const LEGAL_EFFECTIVE_DATE = "December 15, 2026";

export interface LegalSection {
  id: string;
  heading: string;
  /** Paragraphs; a paragraph that is an array renders as a bullet list. */
  body: (string | string[])[];
}

export interface LegalDoc {
  slug: string;
  title: string;
  summary: string;
  sections: LegalSection[];
}

const CONTACT_LINE = "Use the form on our Contact page and choose the topic that fits. Clients can also message their mentor in the app.";

export const TERMS: LegalDoc = {
  slug: "terms",
  title: "Terms of Service",
  summary: "The agreement between you and BUILT DAILY when you use this website, enroll in a program, or use the client app.",
  sections: [
    { id: "who", heading: "1. Who we are", body: [
      "BUILT DAILY (\"BUILT DAILY\", \"we\", \"us\") is a private mentorship and personal development business based in Washington State. These Terms apply to the BUILT DAILY website, the BUILT DAILY client and mentor app, and every program we sell.",
      "By creating an account, enrolling, or using the app you agree to these Terms and to our Privacy Policy. If you don't agree, please don't use the service.",
    ] },
    { id: "eligibility", heading: "2. Who can use BUILT DAILY", body: [
      "You must be at least 18 years old and able to enter a binding contract. Programs are offered to people in the United States.",
    ] },
    { id: "scope", heading: "3. What coaching is, and what it isn't", body: [
      "BUILT DAILY provides non-clinical coaching and personal development: structure, accountability, encouragement and practical guidance on habits, training consistency, and professional goals.",
      "It is not psychotherapy, counseling, medical care, physical therapy, dietetics or medical nutrition therapy, financial, tax or legal advice, or an emergency service. Your mentor does not diagnose or treat any condition, and nothing in the app is a medical or psychological assessment.",
      "If you are in crisis, call or text 988 (Suicide & Crisis Lifeline, US) or call 911. Do not use in-app messaging or the group chat for urgent help: they are not monitored around the clock.",
    ] },
    { id: "health", heading: "4. Your health and training", body: [
      "Check with a qualified health professional before starting or changing an exercise or nutrition routine, especially if you have an injury or medical condition, take medication, or are pregnant. Stop and seek care if something hurts or feels wrong.",
      "Physical training carries a risk of injury. You choose how hard to train, and you take part voluntarily and at your own risk, to the extent the law allows.",
    ] },
    { id: "account", heading: "5. Your account", body: [
      "Keep your login details private and tell us promptly if you think someone else has used your account. You are responsible for activity on your account. Administrator accounts must use two-step verification.",
      "Give us accurate information. We may suspend an account that is used to harm others, break these Terms, or attempt to access data that isn't yours.",
    ] },
    { id: "payments", heading: "6. Prices and payments", body: [
      "Prices and payment options are shown before you pay. The eight-week Private Mentorship is currently offered paid in full, in two monthly payments, or in eight weekly payments. Installment plans cost more in total than paying in full.",
      "Prices don't include sales tax. Where tax applies to you, it is calculated from your billing address and shown at checkout before you pay, and added to each installment.",
      "Payments are processed by Stripe. BUILT DAILY never sees or stores your full card number. By choosing an installment plan you authorize us to charge your payment method on the schedule shown at checkout. Installment plans stop automatically after the agreed number of payments.",
      "If a payment fails we will let you know and may pause coaching until it is resolved. Promotional prices apply only as stated in the offer.",
    ] },
    // Refund terms approved by Corey on 2026-12-15 (business decision); wording still pending attorney review.
    { id: "refunds", heading: "7. Cancellations and refunds", body: [
      [
        "Change of mind: if you cancel within 7 days of your first payment and before your first mentorship session, you get a full refund.",
        "Ending early: either of us may end the mentorship at any time with written notice (a message in the app is enough). We then stop all future installment charges. If you paid ahead for program weeks that haven't started yet, we refund those weeks, pro-rated by week. Weeks already started are not refunded.",
        "If we end the mentorship for any reason other than a breach of these Terms, we refund every program week that hasn't started.",
        "Refunds go back to the original payment method, usually within 5–10 business days of approval.",
      ],
      "These terms don't limit any rights you have under applicable consumer protection law.",
    ] },
    { id: "sessions", heading: "8. Sessions and scheduling", body: [
      "Mentorship sessions take place by video (Zoom or Google Meet) at a time agreed during onboarding. Sessions are never recorded.",
      "Please give at least 24 hours' notice to reschedule. A session missed without notice may not be made up. If your mentor needs to reschedule, the session will be moved, not lost.",
      "Mentors reply to messages during their working hours and are unavailable on their published days off. There is no expectation of replies outside those hours.",
    ] },
    { id: "community", heading: "9. The group chat (Built Daily Chat)", body: [
      "Joining the group chat is optional. Everything you post there (messages, photos and reactions) is visible to every member and to BUILT DAILY mentors, under the display name you choose.",
      [
        "Be encouraging and respectful. No harassment, hate, threats, sexual content, or bullying.",
        "Only post photos you have the right to share, and never post photos of other people without their permission.",
        "Don't share anyone else's private information, including what another member tells you in the chat.",
        "No selling, advertising, recruiting, or spam.",
        "Don't give medical, psychological, legal, or financial advice to other members.",
      ],
      "Mentors may remove any message, mute members, or remove members who break these rules. You can report a message from the chat and delete your own messages at any time.",
    ] },
    { id: "content", heading: "10. Your content", body: [
      "You own what you write, log, and upload. You give BUILT DAILY a limited permission to store, display, and process that content only to provide the service to you (for example, showing your check-ins to your mentor or your chat posts to other members). We don't use your content for advertising and we never post it publicly without your separate written permission.",
    ] },
    { id: "acceptable", heading: "11. Acceptable use", body: [
      "Don't try to access other people's data, interfere with the app's security, scrape or overload the service, upload malicious files, or use the service for anything unlawful.",
    ] },
    { id: "ip", heading: "12. BUILT DAILY materials", body: [
      "Program materials, lessons, templates, the BUILT DAILY name, logo, and the app itself belong to BUILT DAILY. You may use them for your own personal development while enrolled and keep copies for personal use, but not resell, republish, or use them to coach others.",
    ] },
    { id: "results", heading: "13. No guaranteed results", body: [
      "Coaching supports your own effort. We don't promise any specific fitness, financial, professional, or personal outcome. Examples of other clients' progress are not a prediction of yours.",
    ] },
    { id: "disclaimers", heading: "14. Disclaimers and limits of liability", body: [
      "To the extent the law allows, the service is provided \"as is\". We work to keep the app available and secure, but we can't promise it will always be uninterrupted or error-free.",
      "To the extent the law allows, BUILT DAILY is not liable for indirect or consequential losses, and our total liability for any claim relating to the service is limited to the amount you paid us in the 12 months before the claim. Nothing in these Terms excludes liability that cannot be excluded by law.",
    ] },
    { id: "ending", heading: "15. Closing your account", body: [
      "You can ask us to close your account and delete your data at any time (see the Privacy Policy). We may keep payment records we're required to keep for tax and accounting.",
    ] },
    { id: "law", heading: "16. Governing law and disputes", body: [
      "These Terms are governed by the laws of the State of Washington. Before filing any claim, please contact us so we can try to resolve it informally. Any court case will be heard in the state or federal courts located in Washington State, unless the law requires otherwise.",
    ] },
    { id: "changes", heading: "17. Changes to these Terms", body: [
      "We may update these Terms. If a change materially affects you, we'll tell you in the app or by email before it takes effect. Changes never apply retroactively to a program you've already paid for.",
    ] },
    { id: "contact", heading: "18. Contact", body: [CONTACT_LINE] },
  ],
};

export const PRIVACY: LegalDoc = {
  slug: "privacy",
  title: "Privacy Policy",
  summary: "What we collect, why, who can see it, and how to see, change or delete it. In short: we collect what coaching needs, we never sell it, and you stay in control.",
  sections: [
    { id: "scope", heading: "1. Scope", body: [
      "This policy covers the BUILT DAILY website and app. Washington residents (and anyone whose consumer health data we process in Washington) should also read our Consumer Health Data Privacy Policy, which adds detail and rights for health-related information.",
    ] },
    { id: "collect", heading: "2. What we collect", body: [
      [
        "Contact and account details: name, email, phone, time zone, login information.",
        "Application and onboarding answers: occupation, schedule, reasons for joining, goals, family responsibilities you choose to share, and fitness readiness answers, including any limitations you report.",
        "Coaching records: commitments and completions, check-ins and reflections, goals and milestones, self-assessment ratings, session notes, and messages with your mentor.",
        "Optional tracking you switch on: training logs, nutrition and hydration habits, sleep, energy, body weight and measurements, and progress photos.",
        "Group chat content if you join: your display name, messages, photos, and reactions.",
        "Payment records: amounts, dates, plan, and status. Card details are collected and stored by Stripe, not by us.",
        "Website messages: what you send through the contact form.",
        "Technical data needed to run the service securely: login session cookies, IP address for rate limiting and security, and error logs (which never contain message text, check-ins, photos, assessment scores, or payment details).",
      ],
    ] },
    { id: "use", heading: "3. How we use it", body: [
      "Only to provide and run your mentorship: tracking progress, preparing sessions, scheduling, reminders, billing, answering your questions, keeping the service secure, and meeting legal obligations.",
      "We do not sell personal information, use it for targeted advertising, or build profiles about you for anyone else. The app does not infer mental-health conditions or calculate risk scores.",
    ] },
    { id: "see", heading: "4. Who can see your information", body: [
      [
        "You.",
        "Your assigned mentor, for clients they coach.",
        "The founder, as administrator, to run the business (for example, payments and support).",
        "Other group chat members see only what you post in the chat, under your display name. They never see your profile, goals, check-ins, or any other record.",
      ],
      "Private mentor notes are visible only to coaches. Other clients can never see your records; this is enforced both in the app and in the database itself.",
    ] },
    { id: "providers", heading: "5. Service providers", body: [
      "We use a small number of providers who process data for us under contract and only on our instructions:",
      [
        "Supabase: database, login, and private file storage.",
        "Vercel: website and app hosting.",
        "Stripe: payment processing.",
        "Email delivery provider (for example, Resend or Supabase's email service): account and reminder emails.",
        "AI provider (Anthropic): helps your mentor draft plans and summaries from the minimum data needed. Every AI draft is reviewed by your mentor, and nothing is sent to you automatically. Under its commercial terms, it doesn't use your data to train its models.",
      ],
      "We may also disclose information when required by law, to protect someone's safety in an emergency, or as part of a sale or reorganization of the business, in which case this policy continues to apply.",
    ] },
    { id: "cookies", heading: "6. Cookies", body: [
      "We use only the cookies needed to keep you signed in and secure. We don't use advertising or cross-site tracking cookies.",
    ] },
    { id: "choices", heading: "7. Your choices and rights", body: [
      [
        "See and download a copy of your information.",
        "Correct information that is wrong.",
        "Delete your account and information.",
        "Turn off optional features (body weight, measurements, photos, nutrition tracking, faith commitments) at any time.",
        "Withdraw a consent you gave, including AI-assisted planning: tell your mentor and we'll stop.",
        "Leave the group chat or delete your own messages.",
      ],
      "To make a request, use the Contact page and choose \"My data or privacy rights\". We'll confirm your identity, then respond within 45 days. We won't treat you differently for using your rights.",
    ] },
    { id: "retention", heading: "8. How long we keep it", body: [
      "We keep coaching records while you're a client and for a limited time after, so you can return or ask for your history. When you ask us to delete your account, we delete your coaching records and files, except records the law requires us to keep (such as payment and tax records), which we keep only as long as required.",
    ] },
    { id: "security", heading: "9. Security", body: [
      "Access is restricted by role and enforced in the database. Photos are stored privately and only shown to people allowed to see them; location data is removed from group chat photos before they are stored. Administrator accounts require two-step verification. No system is perfectly secure, so please use a strong, unique password and tell us if you notice anything unusual.",
    ] },
    { id: "children", heading: "10. Children", body: [
      "BUILT DAILY is for adults. We don't knowingly collect information from anyone under 18.",
    ] },
    { id: "changes", heading: "11. Changes", body: [
      "If we change this policy in a way that matters, we'll tell you in the app or by email before the change takes effect, and ask for your consent where the law requires it.",
    ] },
    { id: "contact", heading: "12. Contact", body: [CONTACT_LINE] },
  ],
};

export const HEALTH_DATA: LegalDoc = {
  slug: "consumer-health-data",
  title: "Consumer Health Data Privacy Policy",
  summary: "How BUILT DAILY handles health-related information, including your rights under Washington's My Health My Data Act.",
  sections: [
    { id: "what", heading: "1. What counts as consumer health data here", body: [
      "Some information you share for coaching can relate to your physical or mental health. At BUILT DAILY that may include:",
      [
        "Fitness readiness answers, including injuries or limitations you report.",
        "Training logs, activity, and workouts.",
        "Nutrition, hydration, sleep, and energy habits.",
        "Body weight, body measurements, and progress photos (all optional).",
        "Self-assessment ratings, such as satisfaction with mental well-being or physical fitness (a non-clinical coaching self-assessment).",
        "Reflections, check-ins, goals, and messages, where you choose to mention health.",
      ],
    ] },
    { id: "why", heading: "2. Why we collect it", body: [
      "Only to provide the coaching you asked for: planning appropriate commitments, tracking progress you choose to track, preparing sessions, and showing you your own history. We do not use it for advertising, sell it, or use it to make medical or psychological judgments.",
    ] },
    { id: "sources", heading: "3. Where it comes from", body: [
      "Directly from you, through the application, onboarding, and what you log or send in the app; and from your mentor's notes about your sessions.",
    ] },
    { id: "consent", heading: "4. Your consent", body: [
      "We ask for your consent before collecting consumer health data, at application and onboarding, including AI-assisted planning, and separately for optional features such as body measurements and progress photos. You can withdraw consent at any time; we'll stop collecting that data, and you can ask us to delete what we hold.",
    ] },
    { id: "sharing", heading: "5. Who we share it with", body: [
      "We share consumer health data only as needed to provide the service:",
      [
        "Your assigned mentor and the founder (administrator).",
        "Our processors, under contract and on our instructions: Supabase (database and storage), Vercel (hosting), and an email delivery provider. Stripe receives payment information but not your coaching or health data.",
        "An AI provider (Anthropic), to help your mentor draft plans and summaries, using the minimum data needed.",
        "Other group chat members see only what you choose to post in the chat.",
      ],
      "We have no affiliates that receive consumer health data. We do not sell consumer health data.",
    ] },
    { id: "rights", heading: "6. Your rights", body: [
      [
        "Confirm whether we collect, share, or sell your consumer health data.",
        "Access that data, including a list of the third parties and affiliates we've shared it with and how to contact them.",
        "Withdraw your consent to our collection and sharing.",
        "Have that data deleted, including from our processors.",
      ],
      "To use these rights, go to the Contact page and choose \"My data or privacy rights\" (clients can also ask their mentor in the app). We'll verify your identity and respond within 45 days, or tell you if we need up to 45 more days and why. Requests are free, up to twice a year.",
    ] },
    { id: "appeal", heading: "7. Appeals", body: [
      "If we decline your request, you can appeal by replying to our decision or sending a new message through the Contact page with \"Appeal\" in it. We'll respond in writing within 45 days, explaining what we did and why. If you're not satisfied, you can contact the Washington State Attorney General at atg.wa.gov/file-complaint.",
    ] },
    { id: "contact", heading: "8. Contact", body: [CONTACT_LINE] },
  ],
};
