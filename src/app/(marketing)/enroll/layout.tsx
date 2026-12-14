import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function EnrollLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grain min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 md:px-8">
        <Link href="/" aria-label="BUILT DAILY home"><Logo /></Link>
        <Button asChild variant="outline" size="sm"><Link href="/login">Client login</Link></Button>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-6 md:px-8">{children}</main>
      <footer className="mx-auto max-w-3xl px-5 pb-10 text-xs leading-relaxed text-subtle md:px-8">
        BUILT DAILY provides non-clinical coaching and personal development. It is not psychotherapy, medical treatment, or an emergency service.
        In a crisis, call or text <strong className="text-muted">988</strong> (Suicide &amp; Crisis Lifeline, US) or call <strong className="text-muted">911</strong>.
      </footer>
    </div>
  );
}
