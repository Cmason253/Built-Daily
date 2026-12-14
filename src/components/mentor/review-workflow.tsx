"use client";
import { CalendarRange, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PctText } from "@/components/shared/status";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDayLabel, formatTime } from "@/lib/domain/dates";
import type { MentorDashboard, ReviewMode } from "@/lib/dal/mentor";
import { cn } from "@/lib/utils";

interface Step { id: string; title: string; detail: React.ReactNode }

/** Checklist state is kept on this device per day (no server round-trip needed). */
function useChecklist(storageKey: string) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount
      setDone(JSON.parse(localStorage.getItem(storageKey) ?? "{}"));
    } catch {
      setDone({});
    }
  }, [storageKey]);
  const toggle = (id: string, v: boolean) => {
    const next = { ...done, [id]: v };
    setDone(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  return { done, toggle };
}

function Checklist({ steps, storageKey }: { steps: Step[]; storageKey: string }) {
  const { done, toggle } = useChecklist(storageKey);
  const completed = steps.filter((s) => done[s.id]).length;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-muted">
        <span>{completed}/{steps.length} steps</span>
        <span className="h-1 w-24 overflow-hidden rounded-full bg-elevated"><span className="block h-full bg-gold transition-all" style={{ width: `${(completed / steps.length) * 100}%` }} /></span>
      </div>
      <ol className="space-y-2">
        {steps.map((s) => (
          <li key={s.id} className={cn("rounded-xl border border-line bg-surface p-3 transition-opacity", done[s.id] && "opacity-55")}>
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox checked={!!done[s.id]} onCheckedChange={(v) => toggle(s.id, v === true)} className="mt-0.5" aria-label={s.title} />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", done[s.id] && "line-through")}>{s.title}</span>
                <span className="mt-1 block text-xs text-muted">{s.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ol>
    </div>
  );
}

const ClientLink = ({ id, name }: { id: string; name: string }) => <Link href={`/mentor/clients/${id}`} className="text-fg/90 underline decoration-line underline-offset-2 hover:text-gold">{name}</Link>;

export function ReviewWorkflow({ d }: { d: MentorDashboard }) {
  const [mode, setMode] = useState<ReviewMode>(d.suggestedMode);
  const now = new Date(d.now);
  const followUps = d.priorities.filter((p) => p.level !== "low");
  const encourage = d.priorities.filter((p) => p.trigger === "needs_encouragement" || p.trigger === "commitments_complete");
  const unread = d.clients.filter((c) => c.unreadMessages > 0);
  const requested = d.clients.filter((c) => c.openSupportRequest);
  const notCheckedIn = d.morning.commitments.filter((c) => !c.checkedIn);
  const first = (id: string, fallback: string) => d.clients.find((c) => c.id === id)?.firstName ?? fallback.split(" ")[0]!;
  const sessionsToday = d.schedule.filter((a) => formatDayLabel(a.startsAt, d.timezone, now) === "Today");

  const morning: Step[] = [
    { id: "commitments", title: "Review yesterday's commitments", detail: (
      <span className="flex flex-wrap gap-x-3 gap-y-1">{d.morning.commitments.map((c) => <span key={c.clientId}><ClientLink id={c.clientId} name={first(c.clientId, c.name)} /> <PctText value={c.pct} /></span>)}</span>
    ) },
    { id: "messages", title: "Review overnight messages", detail: unread.length ? <>{unread.map((c, i) => <span key={c.id}>{i > 0 && ", "}<ClientLink id={c.id} name={c.firstName} /> ({c.unreadMessages})</span>)}</> : "No unread messages." },
    { id: "checkins", title: "Read evening check-ins", detail: <>
      {requested.length > 0 && <span className="text-warning">Check-in requested: {requested.map((c) => c.firstName).join(", ")}. </span>}
      {notCheckedIn.length ? `No check-in last night: ${notCheckedIn.map((c) => first(c.clientId, c.name)).join(", ")}.` : "Everyone checked in."}
    </> },
    { id: "followups", title: "Identify clients requiring follow-up", detail: `${followUps.length} high/medium priorities in the queue.` },
    { id: "encourage", title: "Prepare encouragement messages", detail: encourage.length ? encourage.map((e) => `${first(e.clientId, e.clientName)} (${e.label.toLowerCase()})`).join(", ") : "No encouragement flags today." },
  ];
  const afternoon: Step[] = [
    { id: "reply", title: "Respond to outstanding messages", detail: unread.length ? `${d.stats.unreadMessages} unread across ${unread.length} client${unread.length > 1 ? "s" : ""}.` : "Inbox clear." },
    { id: "followups", title: "Complete follow-ups", detail: `${d.priorities.length} items left in Today's Priorities.` },
    { id: "notes", title: "Update client notes", detail: sessionsToday.length ? `Sessions today: ${sessionsToday.map((s) => first(s.clientId ?? "", s.clientName)).join(", ")} — capture notes on each profile.` : "No sessions today." },
    { id: "upcoming", title: "Review upcoming commitments", detail: <>
      {d.afternoon.tomorrowSessions.length ? `Tomorrow: ${d.afternoon.tomorrowSessions.map((s) => `${first(s.clientId ?? "", s.clientName)} ${formatTime(s.startsAt, d.timezone)}`).join(", ")}. ` : "No sessions tomorrow. "}
      {d.afternoon.tomorrowCommitments.reduce((s, c) => s + c.scheduled, 0)} client commitments scheduled.
    </> },
  ];
  const weekly: Step[] = [
    { id: "summaries", title: "Review weekly summaries", detail: <span className="flex flex-wrap gap-x-3 gap-y-1">{d.weekly.map((w) => <span key={w.clientId}><ClientLink id={w.clientId} name={first(w.clientId, w.name)} /> W{w.week ?? "–"} · <PctText value={w.completion7d} /></span>)}</span> },
    { id: "goals", title: "Review client goals", detail: d.weekly.map((w) => `${first(w.clientId, w.name)} ${w.professionalGoalPct ?? 0}%`).join(" · ") + " professional goal progress" },
    { id: "prep", title: "Prepare mentorship sessions", detail: `${d.schedule.length} sessions in the next 7 days.` },
    { id: "assign", title: "Assign next week's commitments", detail: "Adjust commitments on each client profile." },
  ];

  const s = d.settings;
  const key = (m: string) => `bd-review:${d.viewer.id}:${d.today}:${m}`;
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-card p-5" aria-labelledby="review-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="review-title" className="display">Daily Operating Workflow</h2>
          <p className="mt-0.5 text-xs text-muted">Two short blocks a day. ~15 minutes each.</p>
        </div>
      </div>
      <Tabs value={mode} onValueChange={(v) => setMode(v as ReviewMode)} className="mt-4">
        <TabsList className="w-full">
          <TabsTrigger value="morning" className="flex-1"><Sun /> {to12(s.morningReviewTime)}</TabsTrigger>
          <TabsTrigger value="afternoon" className="flex-1"><Moon /> {to12(s.afternoonReviewTime)}</TabsTrigger>
          <TabsTrigger value="weekly" className="flex-1"><CalendarRange /> Weekly</TabsTrigger>
        </TabsList>
        <TabsContent value="morning" className="mt-4"><Checklist steps={morning} storageKey={key("morning")} /></TabsContent>
        <TabsContent value="afternoon" className="mt-4"><Checklist steps={afternoon} storageKey={key("afternoon")} /></TabsContent>
        <TabsContent value="weekly" className="mt-4"><Checklist steps={weekly} storageKey={`bd-review:${d.viewer.id}:week-of-${d.today}:weekly`} /></TabsContent>
      </Tabs>
    </section>
  );
}

function to12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
