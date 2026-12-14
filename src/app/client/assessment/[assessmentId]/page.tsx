import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AssessmentForm } from "@/components/assessments/assessment-form";
import { getClientHome } from "@/lib/dal/client";
import { ASSESSMENT_KINDS, isAssessmentOpen } from "@/lib/domain/assessments";
import { formatDateKey } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Self-assessment" };

export default async function ClientAssessmentPage({ params }: { params: Promise<{ assessmentId: string }> }) {
  const { assessmentId } = await params;
  const h = await getClientHome();
  const a = h.data.assessments.find((x) => x.id === assessmentId);
  if (!a) notFound();
  if (a.completedAt) redirect("/client/progress");
  const baseline = a.kind === "onboarding" ? undefined : h.data.assessments.find((x) => x.kind === "onboarding" && x.completedAt)?.scores;
  return (
    <div className="space-y-5 animate-fade-up">
      <Link href="/client/progress" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> Progress</Link>
      <header>
        <p className="eyebrow">{ASSESSMENT_KINDS[a.kind].label}</p>
        <h1 className="display mt-2 text-2xl">Self-assessment</h1>
        <p className="mt-1 text-sm text-muted">About 2 minutes. Your mentor sees your ratings and you&apos;ll compare them at week 4 and week 8.</p>
      </header>
      {isAssessmentOpen(a, h.today) ? (
        <AssessmentForm clientId={h.viewer.id} assessmentId={a.id} baseline={baseline} redirectTo="/client/progress" />
      ) : (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-muted">This opens 3 days before itThis opens on {formatDateKey(a.dueDate.slice(0, 10))} minus 3 days. Check back closer to {formatDateKey(a.dueDate)}.apos;s due on {formatDateKey(a.dueDate)}.</p>
      )}
    </div>
  );
}
