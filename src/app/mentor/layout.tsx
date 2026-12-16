import { MentorMobileNav, MentorSidebar } from "@/components/mentor/mentor-nav";
import { DemoBanner } from "@/components/shared/demo-banner";
import { SignOutButton } from "@/components/shared/sign-out";
import { Avatar } from "@/components/ui/avatar";
import { requireStaff } from "@/lib/auth/viewer";
import { communityAccess } from "@/lib/dal/community";
import { inboxUnreadCount } from "@/lib/dal/inbox";
import { initialsOf } from "@/lib/domain/summary";

export default async function MentorLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireStaff();
  const crew = await communityAccess(viewer);
  const [crewUnread, dmUnread] = await Promise.all([
    crew.canRead && crew.member && !crew.removed ? crew.store.unreadCount(viewer.id) : Promise.resolve(0),
    inboxUnreadCount(viewer),
  ]);
  const footer = (
    <div className="flex items-center gap-3 border-t border-line pt-4">
      <Avatar initials={initialsOf(viewer.profile.fullName)} src={viewer.profile.avatarUrl} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{viewer.profile.fullName}</p>
        <p className="text-[0.65rem] uppercase tracking-[0.18em] text-gold">{viewer.isAdmin ? "Founder · Admin" : "Mentor"}</p>
      </div>
      <SignOutButton compact />
    </div>
  );
  return (
    <div className="min-h-dvh">
      {viewer.mode === "demo" && <DemoBanner />}
      <div className="flex">
        <MentorSidebar footer={footer} isAdmin={viewer.isAdmin} crewUnread={crewUnread} dmUnread={dmUnread} />
        <div className="min-w-0 flex-1">
          <MentorMobileNav footer={footer} isAdmin={viewer.isAdmin} crewUnread={crewUnread} dmUnread={dmUnread} />
          <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
