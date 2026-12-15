import type { Metadata } from "next";
import { EnrollCta, PageIntro } from "@/components/marketing/site-chrome";

export const metadata: Metadata = {
  title: "Our Philosophy",
  description: "Structure over motivation, consistency over intensity, and a human mentor who knows exactly where you stand.",
};

const PRINCIPLES = [
  { n: "01", title: "Structure beats motivation", body: "Motivation comes and goes. A clear plan for today (what you'll do, when, and who's checking) keeps working on the days you don't feel like it." },
  { n: "02", title: "Consistency over intensity", body: "Three workouts you actually do beat six you skip. We set commitments you can keep, then raise the standard as you prove you can." },
  { n: "03", title: "Missed days are information", body: "No streaks to break, no shame. If you miss, we look at why and adjust the plan. Progress is measured on what was actually scheduled, with rest days respected." },
  { n: "04", title: "The whole person", body: "Mind, body and purpose move together. A stronger body gives you energy for your work; clearer priorities give you time to train." },
  { n: "05", title: "Built around real life", body: "Your family and your business come first. The program fits your calendar, your working hours and your days off, including faith and family time." },
  { n: "06", title: "A human mentor, every week", body: "Technology handles the reminders and the record-keeping. The coaching (the questions, the honesty, the encouragement) comes from a person who knows you." },
];

export default function PhilosophyPage() {
  return (
    <div>
      <PageIntro eyebrow="Our philosophy" title="Automate the administration. Personalize the mentorship.">
        <p>Six principles behind every BUILT DAILY program.</p>
      </PageIntro>
      <ol className="mt-14 grid gap-4 md:grid-cols-2">
        {PRINCIPLES.map((p) => (
          <li key={p.n} className="rounded-2xl border border-line bg-card p-7">
            <span className="display text-sm text-gold">{p.n}</span>
            <h2 className="display mt-3 text-xl">{p.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">{p.body}</p>
          </li>
        ))}
      </ol>
      <p className="mt-12 max-w-2xl text-sm leading-relaxed text-subtle">
        BUILT DAILY is non-clinical coaching and personal development. It does not diagnose, treat or replace care from a qualified
        health or mental-health professional.
      </p>
      <EnrollCta />
    </div>
  );
}
