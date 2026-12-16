import { randomUUID } from "node:crypto";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RoutineBuilder } from "@/components/mentor/routine-builder";
import { routineAiUnavailableReason } from "@/lib/ai/routine-generator";
import { env } from "@/lib/config/env";
import { getClientDetail } from "@/lib/dal/mentor";
import { draftItemsFromHabits } from "@/lib/domain/routine-builder";
import { getRoutineStore } from "@/lib/routines/store";

export const metadata: Metadata = { title: "Routine builder" };

export default async function RoutineBuilderPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const { data, summary: s } = await getClientDetail(clientId); // authorizes (notFound for others' clients)
  const store = await getRoutineStore();
  const [draft, templates] = await Promise.all([store.getDraft(clientId), store.listTemplates()]);
  const today = s.today;
  const liveHabits = data.habits.filter((h) => h.isActive && (!h.endDate || h.endDate >= today));
  const historyIds = [...new Set(data.completions.map((c) => c.habitId))];
  const reason = routineAiUnavailableReason(!!env.ANTHROPIC_API_KEY, data.clientProfile.aiProcessingEnabled, s.firstName);

  return (
    <div className="space-y-5 animate-fade-up">
      <Link href={`/mentor/clients/${clientId}`} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" /> {s.name}</Link>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Routine builder</p>
          <h1 className="display mt-1 text-2xl">{s.firstName}&apos;s daily routine</h1>
          <p className="mt-1 text-sm text-muted">Build the whole week, preview it, then publish from the date you choose. Past days and history never change.</p>
        </div>
        <dl className="flex gap-5 text-right" data-testid="routine-stats">
          <div><dt className="eyebrow">7-day completion</dt><dd className="display tabular text-xl">{s.completion7d === null ? "—" : `${s.completion7d}%`}</dd></div>
          <div><dt className="eyebrow">Missed · 7 days</dt><dd className="display tabular text-xl">{s.missed7d}</dd></div>
        </dl>
      </header>
      <RoutineBuilder
        clientId={clientId}
        firstName={s.firstName}
        today={today}
        faithEnabled={data.clientProfile.faithCommitmentsEnabled}
        initial={draft
          ? { items: draft.items, effectiveFrom: draft.effectiveFrom < today ? today : draft.effectiveFrom, source: draft.source, templateName: draft.templateName, hasDraft: true, updatedAt: draft.updatedAt }
          : { items: draftItemsFromHabits(data.habits, today, randomUUID), effectiveFrom: today, source: "live", templateName: null, hasDraft: false, updatedAt: null }}
        liveHabits={liveHabits}
        historyIds={historyIds}
        templates={templates}
        ai={{ available: !reason, reason }}
      />
    </div>
  );
}
