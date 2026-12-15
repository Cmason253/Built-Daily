import Link from "next/link";
import { LEGAL_EFFECTIVE_DATE, type LegalDoc } from "@/lib/content/legal";
import { PageIntro } from "./site-chrome";

/** Renders a legal document with an on-page table of contents. Body text only; no HTML from content. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <div>
      <PageIntro eyebrow="Legal" title={doc.title}><p>{doc.summary}</p></PageIntro>
      <p className="mt-4 text-xs text-subtle">Effective {LEGAL_EFFECTIVE_DATE}</p>
      <div className="mt-12 grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ol className="sticky top-8 space-y-2 border-l border-line pl-4 text-xs text-muted">
            {doc.sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="hover:text-fg">{s.heading}</a></li>)}
          </ol>
        </nav>
        <article className="max-w-3xl space-y-10">
          {doc.sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-8">
              <h2 className="display text-lg md:text-xl">{s.heading}</h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
                {s.body.map((p, i) => Array.isArray(p) ? (
                  <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-gold">{p.map((li) => <li key={li}>{li}</li>)}</ul>
                ) : <p key={i}>{p}</p>)}
              </div>
            </section>
          ))}
          <p className="border-t border-line pt-6 text-xs text-subtle">
            Related: <Link href="/terms" className="text-muted underline-offset-4 hover:underline">Terms of Service</Link> ·{" "}
            <Link href="/privacy" className="text-muted underline-offset-4 hover:underline">Privacy Policy</Link> ·{" "}
            <Link href="/consumer-health-data" className="text-muted underline-offset-4 hover:underline">Consumer Health Data Privacy Policy</Link> ·{" "}
            <Link href="/contact" className="text-muted underline-offset-4 hover:underline">Contact</Link>
          </p>
        </article>
      </div>
    </div>
  );
}
