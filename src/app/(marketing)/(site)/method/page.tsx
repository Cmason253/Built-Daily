import { Brain, Compass, Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { EnrollCta, PageIntro } from "@/components/marketing/site-chrome";
import { PROGRAM_OUTCOMES } from "@/lib/content/outcomes";

export const metadata: Metadata = {
  title: "The BUILT DAILY Method",
  description: "Three pillars, a simple daily rhythm, a weekly 45-minute session and an eight-week arc: how BUILT DAILY works.",
};

const PILLARS = [
  { icon: Brain, name: "Mind", line: "Build discipline, resilience and healthy habits.", examples: ["Morning routine", "Journaling and reflection", "Reading", "Personal development exercises"] },
  { icon: Dumbbell, name: "Body", line: "Build strength, consistency and physical well-being.", examples: ["Scheduled training", "Daily movement", "Hydration and general nutrition habits", "Sleep and recovery"] },
  { icon: Compass, name: "Purpose", line: "Build your career, business and personal direction.", examples: ["Your most important task", "Weekly Big Three", "Family commitments", "Evening preparation"] },
];

const DAY = [
  { time: "Morning", body: "Open the app and see today's commitments across all three pillars. Only what's scheduled for today, nothing else." },
  { time: "During the day", body: "Check things off as you go. Rest days and rescheduled commitments don't count against you." },
  { time: "Evening", body: "A two-minute check-in: what went well, what challenged you, and your one focus for tomorrow. Ask for a check-in from your mentor if you want one." },
];

const SESSION = [
  { min: "5", title: "Personal check-in" },
  { min: "10", title: "Accountability review" },
  { min: "10", title: "Fitness and lifestyle" },
  { min: "10", title: "Professional development" },
  { min: "10", title: "Upcoming priorities" },
];

export default function MethodPage() {
  return (
    <div>
      <PageIntro eyebrow="The BUILT DAILY Method" title="MIND. BODY. PURPOSE.">
        <p>A simple system you run every day, a mentor you meet every week, and a clear arc over eight weeks.</p>
      </PageIntro>

      <section className="mt-14 grid gap-4 md:grid-cols-3">
        {PILLARS.map(({ icon: Icon, name, line, examples }) => (
          <div key={name} className="rounded-2xl border border-line bg-card p-7">
            <Icon className="size-5 text-gold" />
            <h2 className="display mt-6 text-xl uppercase tracking-[0.12em]">{name}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">{line}</p>
            <ul className="mt-5 space-y-1.5 text-xs text-subtle">{examples.map((e) => <li key={e}>· {e}</li>)}</ul>
          </div>
        ))}
      </section>
      <p className="mt-4 text-xs text-subtle">Every commitment is set individually with your mentor. Faith and spiritual commitments are available if you ask for them, never required.</p>

      <section className="mt-20 grid gap-10 md:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow">Every day</p>
          <h2 className="display mt-3 text-2xl md:text-3xl">A rhythm that takes minutes, not hours.</h2>
        </div>
        <ol className="space-y-3">
          {DAY.map((d) => (
            <li key={d.time} className="rounded-xl border border-line bg-card p-5">
              <p className="display text-gold">{d.time}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{d.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20 grid gap-10 md:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow">Every week</p>
          <h2 className="display mt-3 text-2xl md:text-3xl">One 45-minute session with your mentor.</h2>
          <p className="mt-4 text-sm leading-relaxed text-muted">Over Zoom or Google Meet. Your mentor has already reviewed your week before the call, so the time goes on what matters. Sessions are never recorded.</p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-5">
          {SESSION.map((s) => (
            <li key={s.title} className="rounded-xl border border-line bg-card p-4">
              <p className="display text-2xl text-gold">{s.min}<span className="text-xs text-muted"> min</span></p>
              <p className="mt-2 text-xs leading-relaxed text-muted">{s.title}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20">
        <p className="eyebrow">Eight weeks</p>
        <h2 className="display mt-3 text-2xl md:text-3xl">What you build in eight weeks.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          A short self-assessment at the start, at week four and at week eight shows you, in your own ratings, how far you&apos;ve come.
          Every week is customized to you, and your full eight-week plan opens when you enroll.
        </p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PROGRAM_OUTCOMES.map((o) => (
            <li key={o.title} className="rounded-xl border border-line bg-card p-5">
              <span className="eyebrow !text-gold">{o.pillar}</span>
              <p className="display mt-2">{o.title}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">{o.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <EnrollCta />
    </div>
  );
}
