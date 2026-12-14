"use client";
import { useEffect } from "react";
import { markMentorMessagesRead } from "@/server/client-actions";

/** Marks the mentor's messages as read once the client has opened the thread. */
export function MarkMentorMessagesRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread > 0) void markMentorMessagesRead();
  }, [unread]);
  return null;
}
