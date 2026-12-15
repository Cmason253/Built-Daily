import { Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const SITE_NAV = [
  { href: "/method", label: "The Method" },
  { href: "/mentorship", label: "Mentorship" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
      <Link href="/" aria-label="BUILT DAILY home"><Logo /></Link>
      <nav aria-label="Main" className="flex items-center gap-1 text-sm md:gap-3">
        {SITE_NAV.map((l) => (
          <Link key={l.href} href={l.href} className="hidden px-2 py-1 text-muted hover:text-fg lg:inline">{l.label}</Link>
        ))}
        <Button asChild variant="outline" size="sm"><Link href="/login">Client login</Link></Button>
        <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex"><Link href="/enroll">Enroll</Link></Button>
        <details className="group lg:hidden">
          <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-lg text-muted hover:text-fg [&::-webkit-details-marker]:hidden" aria-label="Menu">
            <Menu className="size-5" />
          </summary>
          <div className="absolute inset-x-5 top-full z-40 mt-1 rounded-2xl border border-line bg-card p-2 shadow-2xl md:inset-x-8">
            {[...SITE_NAV, { href: "/contact", label: "Contact" }, { href: "/enroll", label: "Enroll now" }].map((l) => (
              <Link key={l.href} href={l.href} className="block rounded-lg px-4 py-3 text-sm hover:bg-surface">{l.label}</Link>
            ))}
          </div>
        </details>
      </nav>
    </header>
  );
}

const FOOTER_LINKS = [
  { heading: "Program", links: [{ href: "/method", label: "The BUILT DAILY Method" }, { href: "/mentorship", label: "Private Mentorship" }, { href: "/philosophy", label: "Our Philosophy" }, { href: "/enroll", label: "Enroll" }, { href: "/apply", label: "Apply for a call" }] },
  { heading: "Company", links: [{ href: "/about", label: "About Corey Mason" }, { href: "/faq", label: "FAQ" }, { href: "/contact", label: "Contact" }, { href: "/login", label: "Client login" }] },
  { heading: "Legal", links: [{ href: "/terms", label: "Terms of Service" }, { href: "/privacy", label: "Privacy Policy" }, { href: "/consumer-health-data", label: "Consumer Health Data Privacy Policy" }] },
];

export function SiteFooter({ className = "max-w-6xl" }: { className?: string }) {
  return (
    <footer className={`mx-auto border-t border-line px-5 py-12 text-xs leading-relaxed text-subtle md:px-8 ${className}`}>
      <div className="grid gap-10 md:grid-cols-[1.2fr_repeat(3,1fr)]">
        <div>
          <Logo showTagline />
          <p className="mt-5 max-w-xs">
            BUILT DAILY provides non-clinical coaching and personal development. It is not psychotherapy, medical treatment, or an emergency service.
            In a crisis, call or text <strong className="text-muted">988</strong> (Suicide &amp; Crisis Lifeline, US) or call <strong className="text-muted">911</strong>.
          </p>
        </div>
        {FOOTER_LINKS.map((g) => (
          <nav key={g.heading} aria-label={g.heading}>
            <p className="eyebrow">{g.heading}</p>
            <ul className="mt-3 space-y-2">
              {g.links.map((l) => <li key={l.href}><Link href={l.href} className="text-muted hover:text-fg">{l.label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <p className="mt-10">© {new Date().getFullYear()} BUILT DAILY · Washington State</p>
    </footer>
  );
}

/** Page title block used by every public content page. */
export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl animate-fade-up">
      <p className="eyebrow !text-gold">{eyebrow}</p>
      <h1 className="display mt-4 text-[2.2rem] leading-[1.05] md:text-[3.2rem]">{title}</h1>
      {children && <div className="mt-5 text-base leading-relaxed text-muted md:text-lg">{children}</div>}
    </div>
  );
}

/**
 * Full-width hero with a frameless photo that fades into the page; the text sits over its left edge.
 * Breaks out of the page container (the site layout clips horizontal overflow).
 */
export function FadeHero({ src, alt, position = "center", children }: { src: string; alt: string; position?: string; children: React.ReactNode }) {
  const mask = "linear-gradient(to right, transparent 0%, #000 32%), linear-gradient(to bottom, #000 72%, transparent 100%)";
  return (
    <section className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden md:-mt-14">
      <div
        className="absolute inset-x-0 top-0 h-[30rem] md:inset-y-0 md:left-auto md:right-0 md:h-auto md:w-[62%]"
        style={{ maskImage: mask, maskComposite: "intersect", WebkitMaskImage: mask, WebkitMaskComposite: "source-in" }}
      >
        <Image src={src} alt={alt} fill priority sizes="(min-width: 768px) 62vw, 100vw" className="object-cover" style={{ objectPosition: position }} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 hidden h-24 bg-[linear-gradient(180deg,#0d0d0d_0%,transparent_100%)] md:block" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[30rem] bg-[linear-gradient(180deg,rgba(13,13,13,0.1)_0%,rgba(13,13,13,0.5)_55%,#0d0d0d_100%)] md:hidden" />
      <div className="relative z-10 mx-auto flex max-w-6xl items-center px-5 pb-16 pt-[17rem] md:min-h-[38rem] md:px-8 md:pb-24 md:pt-24">
        <div className="max-w-xl drop-shadow-[0_2px_24px_rgba(0,0,0,0.6)]">{children}</div>
      </div>
    </section>
  );
}

/** Real photography: rounded frame, cover crop and the same bottom fade as the placeholders. */
export function SitePhoto({ src, alt, className, position = "center", priority = false }: { src: string; alt: string; className?: string; position?: string; priority?: boolean }) {
  return (
    <div className={`relative overflow-hidden rounded-[20px] border border-line bg-card ${className ?? ""}`}>
      <Image src={src} alt={alt} fill priority={priority} sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" style={{ objectPosition: position }} />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_65%,rgba(13,13,13,0.55)_100%)]" />
    </div>
  );
}

export function PhotoPlaceholder({ label, className }: { label: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[20px] border border-line ${className ?? ""}`} role="img" aria-label={label} data-photo-placeholder>
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_70%_20%,#3a3226_0%,#171513_45%,#0b0b0b_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,#0d0d0d_100%)]" />
      <div className="absolute -right-10 top-10 h-[70%] w-[55%] rounded-full bg-gold/10 blur-3xl" />
      <span className="absolute bottom-4 left-4 text-[0.6rem] uppercase tracking-[0.3em] text-subtle">{label}</span>
    </div>
  );
}

export function EnrollCta({ title = "Ready to start?", line = "Fill out a short application, choose how to pay, and your program is ready the same day." }: { title?: string; line?: string }) {
  return (
    <section className="mt-20 rounded-3xl border border-line bg-surface/60 px-6 py-12 text-center md:px-12">
      <h2 className="display text-2xl md:text-3xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">{line}</p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild variant="primary" size="lg"><Link href="/enroll">Enroll now</Link></Button>
        <Button asChild variant="outline" size="lg"><Link href="/apply">Talk to Corey first</Link></Button>
      </div>
    </section>
  );
}
