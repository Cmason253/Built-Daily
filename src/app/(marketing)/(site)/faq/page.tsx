import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EnrollCta, PageIntro } from "@/components/marketing/site-chrome";

export const metadata: Metadata = { title: "Frequently Asked Questions", description: "How BUILT DAILY mentorship works: time, schedule, training, pricing, privacy and more." };

const FAQ: { q: string; a: React.ReactNode }[] = [
  { q: "Who is BUILT DAILY for?", a: "Entrepreneurs, business owners, career-driven professionals and busy parents who want to get stronger mentally, physically and professionally. Private mentorship is open to men and women." },
  { q: "How much time does it take each week?", a: "One 45-minute session a week, plus a few minutes a day to check off commitments and answer a short evening check-in. Your training and daily habits are set to fit your schedule, not the other way round." },
  { q: "When are the sessions?", a: "You choose a recurring weekly time during onboarding from your mentor's available slots. Sessions run over Zoom or Google Meet and are never recorded. Give 24 hours' notice to reschedule." },
  { q: "Do I need a gym?", a: "No. Your training plan is built around what you have access to, whether that's a full gym, a few dumbbells at home, or none." },
  { q: "Is this therapy or medical advice?", a: "No. BUILT DAILY is non-clinical coaching and personal development. It doesn't diagnose or treat anything and isn't an emergency service. If you have an injury or medical condition, check with a qualified professional before changing your training. In a crisis, call or text 988, or call 911." },
  { q: "Will I be put on a diet?", a: "No crash diets. Your mentor can give you a simple meal plan built around your calorie and protein targets, and you check in on protein, water and fruit and vegetables each day. It’s general guidance, not a medical diet, and you can switch off nutrition and weight tracking entirely." },
  { q: "What if I miss a day?", a: "Nothing dramatic. There are no streaks to lose. A missed day is information: we look at why and adjust. Rest days and rescheduled commitments don't count against you." },
  { q: "How fast does my mentor reply to messages?", a: "During working hours, Monday to Friday. Messages aren't monitored around the clock, and there's no expectation of replies on days off or outside working hours." },
  { q: "What does it cost?", a: <>The regular price is <s>$1,600</s>. During launch pricing it&apos;s $800 paid in full, two monthly payments of $420, or eight weekly payments of $110, plus any applicable sales tax. Installments stop automatically after the last payment. <Link href="/mentorship#pricing" className="text-fg underline underline-offset-4">See pricing</Link>.</> },
  { q: "Can I get a refund?", a: <>Yes: a full refund if you cancel within 7 days of paying and before your first session. After that, if you end early we stop future payments and refund any prepaid weeks that haven&apos;t started. <Link href="/terms#refunds" className="text-fg underline underline-offset-4">Full refund terms</Link>.</> },
  { q: "What happens after the eight weeks?", a: "In week eight you build a 90-day plan with your mentor to keep going on your own, and you'll talk through options for continuing mentorship if you want it." },
  { q: "What is Built Daily Chat?", a: "An optional group chat where clients encourage each other and share wins, ideas and photos. You join with a display name; other members never see your goals, check-ins or any other record." },
  { q: "Who sees my information?", a: <>You, your mentor and BUILT DAILY&apos;s administrators. Never other clients. We don&apos;t sell your data or use it for advertising. <Link href="/privacy" className="text-fg underline underline-offset-4">Privacy Policy</Link>.</> },
  { q: "I have a faith practice. Is that part of it?", a: "Only if you want it to be. Faith or spiritual commitments can be added on request, and are never required." },
];

export default function FaqPage() {
  return (
    <div>
      <PageIntro eyebrow="FAQ" title="Questions, answered." />
      <div className="mt-12 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-card">
        {FAQ.map((f) => (
          <details key={f.q} className="group px-6 py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 text-sm leading-relaxed text-muted">{f.a}</div>
          </details>
        ))}
      </div>
      <EnrollCta title="Still have a question?" line="Send a message and you'll hear back during working hours." />
    </div>
  );
}
