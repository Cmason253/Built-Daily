import { LogoMark } from "@/components/brand/logo";
import { DemoBanner } from "@/components/shared/demo-banner";
import { SignOutButton } from "@/components/shared/sign-out";
import { requireClient } from "@/lib/auth/viewer";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireClient();
  return (
    <div className="min-h-dvh">
      {viewer.mode === "demo" && <DemoBanner />}
      <header className="safe-top border-b border-line">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-3">
          <span className="flex items-center gap-2 text-gold"><LogoMark className="size-6" /><span className="display text-xs tracking-[0.3em] text-fg">BUILT DAILY</span></span>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8">{children}</main>
    </div>
  );
}
