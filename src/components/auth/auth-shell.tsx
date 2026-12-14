import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grain grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-md animate-fade-up">
        <Link href="/" className="mb-10 inline-block"><Logo showTagline /></Link>
        <h1 className="display text-2xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
