"use client";
import { CheckCircle2, Clock, ListPlus, Lock, Play, Send, Target, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CommitmentDialog } from "@/components/mentor/commitments";
import { AddTaskDialog } from "@/components/mentor/tasks-card";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import type { DateKey } from "@/lib/domain/dates";
import { SESSION_SEGMENTS, SESSION_TOTAL_MINUTES, segmentAt } from "@/lib/domain/session";
import type { CoachingSession, SessionNote } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { addSessionNote, approveSummary, completeSession, saveSummaryDraft, startSession } from "@/server/session-actions";

const mmss = (ms: number) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function Timer({ startedAt }: { startedAt: string }) {
  const now = useNow(true);
  const elapsed = now - new Date(startedAt).getTime();
  const { index, remainingMs, overtime } = segmentAt(elapsed);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="display tabular text-3xl" aria-live="off">{mmss(elapsed)}</p>
        <p className={cn("text-xs", overtime ? "text-warning" : "text-muted")}>
          {overtime ? `Over ${SESSION_TOTAL_MINUTES} min` : `${mmss(remainingMs)} left in this part`}
        </p>
      </div>
      <ol className="mt-4 space-y-1.5">
        {SESSION_SEGMENTS.map((seg, i) => (
          <li key={seg.key} aria-current={i === index ? "step" : undefined}
            className={cn("rounded-xl border px-3 py-2 text-sm transition-colors", i === index ? "border-gold/50 bg-gold-soft" : i < index ? "border-transparent text-muted" : "border-line")}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">{i < index ? <CheckCircle2 className="size-3.5 text-success" /> : <span className="tabular w-3.5 text-center text-xs text-subtle">{i + 1}</span>}{seg.title}</span>
              <span className="tabular text-xs text-muted">{seg.minutes} min</span>
            </div>
            {i === index && <p className="mt-1 pl-5.5 text-xs text-muted">{seg.prompt}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function NoteComposer({ clientId, sessionId, firstName }: { clientId: string; sessionId: string; firstName: string }) {
  const { pending, run } = useAction();
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<"private" | "summary">("summary");
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => addSessionNote({ clientId, sessionId, visibility, body }), { onSuccess: () => setBody("") }); }}>
      <div className="flex gap-1 text-xs" role="radiogroup" aria-label="Note visibility">
        {(["summary", "private"] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={visibility === v} onClick={() => setVisibility(v)}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 cursor-pointer", visibility === v ? "bg-elevated text-fg" : "text-muted hover:text-fg")}>
            {v === "private" ? <><Lock className="size-3" /> Private</> : <><Users className="size-3" /> For {firstName}&apos;s summary</>}
          </button>
        ))}
      </div>
      <Textarea aria-label="Session note" rows={3} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder={visibility === "private" ? "Only you and other coaches see this. Never included in the summary." : `Goes into the summary draft. ${firstName} sees nothing until you approve it.`} />
      <div className="flex justify-end"><Button type="submit" size="sm" variant="secondary" disabled={pending || !body.trim()}>{pending ? "Saving…" : "Add note"}</Button></div>
    </form>
  );
}

function SessionNotesList({ notes }: { notes: SessionNote[] }) {
  if (!notes.length) return null;
  return (
    <ul className="space-y-2">
      {notes.map((n) => (
        <li key={n.id} className={cn("rounded-xl px-3 py-2 text-sm", n.visibility === "private" ? "border border-line bg-surface" : "bg-elevated")}>
          <p className="mb-0.5 text-[0.6rem] uppercase tracking-[0.14em] text-muted">{n.visibility === "private" ? "Private" : n.visibility === "summary" ? "For summary" : "Shared"}</p>
          <p className="whitespace-pre-wrap">{n.body}</p>
        </li>
      ))}
    </ul>
  );
}

function SummaryEditor({ clientId, session, firstName }: { clientId: string; session: CoachingSession; firstName: string }) {
  const { pending, run } = useAction();
  const [draft, setDraft] = useState(session.summaryDraft ?? "");
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="summary">Session summary</Label>
        <Badge tone="warning">Draft · only you can see this</Badge>
      </div>
      <p className="text-xs text-muted">Prepared from shared notes, goals and commitments. Private notes are never included. Edit freely — nothing reaches {firstName} until you approve.</p>
      <Textarea id="summary" rows={16} maxLength={20000} value={draft} onChange={(e) => setDraft(e.target.value)} className="font-[inherit] leading-relaxed" />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => saveSummaryDraft({ clientId, sessionId: session.id, draft }))}>Save draft</Button>
        <Button variant="primary" size="sm" disabled={pending || draft.trim().length < 10} onClick={() => run(() => approveSummary({ clientId, sessionId: session.id, draft }))}><Send /> Approve &amp; share with {firstName}</Button>
      </div>
      <p className="text-[0.7rem] text-subtle">Shared in the app on {firstName}&apos;s Mentor tab. Email delivery arrives with Phase 5 automations.</p>
    </div>
  );
}

export function SessionRunner(props: {
  clientId: string; clientName: string; firstName: string; today: DateKey; faithEnabled: boolean;
  appointmentId: string | null; session: CoachingSession | null; notes: SessionNote[];
}) {
  const { clientId, firstName, session } = props;
  const { pending, run } = useAction();
  const elapsedMin = useNow(session?.status === "in_progress");
  const defaultMinutes = session?.startedAt ? Math.min(600, Math.max(1, Math.round((elapsedMin - new Date(session.startedAt).getTime()) / 60_000))) : 45;
  const [minutes, setMinutes] = useState<number | null>(null);

  if (!session || session.status === "scheduled") {
    return (
      <div className="space-y-4">
        <ol className="space-y-1.5 text-sm">
          {SESSION_SEGMENTS.map((s, i) => (
            <li key={s.key} className="flex justify-between rounded-lg bg-surface px-3 py-2"><span><span className="tabular mr-2 text-xs text-subtle">{i + 1}</span>{s.title}</span><span className="tabular text-xs text-muted">{s.minutes} min</span></li>
          ))}
        </ol>
        <Button variant="primary" className="w-full" disabled={pending} onClick={() => run(() => startSession({ clientId, appointmentId: props.appointmentId }))}><Play /> Start session</Button>
        <p className="text-center text-[0.7rem] text-subtle">Nothing is recorded. The timer and notes are for you.</p>
      </div>
    );
  }

  if (session.status === "in_progress") {
    return (
      <div className="space-y-6">
        <Timer startedAt={session.startedAt!} />
        <div className="space-y-3 border-t border-line pt-5">
          <p className="eyebrow">Notes</p>
          <SessionNotesList notes={props.notes} />
          <NoteComposer clientId={clientId} sessionId={session.id} firstName={firstName} />
        </div>
        <div className="space-y-2 border-t border-line pt-5">
          <p className="eyebrow">During the call</p>
          <div className="flex flex-wrap gap-2">
            <CommitmentDialog clientId={clientId} today={props.today} faithEnabled={props.faithEnabled}><Button size="sm" variant="secondary"><ListPlus /> Assign commitment</Button></CommitmentDialog>
            <Button asChild size="sm" variant="secondary"><Link href={`/mentor/clients/${clientId}/goals`} target="_blank"><Target /> Update goals</Link></Button>
            <AddTaskDialog clients={[{ id: clientId, name: props.clientName }]} defaultClientId={clientId}><Button size="sm" variant="secondary"><Clock /> Follow-up action</Button></AddTaskDialog>
          </div>
        </div>
        <form className="space-y-2 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); run(() => completeSession({ clientId, sessionId: session.id, loggedMinutes: minutes ?? defaultMinutes })); }}>
          <div className="flex items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="logged">Coaching time (minutes)</Label>
              <input id="logged" type="number" min={1} max={600} value={minutes ?? defaultMinutes} onChange={(e) => setMinutes(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular" />
            </div>
            <Button type="submit" variant="primary" disabled={pending}><CheckCircle2 /> Complete session</Button>
          </div>
          <p className="text-[0.7rem] text-subtle">Logs your time and prepares a summary draft for your review.</p>
        </form>
      </div>
    );
  }

  if (session.status === "completed" && !session.summaryApprovedAt) {
    return (
      <div className="space-y-5">
        <SummaryEditor clientId={clientId} session={session} firstName={firstName} />
        {props.notes.length > 0 && <div className="space-y-2 border-t border-line pt-4"><p className="eyebrow">Session notes</p><SessionNotesList notes={props.notes} /></div>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" /> Session complete · summary shared{session.loggedMinutes ? ` · ${session.loggedMinutes} min logged` : ""}</p>
      {session.summaryDraft && <div className="whitespace-pre-wrap rounded-xl bg-surface p-4 text-sm leading-relaxed">{session.summaryDraft}</div>}
      <SessionNotesList notes={props.notes} />
    </div>
  );
}
