import { ArrowRight, Brain, Compass, Dumbbell } from "lucide-react";
import Link from "next/link";
import { SiteFooter, SiteHeader, SitePhoto } from "@/components/marketing/site-chrome";
import { Button } from "@/components/ui/button";
import { DEFAULT_PROGRAM_WEEKS } from "@/lib/domain/program";
import { MENTORSHIP_PRICING } from "@/lib/content/pricing";

const PILLARS = [
  { icon: Brain, name: "Mind", line: "Build discipline, resilience and healthy habits." },
  { icon: Dumbbell, name: "Body", line: "Build strength, consistency and physical well-being." },
  { icon: Compass, name: "Purpose", line: "Build your career, business and personal direction." },
];

export default function HomePage() {
  return (
    <div className="grain min-h-dvh">
      <SiteHeader />

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-10 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pt-20">
          <div className="animate-fade-up">
            <p className="eyebrow !text-gold">Private mentorship · Founded by Corey Mason</p>
            <h1 className="display mt-5 text-[2.6rem] leading-[1.02] md:text-[4.1rem]">BECOME THE PERSON YOU&apos;RE CAPABLE OF BEING.</h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted md:text-lg">
              An exclusive eight-week private mentorship designed to elevate your mindset, physical fitness, discipline and professional life.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="primary" size="lg"><Link href="/enroll">Enroll now</Link></Button>
              <Button asChild variant="outline" size="lg"><Link href="/method">Explore the program <ArrowRight /></Link></Button>
            </div>
            <p className="mt-8 font-serif text-xl italic text-gold/90">Better is built daily.</p>
          </div>
          <SitePhoto src="/photos/founder-gym-bw.webp" alt="Corey Mason in the gym, black and white" className="aspect-[4/5] w-full" position="50% 25%" priority />
        </section>

        <section id="method" className="border-y border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8">
            <p className="eyebrow">The BUILT DAILY Method</p>
            <h2 className="display mt-3 text-3xl md:text-4xl">MIND. BODY. PURPOSE.</h2>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {PILLARS.map(({ icon: Icon, name, line }) => (
                <div key={name} className="rounded-2xl border border-line bg-card p-7">
                  <Icon className="size-5 text-gold" />
                  <h3 className="display mt-6 text-xl tracking-[0.12em] uppercase">{name}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{line}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="program" className="mx-auto max-w-6xl px-5 py-20 md:px-8">
          <div className="grid gap-10 md:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow">Eight-week private mentorship</p>
              <h2 className="display mt-3 text-3xl md:text-4xl">Structure. Accountability. Results you can see.</h2>
              <p className="mt-5 text-sm leading-relaxed text-muted">
                Weekly 45-minute one-on-one sessions, daily commitments across all three pillars, and a mentor who knows exactly where you stand.
              </p>
              <SitePhoto src="/photos/training-press.webp" alt="Corey Mason training on a seated press" className="mt-8 hidden aspect-[4/5] md:block" position="50% 40%" />
            </div>
            <ol className="grid gap-3 sm:grid-cols-2">
              {DEFAULT_PROGRAM_WEEKS.map((w) => (
                <li key={w.weekNumber} className="rounded-xl border border-line bg-card p-5">
                  <span className="eyebrow !text-gold">Week {w.weekNumber}</span>
                  <p className="display mt-2">{w.title}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{w.focusAreas.slice(0, 3).join(" · ")}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="enroll" className="border-t border-line bg-surface/60">
          <div className="mx-auto max-w-3xl px-5 py-20 text-center md:px-8">
            <p className="eyebrow">Start here</p>
            <h2 className="display mt-3 text-3xl md:text-4xl">Enroll in the eight-week mentorship</h2>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-muted">
              Fill out a short application, choose how to pay, and your program is ready the same day. Your first week starts the following Monday.
            </p>
            <p className="mt-6 text-sm text-muted">
              <span className="mr-2 inline-block rounded-full border border-gold/40 px-2.5 py-0.5 text-xs text-gold">{MENTORSHIP_PRICING.promoLabel}</span>
              Regularly <s className="text-subtle">{MENTORSHIP_PRICING.regular}</s>, now <span className="text-fg">{MENTORSHIP_PRICING.launch}</span>
            </p>
            <ul className="mx-auto mt-6 grid max-w-xl gap-3 text-left sm:grid-cols-3">
              {MENTORSHIP_PRICING.plans.map((p) => (
                <li key={p.label} className="rounded-xl border border-line bg-card p-4">
                  <p className="text-xs text-subtle"><s aria-label={`Regularly ${p.regular}`}>{p.regular}</s></p>
                  <p className="display text-lg">{p.price}</p>
                  <p className="mt-1 text-xs text-muted">{p.short}</p>
                </li>
              ))}
            </ul>
            <Button asChild variant="primary" size="lg" className="mt-9"><Link href="/enroll">Enroll now <ArrowRight /></Link></Button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
