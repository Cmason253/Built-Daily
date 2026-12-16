"use client";

import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";
import { initialsOf } from "@/lib/domain/summary";
import { cn } from "@/lib/utils";

export interface ChatMessage {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  readAt: string | null;
}

const FIVE_MIN = 5 * 60_000;
const HOUR = 60 * 60_000;

/**
 * iMessage-style one-on-one conversation, shared by the mentor inbox and the client's Mentor tab:
 * your bubbles blue on the right, theirs grey on the left, grouped within 5 minutes, timestamps between
 * gaps, Delivered/Read under your last message, and a rounded "iMessage" box with a blue send arrow.
 */
export function ChatView({
  title, titleHref, backHref, avatarSrc, messages, timezone, now, inputLabel, emptyText, pending, onSend, className,
}: {
  title: string;
  titleHref?: string;
  /** Profile photo of the other person; initials when absent. */
  avatarSrc?: string | null;
  backHref?: string;
  messages: ChatMessage[];
  timezone: string;
  now: string;
  inputLabel: string;
  emptyText: string;
  pending: boolean;
  /** Send the text; call `sent()` on success to clear the box. */
  onSend: (text: string, sent: () => void) => void;
  className?: string;
}) {
  const [body, setBody] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count]);

  const send = () => {
    const text = body.trim();
    if (!text || pending) return;
    onSend(text, () => setBody(""));
  };

  const nowDate = new Date(now);
  const day = (i: number) => formatDayLabel(messages[i].createdAt, timezone, nowDate);
  const t = (i: number) => new Date(messages[i].createdAt).getTime();
  const stamp = (i: number) => i === 0 || t(i) - t(i - 1) > HOUR || day(i) !== day(i - 1);
  const grouped = (i: number) => i < count - 1 && messages[i + 1].mine === messages[i].mine && t(i + 1) - t(i) < FIVE_MIN && !stamp(i + 1);
  const lastMine = messages.findLastIndex((m) => m.mine);

  return (
    <div className={cn("flex flex-col bg-black text-white", className)}>
      <header className="relative flex shrink-0 flex-col items-center gap-1 border-b border-white/10 bg-[#1c1c1e]/90 px-4 py-2.5 backdrop-blur">
        {backHref && (
          <Link href={backHref} className="absolute left-2 top-1/2 flex -translate-y-1/2 items-center text-[#0a84ff]" aria-label="All messages">
            <ChevronLeft className="size-7" strokeWidth={2.5} />
          </Link>
        )}
        <ChatAvatar name={title} src={avatarSrc} className="size-11 text-sm" />
        {titleHref ? (
          <Link href={titleHref} className="flex items-center gap-0.5 text-[12px] text-white/90">
            <h1 className="font-normal">{title}</h1><ChevronRight className="size-3 text-white/40" />
          </Link>
        ) : <h1 className="text-[12px] font-normal text-white/90">{title}</h1>}
      </header>

      <ol className="flex-1 overflow-y-auto overscroll-contain px-3 py-3" aria-label={`Conversation with ${title}`}>
        {count === 0 && <li className="mt-16 text-center text-[13px] text-white/40">{emptyText}</li>}
        {messages.map((m, i) => {
          const tail = !grouped(i);
          return (
            <li key={m.id} className={cn("flex flex-col", tail ? "mb-2" : "mb-0.5")} data-testid="thread-message">
              {stamp(i) && (
                <p className="my-3 text-center text-[11px] text-white/45"><span className="font-semibold">{day(i)}</span> {formatTime(m.createdAt, timezone)}</p>
              )}
              <div className={cn("max-w-[75%] whitespace-pre-wrap break-words rounded-[18px] px-3 py-[7px] text-[16px] leading-[21px]",
                m.mine ? "self-end bg-[#0a84ff] text-white" : "self-start bg-[#26252a] text-white",
                tail && (m.mine ? "rounded-br-[5px]" : "rounded-bl-[5px]"))}
                title={formatTime(m.createdAt, timezone)}>
                {m.body}
              </div>
              {i === lastMine && <span className="mr-1 mt-0.5 self-end text-[11px] text-white/45">{m.readAt ? "Read" : "Delivered"}</span>}
            </li>
          );
        })}
        <div ref={end} />
      </ol>

      <form className="flex shrink-0 items-end gap-2 px-3 pb-2 pt-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="flex min-h-9 flex-1 items-end rounded-[20px] border border-white/20 py-1 pl-3.5 pr-1">
          <textarea aria-label={inputLabel} placeholder="iMessage" value={body} maxLength={8000} rows={1}
            className="max-h-32 flex-1 resize-none bg-transparent py-[3px] text-[16px] leading-[21px] text-white placeholder:text-white/35 [field-sizing:content] focus:outline-none"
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

/** iMessage-style round photo, falling back to initials on the grey gradient. Decorative (names are shown as text). */
export function ChatAvatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#a4a9b6] to-[#858a96] font-semibold text-white", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, access-checked route
        <img src={src} alt="" className="size-full object-cover" />
      ) : initialsOf(name)}
    </span>
  );
}
