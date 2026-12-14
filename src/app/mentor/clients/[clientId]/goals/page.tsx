import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BigThree, GoalsBoard } from "@/components/shared/goals";
import { getClientDetail } from "@/lib/dal/mentor";
import { startOfWeek } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Goals" };

export default async function MentorGoalsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { data, summary: s, viewer } = await getClientDetail(clientId);
  const viewerId = viewer.id;
  const weekStart = startOfWeek(s.today);
  const week = data.bigThree?.find((b) => b.weekStart === weekStart);
  const names: Record<string, string> = { [clientId]: s.firstName, [viewerId]: "You" };
  if (data.mentorId && data.mentorId !== viewerId) names[data.mentorId] = "Mentor";
  return (
    <div className="space-y-6 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header>
        <p className="eyebrow">Goals &amp; professional development</p>
        <h1 className="display mt-1 text-2xl">{s.firstName}&apos;s goals</h1>
        <p className="mt-1 text-sm text-muted">Milestones, progress updates and your feedback. {s.firstName} sees everything on this page.</p>
      </header>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <GoalsBoard clientId={clientId} goals={data.goals} role="coach" names={names} />
        <div><BigThree clientId={clientId} weekStart={weekStart} items={week?.items ?? []} role="coach" /></div>
      </div>
    </div>
  );
}
