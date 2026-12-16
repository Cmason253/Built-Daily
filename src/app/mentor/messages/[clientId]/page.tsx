import type { Metadata } from "next";
import { Thread } from "@/components/inbox/thread";
import { getNow } from "@/lib/config/env";
import { loadThread } from "@/lib/dal/inbox";

export const metadata: Metadata = { title: "Messages" };

export default async function ThreadPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const thread = await loadThread(clientId);
  return (
    <div className="mx-auto max-w-2xl">
      <Thread thread={thread} now={getNow().toISOString()} />
    </div>
  );
}
