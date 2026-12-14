import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssessmentForm } from "@/components/assessments/assessment-form";
import { getClientDetail } from "@/lib/dal/mentor";
import { ASSESSMENT_KINDS } from "@/lib/domain/assessments";
import { formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Self-assessment" };

/** Coach enters the client's own ratings with them (e.g. on a call). */
export default async function MentorAssessmentPage({ params }: { params: Promise<{ clientId: string; assessmentId: string }> }) {
  const { clientId, assessmentId } = await params;
  const d = await getClientDetail(clientId);
  const a = d.data.assessments.find((x) => x.id === assessmentId);
  if (!a) notFound();
  const baseline = a.kind === "onboarding" ? undefined : d.data.assessments.find((x) => x.kind === "onboarding" && x.completedAt)?.scores;
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {d.summary.name}</Link>
      <header>
        <p className="eyebrow">{ASSESSMENT_KINDS[a.kind].label} · due {formatDateKey(a.dueDate)}</p>
        <h1 className="display mt-2 text-2xl">Complete with {d.summary.firstName}</h1>
      </header>
      {a.completedAt ? (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-muted">Already submitted. Submitted self-assessments can&apos;t be changed.</p>
      ) : (
        <AssessmentForm clientId={clientId} assessmentId={a.id} baseline={baseline} coachFor={d.summary.firstName} redirectTo={`/mentor/clients/${clientId}`} />
      )}
    </div>
  );
}
