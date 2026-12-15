import { Check, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EnrollCta, PageIntro, SitePhoto } from "@/components/marketing/site-chrome";
import { Button } from "@/components/ui/button";
import { MENTORSHIP_PRICING } from "@/lib/content/pricing";

export const metadata: Metadata = {
  title: "Private Mentorship",
  description: "An eight-week, one-to-one mentorship for entrepreneurs, professionals and busy parents. What's included, who it's for, and pricing.",
};

const FOR = [
  "Entrepreneurs and business owners who run everything except their own routine",
  "Career-driven professionals ready for the next level",
  "Busy parents who want to get stronger without stepping back from family",
  "Anyone who knows what to do but wants structure and accountability to do it",
];
const INCLUDED = [
  "Eight weekly 45-minute one-to-one video sessions",
  "A personal plan across mind, body and purpose",
  "Daily commitments and a two-minute evening check-in in the app",
  "Messaging with your mentor during working hours",
  "Goals, milestones and a weekly Big Three for your work",
  "Training and lifestyle tracking you control",
  "Self-assessments at the start, week four and week eight",
  "A 90-day plan to keep going after week eight",
  "Optional access to the BUILT DAILY Crew group chat",
];
const NOT = [
  "Therapy, counseling or crisis support",
  "Medical, physical therapy or diet prescriptions",
  "Financial, tax or legal advice",
  "A 24/7 messaging service",
];

export default function MentorshipPage() {
  return (
    <div>
      <div className="grid items-center gap-10 md:grid-cols-[1.1fr_0.9fr]">
        <PageIntro eyebrow="Private mentorship" title="Eight weeks. One mentor. Your whole life moving forward.">
          <p>A one-to-one program designed to elevate your mindset, physical fitness, discipline and professional life, built around the responsibilities you already carry.</p>
        </PageIntro>
        <SitePhoto src="/photos/run-waterfront.webp" alt="Corey Mason running along the waterfront with his child" className="aspect-[4/3] w-full" position="50% 55%" priority />
      </div>

      <section className="mt-16 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-card p-7">
          <h2 className="display text-xl">Who it&apos;s for</h2>
          <ul className="mt-5 space-y-3 text-sm text-muted">{FOR.map((f) => <li key={f} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-gold" />{f}</li>)}</ul>
        </div>
        <div className="rounded-2xl border border-line bg-card p-7">
          <h2 className="display text-xl">What&apos;s included</h2>
          <ul className="mt-5 space-y-3 text-sm text-muted">{INCLUDED.map((f) => <li key={f} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-gold" />{f}</li>)}</ul>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface/60 p-7">
        <h2 className="display text-xl">What it isn&apos;t</h2>
        <ul className="mt-5 grid gap-3 text-sm text-muted sm:grid-cols-2">{NOT.map((f) => <li key={f} className="flex gap-3"><X className="mt-0.5 size-4 shrink-0 text-subtle" />{f}</li>)}</ul>
        <p className="mt-5 text-xs leading-relaxed text-subtle">BUILT DAILY is non-clinical coaching. In a crisis, call or text 988 (Suicide &amp; Crisis Lifeline, US) or call 911.</p>
      </section>

      <section id="pricing" className="mt-20 text-center">
        <p className="eyebrow">Pricing</p>
        <h2 className="display mt-3 text-2xl md:text-3xl">Choose how you pay. The program is the same.</h2>
        <p className="mt-4 text-sm text-muted">
          <span className="mr-2 inline-block rounded-full border border-gold/40 px-2.5 py-0.5 text-xs text-gold">{MENTORSHIP_PRICING.promoLabel}</span>
          Regularly <s className="text-subtle">{MENTORSHIP_PRICING.regular}</s>, now <span className="text-fg">{MENTORSHIP_PRICING.launch}</span> for a limited time.
        </p>
        <ul className="mx-auto mt-10 grid max-w-3xl gap-4 text-left sm:grid-cols-3">
          {MENTORSHIP_PRICING.plans.map((p) => (
            <li key={p.label} className="rounded-2xl border border-line bg-card p-6">
              <p className="text-sm text-subtle"><s aria-label={`Regularly ${p.regular}`}>{p.regular}</s></p>
              <p className="display text-2xl">{p.price}</p>
              <p className="mt-1 text-sm text-muted">{p.label}</p>
              <p className="mt-4 text-xs text-gold">{p.note}</p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-6 max-w-xl text-xs leading-relaxed text-subtle">
          Prices are before any applicable sales tax, which is shown at checkout. Installments stop automatically after the last payment. Full refund within 7 days if you haven&apos;t had your first session; see the{" "}
          <Link href="/terms#refunds" className="text-muted underline underline-offset-4">refund terms</Link>.
        </p>
        <Button asChild variant="primary" size="lg" className="mt-8"><Link href="/enroll">Enroll now</Link></Button>
      </section>

      <EnrollCta title="Questions first?" line="Read the FAQ or send a message. You'll get a reply from Corey, not a bot." />
    </div>
  );
}
