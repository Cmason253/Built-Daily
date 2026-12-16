import type { Metadata } from "next";
import { CommunityChat } from "@/components/community/chat";
import { JoinCommunityCard } from "@/components/community/join-card";
import { ModerationPanel } from "@/components/community/moderation";
import { requireStaff } from "@/lib/auth/viewer";
import { suggestedDisplayName } from "@/lib/domain/community";
import { communityAccess, loadCommunityFeed, loadModeration } from "@/lib/dal/community";

export const metadata: Metadata = { title: "Community · BUILT DAILY" };

export default async function MentorCommunityPage() {
  const viewer = await requireStaff();
  const [access, moderation] = await Promise.all([communityAccess(viewer), loadModeration(viewer)]);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Group chat</p>
        <h1 className="display mt-1 text-2xl md:text-3xl">Built Daily Chat</h1>
        <p className="mt-1 text-sm text-muted">The clients&apos; group chat. Post, react, remove messages and manage members.</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-[calc(100dvh-13rem)] min-h-[480px] overflow-hidden rounded-2xl border border-line">
          {!access.open ? (
            <p className="p-6 text-sm text-muted">The group chat is closed. {viewer.isAdmin ? "Open it from the panel." : "The administrator can reopen it."}</p>
          ) : !access.member ? (
            <div className="h-full overflow-y-auto p-4"><JoinCommunityCard suggestedName={suggestedDisplayName(viewer.profile.fullName)} /></div>
          ) : (
            <CommunityChat initial={await loadCommunityFeed(viewer)} viewerId={viewer.id} canPost={access.canPost} mutedUntil={access.mutedUntil} />
          )}
        </div>
        <ModerationPanel view={moderation} viewerId={viewer.id} isAdmin={viewer.isAdmin} />
      </div>
    </div>
  );
}
