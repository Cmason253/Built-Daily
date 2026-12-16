"use client";

import { ArrowUp, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";
import type { ThreadView } from "@/lib/dal/inbox";
import { initialsOf } from "@/lib/domain/summary";
import { cn } from "@/lib/utils";
import { markMessagesRead, sendMentorMessage } from "@/server/mentor-actions";

const FIVE_MIN = 5 * 60_000;

/** iMessage-style one-on-one conversation: your bubbles blue on the right, the client's grey on the left. */
export function Thread({ thread, now }: { thread: ThreadView; now: string }) {
  const [body, setBody] = useState("");
  const { pending, run } = useAction();
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const msgs = thread.messages;
  const count = msgs.length;

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count]);
  useEffect(() => {
    if (thread.unread > 0) void markMessagesRead({ clientId: thread.clientId }).then(() => router.refresh());
  }, [thread.unread, thread.clientId, router]);

  const send = () => {
    const text = body.trim();
    if (!text || pending) return;
    run(() => sendMentorMessage({ clientId: thread.clientId, body: text }), { onSuccess: () => { setBody(""); router.refresh(); } });
  };

  const t = (i: number) => new Date(msgs[i].createdAt).getTime();
  // A timestamp row when the day changes or after a 1-hour gap, like iMessage.
  const stamp = (i: number) => i === 0 || t(i) - t(i - 1) > 60 * 60_000 || formatDayLabel(msgs[i].createdAt, thread.timezone, new Date(now)) !== formatDayLabel(msgs[i - 1].createdAt, thread.timezone, new Date(now));
  // Bubbles group when the same person sends within 5 minutes; only the last in a group gets a tail.
  const sameAsNext = (i: number) => i < count - 1 && msgs[i + 1].fromClient === msgs[i].fromClient && t(i + 1) - t(i) < FIVE_MIN && !stamp(i + 1);
  const lastMine = msgs.findLastIndex((m) => !m.fromClient);

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-62px-env(safe-area-inset-top))] flex-col bg-black text-white md:mx-0 md:my-0 md:h-[calc(100dvh-8rem)] md:overflow-hidden md:rounded-2xl md:border md:border-white/10 lg:h-[calc(100dvh-4rem)]">
      <header className="relative flex shrink-0 flex-col items-center gap-1 border-b border-white/10 bg-[#1c1c1e]/90 px-4 py-2.5 backdrop-blur">
        <Link href="/mentor/messages" className="absolute left-2 top-1/2 flex -translate-y-1/2 items-center text-[17px] text-[#0a84ff]" aria-label="All messages">
          <ChevronLeft className="size-7" strokeWidth={2.5} />
        </Link>
        <span className="grid size-11 place-items-center rounded-full bg-gradient-to-b from-[#a4a9b6] to-[#858a96] text-sm font-semibold text-white" aria-hidden>{initialsOf(thread.name)}</span>
        <Link href={`/mentor/clients/${thread.clientId}`} className="flex items-center gap-0.5 text-[12px] text-white/90">
          <h1 className="font-normal">{thread.name}</h1><ChevronLeft className="size-3 rotate-180 text-white/40" />
        </Link>
      </header>

      <ol className="flex-1 overflow-y-auto px-3 py-3" aria-label={`Conversation with ${thread.name}`}>
        {count === 0 && <li className="mt-16 text-center text-[13px] text-white/40">No messages yet. Say hello to {thread.firstName}.</li>}
        {msgs.map((m, i) => {
          const mine = !m.fromClient;
          const tail = !sameAsNext(i);
          return (
            <li key={m.id} className={cn("flex flex-col", tail ? "mb-2" : "mb-0.5")} data-testid="thread-message">
              {stamp(i) && (
                <p className="my-3 text-center text-[11px] text-white/45">
                  <span className="font-semibold">{formatDayLabel(m.createdAt, thread.timezone, new Date(now))}</span> {formatTime(m.createdAt, thread.timezone)}
                </p>
              )}
              <div className={cn("relative max-w-[75%] whitespace-pre-wrap break-words rounded-[18px] px-3 py-[7px] text-[16px] leading-[21px]",
                mine ? "self-end bg-[#0a84ff] text-white" : "self-start bg-[#26252a] text-white",
                tail && (mine ? "rounded-br-[5px]" : "rounded-bl-[5px]"))}
                title={formatTime(m.createdAt, thread.timezone)}>
                {m.body}
              </div>
              {i === lastMine && <span className="mr-1 mt-0.5 self-end text-[11px] text-white/45">{m.readAt ? "Read" : "Delivered"}</span>}
            </li>
          );
        })}
        <div ref={end} />
      </ol>

      <form className="flex shrink-0 items-end gap-2 bg-black px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="flex min-h-9 flex-1 items-end rounded-[20px] border border-white/20 pl-3.5 pr-1 py-1">
          <textarea aria-label={`Message ${thread.firstName}`} placeholder="iMessage" value={body} maxLength={8000} rows={1}
            className="max-h-32 flex-1 resize-none bg-transparent py-[3px] text-[16px] leading-[21px] text-white placeholder:text-white/35 focus:outline-none [field-sizing:content]"
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }} />
          <button type="submit" aria-label="Send" disabled={pending || !body.trim()}
            className="ml-1 grid size-7 shrink-0 place-items-center rounded-full bg-[#0a84ff] text-white transition-opacity disabled:opacity-0">
            <ArrowUp className="size-4" strokeWidth={3} />
          </button>
        </div>
      </form>
    </div>
  );
}
