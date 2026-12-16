"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChatView, type ChatMessage } from "@/components/chat/imessage";
import { useAction } from "@/components/shared/use-action";
import { markMentorMessagesRead, sendClientMessage } from "@/server/client-actions";

/** Client side of the conversation with their mentor (iMessage style). Opening it marks their messages read. */
export function MentorChat({ mentorName, mentorAvatar, messages, unread, timezone, now }: { mentorName: string; mentorAvatar?: string | null; messages: ChatMessage[]; unread: number; timezone: string; now: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  useEffect(() => {
    if (unread > 0) void markMentorMessagesRead();
  }, [unread]);
  return (
    <ChatView
      title={mentorName} avatarSrc={mentorAvatar} messages={messages} timezone={timezone} now={now}
      inputLabel="Message your mentor" emptyText={`No messages yet. Say hi to ${mentorName.split(" ")[0]}.`}
      pending={pending}
      onSend={(body, sent) => run(() => sendClientMessage({ body }), { onSuccess: () => { sent(); router.refresh(); } })}
      className="-mx-4 h-[68dvh] min-h-[420px] overflow-hidden sm:mx-0 sm:rounded-2xl sm:border sm:border-white/10"
    />
  );
}
