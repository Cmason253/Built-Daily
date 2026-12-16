"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChatView } from "@/components/chat/imessage";
import { useAction } from "@/components/shared/use-action";
import type { ThreadView } from "@/lib/dal/inbox";
import { markMessagesRead, sendMentorMessage } from "@/server/mentor-actions";

/** Mentor side of a client conversation (iMessage style). */
export function Thread({ thread, now }: { thread: ThreadView; now: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  useEffect(() => {
    if (thread.unread > 0) void markMessagesRead({ clientId: thread.clientId }).then(() => router.refresh());
  }, [thread.unread, thread.clientId, router]);
  return (
    <ChatView
      title={thread.name} avatarSrc={thread.avatarUrl} titleHref={`/mentor/clients/${thread.clientId}`} backHref="/mentor/messages"
      messages={thread.messages.map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: !m.fromClient, readAt: m.readAt }))}
      timezone={thread.timezone} now={now} inputLabel={`Message ${thread.firstName}`} emptyText={`No messages yet. Say hello to ${thread.firstName}.`}
      pending={pending}
      onSend={(body, sent) => run(() => sendMentorMessage({ clientId: thread.clientId, body }), { onSuccess: () => { sent(); router.refresh(); } })}
      className="-mx-4 -my-6 h-[calc(100dvh-62px-env(safe-area-inset-top))] md:mx-0 md:my-0 md:h-[calc(100dvh-8rem)] md:overflow-hidden md:rounded-2xl md:border md:border-white/10 lg:h-[calc(100dvh-4rem)]"
    />
  );
}
