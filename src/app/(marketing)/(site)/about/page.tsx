import type { Metadata } from "next";
import { EnrollCta, PageIntro, SitePhoto } from "@/components/marketing/site-chrome";

export const metadata: Metadata = {
  title: "About Corey Mason",
  description: "Corey Mason founded BUILT DAILY to give ambitious people the structure, accountability and mentorship to grow in mind, body and purpose.",
};

const BELIEFS = [
  { title: "Discipline is built, not found", body: "Nobody wakes up disciplined. It's built one kept promise at a time, and the system around you decides how many of those promises you keep." },
  { title: "Your life is the program", body: "Your business, your career and your family aren't obstacles to working on yourself. The plan fits around them, not the other way round." },
  { title: "Honest beats perfect", body: "A missed day is information, not failure. What matters is what you do next, and having someone in your corner who tells you the truth." },
];

export default function AboutPage() {
  return (
    <div>
      <div className="grid items-center gap-10 md:grid-cols-[1.1fr_0.9fr]">
        <PageIntro eyebrow="About the founder" title="Corey Mason">
          <p>Entrepreneur. Operator. Founder of BUILT DAILY.</p>
        </PageIntro>
        <SitePhoto src="/photos/training-press.webp" alt="Corey Mason training" className="aspect-[4/5] w-full" position="50% 40%" priority />
      </div>

      <div className="mt-16 grid gap-12 md:grid-cols-[0.8fr_1.2fr]">
        <p className="font-serif text-2xl italic leading-snug text-gold/90 md:text-3xl">&ldquo;Better is built daily.&rdquo;</p>
        <div className="space-y-5 text-base leading-relaxed text-muted">
          <p>
            Corey Mason owns and runs a fast-growing, locally owned company in Washington State. He knows what it takes to lead a business,
            make payroll, close the deal and still show up for the people at home, because that is his every day.
          </p>
          <p>
            He also knows how easy it is to let your own health, habits and direction slide while you&apos;re busy building everything else.
            The fix was never more motivation. It was structure, a few non-negotiable daily commitments, and someone who held him to them.
          </p>
          <p>
            BUILT DAILY is that system, offered one-to-one. It&apos;s built for entrepreneurs, business owners, career-driven professionals and busy
            parents who want to get stronger mentally, physically and professionally without stepping back from the responsibilities they already carry.
          </p>
          <p className="text-fg">Corey keeps the mentorship small on purpose, so every client gets his real attention.</p>
        </div>
      </div>

      <section className="mt-20">
        <p className="eyebrow">What Corey believes</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {BELIEFS.map((b) => (
            <div key={b.title} className="rounded-2xl border border-line bg-card p-7">
              <h2 className="display text-lg">{b.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{b.body}</p>
            </div>
          ))}
        </div>
      </section>

      <EnrollCta title="Work with Corey" />
    </div>
  );
}
