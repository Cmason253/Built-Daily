import { ArrowRight, Brain, Compass, Dumbbell } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { DEFAULT_PROGRAM_WEEKS } from "@/lib/domain/program";

const PILLARS = [
  { icon: Brain, name: "Mind", line: "Build discipline, resilience and healthy habits." },
  { icon: Dumbbell, name: "Body", line: "Build strength, consistency and physical well-being." },
  { icon: Compass, name: "Purpose", line: "Build your career, business and personal direction." },
];

/** Cinematic photography placeholder — replace with the founder's own photography. */
function PhotoPlaceholder({ label, className }: { label: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[20px] border border-line ${className ?? ""}`} role="img" aria-label={label} data-photo-placeholder>
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_70%_20%,#3a3226_0%,#171513_45%,#0b0b0b_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,#0d0d0d_100%)]" />
      <div className="absolute -right-10 top-10 h-[70%] w-[55%] rounded-full bg-gold/10 blur-3xl" />
      <span className="absolute bottom-4 left-4 text-[0.6rem] uppercase tracking-[0.3em] text-subtle">{label}</span>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="grain min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <Logo />
        <nav className="flex items-center gap-1 text-sm md:gap-4">
          <a href="#method" className="hidden px-2 py-1 text-muted hover:text-fg md:inline">The Method</a>
          <a href="#program" className="hidden px-2 py-1 text-muted hover:text-fg md:inline">The Program</a>
          <Button asChild variant="outline" size="sm"><Link href="/login">Client login</Link></Button>
          <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex"><Link href="/enroll">Enroll</Link></Button>
        </nav>
      </header>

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
              <Button asChild variant="outline" size="lg"><a href="#program">Explore the program <ArrowRight /></a></Button>
            </div>
            <p className="mt-8 font-serif text-xl italic text-gold/90">Better is built daily.</p>
          </div>
          <PhotoPlaceholder label="Founder photography" className="aspect-[4/5] w-full" />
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
              <PhotoPlaceholder label="Training photography" className="mt-8 hidden aspect-[4/3] md:block" />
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
            <ul className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-3">
              <li className="rounded-xl border border-line bg-card p-4"><p className="display text-lg">$2,000</p><p className="mt-1 text-xs text-muted">Paid in full</p></li>
              <li className="rounded-xl border border-line bg-card p-4"><p className="display text-lg">2 × $1,050</p><p className="mt-1 text-xs text-muted">Monthly</p></li>
              <li className="rounded-xl border border-line bg-card p-4"><p className="display text-lg">8 × $275</p><p className="mt-1 text-xs text-muted">Weekly</p></li>
            </ul>
            <Button asChild variant="primary" size="lg" className="mt-9"><Link href="/enroll">Enroll now <ArrowRight /></Link></Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 py-10 text-xs leading-relaxed text-subtle md:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row">
          <Logo showTagline />
          <p className="max-w-xl md:text-right">
            BUILT DAILY provides non-clinical coaching and personal development. It is not psychotherapy, medical treatment, or an emergency service.
            In a crisis, call or text <strong className="text-muted">988</strong> (Suicide &amp; Crisis Lifeline, US) or call <strong className="text-muted">911</strong>.
          </p>
        </div>
        <p className="mt-8">© {new Date().getFullYear()} BUILT DAILY</p>
      </footer>
    </div>
  );
}
