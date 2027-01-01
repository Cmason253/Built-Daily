import type { Metadata } from "next";
import Link from "next/link";
import { EnrollCta, FadeHero, PageIntro, SitePhoto } from "@/components/marketing/site-chrome";
import { Button } from "@/components/ui/button";
import type { PreferredCoach } from "@/lib/domain/application";

export const metadata: Metadata = {
  title: "Meet the coaches",
  description: "Every BUILT DAILY client works one-to-one with a real mentor. Meet the coaches behind the eight-week private mentorship.",
};

interface Coach {
  slug: PreferredCoach;
  name: string;
  first: string;
  focus: string;
  photo: { src: string; alt: string; position: string; mono?: boolean };
  bio: string[];
  background: string[];
  quote: string;
  instagram: string;
}

/** Public coach profiles. Only facts each coach has approved go here. */
const COACHES: Coach[] = [
  {
    slug: "ike",
    name: "Ike Ohanson",
    first: "Ike",
    focus: "Leadership, discipline and athletic performance",
    photo: { src: "/photos/ike-curl.webp", alt: "Ike Ohanson training with a curl bar", position: "50% 30%" },
    bio: [
      "Ike knows what it takes to compete. He played semi-pro basketball, still coaches youth basketball, and has spent more than seven years as a personal trainer, helping people build strength, conditioning and the habits that make them stick.",
      "Off the court, he's a senior leader in the insurance industry, where he manages people, results and pressure every day. At home, he's a husband and a father of two. He knows how hard it is to protect your own health and growth when everyone is counting on you, and he knows it can be done.",
      "Ike coaches the whole person: mind, body and leadership. His clients get honest accountability, training that fits a real schedule, and someone in their corner who has lived it.",
    ],
    background: ["Former semi-pro basketball player", "Youth basketball coach", "7+ years as a personal trainer", "Senior management, insurance industry", "Husband and father of two"],
    quote: "Built by discipline. Driven by purpose.",
    instagram: "kingomeni747",
  },
  {
    slug: "corey",
    name: "Corey Mason",
    first: "Corey",
    focus: "Business owners, strength and daily structure",
    photo: { src: "/photos/training-press.webp", alt: "Corey Mason training on a seated press", position: "50% 35%", mono: true },
    bio: [
      "Corey owns and runs a fast-growing business in the oil and gas industry in Washington State. He knows what it takes to lead a business, make payroll and still show up for the people at home.",
      "Before business, he competed in sports at a professional level and spent seven years as a certified personal trainer. He's a father of four, and he built BUILT DAILY around what worked for him: a few non-negotiable daily commitments and someone who holds you to them.",
    ],
    background: ["Competed in sports at a professional level", "7 years as a certified personal trainer", "Business owner, oil and gas industry", "Father of four"],
    quote: "Better is built daily.",
    instagram: "_cmase_",
  },
];

export default function CoachesPage() {
  return (
    <div>
      <FadeHero src="/photos/ike-deadlift.webp" alt="A BUILT DAILY coach finishing a deadlift" position="75% 35%">
        <PageIntro eyebrow="The team" title="Meet the coaches">
          <p>Every BUILT DAILY client works one-to-one with a real mentor: no bots, no group calls. Here&apos;s who you&apos;d be working with.</p>
        </PageIntro>
      </FadeHero>

      <div className="mt-16 space-y-20">
        {COACHES.map((c, i) => (
          <section key={c.name} aria-labelledby={`coach-${i}`} className="grid items-start gap-8 md:grid-cols-2 md:gap-14">
            <SitePhoto src={c.photo.src} alt={c.photo.alt} position={c.photo.position} className={`aspect-[4/5] w-full ${i % 2 ? "md:order-2" : ""} ${c.photo.mono ? "grayscale" : ""}`} />
            <div>
              <p className="eyebrow !text-gold">{c.focus}</p>
              <h2 id={`coach-${i}`} className="display mt-3 text-3xl md:text-4xl">{c.name.toUpperCase()}</h2>
              <a href={`https://www.instagram.com/${c.instagram}/`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-gold hover:text-gold-strong" aria-label={`${c.first} on Instagram (opens in a new tab)`}>
                <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
                @{c.instagram}
              </a>
              <div className="mt-5 space-y-4 text-base leading-relaxed text-muted">
                {c.bio.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
              </div>
              <ul className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
                {c.background.map((b) => (
                  <li key={b} className="flex gap-2 border-t border-line pt-2 text-fg"><span aria-hidden className="text-gold">—</span>{b}</li>
                ))}
              </ul>
              <p className="mt-6 font-serif text-xl italic text-gold/90">&ldquo;{c.quote}&rdquo;</p>
              <Button asChild variant="outline" size="lg" className="mt-6"><Link href={`/apply?coach=${c.slug}`}>Apply to work with {c.first}</Link></Button>
            </div>
          </section>
        ))}
      </div>

      <EnrollCta title="Ready to start?" line="Apply, tell us about your goals, and we'll pair you with the coach who fits you best." />
    </div>
  );
}
