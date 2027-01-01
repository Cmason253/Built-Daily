"use client";

import { ShieldCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import type { TeamView } from "@/lib/dal/team";
import { initialsOf } from "@/lib/domain/community";
import { assignClientMentor, inviteMentor, setClientRemoved, setMentorActive } from "@/server/team-actions";

function InviteDialog() {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="primary" size="sm"><UserPlus /> Invite mentor</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle>Invite a mentor</DialogTitle>
        <DialogDescription>They get an email to set a password. They only see clients you assign to them, never Finance or Automations.</DialogDescription>
        <form className="mt-4 space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
          run(() => inviteMentor({ fullName, email, timezone }), { onSuccess: () => { setOpen(false); setFullName(""); setEmail(""); } });
        }}>
          <div className="space-y-1.5"><Label htmlFor="mentor-name">Full name</Label><Input id="mentor-name" value={fullName} maxLength={120} autoComplete="off" onChange={(e) => setFullName(e.target.value)} required /></div>
          <div className="space-y-1.5"><Label htmlFor="mentor-email">Email</Label><Input id="mentor-email" type="email" value={email} maxLength={320} autoComplete="off" onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="flex justify-end"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Sending…" : "Send invite"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamManager({ view }: { view: TeamView }) {
  const { pending, run } = useAction();
  const active = view.members.filter((m) => m.active);
  const clients = view.clients.filter((c) => !c.removed);
  const removed = view.clients.filter((c) => c.removed);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="team-title" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="team-title" className="display">Mentors</h2>
          <InviteDialog />
        </div>
        <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
          {view.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="team-member">
              <Avatar initials={initialsOf(m.fullName)} src={m.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.fullName}{m.id === view.viewerId && <span className="text-muted"> (you)</span>}</p>
                <p className="truncate text-xs text-muted">{m.email}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {m.isAdmin ? <Badge tone="gold"><ShieldCheck className="size-3" /> Administrator</Badge> : <Badge>Mentor</Badge>}
                  {!m.active && <Badge tone="danger">Access off</Badge>}
                  {m.active && !m.joined && <Badge tone="warning">Invite pending</Badge>}
                  <span className="text-xs text-subtle">{m.clientCount} client{m.clientCount === 1 ? "" : "s"}</span>
                </div>
              </div>
              {!m.isAdmin && (
                m.active ? (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
                    if (confirm(`Turn off ${m.fullName}'s access? They're signed out of everything, and their ${m.clientCount} client${m.clientCount === 1 ? "" : "s"} move back to you. Their notes stay.`)) run(() => setMentorActive({ userId: m.id, active: false }));
                  }}>Turn off access</Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setMentorActive({ userId: m.id, active: true }))}>Turn access on</Button>
                )
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-subtle">Mentors and clients sign in with email and password. Only the administrator also needs an authenticator code.</p>
      </section>

      <section aria-labelledby="assign-title" className="min-w-0 space-y-3">
        <h2 id="assign-title" className="display">Client assignments</h2>
        {clients.length === 0 ? <p className="rounded-2xl border border-line bg-card p-5 text-sm text-muted">No clients yet.</p> : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
            {clients.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 truncate text-sm">{c.fullName}</span>
                <NativeSelect aria-label={`Mentor for ${c.fullName}`} className="w-48 max-w-full" value={c.mentorId ?? ""} disabled={pending}
                  onChange={(e) => e.target.value && run(() => assignClientMentor({ clientId: c.id, mentorId: e.target.value }))}>
                  {!c.mentorId && <option value="">Unassigned</option>}
                  {c.mentorId && !active.some((m) => m.id === c.mentorId) && <option value={c.mentorId}>Former mentor</option>}
                  {active.map((m) => <option key={m.id} value={m.id}>{m.fullName}{m.id === view.viewerId ? " (you)" : ""}</option>)}
                </NativeSelect>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-subtle">Moving a client takes effect immediately: the new mentor sees their full history, and the old one loses access.</p>
        {removed.length > 0 && (
          <div className="space-y-2 pt-3">
            <h3 className="text-sm font-semibold">Removed clients</h3>
            <ul className="divide-y divide-line rounded-2xl border border-line bg-card" data-testid="removed-clients">
              {removed.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 truncate text-sm text-muted">{c.fullName}</span>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setClientRemoved({ clientId: c.id, removed: false }))}>Restore {c.fullName.split(/\s+/)[0]}</Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-subtle">Restoring turns their login back on. Cancelled payments stay cancelled.</p>
          </div>
        )}
      </section>
    </div>
  );
}
