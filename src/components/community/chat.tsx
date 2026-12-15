"use client";
/* eslint-disable @next/next/no-img-element -- chat photos are private, per-user authorised responses; the next/image optimiser would proxy and cache them outside that check. */
import { ArrowUp, ChevronRight, Copy, Flag, ImagePlus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import type { ChatFeed, ChatMessageView } from "@/lib/dal/community";
import { COMMUNITY_NAME, MAX_MESSAGE_LENGTH, REACTIONS, REACTION_KINDS, runPosition, showTimestampBefore, type ReactionKind } from "@/lib/domain/community";
import { cn } from "@/lib/utils";
import {
  deleteCommunityMessage, getCommunityFeed, markCommunityRead, postCommunityMessage, reactToMessage, reportCommunityMessage,
} from "@/server/community-actions";

const POLL_MS = 4000;
const noop = () => () => {};

/** Timestamps render in the viewer's own time zone, so only after hydration. */
function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

function stamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Yesterday ${time}`;
  if (diff < 7) return `${d.toLocaleDateString([], { weekday: "long" })} ${time}`;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

/** Resize to ≤1600px and re-encode as JPEG in the browser (drops location metadata before upload). */
async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("unreadable");
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
  if (!blob) throw new Error("encode");
  return blob;
}

function Avatar({ initials, staff, className }: { initials: string; staff?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white",
      staff ? "bg-gradient-to-b from-[#d8bd86] to-[#a8894f] text-black" : "bg-gradient-to-b from-[#a1a1a6] to-[#6e6e73]", className)}>
      {initials}
    </span>
  );
}

interface Pending { id: string; body: string; photoUrl: string | null }

export function CommunityChat({ initial, viewerId, canPost, mutedUntil, compactHeader = false }: {
  initial: ChatFeed;
  viewerId: string;
  canPost: boolean;
  mutedUntil: string | null;
  compactHeader?: boolean;
}) {
  const hydrated = useHydrated();
  const [latest, setLatest] = useState(initial);
  const [older, setOlder] = useState<ChatMessageView[]>([]);
  const [olderHasMore, setOlderHasMore] = useState(initial.hasMore);
  const [pending, setPending] = useState<Pending[]>([]);
  const [selected, setSelected] = useState<ChatMessageView | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const inFlight = useRef(false);

  const messages = useMemo(() => {
    const ids = new Set(latest.messages.map((m) => m.id));
    return [...older.filter((m) => !ids.has(m.id)), ...latest.messages];
  }, [older, latest]);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const r = await getCommunityFeed();
      if (r.ok) setLatest(r.feed);
    } finally {
      inFlight.current = false;
    }
  }, []);

  // Poll while the tab is visible; mark the room read as new messages arrive.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    const onVis = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [refresh]);

  const newest = latest.messages.at(-1)?.id;
  useEffect(() => { void markCommunityRead(); }, [newest]);
  useLayoutEffect(() => { if (atBottom.current) scrollToBottom(); }, [newest, pending.length, scrollToBottom]);

  const [loadingOlder, startOlder] = useTransition();
  const loadOlder = () => startOlder(async () => {
    const first = messages[0];
    if (!first) return;
    const el = listRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const r = await getCommunityFeed(first.createdAt);
    if (!r.ok) { toast.error(r.error); return; }
    setOlder((o) => [...r.feed.messages, ...o]);
    setOlderHasMore(r.feed.hasMore);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevHeight; });
  });

  async function send(body: string, photo: Blob | null, photoUrl: string | null) {
    const p: Pending = { id: `pending-${Date.now()}`, body, photoUrl };
    setPending((x) => [...x, p]);
    atBottom.current = true;
    const form = new FormData();
    form.set("body", body);
    if (photo) form.set("photo", photo, "photo.jpg");
    try {
      const r = await postCommunityMessage(form);
      if (!r.ok) toast.error(r.error);
      await refresh();
    } catch {
      toast.error("Connection problem. Your message wasn't sent.");
    } finally {
      setPending((x) => x.filter((y) => y.id !== p.id));
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    }
  }

  const memberPreview = latest.members.slice(0, 3);

  return (
    <div className="imsg flex h-full min-h-0 flex-col text-white">
      {/* Header: stacked avatars, group name, member count */}
      <button type="button" onClick={() => setShowMembers(true)}
        className={cn("flex shrink-0 flex-col items-center gap-1 border-b border-white/10 bg-[#1c1c1e]/90 px-4 backdrop-blur", compactHeader ? "py-2" : "py-3")}
        aria-label={`${COMMUNITY_NAME}, ${latest.memberCount} members. Show members`}>
        <span className="flex -space-x-1.5">
          {memberPreview.map((m) => <Avatar key={m.userId} initials={m.initials} staff={m.isStaff} className="size-8 ring-2 ring-[#1c1c1e]" />)}
        </span>
        <span className="flex items-center gap-0.5 text-[13px] font-medium">
          {COMMUNITY_NAME} <span className="imsg-meta text-[12px] font-normal">· {latest.memberCount}</span><ChevronRight className="size-3.5 text-[#8e8e93]" />
        </span>
      </button>

      <div ref={listRef} role="log" aria-live="polite" aria-label="Group chat messages"
        onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        <p className="imsg-meta mx-auto max-w-xs py-4 text-center text-[11px] leading-snug">
          Everyone in the Crew and your mentor can see this chat. It isn&apos;t monitored around the clock and isn&apos;t for emergencies.
          In a crisis, call or text 988, or call 911.
        </p>
        {olderHasMore && (
          <div className="pb-2 text-center">
            <button type="button" onClick={loadOlder} disabled={loadingOlder} className="text-[13px] text-[#0a84ff] disabled:opacity-50">
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        )}
        {messages.length === 0 && pending.length === 0 && (
          <p className="imsg-meta py-10 text-center text-sm">No messages yet. Say hello to the Crew.</p>
        )}
        {messages.map((m, i) => {
          const { first, last } = runPosition(messages, i);
          return (
            <div key={m.id}>
              {showTimestampBefore(messages[i - 1], m) && (
                <p className="imsg-meta pb-1 pt-4 text-center text-[11px]">{hydrated ? <><b className="font-semibold">{stamp(m.createdAt).split(" ")[0]}</b> {stamp(m.createdAt).split(" ").slice(1).join(" ")}</> : " "}</p>
              )}
              <MessageRow m={m} first={first} last={last} onOpen={() => setSelected(m)} />
            </div>
          );
        })}
        {pending.map((p) => (
          <div key={p.id} className="mt-0.5 flex flex-col items-end gap-0.5 opacity-60" aria-label="Sending">
            {p.photoUrl && <img src={p.photoUrl} alt="" className="max-h-64 max-w-[240px] rounded-[18px] object-cover" />}
            {p.body && <div className="imsg-bubble imsg-mine imsg-tail mr-1 max-w-[75%]"><span className="imsg-text">{p.body}</span></div>}
            <span className="imsg-meta pr-1 text-[11px]">Sending…</span>
          </div>
        ))}
        {messages.at(-1)?.isMine && pending.length === 0 && <p className="imsg-meta pr-1 pt-0.5 text-right text-[11px]">Delivered</p>}
      </div>

      <Composer canPost={canPost} mutedUntil={mutedUntil} onSend={send} />

      {selected && <MessageMenu m={selected} viewerId={viewerId} onClose={() => setSelected(null)} onChanged={refresh} />}
      {showMembers && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={() => setShowMembers(false)}>
          <div role="dialog" aria-label="Crew members" className="w-full max-w-sm rounded-t-2xl bg-[#1c1c1e] p-4 text-white sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2">
              <p className="font-semibold">{COMMUNITY_NAME}</p>
              <button type="button" onClick={() => setShowMembers(false)} aria-label="Close" className="text-[#8e8e93]"><X className="size-5" /></button>
            </div>
            <ul className="max-h-[50dvh] divide-y divide-white/10 overflow-y-auto">
              {latest.members.map((mb) => (
                <li key={mb.userId} className="flex items-center gap-3 py-2.5">
                  <Avatar initials={mb.initials} staff={mb.isStaff} className="size-8" />
                  <span className="text-[15px]">{mb.displayName}{mb.userId === viewerId && <span className="imsg-meta"> (you)</span>}</span>
                  {mb.isStaff && <span className="ml-auto rounded-full bg-[#c5a76d]/20 px-2 py-0.5 text-[11px] text-[#c5a76d]">Mentor</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function MessageRow({ m, first, last, onOpen }: { m: ChatMessageView; first: boolean; last: boolean; onOpen: () => void }) {
  const open = (e: React.SyntheticEvent) => { e.preventDefault(); onOpen(); };
  const reactions = m.reactions.length > 0 && (
    <span className={cn("absolute -top-3 z-10 flex items-center gap-0.5 rounded-full border-2 border-black bg-[#3a3a3c] px-1.5 py-0.5 text-[12px] leading-none",
      m.isMine ? "-left-3" : "-right-3")} aria-label={m.reactions.map((r) => `${r.emoji} ${r.count}`).join(", ")}>
      {m.reactions.map((r) => <span key={r.kind}>{r.emoji}{r.count > 1 && <span className="ml-0.5 text-[10px] text-[#c7c7cc]">{r.count}</span>}</span>)}
    </span>
  );
  return (
    <div className={cn("flex items-end gap-2", m.isMine ? "justify-end" : "justify-start", first ? "mt-2" : "mt-0.5", m.reactions.length > 0 && "mt-4")}>
      {!m.isMine && (last ? <Avatar initials={m.initials} staff={m.authorIsStaff} /> : <span className="w-7 shrink-0" />)}
      <div className={cn("flex max-w-[75%] flex-col", m.isMine ? "items-end" : "items-start")}>
        {!m.isMine && first && (
          <span className="imsg-meta mb-0.5 ml-3 text-[11px]">{m.authorName}{m.authorIsStaff && <span className="ml-1 text-[#c5a76d]">Mentor</span>}</span>
        )}
        {m.photo && (
          <button type="button" onClick={open} onContextMenu={open} className="relative mb-0.5" aria-label={`Photo from ${m.isMine ? "you" : m.authorName}. Open options`}>
            <img src={m.photo.src} alt={`Photo shared by ${m.isMine ? "you" : m.authorName}`} width={m.photo.width} height={m.photo.height} loading="lazy"
              className="block h-auto max-h-80 w-[240px] rounded-[18px] bg-[#1c1c1e] object-cover" style={{ aspectRatio: `${m.photo.width} / ${m.photo.height}` }} />
            {!m.body && reactions}
          </button>
        )}
        {m.body && (
          <button type="button" onClick={open} onContextMenu={open}
            className={cn("imsg-bubble text-left", m.isMine ? "imsg-mine" : "imsg-theirs", last && "imsg-tail")}
            aria-label={`${m.isMine ? "You" : m.authorName}: ${m.body}. Open options`}>
            <span className="imsg-text">{m.body}</span>
            {reactions}
          </button>
        )}
      </div>
    </div>
  );
}

function MessageMenu({ m, viewerId, onClose, onChanged }: { m: ChatMessageView; viewerId: string; onClose: () => void; onChanged: () => Promise<void> }) {
  const [busy, start] = useTransition();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const act = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    const r = await fn();
    if (r.ok) { if (r.message) toast.success(r.message); await onChanged(); onClose(); }
    else toast.error(r.error ?? "Something went wrong.");
  });
  const react = (k: ReactionKind) => act(() => reactToMessage(m.id, m.myReaction === k ? null : k));

  return (
    <div className="imsg fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 !bg-black/70 px-6 backdrop-blur-md" onClick={onClose}>
      <div role="dialog" aria-label="Message options" className={cn("flex w-full max-w-sm flex-col gap-3", m.isMine ? "items-end" : "items-start")} onClick={(e) => e.stopPropagation()}>
        <div role="group" aria-label="React" className="flex gap-1 rounded-full bg-[#2c2c2e] p-1.5 shadow-xl">
          {REACTION_KINDS.map((k) => (
            <button key={k} type="button" disabled={busy} onClick={() => react(k)} aria-pressed={m.myReaction === k} aria-label={`React ${k.replace("_", " ")}`}
              className={cn("grid size-10 place-items-center rounded-full text-[22px] transition-transform active:scale-90", m.myReaction === k && "bg-[#0a84ff]")}>
              {REACTIONS[k]}
            </button>
          ))}
        </div>
        {m.body && <div className={cn("imsg-bubble max-h-[40dvh] max-w-full overflow-y-auto", m.isMine ? "imsg-mine" : "imsg-theirs")}><span className="imsg-text">{m.body}</span></div>}
        {m.photo && !m.body && <img src={m.photo.src} alt="" className="max-h-[40dvh] max-w-full rounded-[18px]" />}
        {reporting ? (
          <div className="w-64 space-y-2 rounded-xl bg-[#2c2c2e] p-3">
            <label htmlFor="report-reason" className="text-[13px] text-[#c7c7cc]">Why are you reporting this? (optional)</label>
            <textarea id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2}
              className="w-full rounded-lg bg-black/40 p-2 text-[14px] text-white outline-none" />
            <div className="flex justify-end gap-2 text-[14px]">
              <button type="button" onClick={() => setReporting(false)} className="px-2 py-1 text-[#8e8e93]">Cancel</button>
              <button type="button" disabled={busy} onClick={() => act(() => reportCommunityMessage(m.id, reason))} className="px-2 py-1 font-semibold text-[#ff453a]">Report</button>
            </div>
          </div>
        ) : (
          <ul className="w-56 divide-y divide-white/10 overflow-hidden rounded-xl bg-[#2c2c2e] text-[15px]">
            {m.body && (
              <li><button type="button" className="flex w-full items-center justify-between px-4 py-2.5"
                onClick={() => { void navigator.clipboard?.writeText(m.body ?? ""); toast.success("Copied."); onClose(); }}>Copy <Copy className="size-4" /></button></li>
            )}
            {m.authorId !== viewerId && (
              <li><button type="button" className="flex w-full items-center justify-between px-4 py-2.5" onClick={() => setReporting(true)}>Report <Flag className="size-4" /></button></li>
            )}
            {m.canDelete && (
              <li><button type="button" disabled={busy} className="flex w-full items-center justify-between px-4 py-2.5 text-[#ff453a]"
                onClick={() => act(() => deleteCommunityMessage(m.id))}>{m.authorId === viewerId ? "Delete" : "Remove message"} <Trash2 className="size-4" /></button></li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

function Composer({ canPost, mutedUntil, onSend }: { canPost: boolean; mutedUntil: string | null; onSend: (body: string, photo: Blob | null, url: string | null) => Promise<void> }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const hydrated = useHydrated();

  if (!canPost) {
    return (
      <p className="imsg-meta shrink-0 border-t border-white/10 bg-[#1c1c1e] px-4 py-3 text-center text-[13px]">
        {mutedUntil && hydrated ? `You're muted until ${new Date(mutedUntil).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.` : "You can read the chat but can't post right now."}
      </p>
    );
  }

  const canSend = (text.trim().length > 0 || !!photo) && !preparing;
  const submit = () => {
    if (!canSend) return;
    const body = text.trim();
    const p = photo;
    setText("");
    setPhoto(null);
    if (taRef.current) taRef.current.style.height = "";
    void onSend(body, p?.blob ?? null, p?.url ?? null);
  };

  return (
    <div className="shrink-0 border-t border-white/10 bg-[#1c1c1e]/95 px-2 py-2 backdrop-blur">
      {photo && (
        <div className="relative mb-2 ml-11 inline-block">
          <img src={photo.url} alt="Photo to send" className="h-24 rounded-xl object-cover" />
          <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(photo.url); setPhoto(null); }}
            className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-[#636366] text-white"><X className="size-3.5" /></button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <button type="button" aria-label="Add photo" onClick={() => fileRef.current?.click()} disabled={preparing}
          className="mb-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-[#2c2c2e] text-[#c7c7cc] disabled:opacity-50">
          <ImagePlus className="size-[18px]" />
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choose photo"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setPreparing(true);
            try {
              const blob = await preparePhoto(f);
              setPhoto((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) }; });
            } catch {
              toast.error("That photo couldn't be read. Try a JPEG or PNG.");
            } finally {
              setPreparing(false);
            }
          }} />
        <div className="flex min-h-9 flex-1 items-end rounded-[20px] border border-[#3a3a3c] bg-black pl-3.5 pr-1">
          <label htmlFor="community-message" className="sr-only">Message</label>
          <textarea id="community-message" ref={taRef} rows={1} value={text} maxLength={MAX_MESSAGE_LENGTH} placeholder="Message"
            onChange={(e) => { setText(e.target.value); e.currentTarget.style.height = "auto"; e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 120)}px`; }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); submit(); } }}
            className="max-h-[120px] flex-1 resize-none bg-transparent py-[7px] text-[16px] leading-[1.3] text-white placeholder:text-[#8e8e93] focus:outline-none" />
          <button type="button" aria-label="Send" onClick={submit} disabled={!canSend}
            className={cn("mb-[3px] ml-1 grid size-[29px] shrink-0 place-items-center rounded-full transition-opacity", canSend ? "bg-[#0a84ff] text-white" : "bg-[#0a84ff]/0 text-transparent")}>
            <ArrowUp className="size-[18px]" strokeWidth={2.8} />
          </button>
        </div>
      </div>
    </div>
  );
}
