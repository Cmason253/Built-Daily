import type { Metadata } from "next";
import { ArrowLeft, CalendarClock } from "lucide-react";
import Link from "next/link";
import { ActivityTimeline, DeleteLeadButton, LeadContactLinks, LeadDetailsForm, LeadStagePicker, LogActivityForm } from "@/components/crm/lead-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/viewer";
import { loadLead } from "@/lib/dal/crm";
import { formatCents, stageLabel } from "@/lib/domain/crm";
import { formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Lead · BUILT DAILY" };

export default async function LeadPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const viewer = await requireStaff();
  const { lead, activities, followUpDue } = await loadLead(viewer, leadId);
  return (
    <div className="space-y-6 animate-fade-up">
      <Link href="/mentor/pipeline" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="size-4" />Pipeline</Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{stageLabel(lead.stage)}</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">{lead.fullName}</h1>
          <p className="mt-1 text-sm text-muted">
            {[lead.occupation, lead.referralSource && `via ${lead.referralSource}`, lead.estimatedValueCents ? formatCents(lead.estimatedValueCents) : null].filter(Boolean).join(" · ") || "Lead"}
            {" · "}added {new Date(lead.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>
        {lead.convertedClientId && <Link href={`/mentor/clients/${lead.convertedClientId}`} className="text-sm text-gold hover:underline">Open client profile →</Link>}
      </header>

      {followUpDue && lead.nextFollowUpOn && (
        <p className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <CalendarClock className="size-4 shrink-0" />Follow-up due {formatDateKey(lead.nextFollowUpOn, { weekday: "long", month: "short", day: "numeric" })}. Log what you did below and set the next date.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <LeadDetailsForm key={lead.updatedAt} lead={lead} />
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Next step</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <LeadStagePicker lead={lead} />
              <LeadContactLinks lead={lead} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <LogActivityForm lead={lead} />
              <ActivityTimeline activities={activities} />
            </CardContent>
          </Card>
          {viewer.isAdmin && <div className="flex justify-end"><DeleteLeadButton lead={lead} /></div>}
        </div>
      </div>
    </div>
  );
}
