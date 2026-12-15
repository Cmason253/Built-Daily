"use client";
import { Mail, MessageSquare, Phone, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { ACTIVITY_KINDS, ACTIVITY_LABELS, LEAD_STAGES, type Lead, type LeadActivity, type LeadStage } from "@/lib/domain/crm";
import { createLead, deleteLead, logLeadActivity, moveLead, updateLead } from "@/server/crm-actions";

const formToObject = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));

/** datetime-local value (local time) ↔ ISO instant. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : "");

function LeadFieldset({ lead, compact = false }: { lead?: Lead; compact?: boolean }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="l-name">Name</Label><Input id="l-name" name="fullName" required maxLength={120} defaultValue={lead?.fullName} autoComplete="off" /></div>
        <div className="space-y-1.5"><Label htmlFor="l-email">Email</Label><Input id="l-email" name="email" type="email" maxLength={320} defaultValue={lead?.email ?? ""} autoComplete="off" /></div>
        <div className="space-y-1.5"><Label htmlFor="l-phone">Phone</Label><Input id="l-phone" name="phone" type="tel" maxLength={32} defaultValue={lead?.phone ?? ""} autoComplete="off" /></div>
        <div className="space-y-1.5"><Label htmlFor="l-occ">Occupation</Label><Input id="l-occ" name="occupation" maxLength={120} defaultValue={lead?.occupation ?? ""} /></div>
        <div className="space-y-1.5"><Label htmlFor="l-owner">Owns a business?</Label>
          <NativeSelect id="l-owner" name="isBusinessOwner" defaultValue={lead?.isBusinessOwner === true ? "yes" : lead?.isBusinessOwner === false ? "no" : ""}>
            <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5"><Label htmlFor="l-source">Referral source</Label><Input id="l-source" name="referralSource" maxLength={120} placeholder="Instagram, referral from…" defaultValue={lead?.referralSource ?? ""} /></div>
        <div className="space-y-1.5"><Label htmlFor="l-value">Estimated value ($)</Label><Input id="l-value" name="estimatedValue" type="number" min={0} step={1} inputMode="numeric" defaultValue={lead ? (lead.estimatedValueCents === null ? "" : lead.estimatedValueCents / 100) : 800} /></div>
        <div className="space-y-1.5"><Label htmlFor="l-follow">Next follow-up</Label><Input id="l-follow" name="nextFollowUpOn" type="date" defaultValue={lead?.nextFollowUpOn ?? ""} /></div>
        {!compact && (
          <div className="space-y-1.5"><Label htmlFor="l-disc">Discovery session</Label><Input id="l-disc" name="discoverySessionLocal" type="datetime-local" defaultValue={toLocalInput(lead?.discoverySessionAt ?? null)} /></div>
        )}
      </div>
      <div className="space-y-1.5"><Label htmlFor="l-goals">Primary goals</Label><Textarea id="l-goals" name="primaryGoals" rows={compact ? 2 : 3} maxLength={2000} defaultValue={lead?.primaryGoals ?? ""} /></div>
      {!compact && <div className="space-y-1.5"><Label htmlFor="l-notes">Notes</Label><Textarea id="l-notes" name="notes" rows={4} maxLength={8000} defaultValue={lead?.notes ?? ""} /></div>}
    </>
  );
}

export function AddLeadDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>New lead</DialogTitle>
        <DialogDescription>Someone you met, a referral or a DM. Website and enrollment leads are added automatically.</DialogDescription>
        <form className="mt-5 space-y-3" action={(form) => run(() => createLead(formToObject(form)), { onSuccess: () => setOpen(false) })}>
          <LeadFieldset compact />
          <div className="space-y-1.5"><Label htmlFor="l-stage">Stage</Label>
            <NativeSelect id="l-stage" name="stage" defaultValue="new_lead">{LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</NativeSelect>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add lead"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LeadDetailsForm({ lead }: { lead: Lead }) {
  const { pending, run } = useAction();
  return (
    <Card>
      <CardHeader><CardTitle>Details</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-3" action={(form) => {
          const data = formToObject(form);
          data.discoverySessionAt = fromLocalInput(data.discoverySessionLocal ?? "");
          run(() => updateLead({ ...data, leadId: lead.id }));
        }}>
          <LeadFieldset lead={lead} />
          <div className="flex justify-end pt-1"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

export function LeadStagePicker({ lead }: { lead: Lead }) {
  const { pending, run } = useAction();
  return (
    <div className="space-y-1.5">
      <Label htmlFor="stage-pick">Stage</Label>
      <NativeSelect id="stage-pick" value={lead.stage} disabled={pending}
        onChange={(e) => run(() => moveLead({ leadId: lead.id, stage: e.target.value as LeadStage, beforeId: null }))}>
        {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </NativeSelect>
    </div>
  );
}

export function LeadContactLinks({ lead }: { lead: Lead }) {
  if (!lead.email && !lead.phone) return <p className="text-xs text-muted">No email or phone yet. Add one in Details.</p>;
  const tel = lead.phone?.replace(/[^0-9+]/g, "");
  return (
    <div className="flex flex-wrap gap-2">
      {lead.email && <Button asChild size="sm" variant="secondary"><a href={`mailto:${lead.email}`}><Mail className="size-3.5" />Email</a></Button>}
      {tel && <Button asChild size="sm" variant="secondary"><a href={`tel:${tel}`}><Phone className="size-3.5" />Call</a></Button>}
      {tel && <Button asChild size="sm" variant="secondary"><a href={`sms:${tel}`}><MessageSquare className="size-3.5" />Text</a></Button>}
    </div>
  );
}

export function LogActivityForm({ lead }: { lead: Lead }) {
  const { pending, run } = useAction();
  const [key, setKey] = useState(0);
  return (
    <form key={key} className="space-y-3" action={(form) => run(() => logLeadActivity({ ...formToObject(form), leadId: lead.id }), { onSuccess: () => setKey((k) => k + 1) })}>
      <div className="grid grid-cols-[120px_1fr] gap-2">
        <NativeSelect name="kind" defaultValue="call" aria-label="Type">
          {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{ACTIVITY_LABELS[k]}</option>)}
        </NativeSelect>
        <Input name="summary" required maxLength={4000} placeholder="What happened?" aria-label="Summary" autoComplete="off" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1"><Label htmlFor="a-follow" className="text-xs">Next follow-up</Label><Input id="a-follow" name="nextFollowUpOn" type="date" defaultValue={lead.nextFollowUpOn ?? ""} className="h-9" /></div>
        <Button type="submit" size="sm" variant="primary" disabled={pending}><Plus className="size-3.5" />{pending ? "Logging…" : "Log it"}</Button>
      </div>
    </form>
  );
}

export function ActivityTimeline({ activities }: { activities: LeadActivity[] }) {
  if (activities.length === 0) return <p className="text-sm text-muted">No activity yet. Log your first call, email or note above.</p>;
  return (
    <ol className="space-y-3">
      {activities.map((a) => (
        <li key={a.id} className="flex gap-3">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${a.kind === "stage_change" ? "bg-gold" : "bg-line-strong"}`} aria-hidden />
          <div className="min-w-0">
            <p className="text-xs text-muted">{ACTIVITY_LABELS[a.kind]} · {new Date(a.occurredAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{a.summary}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DeleteLeadButton({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost" className="text-danger"><Trash2 className="size-3.5" />Delete lead</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle>Delete {lead.fullName}?</DialogTitle>
        <DialogDescription>This permanently removes the lead and its activity history. Use it for spam or a privacy request. To keep the history, move them to &ldquo;Not moving forward&rdquo; instead.</DialogDescription>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" disabled={pending}
            onClick={() => run(() => deleteLead({ leadId: lead.id, confirm: true }), { onSuccess: () => { setOpen(false); router.push("/mentor/pipeline"); } })}>
            {pending ? "Deleting…" : "Delete permanently"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
