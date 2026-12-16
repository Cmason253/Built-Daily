import { Settings } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { BottomNav } from "@/components/client/bottom-nav";
import { DemoBanner } from "@/components/shared/demo-banner";
import { SignOutButton } from "@/components/shared/sign-out";
import { requireClient } from "@/lib/auth/viewer";
import { getRepository } from "@/lib/repo";
import { communityAccess } from "@/lib/dal/community";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireClient();
  const repo = await getRepository();
  const [data] = await repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false });
  // Paid but not yet onboarded → finish onboarding first.
  if (data?.onboarding && !data.onboarding.completedAt) redirect("/onboarding");
  const unreadFromMentor = data?.messages.filter((m) => m.senderId !== viewer.id && !m.readAt).length ?? 0;
  const crew = await communityAccess(viewer);
  const crewUnread = crew.canRead && crew.member ? await crew.store.unreadCount(viewer.id) : 0;
  return (
    <div className="min-h-dvh pb-24">
      {viewer.mode === "demo" && <DemoBanner />}
      <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center justify-between px-5 py-3">
          <Link href="/client" className="flex items-center gap-2 text-gold"><LogoMark className="size-6" /><span className="display text-xs tracking-[0.3em] text-fg">BUILT DAILY</span></Link>
          <div className="flex items-center gap-1">
            <Link href="/client/settings" aria-label="Settings" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-fg"><Settings className="size-4" /></Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-lg px-5 py-6">{children}</main>
      <BottomNav unread={unreadFromMentor} crewUnread={crewUnread} />
    </div>
  );
}
