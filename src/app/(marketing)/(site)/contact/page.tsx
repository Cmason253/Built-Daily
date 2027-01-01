import type { Metadata } from "next";
import { ContactForm } from "@/components/marketing/contact-form";
import { PageIntro } from "@/components/marketing/site-chrome";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/domain/contact";

export const metadata: Metadata = { title: "Contact", description: "Questions about BUILT DAILY mentorship, enrollment, billing or your data. Send a message." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const initialTopic = topic && topic in CONTACT_TOPICS ? (topic as ContactTopic) : undefined;
  return (
    <div className="grid gap-12 md:grid-cols-[0.9fr_1.1fr]">
      <div>
        <PageIntro eyebrow="Contact" title="Let's talk.">
          <p>Questions about the mentorship, enrolling, a payment, or your data. Send a message and you&apos;ll hear back from our team.</p>
        </PageIntro>
        <dl className="mt-10 space-y-5 text-sm">
          <div><dt className="eyebrow">Replies</dt><dd className="mt-1 text-muted">Within 1–2 business days, Monday to Friday. No replies on Saturdays.</dd></div>
          <div><dt className="eyebrow">Already a client?</dt><dd className="mt-1 text-muted">Message your mentor in the app; it&apos;s faster.</dd></div>
          <div><dt className="eyebrow">Privacy requests</dt><dd className="mt-1 text-muted">Choose &ldquo;My data or privacy rights&rdquo; to see, correct, export or delete your information, or to appeal a decision.</dd></div>
        </dl>
        <p className="mt-10 rounded-xl border border-line bg-surface/60 p-4 text-xs leading-relaxed text-subtle">
          This form isn&apos;t monitored around the clock. In a crisis, call or text <strong className="text-muted">988</strong> (Suicide &amp; Crisis Lifeline, US)
          or call <strong className="text-muted">911</strong>.
        </p>
      </div>
      <ContactForm initialTopic={initialTopic} />
    </div>
  );
}
