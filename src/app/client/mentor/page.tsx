import { CalendarClock, LifeBuoy, Video } from "lucide-react";
import type { Metadata } from "next";
import { MentorChat } from "@/components/client/mentor-chat";
import { getClientHome } from "@/lib/dal/client";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Mentor" };

export default async function ClientMentorPage() {
  const h = await getClientHome();
  const now = new Date(h.now);
  const tz = h.data.profile.timezone;
  const thread = [...h.data.messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-100);
  const notes = [...h.data.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const s = h.summary;
  return (
    <div className="space-y-6 animate-fade-up">
      <section aria-label="Messages">
        <MentorChat
          mentorName={h.mentor?.fullName ?? "Your mentor"} mentorAvatar={h.mentor?.avatarUrl} timezone={tz} now={h.now}
          messages={thread.map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.senderId === h.viewer.id, readAt: m.readAt }))}
          unread={thread.filter((m) => m.senderId !== h.viewer.id && !m.readAt).length}
        />
      </section>


      <section className="rounded-2xl border border-line bg-card p-5">
        <p className="eyebrow flex items-center gap-2"><CalendarClock className="size-3.5" /> Next session</p>
        {s.nextSession ? (
          <div className="mt-3 flex items-center justify-between">
            <p className="text-sm">{formatDayLabel(s.nextSession.startsAt, tz, now)} · {formatTime(s.nextSession.startsAt, tz)}</p>
            {s.nextSession.meetingUrl && <a href={s.nextSession.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-[#0d0d0d]"><Video className="size-3.5" /> Join</a>}
          </div>
        ) : <p className="mt-3 text-sm text-muted">Not scheduled yet.</p>}
      </section>


      {notes.length > 0 && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="display text-sm">Session notes</h2>
          <ul className="mt-3 space-y-3">{notes.map((n) => <li key={n.id} className="rounded-xl bg-surface p-3 text-sm"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1.5 text-[0.65rem] text-subtle">{formatDayLabel(n.createdAt, tz, now)}</p></li>)}</ul>
        </section>
      )}

      <section className="rounded-2xl border border-line p-5 text-xs leading-relaxed text-muted">
        <p className="flex items-center gap-2 font-medium text-fg"><LifeBuoy className="size-4 text-gold" /> About messaging</p>
        <p className="mt-2">Messages are answered during your mentor&apos;s working hours (Monday–Friday). Messaging is not monitored continuously and is not an emergency or crisis service. BUILT DAILY provides non-clinical coaching, not therapy or medical care.</p>
        <p className="mt-2">If you are in crisis or thinking about harming yourself, call or text <strong className="text-fg">988</strong> (Suicide &amp; Crisis Lifeline, US). In an emergency, call <strong className="text-fg">911</strong>.</p>
      </section>
    </div>
  );
}
