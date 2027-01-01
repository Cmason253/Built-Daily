import type { Metadata } from "next";
import { ApplyForm } from "@/components/marketing/apply-form";
import { PageIntro } from "@/components/marketing/site-chrome";
import { isPreferredCoach } from "@/lib/domain/application";

export const metadata: Metadata = {
  title: "Apply for mentorship",
  description: "Not ready to enroll yet? Tell us a little about you and a coach will call you to talk through the eight-week mentorship.",
};

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ coach?: string | string[] }> }) {
  const { coach } = await searchParams;
  return (
    <div className="grid gap-12 md:grid-cols-[0.9fr_1.1fr]">
      <div>
        <PageIntro eyebrow="Apply" title="Talk to a coach first.">
          <p>Not ready to enroll yet? Answer a few questions and a BUILT DAILY coach will call you to talk through your goals and whether the mentorship is the right fit. No payment, no pressure.</p>
        </PageIntro>
        <dl className="mt-10 space-y-5 text-sm">
          <div><dt className="eyebrow">What happens next</dt><dd className="mt-1 text-muted">A short call at the time you choose, usually within 1–2 business days, Monday to Friday.</dd></div>
          <div><dt className="eyebrow">Already decided?</dt><dd className="mt-1 text-muted">You can <a href="/enroll" className="text-gold underline-offset-4 hover:underline">enroll now</a> and start the following Monday.</dd></div>
        </dl>
        <p className="mt-10 rounded-xl border border-line bg-surface/60 p-4 text-xs leading-relaxed text-subtle">
          This form isn&apos;t monitored around the clock. In a crisis, call or text <strong className="text-muted">988</strong> (Suicide &amp; Crisis Lifeline, US)
          or call <strong className="text-muted">911</strong>.
        </p>
      </div>
      <ApplyForm defaultCoach={isPreferredCoach(coach) ? coach : ""} />
    </div>
  );
}
