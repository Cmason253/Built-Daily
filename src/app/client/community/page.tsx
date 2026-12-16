import type { Metadata } from "next";
import { CommunityChat } from "@/components/community/chat";
import { FitHeight } from "@/components/community/fit-height";
import { JoinCommunityCard } from "@/components/community/join-card";
import { requireClient } from "@/lib/auth/viewer";
import { communityAccess, loadCommunityFeed } from "@/lib/dal/community";
import { suggestedDisplayName } from "@/lib/domain/community";

export const metadata: Metadata = { title: "BUILT DAILY Chat" };

export default async function ClientCommunityPage() {
  const viewer = await requireClient();
  const access = await communityAccess(viewer);

  if (!access.open || access.removed) {
    return (
      <div className="rounded-2xl border border-line bg-card p-6 text-center">
        <h1 className="display text-xl">BUILT DAILY Chat</h1>
        <p className="mt-2 text-sm text-muted">
          {access.removed ? "Your access to the group chat has been removed. Message your mentor if you have questions." : "The group chat is closed right now. Check back soon."}
        </p>
      </div>
    );
  }
  if (!access.member) return <JoinCommunityCard suggestedName={suggestedDisplayName(viewer.profile.fullName)} />;

  const feed = await loadCommunityFeed(viewer);
  // Full-height chat between the app header and the bottom tab bar.
  return (
    <FitHeight bottomSelector="nav[aria-label='Client']" className="-mx-5 -mt-6 overflow-hidden">
      <CommunityChat initial={feed} viewerId={viewer.id} canPost={access.canPost} mutedUntil={access.mutedUntil} />
    </FitHeight>
  );
}
