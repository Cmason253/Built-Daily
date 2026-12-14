"use client";
import { Check, EyeOff, Users } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateKey } from "@/lib/domain/dates";
import { CLIENT_STATUSES, type ClientStatus, type DailyCheckin, type SessionNote } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { acknowledgeCheckin, addSessionNote, markMessagesRead, updateClientStatus } from "@/server/mentor-actions";

export function StatusSelect({ clientId, status }: { clientId: string; status: ClientStatus }) {
  const { pending, run } = useAction();
  return (
    <NativeSelect aria-label="Mentor-assigned status" className="h-9 w-48 text-xs" value={status} disabled={pending}
      onChange={(e) => run(() => updateClientStatus({ clientId, status: e.target.value }))}>
      {CLIENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
    </NativeSelect>
  );
}

export function MarkReadButton({ clientId, count }: { clientId: string; count: number }) {
  const { pending, run } = useAction();
  if (!count) return null;
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markMessagesRead({ clientId }))}><Check /> Mark {count} read</Button>;
}

export function CheckinList({ clientId, checkins }: { clientId: string; checkins: DailyCheckin[] }) {
  const { pending, run } = useAction();
  return (
    <ul className="space-y-3">
      {checkins.map((c) => (
        <li key={c.id} className={cn("rounded-xl border bg-surface p-4", c.mentorCheckinRequested && !c.mentorAcknowledgedAt ? "border-warning/40" : "border-line")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium">{formatDateKey(c.date, { weekday: "long", month: "short", day: "numeric" })}</p>
            {c.mentorCheckinRequested && (c.mentorAcknowledgedAt ? <Badge tone="success">Check-in handled</Badge> : (
              <div className="flex items-center gap-2">
                <Badge tone="warning">Requested mentor check-in</Badge>
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => acknowledgeCheckin({ checkinId: c.id, clientId }))}><Check /> Acknowledge</Button>
              </div>
            ))}
          </div>
          <dl className="mt-3 grid gap-2 text-sm md:grid-cols-3">
            <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-success">Went well</dt><dd className="mt-1 text-fg/90">{c.wentWell ?? "—"}</dd></div>
            <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-warning">Challenge</dt><dd className="mt-1 text-fg/90">{c.challenge ?? "—"}</dd></div>
            <div><dt className="text-[0.65rem] uppercase tracking-[0.14em] text-gold">Tomorrow</dt><dd className="mt-1 text-fg/90">{c.tomorrowFocus ?? "—"}</dd></div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function NotesPanel({ clientId, notes, timezone }: { clientId: string; notes: SessionNote[]; timezone: string }) {
  const [visibility, setVisibility] = useState<"private" | "client">("private");
  const [body, setBody] = useState("");
  const { pending, run } = useAction();
  const fmt = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const list = (v: "private" | "client") => {
    const rows = notes.filter((n) => n.visibility === v).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return rows.length ? (
      <ul className="space-y-2">{rows.map((n) => <li key={n.id} className="rounded-xl border border-line bg-surface p-3"><p className="whitespace-pre-wrap text-sm">{n.body}</p><p className="mt-2 text-[0.7rem] text-subtle">{fmt(n.createdAt)}</p></li>)}</ul>
    ) : <p className="py-4 text-center text-xs text-muted">No {v === "private" ? "private" : "client-visible"} notes yet.</p>;
  };
  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); run(() => addSessionNote({ clientId, visibility, body }), { onSuccess: () => setBody("") }); }} className="space-y-2">
        <Textarea aria-label="New note" placeholder="Add a note…" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={20000} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-line p-0.5 text-xs" role="radiogroup" aria-label="Note visibility">
            {(["private", "client"] as const).map((v) => (
              <button type="button" key={v} role="radio" aria-checked={visibility === v} onClick={() => setVisibility(v)}
                className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1 cursor-pointer", visibility === v ? "bg-elevated text-fg" : "text-muted")}>
                {v === "private" ? <><EyeOff className="size-3" /> Private to mentor</> : <><Users className="size-3" /> Visible to client</>}
              </button>
            ))}
          </div>
          <Button type="submit" size="sm" variant="primary" disabled={pending || !body.trim()}>{pending ? "Saving…" : "Save note"}</Button>
        </div>
      </form>
      <Tabs defaultValue="private">
        <TabsList><TabsTrigger value="private"><EyeOff /> Private</TabsTrigger><TabsTrigger value="client"><Users /> Client-visible</TabsTrigger></TabsList>
        <TabsContent value="private" className="mt-3">{list("private")}</TabsContent>
        <TabsContent value="client" className="mt-3">{list("client")}</TabsContent>
      </Tabs>
    </div>
  );
}
